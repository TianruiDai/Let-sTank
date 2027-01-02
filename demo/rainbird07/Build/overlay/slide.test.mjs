import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {traveler} from './src/walk.js';
import {hatchRoute,turnOutside} from './src/hatch.js';

function rig(prefs={},hz=60){
 const sim=createSim(),{s}=sim,sounds=[],sound=id=>sounds.push(id);
 const walk=traveler(sim,sound),hatch=hatchRoute(sim,walk,()=>{},sound);
 sim.seat(0);s.external=true;
 const p=Object.assign(s.outdoor,{x:6,z:0,y:1.59,yaw:0,pitch:0});
 walk.body.setModes(prefs);
 const step=n=>{for(let i=0;i<n;i++){sim.tick(1/hz);hatch.step(1/hz);}};
 function run(key='KeyW'){
  walk.press('ShiftLeft');walk.press(key);
  if(prefs.toggleSprint)walk.release('ShiftLeft');
  step(Math.round(.2*hz));
 }
 return {s,p,sim,walk,hatch,step,run,sounds,count:()=>sounds.filter(x=>x==='slide').length};
}

for(const toggleSprint of [false,true])for(const toggleCrouch of [false,true]){
 test('sprint into slide, then respect sprint/crouch toggles '+toggleSprint+'/'+toggleCrouch,()=>{
  const {p,walk,run,step,count,sounds}=rig({toggleSprint,toggleCrouch});
  run();assert.ok(walk.body.running&&p.moveSpeed>4.5);
  const z=p.z;
  walk.press('ControlLeft');walk.press('ControlLeft');walk.press('KeyC');
  step(6);
  assert.ok(p.slide>.9&&p.moveSpeed>4.75&&p.y<.85);
  assert.ok(walk.body.crouched&&!walk.body.running);
  walk.release('ControlLeft');walk.release('KeyC');walk.release('ShiftLeft');
  step(20);assert.ok(p.moveSpeed<3.2&&p.slide>.8);
  step(15);
  assert.ok(z-p.z>2.25&&z-p.z<2.5);
  assert.equal(p.slide,0);assert.equal(count(),1);assert.equal(sounds.at(-1),'slide');
  step(20);assert.equal(walk.body.crouched,toggleCrouch);
 });
}

test('slide carries the original line even while aiming, with bounded steering and no jump or chain',()=>{
 const {s,p,walk,step,run,count}=rig();
 run();walk.press('KeyC');walk.release('KeyC');
 const x=p.x,z=p.z;
 s.kit.slots[0]='rifle';s.kit.active=0;s.kit.aiming=true;
 turnOutside(p,Math.PI,.12);walk.press('KeyD');walk.press('Space');step(20);
 assert.ok(s.kit.aim>.9&&!walk.body.airborne);
 assert.ok(p.x>x&&p.x-x<.38&&p.z<z-1.3);
 walk.release('KeyD');s.kit.aiming=false;step(32);
 walk.press('ControlRight');step(3);assert.equal(count(),1);
 walk.release('ControlRight');step(60);walk.press('KeyC');step(4);
 assert.equal(count(),2);walk.cancel();assert.equal(p.slide,0);
});

test('sprint edges require actual forward ground speed outdoors',()=>{
 for(const key of ['KeyS','KeyD','Space','idle','inside','slow']){
  const {walk,s,run,count,step}=rig();
  if(key==='inside'){s.external=false;walk.reset();}
  if(key==='idle')walk.press('ShiftLeft');
  else run(key==='KeyS'||key==='KeyD'?key:'KeyW');
  if(key==='Space')walk.press('Space');
  if(key==='slow')s.outdoor.moveSpeed=2;
  walk.press('KeyC');step(2);
  assert.equal(count(),0,key);
 }
});

test('the hull stops slides, and straight travel is independent of frame rate',()=>{
 const {p,walk,run,step,count}=rig();
 p.x=0;p.z=5;run();
 walk.press('KeyC');step(10);
 assert.equal(count(),1);assert.equal(p.slide,0);assert.ok(p.z>3.5&&p.z<3.63);
 const distances=[30,60,120].map(hz=>{
  const {p,walk,run,step}=rig({},hz);run();
  const z=p.z;walk.press('KeyC');step(hz*.7);
  return z-p.z;
 });
 assert.ok(Math.max(...distances)-Math.min(...distances)<.04);
});
