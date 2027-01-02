import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterEscape,touches} from './src/range.js';
import {heightAt} from './src/escapeMap.js';
import {startOpposition,stepOpposition} from './src/opposition.js';

function lane(role,d,walker=false,props=[]){
  const sim=createSim();sim.reset(true,true);const {s}=sim;enterEscape(s);
  const r=s.range;
  const seed=r.objects;
  const objects=[[role,0,0],...props].map(([k,x,z],index)=>{
    const model=seed.find(q=>q.role===k||q.kind===k);
    z+=365;
    return {...model,index,x,z,y:heightAt(x,z),c:1,sn:0,yaw:0};
  });
  Object.assign(s,{x:walker?16:0,z:365+d,yaw:0,external:walker,hp:100});
  Object.assign(s.outdoor,{x:-16,y:1.59,z:0});
  r.objects=objects;startOpposition(r);
  const [enemy]=objects,events=[];
  const actions={sound:(name)=>events.push(name),hit(){},hurt(){}};
  const tick=(seconds,after=()=>{})=>{
    for(let i=0;i<Math.round(seconds*60);i++){
      stepOpposition(s,1/60,actions);
      after(i);
    }
  };
  return {s,r,enemy,objects,tick,events};
}

test('a nearby running engine or footsteps makes rear guards turn and acquire a real sight line',()=>{
  for(const [role,foot] of [['heavy',false],['rifle',true]]){
    const {enemy:o,s,tick,events}=lane(role,foot?-18:-27,foot);
    if(foot)s.outdoor.moveSpeed=2.9;
    tick(.25);assert.equal(o.ai.seen,true);
    tick(5);
    assert.ok(events.includes(foot?'enemyRifle':'enemyGun'),role);
  }
});

test('a fresh observer turns a distant tank towards an unseen lane, without creating a wall lock',()=>{
  const {enemy:o,s,tick,objects:[,scout,house]}=lane('medium',-39,false,[['rifle',-11,-16],['house',0,-15]]);
  scout.yaw=Math.PI;scout.c=-1;
  tick(.4);assert.equal(scout.ai.seen,true);
  assert.equal(o.ai.support,scout.index);assert.equal(o.ai.seen,false);assert.ok(o.ai.engaged);
  const z=o.ai.memory.z;scout.hp=0;s.z-=2;
  tick(1.6);assert.equal(o.ai.seen,false);assert.equal(o.ai.memory.z,z);assert.equal(o.ai.shots,0);
  assert.ok(!touches(house,o,1.52));
});

test('an incoming round or hit wakes posts outside their normal field without revealing a hidden attacker',()=>{
  for(const hit of [true,false]){
    const {enemy:o,r,tick,events}=lane('medium',-38);
    tick(.3);assert.ok(!o.ai.seen);
    if(hit)o.hp-=5;
    else r.bullets.push({type:'AP',p:{x:2.5,y:o.y+1,z:o.z-1},v:{x:0,y:0,z:34},age:.3});
    tick(.23);assert.ok(o.ai.seen);
    r.bullets.length=0;tick(5);assert.ok(events.includes('enemyGun'));
  }
});

test('armour investigates its last contact, never current hidden motion or a target beyond the fog',()=>{
  const {enemy:o,s,tick,objects:[,wall]}=lane('medium',34,false,[['wall',0,10]]);
  wall.hp=0;tick(.25);assert.ok(o.ai.seen);
  wall.hp=wall.max;s.x=.9;
  const before={...o};
  tick(2.9,()=>{
    assert.ok(!touches(wall,o,1.52));
    if(!o.ai.seen)assert.ok(!o.ai.shots);
  });
  assert.ok(o.ai.engaged);assert.ok(Math.hypot(before.x-o.x,before.z-o.z)>.15);
  tick(6);assert.ok(o.ai.shots>0);
  s.z+=55;tick(.3);assert.equal(o.ai.seen,false);
});

test('a loaded frontal tank fires promptly and a damaged mount cannot maintain a firing solution',()=>{
  const {enemy:o,events,tick}=lane('medium',36);
  tick(2);assert.ok(events.includes('enemyGun'));
  o.modules.turret.hp=0;const prev=events.length;tick(12);
  assert.equal(events.slice(prev).filter(v=>v==='enemyGun').length,0);
});

test('a hull losing sight at a street corner drives to a safe firing angle before firing',()=>{
  const {enemy:o,s,tick,objects:[,house],events}=lane('medium',39,false,[['house',0,12]]);
  house.hp=0;tick(.25);assert.ok(o.ai.seen);
  house.hp=house.max;const previous={x:o.x,z:o.z};let blind=false,regained=false;
  tick(10,()=>{
    const gap=Math.hypot(previous.x-o.x,previous.z-o.z);assert.ok(gap<.043);
    previous.x=o.x;previous.z=o.z;
    assert.ok(!touches(house,o,1.55));
    if(!o.ai.seen)blind=true;
    if(blind&&o.ai.seen)regained=true;
    if(!regained)assert.equal(o.ai.shots,0);
  });
  assert.ok(regained&&events.includes('enemyGun'));
  assert.ok(o.stride>3&&Math.hypot(o.x-s.x,o.z-s.z)>20);
});
