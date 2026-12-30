// Generate distant meshes once per Blender primitive. Only visual triangle
// buffers change. Node transforms, hitboxes, animations and picks stay put.
import {BufferGeometry,BufferAttribute,Vector3} from 'three';

const cache=new WeakMap(),cells=[0,.024,.058,.11];
function simplify(source,step){
  const p=source.attributes.position,c=source.attributes.color,n=source.attributes.normal;
  const representatives=new Uint16Array(p.count),grid=new Map();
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
  function push(i){
    if(remap[i]<0){remap[i]=vertices.length;vertices.push(i);}
    tri.push(remap[i]);
  }
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],d=index[i+2];
    const x=representatives[a],y=representatives[b],z=representatives[d];
    if(x===y||y===z||z===x)continue;
    push(a);push(b);push(d);
  }
  if(!tri.length||tri.length>.86*index.length)return source;
  const geo=new BufferGeometry();
  for(const [name,attr] of [['position',p],['normal',n],['color',c]]){
    const width=attr.itemSize,values=new attr.array.constructor(vertices.length*width);
    for(let i=0;i<vertices.length;i++){
      const j=vertices[i],start=width*(attr===p?representatives[j]:j);
      for(let k=0;k<width;k++)values[width*i+k]=attr.array[start+k];
    }
    geo.setAttribute(name,new BufferAttribute(values,width,attr.normalized));
  }
  geo.setIndex(tri);
  geo.boundingSphere=source.boundingSphere;
  return geo;
}

export function fieldDetail(body){
  const parts=[];
  body.traverse(o=>{
    const g=o.geometry;
    if(!o.isMesh||o.isInstancedMesh||!g.index||g.index.count<900||g.attributes.color?.itemSize!==4)return;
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
    for(const [mesh,levels] of parts)mesh.geometry=levels[level]??=simplify(levels[0],cells[level]);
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
