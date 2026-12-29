// Local PMX conversion. Only the default outfit and expression geometry enter the game.
// node art/src/portCeobe.mjs path/to/model.pmx ceobe|tide|kokoro|miyabi
// Preserve art/local/Readme-*.txt with the local project and GLB credits.
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {profiles,mapExtraRig} from './portProfiles.mjs';
import {Parser} from '../../demo/solo/node_modules/three/examples/jsm/libs/mmdparser.module.js';
const base=fileURLToPath(new URL('../',import.meta.url));
const source=process.argv[2];
const id=process.argv[3]||'ceobe',profile=profiles[id];
if(!source||!Object.hasOwn(profiles,id))throw Error('Expected an extracted PMX and one of ceobe, tide, kokoro, miyabi');
const dir=path.dirname(path.resolve(source));
const raw=read(source);
const data=new Parser().parsePmx(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),true);
const {bones:rawBones,vertices,faces,materials,morphs}=data;
// All player models use one set of hand curves. Keep PMX names and their
// source indices, and give corresponding joints the same runtime slots.
const map=new Map();
function assign(start,slots){slots.forEach((slot,i)=>map.set(start+i,slot));}
if(rawBones.length!==profile.bones)throw Error('Unexpected rig for '+id);
if(id==='miyabi'||id==='kokoro')mapExtraRig(id,rawBones,assign);
else{
  assign(0,[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,23,16,17,18,19,20]);
  assign(22,[24,34,39,40,44,54,59,60]);
  assign(755,[67,68,69,70,63,64,65,66]);
  for(let s=0;s<2;s++){
    const off=s*48, src=30+26*s;
    assign(src,[71,72,73,74,75,76,81,82,83,90,92].map(x=>x+off));
    assign(765+s,[91+off]);
    for(let finger=0;finger<5;finger++){
      const m=95+off+finger*4;
      assign(src+11+finger*3,[m,m+1,m+2]);
      assign(767+5*s+finger,[m+3]);
    }
  }
}
const taken=new Set(map.values());
for(let i=0;i<rawBones.length;i++)if(!map.has(i)&&!taken.has(i)){map.set(i,i);taken.add(i);}
let hole=0;
for(let i=0;i<rawBones.length;i++)if(!map.has(i)){
  while(taken.has(hole))hole++;
  map.set(i,hole);taken.add(hole);
}
const bones=[];
for(const [original,i] of map){
  const b=rawBones[original];
  bones[i]={...b,original,parentIndex:map.get(b.parentIndex)??-1};
}
if(new Set(map.values()).size!==rawBones.length||bones.length!==rawBones.length)throw Error('Ambiguous skeleton mapping');

if(bones[17].name!=='頭'||bones[90].name!=='左手首'||bones[151].name!=='右中指１')throw Error('Unexpected rig or outfit');
const credits=read(path.join(dir,'readme.txt'),'utf8');
const out=path.join(base,'generated'),local=path.join(base,'local');
mkdirSync(out,{recursive:true});mkdirSync(local,{recursive:true});
write(path.join(local,id==='ceobe'?'Readme-Ceobe.txt':'Readme-'+id+'.txt'),credits);
const size=profile.scale;
const g={
 asset:{version:'2.0',generator:'Lets Tank • local PMX adapter',
   copyright:profile.credit,extras:{credits}},
 scenes:[{nodes:[0]}],scene:0,nodes:[{name:profile.title,children:[],extras:{character:id}}],skins:[],meshes:[],materials:[],
 bufferViews:[],buffers:[{byteLength:0}],accessors:[]
};
const pool=[];
function view(a){
 const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength);
 const item={buffer:0,byteOffset:g.buffers[0].byteLength,byteLength:b.length};
 pool.push(b);const n=(4-b.length%4)%4;
 if(n)pool.push(Buffer.alloc(n));g.buffers[0].byteLength+=b.length+n;
 return g.bufferViews.push(item)-1;
}
function accessor(a,n=1,bounds=false){
 const x={bufferView:view(a),componentType:a instanceof Float32Array?5126:a instanceof Uint32Array?5125:5123,count:a.length/n,type:n===1?'SCALAR':n===16?'MAT4':'VEC'+n};
 if(bounds){
   const min=x.min=Array(n).fill(Infinity),max=x.max=Array(n).fill(-Infinity);
   for(let i=0;i<a.length;i++){const c=i%n;min[c]=Math.min(min[c],a[i]);max[c]=Math.max(max[c],a[i]);}
 }
 return g.accessors.push(x)-1;
}
const inverse=[];
for(const [i,b] of bones.entries()){
 const parent=b.parentIndex>=0?bones[b.parentIndex].position:[0,0,0];
 g.nodes.push({name:'B'+i,translation:b.position.map((x,k)=>(x-parent[k])*size),extras:{label:b.name,pmx:b.original}});
 const [x,y,z]=b.position.map(x=>-x*size);
 inverse.push(1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1);
}
for(const [i,b] of bones.entries())(g.nodes[b.parentIndex+1].children??=[]).push(i+1);
g.skins.push({name:'PlayerRig',inverseBindMatrices:accessor(Float32Array.from(inverse),16),skeleton:0,joints:bones.map((_,i)=>i+1)});
const batches=new Map();
const {textures:names,isolated}=profile;

let skip=0;
for(const [i,m] of materials.entries()){
 const end=skip+m.faceCount;
 if(m.diffuse[3]>.3&&m.textureIndex>=0&&!profile.skip?.includes(i)){
  const name=isolated[i]||names[m.textureIndex];
  if(!name)throw Error('Missing batch for '+m.name);
  const batch=batches.get(name)??{tex:m.textureIndex,tri:[]};
  batches.set(name,batch);
  for(let f=skip;f<end;f++)batch.tri.push(...faces[f].indices);
 }
 skip=end;
}
for(const [name,{tex,tri}] of batches){
 const ids=[...new Set(tri)],ix=new Map(ids.map((v,i)=>[v,i]));
 const P=[],N=[],UV=[],J=[],W=[];
 for(const id of ids){
  const v=vertices[id],norm=Math.hypot(...v.normal);
  P.push(...v.position.map(x=>x*size));N.push(...(norm?v.normal.map(x=>x/norm):[0,1,0]));UV.push(...v.uv);
  const joints=[0,0,0,0],weights=[0,0,0,0];
  v.skinIndices.forEach((k,i)=>{if(k>=0&&k<bones.length&&v.skinWeights[i]>0){joints[i]=map.get(k);weights[i]=v.skinWeights[i]}});
  const sum=weights.reduce((a,b)=>a+b,0);J.push(...joints);W.push(...(sum?weights.map(x=>x/sum):[1,0,0,0]));
 }

 const material=g.materials.push({name,doubleSided:true,pbrMetallicRoughness:{
   roughnessFactor:name==='Lens'?.46:.86,metallicFactor:name==='Lens'?.16:0,baseColorFactor:[1,1,1,1]
 }})-1;
 if(name==='Lens'||name==='Glint'){
   g.materials[material].alphaMode='BLEND';g.materials[material].pbrMetallicRoughness.baseColorFactor[3]=name==='Lens'?.47:.35;
 }
 if(profile.cutout?.includes(tex)&&name!=='Veil')Object.assign(g.materials[material],{alphaMode:'MASK',alphaCutoff:.25});
 // Match the ribbon on Tide's straw hat. At camera distance her champagne
 // suit would otherwise have almost exactly the same value as the skin.
 if(name.startsWith('Swim'))g.materials[material].pbrMetallicRoughness.baseColorFactor=[.023,.31,.67,1];
 if(name==='Veil'||name==='Wrap')g.materials[material].pbrMetallicRoughness.baseColorFactor=[.32,.67,.94,1];
 const primitive={attributes:{POSITION:accessor(Float32Array.from(P),3,true),NORMAL:accessor(Float32Array.from(N),3),
   TEXCOORD_0:accessor(Float32Array.from(UV),2),JOINTS_0:accessor(Uint16Array.from(J),4),WEIGHTS_0:accessor(Float32Array.from(W),4)},
   indices:accessor((ids.length>65535?Uint32Array:Uint16Array).from(tri,x=>ix.get(x))),material};
 const mesh={name,primitives:[primitive]};
 if(['Face','Nose','Eyes','Glint','Highlights'].includes(name)){
   const names=[],targets=[];
   for(let i=0;i<40;i++){
    if(profile.face[i]===undefined)continue;
    const a=new Float32Array(P.length);
    for(const slot of [profile.face[i]].flat())for(const el of morphs[slot].elements){
      const k=ix.get(el.index);
      if(k!==undefined)el.position.forEach((c,j)=>a[3*k+j]+=c*size);
    }
    if(!a.some(x=>x))continue;
    targets.push({POSITION:accessor(a,3,true)});names.push('M'+i);
   }
   mesh.weights=names.map(()=>0);mesh.extras={targetNames:names};primitive.targets=targets;
 }
 const node=g.nodes.push({name,mesh:g.meshes.push(mesh)-1,skin:0})-1;
 g.nodes[0].children.push(node);
 console.log(name,ids.length,tri.length/3,mesh.weights?.length??0);
}
function emit(file){
 const j=Buffer.from(JSON.stringify(g)),pad=Buffer.alloc((4-j.length%4)%4,32),header=Buffer.from('glTF'+String.fromCharCode(2,0,0,0));
 const len=j.length+pad.length,bytes=g.buffers[0].byteLength;
 const b=Buffer.concat([header,Buffer.from(Uint32Array.of(28+len+bytes,len,0x4e4f534a).buffer),j,pad,
   Buffer.from(Uint32Array.of(bytes,0x004e4942).buffer),...pool]);
 write(file,b);return b;
}
g.images=[];g.textures=[];g.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
const images=new Map();
for(const [name,{tex}] of batches){
 if(!images.has(tex)){
   const input=path.join(dir,'tex',path.basename(data.textures[tex].replaceAll('\\','/')));
   const maxSize=profile.sizes[tex],alpha=profile.cutout?.includes(tex);
   const img=execFileSync('magick',[input,'-resize',maxSize+'x'+maxSize+'>','-strip',...(alpha?['-depth','8',name==='Hat'?'PNG8:-':'PNG32:-']:['-sampling-factor','4:4:4','-quality',id==='ceobe'?'92':'90','jpg:-'])],{maxBuffer:8e6,env:{...process.env,MAGICK_THREAD_LIMIT:'2'}});
   const index=g.images.push({name:names[tex],bufferView:view(img),mimeType:alpha?'image/png':'image/jpeg'})-1;
   g.textures.push({source:index,sampler:0});
   images.set(tex,index);
 }
 g.materials.find(m=>m.name===name).pbrMetallicRoughness.baseColorTexture={index:images.get(tex)};
}
// Preserve the high-resolution hand source for playerHands.mjs. A custom
// high model path is useful for building the two exports independently.
const full=process.env.CEOBE_FULL||path.join(out,id+'High.glb');
emit(full);
if(!process.env.CEOBE_FULL)
  execFileSync(process.execPath,[path.join(base,'src','reduceCeobe.mjs'),full],{stdio:'inherit'});
