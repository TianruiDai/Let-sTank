import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion,PerspectiveCamera} from 'three';
import {armMotion,elbowSolver} from '../src/armMotion.js';
import {hullScale} from '../src/scale.js';

function player(external=false,fps=60,aspect=1.78){
  const m=armMotion(),s={external,time:0},v={pitch:0},pose={stride:0};
  const camera=new PerspectiveCamera(external?76:88,aspect,.021,20);
  const dt=1/fps;
  function frame(speed=0){
    pose.stride+=dt*speed*(s.external?4:7.5*hullScale);
    s.time+=dt;m.update(s,v,pose,dt);
  }
  function advance(seconds=1,speed=0){
    for(let i=0;i<Math.round(seconds*fps);i++)frame(speed);
  }
  function wrist(side=1){
    const p=new Vector3(),q=new Quaternion();
    const flex=m.free(side,p,q,s,camera,0,0,0);
    assert.ok(Math.abs(1-q.length())<1e-6&&flex>=-.09&&flex<=.09);
    return p.add(new Vector3(.039*side,-.01,.067).applyQuaternion(q));
  }
  m.update(s,v,pose,0);
  return {m,s,v,pose,camera,wrist,frame,advance};
}

test('idle wrists stay low, offset and below the reticle at different aspect ratios',()=>{
  for(const external of [false,true])for(const width of [.66,1.33,1.78,2.4]){
    const {advance,wrist,camera}=player(external,60,width);
    advance();
    const l=wrist(-1).project(camera),r=wrist().project(camera);
    assert.ok(l.x<0&&r.x>0&&l.y<r.y-.1&&r.y<-.68);
  }
});

test('brief reticle sweeps leave the hands at rest, lingering lifts only the right wrist',()=>{
  const a=player(),b=player();
  a.pose.reach=1;a.advance(.05);b.advance(.05);
  assert.equal(a.m.reach,0);
  a.advance(.7);b.advance(.7);
  assert.ok(a.m.reach>.99&&a.wrist().y>b.wrist().y+.04&&a.wrist().z<b.wrist().z-.05);
  assert.ok(a.wrist(-1).distanceTo(b.wrist(-1))<1e-6);
  a.s.holding='wrench';a.advance(.65);b.advance(.65);
  assert.ok(a.m.reach<.002&&a.wrist().distanceTo(b.wrist())<.001);
  a.s.holding=null;a.s.external=true;a.advance();
  assert.equal(a.m.reach,0);
});

test('sprinting alternates arms, stops on obstruction, and resets between compartments',()=>{
  const {wrist,frame,advance,v,pose,m}=player(true);
  advance(1,4.75);
  let left=false,right=false;
  for(let i=0;i<90;i++){
    frame(4.75);
    const a=wrist(-1),b=wrist();
    if(a.z<b.z-.075&&a.y>b.y+.04)left=true;
    if(b.z<a.z-.075&&b.y>a.y+.04)right=true;
  }
  assert.ok(left&&right);
  v.running=true;advance(.85);
  assert.ok(Math.abs(wrist().z-wrist(-1).z)<.04);
  pose.stride+=100;m.reset();frame();
  assert.ok(Math.abs(wrist().z-wrist(-1).z)<.04);
});

test('ducking, looking down and jumping ease into view without a first-frame snap',()=>{
  const a=player(),b=player();
  a.v.pitch=-1;a.v.crouched=true;
  const start=a.wrist();a.frame();b.frame();
  assert.ok(a.wrist().distanceTo(start)<.012);
  a.advance(.5);b.advance(.5);
  assert.ok(a.wrist().y>b.wrist().y+.05);
  a.v.airborne=true;a.pose.reach=1;a.advance(.5);
  assert.equal(a.m.reach,0);
  assert.ok(a.wrist().y>b.wrist().y+.075);
});

test('walk phase follows distance at 30 and 120 Hz',()=>{
  for(const outside of [false,true]){
    const a=player(outside,30),b=player(outside,120);
    const speed=outside?2.7:1;
    a.advance(1,speed);b.advance(1,speed);
    for(const side of [-1,1])assert.ok(a.wrist(side).distanceTo(b.wrist(side))<.0001);
  }
});

test('elbow pole stays below a free wrist, finite across long reaches and mirror symmetric',()=>{
  const a=elbowSolver(-1),b=elbowSolver(1),l=new Vector3(),r=new Vector3();
  for(const z of [-.24,-.32,-.49,-.68,-.94]){
    const p=new Vector3(.234,-.191,z);
    b(p,r);p.x*=-1;a(p,l);
    assert.ok(r.y<0&&r.z>0&&r.x>0);
    assert.ok(r.length()>.3&&r.length()<1);
    l.x*=-1;assert.ok(l.distanceTo(r)<1e-8);
  }
});

test('pistol elbows open independently without moving the hand socket',()=>{
  for(const side of [-1,1]){
    const solve=elbowSolver(side),p=new Vector3(.057*side,-.12,-.379),start=p.clone();
    const rest=solve(p,new Vector3()),aim=solve(p,new Vector3(),true);
    // Compare angles separately from the newly bounded sleeve length.
    assert.ok(aim.length()<=.39&&aim.length()<rest.length());
    assert.ok(aim.x*side/aim.length()>rest.x*side/rest.length());
    assert.ok(aim.y<0&&aim.z>0);
    assert.ok(start.equals(p));
  }
});
