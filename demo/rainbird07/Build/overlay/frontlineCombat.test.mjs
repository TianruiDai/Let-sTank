// Run in the merged Rainbird staging directory. No GPU or transport is required.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterBellfoundry} from './src/range.js';
import {stepOpposition,startOpposition} from './src/opposition.js';

function field(){
  const {s,tick,reset}=createSim();
  reset(true,true);enterBellfoundry(s);
  const r=s.range,events=[];
  function isolate(...units){
    r.objects=units;
    units.forEach((o,i)=>{o.index=i;});
    startOpposition(r);
  }
  function advance(seconds,observe=()=>{}){
    for(let i=0;i<Math.round(seconds*60);i++){
      stepOpposition(s,1/60,{sound:id=>events.push([id,r.opposition.time]),hit:()=>true,hurt:()=>{}});
      observe(r);
    }
  }
  return {s,r,tick,isolate,events,advance};
}
const place=(o,x,z)=>Object.assign(o,{x,z,yaw:0,c:1,sn:0});
function lane(){
  const scene=field(),{r,s,isolate}=scene;
  Object.assign(s,{x:0,z:0});
  const gun=place(r.objects.find(o=>o.role==='gunner'),0,-22);
  const tank=place(r.objects.find(o=>o.kind==='tank'),0,-26);
  const barrier=place(r.objects.find(o=>o.kind==='house'),0,-9);
  isolate(gun);
  return {...scene,gun,tank,barrier};
}

test('the depot is not attacked while the street crew is still assembling',()=>{
  const {r,advance,events}=field();
  const armour=r.objects.filter(o=>o.kind==='tank');
  const poses=armour.map(o=>[o.x,o.z,o.yaw]);
  advance(14);
  assert.deepEqual(armour.map(o=>[o.x,o.z,o.yaw]),poses);
  assert.equal(events.length,0);
});

test('machine gun crews signal first, fire short bursts then pause to change belts',()=>{
  const {r,advance,events,gun}=lane();
  let warned=false;
  advance(19,()=>{if(!events.length&&r.warning.includes('机枪'))warned=true;});
  assert.ok(warned);
  const times=events.filter(([e])=>e==='enemyBurst').map(([,t])=>t);
  const gaps=times.slice(1).map((t,i)=>t-times[i]);
  assert.ok(gun.ai.shots>=17,'a visible post must maintain fire');
  assert.ok(gaps.filter(d=>d>.09&&d<.16).length>=12);
  assert.ok(gaps.filter(d=>d>=1.3&&d<3.2).length>=2);
  assert.ok(gaps.some(d=>d>4));
  r.ceasefire=true;advance(2);
  assert.equal(r.incoming.length,0);assert.equal(r.warning,'');
  assert.equal(gun.ai.shots,times.length);
  r.ceasefire=false;advance(.55);assert.equal(gun.ai.shots,times.length);
});

test('solid cover denies a shot, destroying it opens a firing lane, replacing it breaks the burst',()=>{
  const {gun,barrier,isolate,advance,events}=lane();
  isolate(gun,barrier);advance(8);
  assert.equal(events.length,0);
  barrier.hp=0;
  for(let i=0;!gun.ai.shots&&i<360;i++)advance(1/60);
  assert.equal(gun.ai.shots,1);
  barrier.hp=barrier.max;advance(1.35);
  assert.equal(gun.ai.shots,1);
});

test('urban armour guards its street and has distinct coaxial and turret fire',()=>{
  const {tank,isolate,advance,events}=lane();
  isolate(tank);
  const home=[tank.x,tank.z,tank.yaw];
  advance(18);
  assert.ok(events.some(([e])=>e==='enemyGun'));
  assert.ok(events.some(([e])=>e==='enemyBurst'));
  assert.deepEqual([tank.x,tank.z,tank.yaw],home);
  tank.modules.barrel.hp=tank.modules.mg.hp=0;
  const shots=tank.ai.shots;
  advance(12);
  assert.equal(tank.ai.shots,shots);
});

test('a four-member crew exposes infantry and hull targets at the same time',()=>{
  const {s,r,gun,tank,isolate,advance}=lane();
  place(tank,-4,-22);place(gun,6,-22);isolate(tank,gun);
  const walker={...s,external:true,seat:0,outdoor:{x:9,z:0,y:1.6}};
  const seated=[1,2,3].map(seat=>({...s,seat}));
  s.crewActors=[...seated,walker].map(a=>({s:a,health:{hurt:()=>{}}}));
  const first={};
  advance(13,()=>{
    for(const b of r.incoming)if(b.age<=.018&&!first[b.source]){
      first[b.source]=b.p.x-b.p.z*b.v.x/b.v.z;
    }
  });
  assert.ok(Math.abs(first[0])<2.5,'armour should face the occupied hull');
  assert.ok(Math.abs(9-first[1])<2,'a gunner should cover the exposed operator');
});

test('the boulevard and foundry field separate armoured pairs with overlapping machine guns',()=>{
  const deployed=new Set();
  for(const [x,z] of [[-24,2],[16,-38]]){
    const {s,r,advance,events}=field();
    Object.assign(s,{x,z});advance(12);
    const active=r.objects.filter(o=>o.ai?.shots>0);
    const armour=active.filter(o=>o.kind==='tank');
    assert.equal(armour.length,2);
    assert.ok(active.filter(o=>o.role==='gunner').length>=2);
    assert.ok(events.filter(([id])=>id==='enemyGun').length>=2);
    for(const o of armour)deployed.add(o.index);
  }
  assert.equal(deployed.size,4);
});

test('a flanking crew can get behind a parked turret without drawing fire through the block',()=>{
  const {tank,isolate,advance,s,events}=lane();
  isolate(tank);s.z=tank.z-20;
  advance(10);assert.equal(events.length,0);
  s.z=0;advance(7);
  assert.ok(events.some(([id])=>id==='enemyGun'));
});
