import * as T from './node_modules/three/build/three.module.js';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadModels, instantiate, portable, geometry} from './src/models.js';
import {glovePair} from './src/riggedHands.js';
import {createBody} from './src/body.js';
import {createKit} from './src/kit.js';
import {createRange} from './src/range.js';
import {vehicle} from './src/world.js';
import {createSim} from './src/sim.js';
import {buildProp} from './src/oasis.js';
import {battlefield} from './src/battlefield.js';
import {buildAxis} from './src/axis.js';
import {interior} from './src/interior.js';
import {buildInfantry} from './src/infantry.js';
import {buildArms} from './src/arms.js';
import {makeItem,buildRack} from './src/rack.js';
import {buildHull} from './src/hull.js';
import {buildFront} from './src/front.js';
import {buildEquipment} from './src/equipment.js';
import {buildFuelStation} from './src/fuelmesh.js';
import {cabinParts,refitCabin} from './src/refit.js';
import {weaponModel} from './src/weaponModel.js';
const ctx=new Proxy({measureText:s=>({width:s.length*12})},{get:(o,k)=>o[k]??(()=>ctx)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.Path2D=class{moveTo(){}lineTo(){}closePath(){}};
globalThis.__ASSETS__=Object.fromEntries(['crew','hands','items','oasis','cabin','opposition','sherman','guns'].map(k=>[k,read('../../art/runtime/rainbird07/'+k+'.glb.gz').toString('base64')]));
await loadModels();
for(const name of Object.keys(__ASSETS__))assert(instantiate(name),name);
console.log('assets loaded',Object.keys(__ASSETS__));
const {root,clips}=instantiate('crew');const skin=[];root.traverse(m=>{if(m.isSkinnedMesh)skin.push(m)});
const mixer=new T.AnimationMixer(root);
for(const clip of clips){const a=mixer.clipAction(clip);a.play();a.time=1.39;mixer.update(0);root.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(root,true);console.log('clip',clip.name,clip.tracks.find(t=>t.name==='ThighL.quaternion').times.length,bounds.min.y,bounds.max.y);assert(Number.isFinite(bounds.min.y));if(clip.name==='sad')assert(bounds.max.y<1.79);a.stop()}
assert(glovePair());
for(const id of ['AP','HE','wrench','canA','canB','knife']){
 const ob=portable(id);const b=new T.Box3().setFromObject(ob,true);
 console.log(id,b.min.toArray().map(x=>x.toFixed(3)),b.max.toArray().map(x=>x.toFixed(3)));
 if(id!=='knife')assert(Math.abs(b.min.y)<.001);
}
for(const id of ['pistol','pistol2','smg','rifle'])assert(weaponModel(id));
const {s}=createSim();
const scene=new T.Scene(),body=createBody(scene,false),p={x:0,y:1.59,z:0,yaw:0,pitch:0,moveSpeed:0};
const ext={...s,x:0,z:0,yaw:0,external:true,time:1,range:{drill:true},kit:createKit(),hp:100,outdoor:p};
const check=(scene)=>{
 scene.updateMatrixWorld(true);
 scene.traverseVisible(o=>assert(o.matrixWorld.elements.every(Number.isFinite),o.name));
};
for(let i=0;i<150;i++){
 const active=Math.floor(i/15);
 ext.holding=['AP','HE','wrench','canA','canB'][active];
 ext.kit.slots=['pistol','pistol2','smg','rifle'];ext.kit.active=(active-5)%4;
 ext.melee=active===9?{elapsed:i%15*.02}:null;
 p.y=i%15<4?.92:1.59;p.x+=.01;p.moveSpeed=2;
 body(ext,1/60,true,p);check(scene);
 assert(scene.getObjectByName('crew.rainbird')?.visible);
}
console.log('body, locomotion, 10 inventory states');
const world=new T.Scene(),veh=vehicle(world);veh.roll(0,s);check(world);
assert(veh.hull.children.some(o=>o.isInstancedMesh&&o.count===168&&o.geometry===geometry('sherman','Link')));
for(const name of ['truck','tower','flak','wire','palm']){const obj=buildProp(name);let count=0;obj.traverse(m=>{if(m.isMesh&&m.material.vertexColors)count++});console.log('prop',name,count);}
const crewRoot=new T.Group(),front=new T.Group(),tower=new T.Group();crewRoot.add(tower,front);
const add=(k,o)=>o.userData.interact=k;
buildHull(crewRoot,add,tower);buildFront(front,add);buildRack(tower,add);buildEquipment(tower,add);buildFuelStation(tower,add);
const before=new Map(cabinParts(crewRoot));refitCabin(crewRoot);
const missing=[];instantiate('cabin').root.traverse(m=>{if(m.isMesh&&m.geometry!==before.get(m.name)?.geometry)missing.push(m.name)});
console.log('cabin',before.size,'superseded by portable items',missing);
assert(missing.every(n=>/^Station_(slot[0-3]_[12]|wrench_0|can[AB]_[01])$/.test(n)));
for(const n of ['canA','canB','AP','HE','wrench'])assert(crewRoot.getObjectByName('item.'+n),n);
for(const model of ['tank','plane','rifle','sniper','gunner'])check(buildAxis(['tank','plane'].includes(model)?model:'soldier',model));
console.log('opposition OK');
const field=battlefield(world),ally=buildInfantry(world);
for(const type of [true,false]){
 const range=createRange(!type,type); const arena={...s,range,time:1};
 field(arena);check(world);
 if(type){assert(world.getObjectByName('paper'));console.log('paper');}
 else{assert(world.getObjectByName('gate'));const arm=world.getObjectByName('Pivot');const pt=new T.Vector3(-5.8,0,0);
 console.log('gate closed',arm.localToWorld(pt.clone()));range.gate.lift=1;field(arena);check(world);
 console.log('gate open',arm.localToWorld(pt.clone()));assert(arm.localToWorld(pt.clone()).y>5);
 }
}
ally({...s,field:{escort:[{x:2,z:2,yaw:0,hp:100,moving:true,stride:1}],effects:[]},intel:{known:[]}});check(world);assert(world.getObjectByName('crew.rainbird'));
console.log('PASS');
