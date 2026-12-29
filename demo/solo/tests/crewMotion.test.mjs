import test from 'node:test';
import assert from 'node:assert/strict';
import {Bone,Group,Quaternion,Vector3} from 'three';
import {moveCrew,itemTransition} from '../src/crewMotion.js';

function actor(fps=60,local=true){
  const dt=1/fps,p={moveSpeed:0,pitch:0,yaw:0,y:1.59},m={hp:100},slot={y:1.59};
  function tick(speed,dx=0,dz=-speed*dt,reset=false){
    slot.y=p.y;p.moveSpeed=speed;
    moveCrew(slot,m,p,false,local,dx,dz,Math.hypot(dx,dz),1,p.yaw,dt,reset);
  }
  tick(0,0,0,true);
  return {slot,p,m,tick};
}

test('walk, run and braking ease at independent render rates and settle on obstruction',()=>{
  for(const fps of [30,60,120]){
    const {tick,slot}=actor(fps);
    tick(4.75);
    assert.ok(slot.walk>0&&slot.walk<.27);
    for(let i=1;i<fps;i++)tick(4.75);
    assert.ok(slot.walk>.999&&slot.run>.999);
    const peak=slot.stride;
    tick(0);
    assert.ok(slot.stride>peak&&slot.walk>.73,'trailing step');
    for(let i=1;i<fps;i++)tick(0);
    assert.ok(slot.walk<1e-6&&slot.run<1e-6);
    const stopped=slot.stride;
    for(let i=0;i<fps;i++)tick(0);
    assert.ok(Math.abs(slot.stride-stopped)<1e-6,'stationary feet');
  }
  const phases=[30,60,120].map(fps=>{
    const {tick,slot}=actor(fps);
    for(let i=0;i<fps;i++)tick(2.7);
    return slot.stride;
  });
  assert.ok(Math.max(...phases)-Math.min(...phases)<1e-6);
});

test('wrap yaw on a short arc; duck and aim blend while the shot tracks the real ray',()=>{
  const {slot,tick,m,p}=actor();
  p.yaw=Math.PI-.02;
  tick(0,0,0,true);
  p.yaw=-Math.PI+.02;p.y=1.36;
  tick(0);
  assert.ok(slot.yaw>Math.PI-.02&&slot.yaw<Math.PI+.02);
  assert.ok(slot.duck>0&&slot.duck<.25);
  m.gun='rifle';m.aim=1;p.pitch=.4;tick(0);
  assert.ok(slot.aim>0&&slot.aim<.5&&slot.pitch>0&&slot.pitch<p.pitch);
  m.shot=.91;tick(0);
  assert.ok(Math.abs(Math.sin(slot.yaw-p.yaw))<1e-7);
  assert.equal(slot.pitch,p.pitch);assert.equal(slot.aim,1);
});

test('gesture, seat and packet loss cannot keep a walking cycle active',()=>{
  const {slot,tick,m}=actor(60,false);
  for(let i=0;i<40;i++)tick(4);
  assert.ok(slot.walk>.99);
  for(let i=0;i<48;i++)tick(4,0,0);
  assert.ok(slot.walk<1e-5);
  for(const field of ['emoteTime','seat']){
    for(let i=0;i<30;i++)tick(3);
    assert.ok(slot.walk>.99);
    m[field]=1;tick(3);
    assert.equal(slot.walk,0);assert.equal(slot.run,0);
    m[field]=0;
  }
});

test('interrupting a draw retargets from the visible wrist; swaps keep original limb dimensions',()=>{
  const root=new Group(),wrist=new Bone();
  wrist.name='B138';wrist.position.set(.1,.24,.032);root.add(wrist);
  const trans=itemTransition(root),position=wrist.position.clone();
  const q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),1.2);
  const apply=(item,target,reset=false)=>{
    const hit=trans(item,1/60,reset);
    wrist.quaternion.copy(target);hit?.();
    return wrist.quaternion.clone();
  };
  const start=new Quaternion();
  apply(null,start,true);
  const mid=apply('rifle',q);
  assert.ok(mid.angleTo(start)>.01&&mid.angleTo(start)<.08);
  const changed=apply('pistol',start);
  assert.ok(changed.angleTo(mid)<.01&&changed.angleTo(start)>.01);
  for(let i=0;i<20;i++)apply('pistol',start);
  assert.ok(wrist.quaternion.angleTo(start)<1e-6);
  assert.ok(apply('rifle',q,true).angleTo(q)<1e-6);
  assert.deepEqual(wrist.position,position);
});
