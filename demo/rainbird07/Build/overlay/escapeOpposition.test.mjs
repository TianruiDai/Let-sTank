import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {createRange} from './src/range.js';
import {heightAt,passable} from './src/escapeMap.js';
import {startOpposition,stepOpposition} from './src/opposition.js';

// Isolate real combat actors from the training fixtures, so tests can exercise
// altitude, armour and visibility independently of edits to the route.
function atPost(kind,role,x,z,d){
  const {s}=createSim();
  const r=s.range=createRange(true);
  Object.assign(s,{x,z:z+d,hp:100,yaw:0});
  const o=r.objects.find(a=>a.kind===kind);
  Object.assign(o,{x,z,y:heightAt(x,z),yaw:0,sn:0,c:1,index:0,role});
  Object.assign(r,{street:true,run:{},objects:[o]});
  startOpposition(r);
  const sound=[],hits=[];
  const action={sound:name=>sound.push(name),hit:(part,n)=>hits.push(n),hurt(){}};
  function run(t,each=()=>{}){
    for(let i=0;i<Math.round(t*60);i++){
      stepOpposition(s,1/60,action);
      each(o,r);
    }
  }
  return {s,r,o,run,sound,hits};
}

test('a distant patrol sleeps until a crew enters its sector, then moves on the local grade',()=>{
  const {o,s,run}=atPost('tank','light',0,240,170);
  run(5);assert.equal(o.stride,0);assert.equal(o.ai.shots,0);
  s.z=278;
  run(4,()=>{
    assert.ok(passable(o.x,o.z,1.51));
    assert.ok(Math.abs(o.y-heightAt(o.x,o.z))<.001);
  });
  assert.ok(Math.abs(o.x)>1);
  const pos=[o.x,o.z];
  o.modules.left.hp=0;run(2);
  assert.deepEqual([o.x,o.z],pos);
});

test('heavy armour covers longer sightlines while lighter tanks need a closer engagement',()=>{
  for(const role of ['light','medium','heavy']){
    const {o,sound,run}=atPost('tank',role,0,255,52);
    run(12);
    assert.equal(sound.includes('enemyGun'),role==='heavy');
    if(role==='heavy')assert.ok(o.stride<9);
  }
});

test('a wreck never moves or shoots, and ceasefire stops autonomous attacks',()=>{
  const {r,o,run,sound}=atPost('tank','medium',0,290,25);
  r.ceasefire=true;run(8);
  assert.equal(o.stride,0);assert.deepEqual(sound,[]);
  r.ceasefire=false;o.role='wreck';o.hp=0;startOpposition(r);run(5);
  assert.equal(o.stride,0);assert.deepEqual(sound,[]);
});

test('a patrol plane flies over its sector, respects ceasefire and comes to rest at terrain height',()=>{
  const {r,o,run}=atPost('plane','plane',0,240,0);
  r.ceasefire=true;
  const start=o.z;
  run(2,()=>assert.ok(o.y>heightAt(o.x,o.z)+6));
  assert.ok(Math.abs(o.z-start)>4&&Math.abs(o.z-240)<80);
  assert.equal(o.ai.shots,0);
  r.ceasefire=false;run(27);
  assert.ok(o.ai.shots>0);
  o.hp=0;run(6);
  assert.equal(o.speed,0);assert.equal(o.y,heightAt(o.x,o.z));
  const pos=[o.x,o.z];run(2);assert.deepEqual([o.x,o.z],pos);
});
