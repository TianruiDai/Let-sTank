import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {createHandling,clearHandling,steerHull,aimTurret,stepTurret,centerTurret,alignTurret} from '../src/handling.js';

const rad=Math.PI/180;
const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,a+' differs from '+b);
const fresh=()=>({...createHandling(),seat:1,yaw:0,turret:0,pitch:-2*rad,lookX:0,lookY:0,speed:0,drive:{turn:1}});

test('tracks take up torque, coast briefly and brake before changing direction',()=>{
  const s=fresh();
  steerHull(s,1,.1);
  const start=s.yaw;
  assert.ok(start>0&&start<.012);
  steerHull(s,1,.4);
  const mid=s.yaw;
  steerHull(s,1,.1);
  assert.ok(s.yaw-mid>start*5);
  const release=s.yaw;
  steerHull(s,0,.3);
  const rest=s.yaw;
  assert.ok(rest>release&&rest<release+.05);
  steerHull(s,0,1);close(s.yaw,rest);
  steerHull(s,1,.5);
  const reversal=s.yaw;
  steerHull(s,-1,.06);assert.ok(s.yaw>reversal);
  steerHull(s,-1,.5);assert.ok(s.yaw<reversal);
});

test('movement, braking, leaving, track failure and input clearing affect hull momentum',()=>{
  const slow=fresh(),fast=fresh();
  fast.speed=10;
  for(const s of [slow,fast])steerHull(s,1,1);
  assert.ok(slow.yaw>fast.yaw&&fast.yaw>0);
  for(const interrupt of [s=>s.brake=true,s=>s.seat=0,s=>s.drive.turn=0,clearHandling]){
    const s=fresh();
    steerHull(s,-1,.25);
    const yaw=s.yaw;
    interrupt(s);steerHull(s,0,.2);
    close(s.yaw,yaw);close(s.handling.turnRate,0);
  }
});

test('gun follows rather than jumping, preserves small corrections, clamps extreme drags',()=>{
  const s=fresh(),start=s.pitch;
  aimTurret(s,.0012,-.0008);
  assert.deepEqual([s.turret,s.pitch],[0,start]);
  stepTurret(s,1/60);
  assert.ok(s.turret>0&&s.turret<.0012&&s.pitch<start);
  stepTurret(s,.4);close(s.turret,.0012);close(s.pitch,start-.0008);
  for(let i=0;i<1000;i++)aimTurret(s,5,5);
  stepTurret(s,.5);
  assert.ok(s.turret>.1&&s.turret<.14);
  assert.ok(s.pitch<start+.08);
  const stopped=[s.turret,s.pitch];
  stepTurret(s,4);assert.deepEqual([s.turret,s.pitch],stopped);
});

test('a counter-command brakes yaw and clear removes all remaining angular travel',()=>{
  const s=fresh();
  for(let i=0;i<18;i++){
    aimTurret(s,.04,0);
    const original=s.turret;
    stepTurret(s,1/60);
    assert.ok(s.turret-original<=.86/60+1e-8);
  }
  const bearing=s.turret;
  aimTurret(s,-.09,.04);stepTurret(s,.02);
  assert.ok(s.turret>bearing);
  stepTurret(s,.24);
  assert.ok(s.turret<bearing);
  const stopped=[s.turret,s.pitch];
  clearHandling(s);stepTurret(s,3);
  assert.deepEqual([s.turret,s.pitch],stopped);
});

test('commander holds a world bearing during alignment across north, recentring can be interrupted',()=>{
  const s=fresh();
  Object.assign(s,{seat:4,turret:3.04,lookX:.33,lookY:.2});
  alignTurret(s);stepTurret(s,.15);
  close(Math.cos(s.turret+s.lookX),Math.cos(3.37));
  assert.ok(s.lookX>0&&s.lookX<.33);
  stepTurret(s,1.1);close(s.turret,3.37-2*Math.PI);close(s.pitch,.2);close(s.lookX,0);
  s.seat=3;centerTurret(s);stepTurret(s,.2);
  const turning=s.turret;
  assert.ok(turning<-2);
  aimTurret(s,-.05,0);stepTurret(s,5);
  close(s.turret,turning-.05);
  centerTurret(s);stepTurret(s,5);
  assert.deepEqual([s.turret,s.pitch],[0,-2*rad]);
});

test('equivalent steady input settles to the same bearing at 30, 60 and 120 Hz',()=>{
  const sample=fps=>{
    const s=fresh();
    for(let i=0;i<fps;i++){
      steerHull(s,i<fps*.5?1:-1,1/fps);
      aimTurret(s,.54/fps,.27/fps);stepTurret(s,1/fps);
    }
    stepTurret(s,1);steerHull(s,0,1);
    return [s.yaw,s.turret,s.pitch];
  };
  const reference=sample(60);
  close(reference[1],.54);close(reference[2],.27-2*rad);
  for(const fps of [30,120])sample(fps).forEach((v,j)=>close(v,reference[j]));
});

test('keyboard turn shares the motor with mouse and handwheels, without residual motion on leaving',()=>{
  const {s,seat,press,release,tick,aim,use}=createSim();
  seat(3);press('KeyD');
  tick(1/60);
  assert.ok(s.turret>0&&s.turret<.003);
  for(let i=1;i<60;i++)tick(1/60);
  release('KeyD');
  assert.ok(s.turret>.6&&s.turret<.75);
  tick(.6);close(s.turret,.75);
  aim(.1,0);tick(.04);
  seat(0);
  const stopped=s.turret;
  tick(.6);close(s.turret,stopped);
  use('traverse',-1);
  close(s.turret,stopped);
  tick(.6);close(s.turret,stopped-.10);
});

test('a deliberate two-second quarter turn reaches target without a long tail',()=>{
  for(const fps of [30,60,120]){
    const {s,seat,aim,tick}=createSim();
    seat(3);
    for(let i=0;i<2*fps;i++){aim(Math.PI/(4*fps),0);tick(1/fps);}
    assert.ok(s.turret>88*rad&&s.turret<90*rad);
    tick(.1);close(s.turret,90*rad);
  }
});
