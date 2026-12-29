// Sample the mechanical datums of the playable vehicle. Only original project
// geometry is read. Blender owns the final surfaces, finish, hardware and pivots.
import * as T from '../../demo/solo/node_modules/three/build/three.module.js';
import {writeFileSync,mkdirSync} from 'node:fs';
import {vehicle} from '../../demo/solo/src/world.js';
import {buildAxis} from '../../demo/solo/src/axis.js';
import {buildProp} from '../../demo/solo/src/oasis.js';
import {buildEquipment} from '../../demo/solo/src/equipment.js';
import {buildFront} from '../../demo/solo/src/front.js';
import {buildRack} from '../../demo/solo/src/rack.js';
import {buildFuelStation} from '../../demo/solo/src/fuelmesh.js';
import {buildHull} from '../../demo/solo/src/hull.js';
const ctx=new Proxy({measureText:s=>({width:s.length*12})},{get:(o,k)=>o[k]??(()=>ctx)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.Path2D=class{moveTo(){}lineTo(){}closePath(){}};
const scene=new T.Scene(),r=vehicle(scene);
const root=new T.Group(),tower=new T.Group(),front=new T.Group();
const tag=(k,o)=>{o.userData.interact=k};
root.add(tower,front);front.scale.setScalar(.71);front.position.z=-.33;
buildHull(root,tag,tower);buildFront(front,tag);buildRack(tower,tag);
buildEquipment(tower,tag);buildFuelStation(tower,tag);
function inspect(o,d=0){
  if(o.isMesh&&(!o.geometry.attributes.color||o.material.transparent||o.material.map))return;
  const tag=o.userData.interact||o.name;
  if(tag||o.isMesh)console.log(' '.repeat(d)+tag, o.isMesh?o.geometry.attributes.position.count:'', ...(o.position.length()?[o.position.toArray().map(x=>x.toFixed(2)).join(' ')]:[]));
  for(const c of o.children)inspect(c,d+1);
}
if(process.argv.includes('--list')){
 inspect(root);inspect(r.hull);inspect(buildAxis('soldier','rifle'));
 process.exit(0);
}
import {vehicleParts,cabinParts,actorKey} from '../../demo/solo/src/refit.js';
const destination=new URL('../generated/',import.meta.url);
mkdirSync(destination,{recursive:true});
function packed(a){
 return Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
}
const table={};
function record(bundle,id,meshes,matrix=new T.Matrix4(),parent=''){
 const chunks=[];
 for(const m of meshes){
  const geom=m.geometry.index?m.geometry.toNonIndexed():m.geometry;
  const p=geom.attributes.position,n=p.count;
  const cc=geom.attributes.color,colors=new Uint8Array(n*3);
  const c=new T.Color();
  for(let i=0;i<n;i++){
    if(cc)c.fromBufferAttribute(cc,i);
    else c.copy(m.material.color);
    c.convertLinearToSRGB();
    const j=i*3;
    colors[j]=Math.min(255,Math.round(c.r*255));colors[j+1]=Math.min(255,Math.round(c.g*255));colors[j+2]=Math.min(255,Math.round(c.b*255));
  }
  chunks.push([packed(p.array),packed(colors)]);
 }
 (table[bundle]??={})[id]={chunks,matrix:matrix.toArray(),parent};
}
r.hull.updateMatrixWorld(true);
for(const [key,owner,sources] of vehicleParts(r)){
 let parent=key==='Turret'?'Hull':key==='Mantlet'?'Turret':['Cannon','LongGun'].includes(key)?'Mantlet':key==='Hull'?'':'Hull';
 const local=new T.Matrix4();
 if(parent){
  const orig=parent==='Hull'?r.hull:parent==='Turret'?r.tower:r.gun;
  local.copy(orig.matrixWorld).invert().multiply(owner.matrixWorld);
 }
 record('sherman',key,sources,local,parent);
}
for(const [kind,role] of [['tank','tank'],['plane','plane'],['soldier','rifle'],['soldier','sniper'],['soldier','gunner']]){
 const actor=buildAxis(kind,role);
 actor.updateMatrixWorld(true);
 actor.traverse(m=>{
  if(m.isMesh&&m.name.startsWith('axis.')&&m.name!=='axis.shadow'){
   record('opposition',actorKey(kind,role,m.name.slice(5)),[m],m.matrix,m.parent===actor?'':actorKey(kind,role,m.parent.name.slice(5)));
  }
 });
}
for(const id of ['crate','drum','house','tower','tent','wall','sandbags','cache']){
 record('oasis',id,[buildProp(id).children[0]]);
}
root.updateMatrixWorld(true);
for(const [id,m] of cabinParts(root))record('cabin',id,[m],m.matrixWorld);
for(const [id,nodes] of Object.entries(table)){
 const raw=JSON.stringify(nodes);
 writeFileSync(new URL(id+'.forms',destination),raw);
 console.log(id,Math.round(raw.length/1024)+' KiB',Object.keys(nodes).join(' '));
}
