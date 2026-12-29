// Reduce only the game replica. The hand cutter uses the unabridged source
// from portCeobe.mjs to preserve the original finger rings and stitching.
// Uses meshoptimizer@1.0.1 (install in art only).
import {profiles} from './portProfiles.mjs';
import {MeshoptSimplifier as simplify} from 'meshoptimizer';
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
await simplify.ready;
const input=readFileSync(process.argv[2]),end=20+input.readUInt32LE(12);
const source=JSON.parse(input.subarray(20,end)),raw=input.subarray(end+8);
const id=source.nodes[0].extras?.character;
if(!profiles[id]||source.animations?.length)throw Error('Expected an unbaked source GLB');
const read=i=>{
  const v=source.bufferViews[i];
  return raw.subarray(v.byteOffset,v.byteOffset+v.byteLength);
};
const component={5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
// These two skirts originally relied on MMD physics. The game does not
// simulate cloth, so let the two thigh joints carry the front hem. Ease
// towards the waistband and leave the back panel near the pelvis when seated.
function fitHem(xyz,joints,weights){
  const denim=id==='kokoro';
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>clamp(x)**2*(3-2*clamp(x));
  const knee=denim?10.95:9.52,waist=denim?13.44:11.93;
  for(let i=0;i<xyz.length/3;i++){
    const x=xyz[3*i]/profiles[id].scale;
    const y=xyz[3*i+1]/profiles[id].scale;
    const z=xyz[3*i+2]/profiles[id].scale;
    if(y>waist||Math.abs(x)>2.5)continue;
    const low=clamp((waist-y)/(waist-knee));
    const front=smooth((z+(denim?1.58:1.36))/2.24);
    const left=smooth((x+.86)/1.72);
    const thigh=low*(.14+(.63+.14*smooth(Math.abs(x)/.98))*front);
    const torso=(1-smooth(low*1.7))*(1-thigh);
    joints.set([63,67,13,14],4*i);
    weights.set([thigh*left,thigh*(1-left),1-thigh-torso,torso],4*i);
  }
}
// Ease the covered hip geometry underneath the moving fabric and allow
// elbow room inside Kokoro's short cuffs. The effect tapers out before
// the exposed lower arm or leg begins.
function fitUniform(mesh,xyz){
  const denim=id==='kokoro';
  const clip=x=>Math.max(0,Math.min(1,x));
  const scale=profiles[id].scale;
  for(let i=0;i<xyz.length;i+=3){
    const x=Math.abs(xyz[i]/scale),y=xyz[i+1]/scale;
    if(denim&&mesh==='Skin'&&x>1.15&&x<4.36&&y<18.5){
      const t=.32*clip((x-1.15)/.53)*clip((4.36-x)/.7);
      const elbowY=17.64-.707*(x-1.28);
      xyz[i+1]+=t*(elbowY*scale-xyz[i+1]);
      xyz[i+2]+=t*(-.84*scale-xyz[i+2]);
    }
    if((denim?mesh==='Legs':mesh==='Skin')&&x<2.21){
      const low=denim?10.70:9.58;
      const t=clip((y-low)/.56)*clip((low+2.25-y)/.64);
      xyz[i+2]*=1-.56*t;
      xyz[i]*=1-.12*t;
    }
  }
}
function addLining(xyz){
  // Miyabi's boots, hands, stockings and legs share a texture. Keep that
  // texture intact. Use vertex colour under the skirt for a dark sports
  // lining, so a crouching or seated character stays covered.
  const tint=new Float32Array(xyz.length).fill(1);
  const scale=profiles.miyabi.scale;
  for(let j=0;j<xyz.length;j+=3){
    const y=xyz[j+1]/scale;
    if(y>=8.87&&y<=11.37&&Math.abs(xyz[j])<2.25*scale)
      tint.set([.014,.021,.047],j);
  }
  return g.accessors.push({bufferView:put(tint),componentType:5126,type:'VEC3',count:tint.length/3})-1;
}
function data(i){
  const a=source.accessors[i],b=read(a.bufferView),ctor=component[a.componentType];
  return new ctor(b.buffer,b.byteOffset,b.byteLength/ctor.BYTES_PER_ELEMENT);
}
const g=structuredClone(source);
g.accessors=[];g.bufferViews=[];g.buffers=[{byteLength:0}];
const chunks=[];
function put(a){
  const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength);
  const n=g.bufferViews.push({buffer:0,byteLength:b.length,byteOffset:g.buffers[0].byteLength});
  const pad=Buffer.alloc((4-b.length%4)%4);
  chunks.push(b,pad);g.buffers[0].byteLength+=b.length+pad.length;
  return n-1;
}
function accessor(i,selected=null,indices=null){
  const old=source.accessors[i],src=data(i),width=src.length/old.count;
  let a=src;
  if(indices)a=selected.length>65535?indices:Uint16Array.from(indices);
  else if(selected){
    a=new src.constructor(selected.length*width);
    for(let j=0;j<selected.length;j++)for(let k=0;k<width;k++)a[j*width+k]=src[selected[j]*width+k];
  }
  const next={...old,bufferView:put(a),count:a.length/width};
  if(indices)next.componentType=a instanceof Uint32Array?5125:5123;
  if(old.min){
    next.min=Array(width).fill(Infinity);next.max=Array(width).fill(-Infinity);
    for(let j=0;j<a.length;j++){
      const k=j%width;
      next.min[k]=Math.min(next.min[k],a[j]);next.max[k]=Math.max(next.max[k],a[j]);
    }
  }
  return g.accessors.push(next)-1;
}
for(const skin of g.skins)skin.inverseBindMatrices=accessor(skin.inverseBindMatrices);
for(const img of g.images)img.bufferView=put(read(img.bufferView));
let count=0,vertices=0;
for(const mesh of g.meshes){
  const target=profiles[id].reduce[mesh.name];
  const p=mesh.primitives[0],a=p.attributes;
  const xyz=data(a.POSITION),n=data(a.NORMAL),uv=data(a.TEXCOORD_0);
  if((id==='kokoro'||id==='miyabi')&&(mesh.name==='Skin'||mesh.name==='Legs'))
    fitUniform(mesh.name,xyz);
  if((id==='kokoro'&&mesh.name==='Dress')||(id==='miyabi'&&mesh.name==='Jacket'))
    fitHem(xyz,data(a.JOINTS_0),data(a.WEIGHTS_0));
  let selected=null,indices=null;
  if(target){
    // Imported hard normals often create several copies of the same UV
    // vertex. Stitch only copies with the same position and texture sample.
    let src=Uint32Array.from(data(p.indices));
    const weld=new Map(),remap=new Uint32Array(xyz.length/3),attrs=new Float32Array(remap.length*5);
    for(let i=0;i<remap.length;i++){
      const key=xyz[3*i]+','+xyz[3*i+1]+','+xyz[3*i+2]+','+uv[2*i]+','+uv[2*i+1];
      if(!weld.has(key))weld.set(key,i);
      remap[i]=weld.get(key);
      for(let j=0;j<3;j++)attrs[5*i+j]=n[3*i+j];
      attrs[5*i+3]=uv[2*i];attrs[5*i+4]=uv[2*i+1];
    }
    for(let i=0;i<src.length;i++)src[i]=remap[src[i]];
    [indices]=simplify.simplifyWithAttributes(src,xyz,3,attrs,5,[.003,.003,.003,.95,.95],null,target*3,.015,['Permissive','Prune']);
    selected=[...new Set(indices)];
    const map=new Uint32Array(xyz.length/3);
    selected.forEach((v,i)=>map[v]=i);
    for(let k=0;k<indices.length;k++)indices[k]=map[indices[k]];
  }
  for(const key in a)a[key]=accessor(a[key],selected);
  if(id==='miyabi'&&mesh.name==='Skin')a.COLOR_0=addLining(xyz);
  p.indices=accessor(p.indices,selected,indices);
  for(const morph of p.targets||[])morph.POSITION=accessor(morph.POSITION);
  count+=g.accessors[p.indices].count/3;vertices+=g.accessors[a.POSITION].count;
  console.log(mesh.name,g.accessors[a.POSITION].count,g.accessors[p.indices].count/3);
}
const int=(...x)=>Buffer.from(Uint32Array.from(x).buffer);
const j=Buffer.from(JSON.stringify(g)),pad=Buffer.alloc((4-j.length%4)%4,32);
const n=j.length+pad.length,b=g.buffers[0].byteLength;
const glb=Buffer.concat([int(0x46546c67,2,28+n+b,n,0x4e4f534a),j,pad,int(b,0x004e4942),...chunks]);
const packed=gzipSync(glb,{level:8});
writeFileSync(new URL('../generated/'+id+'.glb',import.meta.url),glb);
writeFileSync(new URL('../local/'+id+'.glb.gz',import.meta.url),packed);
console.log(id,vertices,'vertices',count,'triangles',glb.length,packed.length);
