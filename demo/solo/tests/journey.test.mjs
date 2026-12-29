import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {start,goal,guidance} from '../src/adventure/journey.js';
import {buildRoute} from '../src/adventure/route.js';

test('drive from depot to oasis and brake, then switch back to combat',()=>{
  const sim=createSim(),s=sim.s;
  s.journey=start();s.fuel=100;sim.seat(1);sim.press('KeyW');
  for(let n=0;n<60*240&&s.z> -goal;n++)sim.tick(1/60);
  assert.ok(s.z<=-goal);
  assert.equal(s.journey.done,false);
  sim.release('KeyW');sim.press('Space');
  for(let n=0;n<120;n++)sim.tick(1/60);
  assert.match(guidance(s),/已抵达/);
  assert.ok(s.fuel>0);
  sim.reset(true,true);assert.equal(s.journey,null);assert.ok(s.range.combat);
});
test('route builds valid meshes and enforces travel bounds',()=>{
 const group=buildRoute();assert.ok(group.children.length>20);
 group.traverse(o=>{if(o.isMesh){o.geometry.computeBoundingSphere();assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));}});
 const sim=createSim();Object.assign(sim.s,{journey:start(),x:610,z:-2000});
 sim.tick(1/60);assert.equal(sim.s.x,600);assert.equal(sim.s.z,-1900);
});

import {valid,preset} from '../src/adventure/layout.js';
import {collect} from '../src/adventure/journey.js';

test('layout round trip, moved truck and malformed data',()=>{
 const m=JSON.parse(JSON.stringify(preset()));
 assert.ok(valid(m));
 m.sites[0]=[103,404];
 const group=buildRoute(m);
 assert.ok(group.children.some(o=>o.name==='oasis.crate'&&o.position.x===103&&o.position.z===-404));
 m.props.push(['constructor',3,9]);assert.ok(!valid(m));
 m.props.pop();m.roads[1][1][1]=1;assert.ok(!valid(m));
 m.roads[1]=null;assert.ok(!valid(m));
});

test('optional records require dismount, follow rotated crew position and lock on arrival',()=>{
 const sim=createSim(),s=sim.s;
 s.journey=start();s.journey.layout.sites=[[10,110],[10,120]];
 Object.assign(s,{x:10,z:-100,yaw:Math.PI/2});
 assert.equal(collect(s),'');
 s.external=true;Object.assign(s.outdoor,{x:-10,z:0,yaw:0});
 assert.match(guidance(s),/按 E/);
 assert.match(collect(s),/记录入册/);assert.equal(collect(s),'');
 s.outdoor.x=-20;assert.match(collect(s),/档案入册/);
 s.x=0;s.z=-goal;sim.tick(.01);assert.ok(!s.journey.done);
 s.external=false;sim.tick(.01);assert.match(guidance(s),/1100 点/);
 sim.reset();assert.equal(s.journey,null);
});
