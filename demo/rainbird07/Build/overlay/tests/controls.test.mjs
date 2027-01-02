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
  assert.equal(prefs.bind('KeyW','KeyN'),'');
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
  assert.match(prefs.bind('Digit1','Digit4'),/物品栏 4/);
  assert.equal(prefs.bind('Digit1','KeyJ'),'');
  assert.equal(prefs.bind('Tab','Digit9'),'');
  prefs.setSensitivity(1.6,.4);
  const copy=createBindings(JSON.parse(JSON.stringify(prefs.serialize())));
  assert.equal(copy.gain(0),1.6);
  assert.ok(Math.abs(copy.gain(1)-.4)<1e-8);
  assert.equal(copy.gain(.5),1);
  assert.equal(copy.resolve('Numpad1'),'');
  assert.equal(copy.resolve('KeyJ'),'Digit1');
  assert.equal(copy.resolve('Digit5'),'');
  assert.equal(copy.hint('Tab · 1–4 收纳'),'9 · J/2/3/4 收纳');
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

test('removed station, debug and camera keys stay unbound even with a legacy layout',()=>{
  const old=createBindings().serialize();
  const retired=['Backquote','Comma',...[...'JTKLNOPU'].map(c=>'Key'+c)];
  for(const code of retired)old.bindings[code]=code;
  [old.bindings.KeyI,old.bindings.KeyE]=['KeyE','KeyI'];
  [old.bindings.KeyW,old.bindings.Backquote]=['Backquote','KeyW'];
  const b=createBindings(old);
  assert.equal(groups.reduce((n,[,items])=>n+Object.keys(items).length,0),17);
  assert.ok(groups.some(([,items])=>Object.hasOwn(items,'KeyZ')));
  assert.equal(b.resolve('KeyZ'),'KeyZ');
  for(const k of ["KeyG","KeyH","KeyB","KeyY"])assert.equal(b.resolve(k),k);
  assert.equal(b.resolve('KeyI'),'KeyE');
  assert.equal(b.resolve('KeyE'),'KeyI');
  assert.equal(b.hint('I 检视 · E 互动'),'E 检视 · I 互动');
  assert.equal(b.resolve('KeyW'),'KeyW');
  for(const code of retired){
    assert.equal(createBindings().resolve(code),'');
    assert.ok(!Object.hasOwn(b.serialize().bindings,code));
    assert.equal(b.resolve(code),'');
    assert.ok(b.bind(code,'KeyJ'));
  }
  assert.ok(b.bind('KeyW','Backquote'));
  assert.equal(b.bind('KeyW','KeyK'),'');
  assert.equal(b.resolve('KeyK'),'KeyW');
  assert.equal(b.bind('KeyM','KeyQ',true),'');
  assert.equal(b.resolve('KeyQ'),'KeyM');
  assert.equal(b.resolve('KeyM'),'KeyQ');
  assert.equal(b.resolve('Escape'),'Escape');
});

test('a Patrol binding of I to interact keeps priority and a new inspection binding can round-trip',()=>{
  const save=createBindings().serialize();
  delete save.bindings.KeyI;
  save.bindings.KeyE='KeyI';
  const b=createBindings(save);
  assert.equal(b.resolve('KeyI'),'KeyE');
  assert.equal(b.resolve('KeyE'),'KeyI');
  assert.equal(b.bind('KeyI','KeyL'),'');
  const saved=createBindings(b.serialize());
  assert.equal(saved.resolve('KeyL'),'KeyI');
  assert.equal(saved.resolve('KeyI'),'KeyE');
  assert.equal(saved.hint('I 检视'),'L 检视');
  saved.reset();
  assert.equal(saved.resolve('KeyI'),'KeyI');
});
test('retiring the optional V guide keeps an existing key layout and does not capture V',()=>{
  const saved=createBindings().serialize();
  saved.bindings.KeyV='KeyV';saved.bindings.KeyM='KeyN';
  const current=createBindings(saved);
  assert.equal(current.resolve('KeyV'),'');
  assert.equal(current.resolve('KeyE'),'KeyE');
  assert.equal(current.resolve('KeyN'),'KeyM');
  assert.ok(!Object.hasOwn(current.serialize().bindings,'KeyV'));
  assert.ok(current.bind('KeyV','KeyZ'));
  const swapped=createBindings({bindings:{KeyV:'KeyE',KeyE:'KeyV'}});
  assert.equal(swapped.resolve('KeyE'),'KeyE');
  assert.equal(swapped.resolve('KeyV'),'');
});
