import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {createCrewHost} from './src/crewHost.js';
import {sightLine} from './src/field.js';
import {leanStep,leanReach,eyeShift,receiveHit,cueState,concussion} from './src/combatFeel.js';
import {normalizeBird,birdName} from './src/profile.js';
import {celFinish} from './src/flockArt.js';
import {ShaderChunk} from 'three';

test('barrel ray follows the shifted eye even when the hull rotates and returns on release',()=>{
  const sim=createSim();sim.reset(true,true,true);
  const s=sim.s;s.range=null;s.yaw=Math.PI/2;
  Object.assign(s.outdoor,{x:6,z:1,yaw:0,pitch:0,y:1.59,airborne:false});
  const first=sightLine(s,'pistol').end(12);
  leanStep(s,.6,1);const last=sightLine(s,'pistol').end(12);
  assert.ok(Math.abs(last.z-first.z-leanReach)<.0001);
  assert.ok(Math.abs(first.x-last.x)<1e-7);
  leanStep(s,.1,-1);assert.ok(eyeShift(s).x<0);
  leanStep(s,.42,0);assert.equal(s.outdoor.lean,0);
  s.outdoor.slide=.7;leanStep(s,.3,1);assert.equal(s.outdoor.lean,0);
});
test('hit direction belongs to one player and rotates against head motion, then fades',()=>{
  const actor={external:true,outdoor:{yaw:0},yaw:0,time:3};
  receiveHit(actor,{x:-4,z:0},true);
  assert.equal(cueState(actor).turn,Math.PI/2);assert.equal(concussion(actor),1);
  actor.outdoor.yaw=Math.PI/2;assert.equal(cueState(actor).turn,0);
  actor.time+=1;assert.equal(cueState(actor),null);
  const h=createCrewHost('escape'),a=h.join('host','兰'),b=h.join('B','明');
  receiveHit(b.s,{x:0,z:-1});const frame=h.snapshot();
  assert.equal(frame(a.id).me.fireCue,null);
  assert.ok(Math.abs(frame(b.id).me.fireCue.angle)===Math.PI);
});
test('bird choice crosses a real crew snapshot and reconnect, including sanitization',()=>{
  const h=createCrewHost('escape'),x={color:8,hat:4,eyes:1,outfit:2};
  h.join('host','白羽','crew',x);h.join('q','青','crew',{color:888,eyes:'x',hat:-1,outfit:3});
  const state=()=>JSON.parse(JSON.stringify(h.snapshot()('q'))).roster;
  assert.deepEqual(state()[0].bird,x);assert.deepEqual(state()[1].bird,{...normalizeBird(),outfit:3});
  h.disconnect('q');h.join('q','x','crew');assert.equal(state()[1].bird.outfit,3);
  assert.equal(birdName('    鸭<>鹅\n'),'鸭鹅');
  assert.equal(birdName('abcdefghijklmnop').length,12);
});
test('paint shading is applied once without replacing fog, shadows, glass or reticles',()=>{
  const chunks={...ShaderChunk};
  celFinish(chunks);const fragment=chunks.opaque_fragment;celFinish(chunks);
  assert.equal(chunks.opaque_fragment,fragment);assert.match(fragment,/flockChroma/);
  assert.equal(chunks.fog_fragment,ShaderChunk.fog_fragment);
});
