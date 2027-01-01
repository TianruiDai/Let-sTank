import test from 'node:test';
import assert from 'node:assert/strict';
import {movement} from './src/movement.js';
import {traveler,mountViews} from './src/walk.js';
import {createSim} from './src/sim.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9, a+' != '+b);
function run(hz,pace,forward=1){
  const body=movement(new Set(),()=>{}),dt=1/hz;
  const advance=f=>-body.advance(dt,0,f,0,pace,true).z;
  let distance=0,peak=0;
  for(let i=0;i<hz/2;i++){
    const d=advance(forward);distance+=d;peak=Math.max(peak,d*hz);
  }
  return {distance,peak,advance};
}

test('a stride starts in the first frame, never surges, and reverses on the next frame',()=>{
  for(const pace of [1.48,2.7,4.75])for(const hz of [30,60,90,144,240]){
    const {advance,peak,distance}=run(hz,pace);
    assert.ok(peak<=pace+1e-8,'surge at '+hz+' Hz: '+peak);
    assert.ok(distance>=pace*.49&&distance<=pace*.5+1e-8);
    assert.ok(advance(-1)<-pace*.4/hz);
    for(let n=0;n<hz/3;n++)assert.ok(-advance(-1)*hz<=pace+1e-8);
    const {advance:start}=run(hz,pace,0);
    assert.ok(start(1)*hz>=.7*pace);
  }
});

test('walk and sprint have short, deterministic braking distances at different frame rates',()=>{
  for(const pace of [2.7,4.75]){
    let reference;
    for(const hz of [30,60,90,144,240]){
      const {advance,distance}=run(hz,pace);
      let brake=0;
      for(let n=0;n<Math.ceil(hz*.04);n++)brake+=advance(0);
      assert.ok(brake>=0&&brake<(pace<3?.018:.055),'braking distance '+brake);
      close(advance(0),0);
      reference??=distance+brake;
      close(distance+brake,reference);
    }
  }
});

test('cabin camera follows manual turning and settles within one frame of stopping',()=>{
  const sim=createSim(),walk=traveler(sim);
  walk.turn(.08,.11);
  close(walk.view.yaw,walk.p.yaw);close(walk.view.pitch,walk.p.pitch);
  walk.press('KeyW',0);
  for(let i=0;i<10;i++)walk.step(1/60);
  walk.release('KeyW',170);
  walk.step(1/60);
  assert.ok(Math.hypot(walk.p.x-walk.view.x,walk.p.z-walk.view.z)<.004);
});

test('driver looks immediately, releasing the mouse leaves no angular drift',()=>{
  for(const hz of [30,60,144]){
    const sim=createSim(),walk=traveler(sim);
    sim.seat(1);
    for(let i=0;i<hz;i++)walk.step(1/hz);
    sim.aim(.27,-.13);
    for(let i=0;i<5;i++){
      walk.step(1/hz);
      close(walk.view.yaw,sim.s.lookX);
      close(walk.view.pitch,mountViews[1].pitch+sim.s.lookY);
    }
  }
});
