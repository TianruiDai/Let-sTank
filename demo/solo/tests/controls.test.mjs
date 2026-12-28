import {crewStats} from '../src/crewStats.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBindings,groups} from '../src/controls.js';
import {clearAngle} from '../src/performance.js';

test('controls use the same logical codes on press and release and lock out duplicate bindings',()=>{
  const prefs=createBindings();
  for(const [,group] of groups)for(const key in group)assert.equal(prefs.resolve(key),key);
  assert.match(prefs.bind('KeyW','KeyS'),/后退/);
  assert.match(prefs.bind('KeyQ','ControlLeft'),/字母/);
  assert.equal(prefs.bind('KeyW','KeyN'),'N 已用于「声音」，请先改绑该项');
  assert.equal(prefs.bind('KeyW','Digit7'),'');
  assert.equal(prefs.resolve('Digit7'),'KeyW');
  assert.equal(prefs.resolve('KeyW'),'');
  assert.equal(prefs.bind('KeyQ','KeyW'),'');
  assert.equal(prefs.resolve('KeyW'),'KeyQ');
  assert.equal(prefs.hint('WASD · Q 动作 · M4A3'),'7ASD · W 动作 · M4A3');
  assert.equal(prefs.resolve('ShiftRight'),'ShiftLeft');
  assert.equal(prefs.resolve('ArrowUp'),'ArrowUp');
});

test('saved key layouts, slots and independent mouse gains round-trip or reset together',()=>{
  const prefs=createBindings();
  assert.equal(prefs.bind('Digit1','Digit5'),'');
  assert.equal(prefs.bind('Tab','Digit9'),'');
  prefs.setSensitivity(1.6,.4);
  const copy=createBindings(JSON.parse(JSON.stringify(prefs.serialize())));
  assert.equal(copy.gain(0),1.6);
  assert.ok(Math.abs(copy.gain(1)-.4)<1e-8);
  assert.equal(copy.gain(.5),1);
  assert.equal(copy.resolve('Numpad1'),'');
  assert.equal(copy.resolve('Digit5'),'Digit1');
  assert.equal(copy.hint('Tab · 1–4 收纳'),'9 · 5/2/3/4 收纳');
  copy.reset();
  assert.deepEqual(copy.serialize(),createBindings().serialize());
});

test('corrupt or duplicate key codes never disable unrelated controls',()=>{
  const config=createBindings().serialize();
  config.bindings.KeyQ='KeyW';
  config.look=Infinity;config.aim=-1;
  const prefs=createBindings(config);
  assert.equal(prefs.gain(0),1);
  assert.ok(Math.abs(prefs.gain(1)-.2)<1e-8);
  assert.equal(prefs.resolve('KeyQ'),'KeyQ');
  config.bindings.KeyQ='<unknown>';
  assert.equal(createBindings(config).cap('KeyQ'),'Q');
  assert.equal(createBindings(null).resolve('KeyQ'),'KeyQ');
});

test('the cutaway camera clears the tracks on both sides without changing the view',()=>{
  for(const sign of [-1,1]){
    const outdoor=Object.freeze({x:sign*2.83,z:.94,yaw:-sign*1.22});
    const delta=clearAngle({outdoor});
    for(const a of [-.20,0,.20]){
      const heading=outdoor.yaw+delta+a;
      assert.ok((outdoor.x+3.19*Math.sin(heading))*sign>1.85);
    }
  }
  assert.equal(clearAngle({outdoor:{x:15,z:3,yaw:1.5}}),0);
});

test('room counters count rendered frames, full snapshots and input confirmations separately',()=>{
  const stats=crewStats();
  stats.reset(0);
  for(let i=1;i<=60;i++){
    if(i%3===0){
      stats.sent(i,i*16-75);
      stats.received(i,i*16);
    }
    const value=stats.frame(i*1000/60);
    if(i<60)assert.equal(value,null);
    else assert.deepEqual(value,{fps:60,hz:20,ack:75});
  }
  stats.reset(1400);stats.received(60,1500);
  assert.deepEqual(stats.frame(2400),{fps:1,hz:1,ack:null});
});
