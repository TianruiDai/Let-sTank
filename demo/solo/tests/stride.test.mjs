import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {movement} from '../src/movement.js';
import {traveler} from '../src/walk.js';
import {hatchRoute} from '../src/hatch.js';

function outside(){
  const sim=createSim(),s=sim.s;
  sim.reset(true,true,true);
  const walk=traveler(sim),hatch=hatchRoute(sim,walk);
  const tick=(n=1)=>{
    for(let i=0;i<n;i++){sim.tick(1/60);hatch.step(1/60);}
  };
  return {s,walk,tick,p:s.outdoor};
}
test('straight and diagonal starts cover the same ground across frame rates',()=>{
  for(const hz of [30,60,144]){
    for(const diag of [0,1]){
      const controller=movement(new Set(),()=>{});
      let x=0,z=0;
      for(let i=0;i<hz;i++){
        const d=controller.advance(1/hz,diag,1,0,2.7,true);
        x+=d.x;z+=d.z;
        if(i===0)assert.ok(Math.hypot(x,z)<2.7/hz);
      }
      assert.ok(Math.abs(Math.hypot(x,z)-2.7)<1e-8);
    }
  }
});
test('a sprint brakes over a short step, but losing input cancels drift immediately',()=>{
  const {p,walk,tick}=outside();
  walk.press('KeyW');walk.press('ShiftRight');tick(18);
  assert.ok(Math.abs(p.moveSpeed-4.75)<.001);
  const end=p.z;
  walk.release('KeyW');tick();
  assert.ok(p.moveSpeed>0&&p.moveSpeed<4.75);
  tick(12);
  assert.ok(p.moveSpeed===0&&end-p.z>.1&&end-p.z<.2);
  walk.press('KeyS');tick(15);walk.cancel();
  const stop=p.z;
  assert.equal(p.moveSpeed,0);
  tick(5);assert.equal(p.z,stop);
});
test('ADS moderates speed and step bob, and a blocked player has no movement penalty',()=>{
  const {s,p,walk,tick}=outside();
  walk.press('ShiftLeft');walk.press('KeyW');s.kit.aiming=true;tick(30);
  assert.ok(Math.abs(p.moveSpeed-1.42)<.01);
  assert.ok(Math.abs(p.y-1.59)<.005);
  walk.press('KeyC');tick(30);
  assert.ok(Math.abs(p.moveSpeed-.91)<.01);
  p.z=-58.6-s.z;
  tick(5);assert.equal(p.moveSpeed,0);
});
test('jump retains forward motion, limits air control and eases out of landing compression',()=>{
  const {p,walk,tick}=outside();
  walk.press('KeyW');tick(18);walk.press('Space');walk.release('KeyW');
  const start=p.z;tick(6);
  assert.ok(p.airborne&&p.z<start-.2);
  walk.press('KeyS');const a=p.z;tick();
  assert.ok(p.z<a);
  walk.release('KeyS');
  let min=2;
  for(let i=0;i<52;i++){tick();if(!p.airborne)min=Math.min(p.y,min);}
  assert.ok(min<1.59&&min>1.54);
  assert.ok(Math.abs(p.y-1.59)<.001);
});
test('cabin movement eases into a stride and plants the feet at the controls',()=>{
  const walk=traveler(createSim());
  const p=walk.p,z=p.z;
  walk.press('KeyW');walk.step(1/60);
  const first=z-p.z;
  for(let i=0;i<13;i++)walk.step(1/60);
  const mid=p.z;
  walk.step(1/60);
  assert.ok(first>0&&first<mid-p.z);
  const stop=p.z,eye=walk.view.z;
  walk.release('KeyW');walk.step(1/60);
  assert.equal(p.z,stop);
  assert.ok(walk.view.z<eye&&walk.view.z>stop);
});
