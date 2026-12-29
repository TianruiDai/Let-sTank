// Local PMX conversion. Only the default outfit and expression geometry enter the game.
// For attribution retain art/local/Readme-PMX.txt and the GLB credits.
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {Parser} from '../../demo/solo/node_modules/three/examples/jsm/libs/mmdparser.module.js';
const base=fileURLToPath(new URL('../',import.meta.url));
const source=process.argv[2];
if(!source)throw Error('Pass the path to the extracted FullyModular PMX');
const dir=path.dirname(path.resolve(source));
const raw=read(source);
const data=new Parser().parsePmx(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),true);
const {bones,vertices,faces,materials,morphs}=data;
if(bones.length!==726||bones[17].name!=='頭'||materials[34].name!=='连衣裙')throw Error('Unexpected rig or outfit');
const credits=read(path.join(dir,'readme.txt'),'utf8');
const out=path.join(base,'generated'),local=path.join(base,'local');
mkdirSync(out,{recursive:true});mkdirSync(local,{recursive:true});
write(path.join(local,'Readme-PMX.txt'),credits);
const size=.087;
const g={
 asset:{version:'2.0',generator:'Lets Tank • local PMX adapter',
   copyright:'鹰角网络 · 祀 / cy174 | DannTheMann #728277 | 新杨XIYAG、死夢めぐり | PMX 绿豆qwq',extras:{credits}},
 scenes:[{nodes:[0]}],scene:0,nodes:[{name:'Player',children:[]}],skins:[],meshes:[],materials:[],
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
 const x={bufferView:view(a),componentType:a instanceof Float32Array?5126:5123,count:a.length/n,type:n===1?'SCALAR':n===16?'MAT4':'VEC'+n};
 if(bounds){
   const min=x.min=Array(n).fill(Infinity),max=x.max=Array(n).fill(-Infinity);
   for(let i=0;i<a.length;i++){const c=i%n;min[c]=Math.min(min[c],a[i]);max[c]=Math.max(max[c],a[i]);}
 }
 return g.accessors.push(x)-1;
}
const inverse=[];
for(const [i,b] of bones.entries()){
 const parent=b.parentIndex>=0?bones[b.parentIndex].position:[0,0,0];
 g.nodes.push({name:'B'+i,translation:b.position.map((x,k)=>(x-parent[k])*size),extras:{label:b.name}});
 const [x,y,z]=b.position.map(x=>-x*size);
 inverse.push(1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1);
}
for(const [i,b] of bones.entries())(g.nodes[b.parentIndex+1].children??=[]).push(i+1);
g.skins.push({name:'PlayerRig',inverseBindMatrices:accessor(Float32Array.from(inverse),16),skeleton:0,joints:bones.map((_,i)=>i+1)});
const batches=new Map();
let skip=0;
for(const [i,m] of materials.entries()){
 const end=skip+m.faceCount;
 if(m.diffuse[3]>.8){
  const batch=batches.get(m.textureIndex)??[];
  batches.set(m.textureIndex,batch);
  for(let f=skip;f<end;f++)batch.push(...faces[f].indices);
 }
 skip=end;
}
const groups={2:'Face',4:'Eyes',10:'Trim',11:'Hair',12:'Skin',13:'Uniform'};
for(const [tex,tri] of batches){
 const ids=[...new Set(tri)],ix=new Map(ids.map((v,i)=>[v,i]));
 const P=[],N=[],UV=[],J=[],W=[];
 for(const id of ids){
  const v=vertices[id],norm=Math.hypot(...v.normal);
  P.push(...v.position.map(x=>x*size));N.push(...(norm?v.normal.map(x=>x/norm):[0,1,0]));UV.push(...v.uv);
  const joints=[0,0,0,0],weights=[0,0,0,0];
  v.skinIndices.forEach((k,i)=>{if(k>=0&&k<bones.length&&v.skinWeights[i]>0){joints[i]=k;weights[i]=v.skinWeights[i]}});
  const sum=weights.reduce((a,b)=>a+b,0);J.push(...joints);W.push(...(sum?weights.map(x=>x/sum):[1,0,0,0]));
 }
 const name=groups[tex];
 const material=g.materials.push({name,doubleSided:true,pbrMetallicRoughness:{
   roughnessFactor:tex===10?.46:.86,metallicFactor:tex===10?.16:0,baseColorFactor:[1,1,1,1]
 }})-1;
 const primitive={attributes:{POSITION:accessor(Float32Array.from(P),3,true),NORMAL:accessor(Float32Array.from(N),3),
   TEXCOORD_0:accessor(Float32Array.from(UV),2),JOINTS_0:accessor(Uint16Array.from(J),4),WEIGHTS_0:accessor(Float32Array.from(W),4)},
   indices:accessor(Uint16Array.from(tri,x=>ix.get(x))),material};
 const mesh={name,primitives:[primitive]};
 if(tex===2||tex===4){
   const names=[],targets=[];
   for(let i=0;i<35;i++){
    const a=new Float32Array(P.length);
    for(const el of morphs[i].elements){
      const k=ix.get(el.index);
      if(k!==undefined)el.position.forEach((c,j)=>a[3*k+j]=c*size);
    }
    if(tex===4&&!a.some(x=>x))continue;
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
if(process.env.RIG_TEST_FILE)emit(process.env.RIG_TEST_FILE);
g.images=[];g.textures=[];g.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
for(const [i,tex] of [...batches.keys()].entries()){
 const input=path.join(dir,'tex',path.basename(data.textures[tex].replaceAll('\\','/')));
 const img=tex===2||tex===4?read(input):execFileSync('magick',[input,'-resize','2048x2048>','-strip','-sampling-factor','4:4:4','-quality','93','jpg:-'],{maxBuffer:8e6});
 g.images.push({name:groups[tex],bufferView:view(img),mimeType:img[0]===0x89?'image/png':'image/jpeg'});
 g.textures.push({source:i,sampler:0});
 g.materials[i].pbrMetallicRoughness.baseColorTexture={index:i};
}
const b=emit(path.join(out,'player.glb'));
const packed=gzipSync(b,{level:8});write(path.join(local,'player.glb.gz'),packed);
console.log('Player',b.length,packed.length);
