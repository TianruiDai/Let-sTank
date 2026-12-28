import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {traceRange} from '../src/range.js';
import {evade} from '../src/evasive.js';

function setup(){
  const sim=createSim();
  sim.reset(true,true);
  const {s}=sim,r=s.range;
  s.combatLive=true;
  const tank=r.objects.find(o=>o.kind==='tank');
  // Retain the scene geometry, but only this vehicle can drive or fire.
  for(const o of r.objects)if(o!==tank)o.ai=null;
  const origin={x:tank.x,z:tank.z};
  const distance=()=>Math.hypot(tank.x-origin.x,tank.z-origin.z);
  function run(seconds,hz=60){
    for(let i=0;i<Math.round(seconds*hz);i++){
      const {x,z,yaw}=tank;
      sim.tick(1/hz);
      assert.ok(Math.hypot(x-tank.x,z-tank.z)<=3.16/hz);
      const turn=tank.yaw-yaw;
      assert.ok(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))<=.461/hz);
    }
  }
  return {s,r,tank,run,sim,distance};
}

test('a sustained visible gun bearing provokes a lateral move, not an instant dodge',()=>{
  for(const hz of [60,120]){
    const {sim,tank,run,distance}=setup();
    sim.seat(3);
    run(2,hz);assert.equal(distance(),0);
    run(3,hz);assert.ok(Math.abs(tank.x)>2.3);
    run(2,hz);assert.ok(distance()>4&&distance()<6.3);
    assert.ok(Math.abs(tank.speed)<.1);
  }
  const {s,sim,run,distance}=setup();
  sim.seat(3);s.pitch=.32;
  run(5);assert.equal(distance(),0);
});

test('a real opening AP strike hits before the crew reacts, then surviving modules reposition',()=>{
  const {s,sim,tank,run,distance}=setup();
  sim.seat(3);s.round='AP';s.loaded=true;
  sim.press('Space');
  run(.4);assert.equal(tank.hp,50);assert.equal(distance(),0);
  run(3);assert.ok(distance()>2);
  tank.modules.left.hp=0;
  const stopped=distance();run(2);
  assert.equal(distance(),stopped);
});

test('near passes prompt evasion for AP and HE but not individual MG rounds',()=>{
  for(const type of ['AP','HE','mg']){
    const {r,tank,run,distance}=setup();
    r.bullets.push({p:{x:-3.8,y:2,z:-29},v:{x:0,y:0,z:-145},type,age:0});
    run(3);
    assert.equal(tank.hp,tank.max);
    assert.equal(distance()>1,type!=='mg');
  }
});

test('a tank fires, backs out, then settles to observe from its new position',()=>{
  const {tank,run,distance}=setup();
  run(6.5);assert.equal(tank.ai.shots,1);
  run(2);assert.ok(tank.speed<0&&tank.z< -34);
  run(3);assert.ok(distance()>4&&distance()<6.3);
  assert.ok(Math.abs(tank.speed)<.12);
});

test('a blocked gun looks for a short accessible flank with a clear firing lane',()=>{
  const {r,tank,run}=setup();
  const palm=r.objects.find(o=>o.kind==='palm');
  Object.assign(palm,{x:0,z:-21,c:1,sn:0});
  const obstructed=()=>traceRange(r,{x:tank.x,y:2.08,z:tank.z},{x:0,y:1.16,z:0},tank);
  assert.equal(obstructed().object,palm);
  run(5);assert.equal(obstructed(),null);
  run(2);assert.ok(tank.ai.shots>0);
});

test('ceasefire, practice, damaged mobility and a fully blocked route never issue an evasion order',()=>{
  for(const mode of ['ceasefire','drill','engine','left','right','blocked']){
    const {s,r,tank}=setup();tank.hit=.2;
    if(tank.modules[mode])tank.modules[mode].hp=0;
    else if(mode!=='blocked')r[mode]=true;
    for(let i=0;i<75;i++)
      assert.equal(evade(s,tank,{x:0,y:1.16,z:0},1/60,()=>assert.fail('unexpected movement'),()=>mode==='blocked'),false);
  }
});
