import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {createBindings} from './src/controls.js';
import {cyclePulse,inspectWeapon,updateInspection,viewImpulse} from './src/forgeMotion.js';
test('inspection is local and interruptible, never owns ammunition or aim',()=>{
  const bindings=createBindings();assert.equal(bindings.resolve('KeyI'),'KeyI');
  for(const action of ['aim','fire','reload','switch','sprint','melee','third','idle']){
    const sim=createSim();sim.reset(true,true,true);const {s,kit}=sim;
    s.kit.loaded.pistol=6;
    assert.equal(inspectWeapon(s),true);
    updateInspection(s,.4);assert.ok(s.inspection);
    if(action==='aim')s.kit.aiming=true;
    if(action==='fire')kit.trigger();
    if(action==='reload')kit.reload();
    if(action==='switch')kit.select(1);
    if(action==='sprint')s.outdoor.moveSpeed=4.75;
    if(action==='melee')s.melee={t:0};
    if(action==='third')s.thirdPerson=true;
    updateInspection(s,action==='idle'?4:.02);
    assert.ok(!s.inspection,action);
    assert.equal(s.kit.loaded.pistol,action==='fire'?5:6);
  }
});
test('bolt seats between shots, wrist checks after kick and then settles',()=>{
  assert.equal(cyclePulse(.1),0);
  assert.ok(cyclePulse(.018)>.95);
  for(const id of ['pistol','pistol2','rifle','smg']){
    assert.ok(viewImpulse(id,.027)>0);
    assert.ok(viewImpulse(id,.111)<0);
    assert.equal(viewImpulse(id,1.5),0);
  }
});

import {Object3D,Vector3} from 'three';
import {createKick,kick,settleHand} from './src/weapons.js';
import {reflexLens} from './src/forgeMotion.js';

test('SMG first three shots stay grouped, sustained fire walks up and recovery resets it',()=>{
  for(const hz of [30,60,120]){
    const s={kick:createKick(),kit:{aim:0},outdoor:{y:1.59}},k=s.kick.hand;
    const impulse=[];
    for(let n=0;n<10;n++){
      const v=k.vp;
      kick(s,'smg');
      impulse.push(k.vp-v);
      for(let j=0;j<hz/10;j++)settleHand(s.kick,1/hz);
    }
    assert.ok(impulse[2]/impulse[0]<1.04);
    assert.ok(impulse[8]/impulse[0]>1.64);
    for(let j=0;j<hz;j++)settleHand(s.kick,1/hz);
    const v=k.vp;
    kick(s,'smg');
    assert.ok(Math.abs((k.vp-v)/impulse[0]-1)<1e-6);
  }
});
test('SMG sight remains on the forward ray through a small recoil arc and clears on lowering',()=>{
  const smg=new Object3D(),part=new Object3D();part.name='Thompson_bolt';smg.add(part);
  const dot=reflexLens(smg),plate=smg.getObjectByName('smg.reflex'),u=plate.material.uniforms;
  for(const r of [0,.008,.021,-.01]){
    smg.rotation.set(r,.01,r*.3);
    smg.position.set(.005,-.077+r*.01,-.321);
    dot(1);assert.equal(u.lit.value,1);
    const uv=u.origin.value;
    assert.ok(Math.max(Math.abs(uv.x),Math.abs(uv.y))<.5);
    const p=plate.localToWorld(new Vector3(uv.x*.039,uv.y*.033,0));
    assert.ok(Math.hypot(p.x,p.y)<1e-6);
  }
  dot(0);assert.equal(u.lit.value,0);
});
