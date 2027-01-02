import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
function finitePistol(){
  const sim=createSim();
  const {s,kit}=sim;
  assert.equal(s.range,null);
  sim.use('pistol');sim.use('r99');sim.use('mag');
  s.external=true;s.outdoor.x=6;
  kit.select(0);
  assert.equal(s.kit.slots[s.kit.active],'pistol');
  kit.trigger();
  assert.equal(s.kit.ammo,6);
  const wait=n=>{for(let i=0;i<n;i++)sim.tick(1/60);};
  return {wait,sim,kit,s};
}
test('one late trigger edge, no early or duplicate round',()=>{
  const {kit,s,wait}=finitePistol();
  wait(10);kit.trigger();kit.trigger();wait(3);assert.equal(s.kit.ammo,6);
  wait(1);assert.equal(s.kit.ammo,5);wait(32);assert.equal(s.kit.ammo,5);
});
test('early click discarded and pending semi-auto shot cleared by interruptions',()=>{
  for(const stop of ['early','reload','clear','switch','cancel','melee']){
    const {kit,s,wait,sim}=finitePistol();
    if(stop!=='early')wait(10);
    kit.trigger();
    if(stop==='clear')sim.clear();
    if(stop==='reload'){kit.reload();assert.ok(s.kit.reload>0);}
    if(stop==='switch'){kit.select(1);kit.select(0);}
    if(stop==='cancel')kit.cancel();
    if(stop==='melee')s.melee={t:0};
    wait(18);assert.equal(s.kit.loaded.pistol,6,stop);
  }
});

import {shootField} from './src/field.js';
import {handling} from './src/viewHandling.js';
import {Object3D,Quaternion} from 'three';

test('a miss has no marker, a nonfatal hit is white and lethal damage confirms only for the shooter',()=>{
  const sim=createSim(),{s}=sim;
  sim.reset(true);s.external=true;
  const victim=s.range.objects.find(o=>o.kind==='soldier');
  s.range.objects=[victim];
  Object.assign(s,{x:0,z:0,yaw:0});
  Object.assign(victim,{x:10,z:-12});
  Object.assign(s.outdoor,{x:10,y:1.3,z:0,yaw:Math.PI/2,pitch:0});
  const other=createSim().s;
  other.range=s.range;
  shootField(s,'pistol');assert.equal(s.kit.marker,0);
  s.outdoor.yaw=0;
  shootField(s,'pistol');assert.ok(s.kit.marker>0);assert.ok(victim.hp>0);assert.equal(s.kit.lethal,false);
  shootField(s,'pistol');assert.equal(victim.hp,0);assert.equal(s.kit.lethal,true);
  assert.equal(other.kit.marker,0);
  sim.kit.step(.3);assert.equal(s.kit.marker,0);
});

test('sprint and landing are visual only and never kick a sight off axis',()=>{
  for(const hz of [30,60,120]){
    const move=handling(),gun=new Object3D(),q=new Quaternion();
    const s={kit:{},outdoor:{x:1,z:1}},pose={stride:0};
    function frame(speed,aim){
      pose.stride+=4*speed/hz;s.outdoor.z-=speed/hz;
      gun.position.set(0,0,0);q.identity();
      move(gun,q,s,pose,1/hz,aim,0,1,true);
      assert.ok(Number.isFinite(q.w+gun.position.y));
    }
    for(let i=0;i<hz;i++)frame(4.8,0);
    assert.ok(gun.position.y<-.03);
    s.outdoor.airborne=true;frame(4,0);
    s.outdoor.airborne=false;frame(0,1);
    assert.equal(gun.position.length(),0);assert.equal(q.w,1);
    for(let i=0;i<hz;i++)frame(0,0);
    assert.ok(gun.position.length()<.001);
  }
});
