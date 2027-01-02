// Run from the assembled preview folder. Preserve the Unity station names,
// intrinsic transforms and marker hierarchy, replacing only rigid mesh buffers.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {loadModels,geometry} from './src/models.js';

const packs=['items','cabin'],runtime='../../art/runtime/';
const original=id=>read(runtime+'rainbird07/'+id+'.glb.gz');
globalThis.__ASSETS__=Object.fromEntries(packs.map(id=>[id,original(id).toString('base64')]));
await loadModels();

function inCup(type){
  const parts=['cell','cap'].map((key,i)=>
    geometry('items',type+'_'+key).clone().translate(0,.230+.194+(i?.185:0),0));
  return mergeGeometries(parts);
}
const align=(bytes,fill=0)=>Buffer.concat([bytes,Buffer.alloc((4-bytes.length%4)%4,fill)]);
function output(id){
  const raw=gunzipSync(original(id));
  const doc=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString());
  if(doc.skins||doc.animations||doc.images)throw Error('Only rigid painted packs are supported');
  const chunks=[],views=doc.bufferViews=[],access=doc.accessors=[];
  let offset=0;
  function append(values,size,min,max){
    const bytes=align(Buffer.from(values.buffer,values.byteOffset,values.byteLength));
    const floats=values instanceof Float32Array;
    const index=views.push({buffer:0,byteOffset:offset,byteLength:values.byteLength,target:floats?34962:34963})-1;
    chunks.push(bytes);offset+=bytes.length;
    return access.push({bufferView:index,componentType:floats?5126:5123,
      type:size===3?'VEC3':'SCALAR',count:values.length/size,min,max})-1;
  }
  for(const mesh of doc.meshes){
    if(mesh.primitives.length!==1)throw Error('Unexpected mesh '+mesh.name);
    const slot=mesh.name.match(/^Station_slot[0-3]_([12])$/);
    const g=slot?inCup(slot[1]==='1'?'AP':'HE'):geometry(id,mesh.name);
    if(!g)throw Error('Missing desktop mesh '+mesh.name);
    const geo=g.index?g:mergeVertices(g,.000001);
    geo.computeBoundingBox();
    const {min,max}=geo.boundingBox;
    const {position,normal,color}=geo.attributes;
    const values=a=>Float32Array.from({length:a.count*3},(_,i)=>a.getComponent(Math.floor(i/3),i%3));
    const p=mesh.primitives[0];
    p.attributes={POSITION:append(values(position),3,min.toArray(),max.toArray()),
      NORMAL:append(values(normal),3),COLOR_0:append(values(color),3)};
    if(position.count>65535)throw Error('Unity stock import requires 16-bit indices: '+mesh.name);
    p.indices=append(new Uint16Array(geo.index.array),1);
  }
  doc.buffers=[{byteLength:offset}];
  doc.asset.generator='LetsTank station export';
  const json=align(Buffer.from(JSON.stringify(doc)),32);
  const header=Buffer.alloc(20),block=Buffer.alloc(8);
  header.write('glTF');header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+json.length+offset,8);header.writeUInt32LE(json.length,12);header.write('JSON',16);
  block.writeUInt32LE(offset,0);block.writeUInt32LE(0x004e4942,4);
  const compressed=gzipSync(Buffer.concat([header,json,block,...chunks]),{level:9});
  console.log(id,doc.meshes.length,compressed.length);
  write(runtime+'frontline/'+id+'.glb.gz',compressed);
}
packs.forEach(output);
