import test from 'node:test';
import assert from 'node:assert/strict';
import {createBindings} from './src/controls.js';
import {movement} from './src/movement.js';
import {createSim} from './src/sim.js';
import {traveler} from './src/walk.js';
import {hatchRoute} from './src/hatch.js';

function rig(options={}){
  const keys=new Set(),body=movement(keys,()=>{});
  body.setModes(createBindings(options));
  const press=code=>body.press(code,10,false,false),up=code=>body.release(code,9999);
  const tap=code=>{press(code);up(code);};
  const pace=(roof=false)=>{body.begin(1/60,roof);return body.speed(1,2,.5);};
  return {body,keys,press,up,tap,pace};
}

test('old saves use hold without disturbing sensitivity or bindings, reset restores both',()=>{
  const old={bindings:{ShiftLeft:'KeyK',KeyC:'KeyG'},look:1.7,aim:.55};
  for(const flag of [undefined,'true',1,null]){
    const prefs=createBindings({...old,toggleSprint:flag,toggleCrouch:flag});
    assert.equal(prefs.toggleSprint,false);assert.equal(prefs.toggleCrouch,false);
    assert.equal(prefs.resolve('KeyK'),'ShiftLeft');assert.equal(prefs.resolve('KeyG'),'KeyC');
    assert.equal(prefs.gain(0),1.7);
    prefs.setToggle('toggleCrouch',true);
    const saved=createBindings(JSON.parse(JSON.stringify(prefs.serialize())));
    assert.equal(saved.toggleSprint,false);assert.equal(saved.toggleCrouch,true);
    saved.setToggle('toggleSprint',true);saved.reset();
    assert.deepEqual(saved.serialize(),createBindings().serialize());
  }
});

for(const toggleSprint of [false,true])for(const toggleCrouch of [false,true]){
  test('independent modes sprint='+toggleSprint+' crouch='+toggleCrouch,()=>{
    for(const [code,toggle,active] of [['ShiftLeft',toggleSprint,2],['ShiftRight',toggleSprint,2],
        ['ControlLeft',toggleCrouch,.5],['ControlRight',toggleCrouch,.5],['KeyC',toggleCrouch,.5]]){
      const {body,press,up,pace}=rig({toggleSprint,toggleCrouch});
      press(code);assert.equal(pace(),active);
      press(code);assert.equal(pace(),active);
      up(code);assert.equal(pace(),toggle?active:1);
      press(code);assert.equal(pace(),toggle?1:active);
      body.release(code,11);assert.equal(pace(),1);
    }
  });
}

test('two physical keys for one action coalesce and the last release ends hold',()=>{
  for(const toggle of [false,true]){
    for(const [a,b,active] of [['ShiftLeft','ShiftRight',2],['ControlLeft','ControlRight',.5],['KeyC','ControlLeft',.5]]){
      const {press,up,tap,pace}=rig({toggleSprint:toggle,toggleCrouch:toggle});
      press(a);press(b);up(a);assert.equal(pace(),active);up(b);assert.equal(pace(),toggle?active:1);
      if(toggle){tap(a);assert.equal(pace(),1);}
    }
  }
});

test('crouching cancels toggled sprint, sprint releases toggled crouch, forced clearance still wins',()=>{
  const {tap,pace,body}=rig({toggleSprint:true,toggleCrouch:true});
  tap('ShiftLeft');assert.equal(pace(),2);
  tap('ControlLeft');assert.equal(pace(),.5);
  tap('KeyC');assert.equal(pace(),1);
  tap('ControlRight');tap('ShiftRight');assert.equal(pace(true),.5);
  assert.equal(pace(),2);
  body.relax();assert.equal(pace(),1);
  tap('KeyC');body.reset(true);assert.equal(pace(true),.5);assert.equal(pace(),1);
  tap('KeyC');body.setModes(createBindings());assert.equal(pace(),1);
});

test('hold crouch suppresses sprint and never queues a toggle on release',()=>{
  const {press,tap,up,pace}=rig({toggleSprint:true});
  press('ControlLeft');tap('ShiftRight');assert.equal(pace(),.5);
  up('ControlLeft');assert.equal(pace(),1);
});

test('remapped toggle sprint survives stopping on foot, not a focus loss or session reset',()=>{
  const sim=createSim(),walk=traveler(sim),hatch=hatchRoute(sim,walk);
  const prefs=createBindings({toggleSprint:true,toggleCrouch:true});
  prefs.bind('ShiftLeft','KeyK');assert.equal(prefs.bind('KeyC','KeyG',true),'');assert.equal(prefs.resolve('KeyC'),'KeyG');
  sim.reset(true,true,true);walk.body.setModes(prefs);
  const step=()=>{for(let i=0;i<9;i++){sim.tick(1/60);hatch.step(1/60);}};
  const tap=k=>{walk.press(prefs.resolve(k),10);walk.release(prefs.resolve(k),800);};
  tap('KeyK');step();assert.ok(!walk.body.running);
  walk.press('KeyW');step();assert.ok(walk.body.running);
  walk.release('KeyW');step();assert.ok(!walk.body.running);
  walk.press('KeyW');step();assert.ok(walk.body.running);
  walk.cancel();walk.press('KeyW');step();assert.ok(!walk.body.running);
  tap('KeyG');step();assert.ok(walk.body.crouched);
  walk.reset();step();assert.ok(!walk.body.crouched);
});
