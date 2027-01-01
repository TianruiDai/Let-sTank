// Generate distant meshes once per Blender primitive. Only visual triangle
// buffers change. Node transforms, hitboxes, animations and picks stay put.
import {BufferGeometry,BufferAttribute,Float16BufferAttribute,Vector3} from 'three';

const cache=new WeakMap(),cells=[0,.024,.058,.11];
function simplify(source,step){
  const p=source.attributes.position;
  const representatives=p.count>65535?new Uint32Array(p.count):new Uint16Array(p.count),grid=new Map();
  // Collapse edges within one grid cell. Reuse one physical location for
  // coincident hard edges, keeping original normals and paint on each side.
  for(let i=0;i<p.count;i++){
    const x=Math.round(p.getX(i)/step),y=Math.round(p.getY(i)/step),z=Math.round(p.getZ(i)/step);
    const key=x+4096*(y+4096*z);
    let k=grid.get(key);
    if(k===undefined){k=i;grid.set(key,k);}
    representatives[i]=k;
  }
  const index=source.index.array,tri=[],vertices=[],remap=new Int32Array(p.count).fill(-1);
  const {start,count}=source.drawRange;
  const offsets=source.groups.length||start||count!==Infinity?new Uint32Array(index.length/3+1):null;
  function push(i){
    if(remap[i]<0){remap[i]=vertices.length;vertices.push(i);}
    tri.push(remap[i]);
  }
  for(let i=0;i<index.length;i+=3){
    if(offsets)offsets[i/3]=tri.length;
    const a=index[i],b=index[i+1],d=index[i+2];
    const x=representatives[a],y=representatives[b],z=representatives[d];
    if(x===y||y===z||z===x)continue;
    push(a);push(b);push(d);
  }
  if(!tri.length||tri.length>.86*index.length)return source;
  const geo=new BufferGeometry();
  // Keep texture seams, tangent orientation and paint at the face corner.
  // Welded corners must still move together when animated.
  function compact(attr,weld){
    const width=attr.itemSize,values=new attr.array.constructor(vertices.length*width);
    const stride=attr.data?.stride??width,offset=attr.offset??0;
    for(let i=0;i<vertices.length;i++){
      const j=vertices[i],start=stride*(weld?representatives[j]:j)+offset;
      for(let k=0;k<width;k++)values[width*i+k]=attr.array[start+k];
    }
    const Type=attr.isFloat16BufferAttribute?Float16BufferAttribute:BufferAttribute;
    const out=new Type(values,width,attr.normalized);
    out.name=attr.name;
    if(attr.gpuType!==undefined)out.gpuType=attr.gpuType;
    return out;
  }
  for(const [name,attr] of Object.entries(source.attributes)){
    geo.setAttribute(name,compact(attr,name==='position'||name==='skinIndex'||name==='skinWeight'));
  }
  geo.morphTargetsRelative=source.morphTargetsRelative;
  for(const [name,list] of Object.entries(source.morphAttributes))
    geo.morphAttributes[name]=list.map(attr=>compact(attr,name==='position'));
  geo.setIndex(tri);
  if(offsets){
    offsets[index.length/3]=tri.length;
    const at=i=>offsets[Math.floor(Math.min(i,index.length)/3)];
    for(const group of source.groups){
      const first=at(group.start),size=at(group.start+group.count)-first;
      if(size)geo.addGroup(first,size,group.materialIndex);
    }
    if(start||count!==Infinity)geo.setDrawRange(at(start),at(start+count)-at(start));
  }
  geo.boundingSphere=source.boundingSphere;
  return geo;
}

// A coarse grid can collapse an entire small part (especially the gloves)
// into one cell. Find the nearest usable finer level, even if the actor
// was first seen far away. Cache that choice across all its instances.
function detailLevel(levels,level){
  if(levels[level])return levels[level];
  const next=simplify(levels[0],cells[level]);
  const finer=next===levels[0]?detailLevel(levels,level-1):levels[level-1];
  const best=finer&&finer.index.count<=next.index.count?finer:next;
  levels[level]=best;
  // Nearer grids can be generated later than a coarse one on a cold start.
  // Never restore extra triangles on the next outward transition.
  for(let i=level+1;i<cells.length;i++){
    if(levels[i]&&levels[i].index.count>best.index.count)levels[i]=best;
  }
  return best;
}

export function fieldDetail(body){
  const parts=[];
  body.traverse(o=>{
    const g=o.geometry;
    if(!o.isMesh||o.isInstancedMesh||!g.index||g.index.count<900||!g.attributes.position)return;
    if(g.attributes.color?.itemSize!==4&&!g.attributes.uv)return;
    let levels=cache.get(g);
    if(!levels){levels=[g];cache.set(g,levels);}
    parts.push([o,levels]);
  });
  let last=0;
  return distance=>{
    const level=distance<12?0:distance<28?1:distance<54?2:3;
    if(level===last)return;
    // A small dead band prevents repeated mesh swaps when moving sideways.
    if(level>last&&distance<[0,13,30,57][level])return;
    for(const [mesh,levels] of parts)mesh.geometry=detailLevel(levels,level);
    last=level;
  };
}

const look=new Vector3();
export function updateDetail(camera,objects,actors,aiming){
  camera.getWorldDirection(look);
  const scale=Math.min(1,Math.tan(camera.fov*Math.PI/360)/.7);
  for(const o of objects){
    const detail=actors[o.index].detail;
    if(!detail)continue;
    const dx=o.x-camera.position.x,dz=o.z-camera.position.z;
    const dy=o.y+o.h*.5-camera.position.y;
    const range=Math.hypot(dx,dy,dz),radius=Math.max(o.radius,o.h*.5);
    const focus=aiming&&dx*look.x+dy*look.y+dz*look.z>range*.985-radius;
    detail(focus?0:(range-radius)*scale);
  }
}
