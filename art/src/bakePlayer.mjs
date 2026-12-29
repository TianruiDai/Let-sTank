// Bake an editable copy of the runtime facial & body performance, for the
// Blender scene and the offline model gallery. Run after port.mjs.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {GLTFLoader} from '../../demo/solo/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {createPlayerPose} from '../../demo/solo/src/playerPose.js';
const key=process.argv[2]||'player';
const source=new URL('../generated/'+key+'.glb',import.meta.url),buf=readFileSync(source);
const end=20+buf.readUInt32LE(12),g=JSON.parse(buf.subarray(20,end));
if(g.animations)throw Error('Animations already applied. Regenerate the base GLB with port.mjs.');
const data=[buf.subarray(end+8)];
// Geometry and rig only during sampling. Textures are retained in the output.
const unlit=structuredClone(g);
for(const m of unlit.materials){delete m.pbrMetallicRoughness.baseColorTexture;delete m.emissiveTexture;}
delete unlit.textures;delete unlit.images;
function pack(json){
  const j=Buffer.from(JSON.stringify(json));
  const pad=Buffer.alloc((4-j.length%4)%4,32);
  const n=j.length+pad.length,b=json.buffers[0].byteLength;
  const int=(...a)=>Buffer.from(Uint32Array.from(a).buffer);
  return Buffer.concat([int(0x46546c67,2,28+n+b,n,0x4e4f534a),j,pad,int(b,0x004e4942),...data]);
}
const packed=pack(unlit);
const {scene}=await new GLTFLoader().parseAsync(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength),'');
const pose=createPlayerPose(scene);
if(!pose)throw Error('Rig is incompatible with the pose driver');
function samples(items,type,bounds={}){
  const a=Float32Array.from(items);
  if(a.some(x=>!Number.isFinite(x)))throw Error('Non finite animation sample');
  const view=g.bufferViews.push({buffer:0,byteLength:a.byteLength,byteOffset:g.buffers[0].byteLength})-1;
  data.push(Buffer.from(a.buffer));g.buffers[0].byteLength+=a.byteLength;
  return g.accessors.push({bufferView:view,componentType:5126,type,count:a.length/({VEC3:3,VEC4:4,SCALAR:1}[type]),...bounds})-1;
}
const nodes=g.nodes.map((n,i)=>({node:i,obj:scene.getObjectByName(n.name),n})).filter(({obj})=>obj?.isBone||obj?.morphTargetInfluences);
const times=Array.from({length:61},(_,i)=>i/20);
const input=samples(times,'SCALAR',{min:[0],max:[3]});
g.animations=[];
for(const name of ['neutral','salute','happy','angry','shock','sad','wink']){
  const channels=[],samplers=[],tracks=[];
  g.animations.push({name,channels,samplers});
  for(const {node,obj,n} of nodes){
    if(obj.isBone){
      tracks.push({node,path:'rotation',type:'VEC4',fetch:()=>obj.quaternion.toArray(),rest:[0,0,0,1],keys:[]});
      if(n.name==='B2')tracks.push({node,path:'translation',type:'VEC3',fetch:()=>obj.position.toArray(),rest:n.translation,keys:[]});
    }else{
      tracks.push({node,path:'weights',type:'SCALAR',fetch:()=>obj.morphTargetInfluences,rest:g.meshes[n.mesh].weights,keys:[]});
    }
  }
  for(const t of times){
    pose({mood:name==='neutral'?'idle':name,elapsed:t,time:t});
    for(const track of tracks){
      const value=track.fetch();
      if(track.path==='rotation'&&track.keys.length){
        const q=track.keys.slice(-4);
        if(q.reduce((s,v,i)=>s+v*value[i],0)<0)value.forEach((v,i)=>value[i]=-v);
      }
      track.keys.push(...value);
    }
  }
  for(const {node,path,type,rest,keys} of tracks){
    if(!keys.some((v,i)=>Math.abs(v-rest[i%rest.length])>1e-6))continue;
    const sampler=samplers.push({input,output:samples(keys,type),interpolation:'LINEAR'})-1;
    channels.push({sampler,target:{node,path}});
  }
  console.log(name,channels.length,'channels');
}
const result=pack(g);
writeFileSync(source,result);
writeFileSync(new URL('../local/'+key+'.glb.gz',import.meta.url),gzipSync(result,{level:9}));
