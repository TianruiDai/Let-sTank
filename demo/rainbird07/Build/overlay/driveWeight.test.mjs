import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';

function driver(hz=60){
  const sim=createSim();
  sim.seat(1);sim.press('KeyW');
  function run(seconds){
    for(let i=0;i<Math.round(hz*seconds);i++)sim.tick(1/hz);
  }
  return {...sim,run};
}

test('tracks pull immediately and build speed under load without a long coast',()=>{
  const distances=[];
  for(const brake of [false,true]){
    const {s,tick,run,press,release}=driver();
    tick(1/60);assert.ok(s.speed>0&&s.z<0);
    run(59/60);assert.ok(s.speed>2&&s.speed<2.95);
    run(2);assert.ok(s.z<-10&&s.speed<8);
    release('KeyW');
    if(brake)press('Space');
    const from=s.z;
    run(2);assert.equal(s.speed,0);
    distances.push(from-s.z);
  }
  const [coast,braked]=distances;
  assert.ok(coast<7&&braked>2&&braked<coast*.7);
});

test('reverse arrests motion and changes direction only after the hull settles',()=>{
  const {s,run,release,press}=driver();
  run(1);release('KeyW');press('KeyS');
  let rest=0;
  for(let i=0;i<60&&s.speed>=0;i++){
    run(1/60);
    if(s.speed===0)rest++;
  }
  assert.ok(rest>=5&&rest<=11&&s.speed<0);
  press('KeyW');run(.5);assert.equal(s.speed,0);
});

test('differential steering loads the tracks and release stops yaw within one degree',()=>{
  const {s,run,press,release}=driver();
  run(5);const straight=s.speed;
  press('KeyD');run(2);
  assert.ok(s.speed>4&&s.speed<straight*.8);
  release('KeyD');const yaw=s.yaw;
  run(.1);
  assert.equal(s.handling.turnRate,0);
  assert.ok(s.yaw>yaw&&s.yaw-yaw<Math.PI/180);
});

test('mixed acceleration, corner and reverse produce the same pose across frame rates',()=>{
  function sample(hz){
    const {s,run,press,release}=driver(hz);
    run(2);press('KeyD');run(1);release('KeyD');run(.5);
    release('KeyW');press('KeyS');run(2);
    return [s.x,s.z,s.yaw,s.speed];
  }
  const reference=sample(60);
  for(const hz of [30,120,144])sample(hz).forEach((x,i)=>assert.ok(Math.abs(x-reference[i])<.008));
});
