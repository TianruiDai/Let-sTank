import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera} from 'three';
import {buildArms} from '../src/arms.js';
import {createSim} from '../src/sim.js';
import {reloadPeriod} from '../src/kit.js';

function rig(type){
  const {s,kit,tick}=createSim();
  // Exercise the finite-ammo animation independent of the initial rack roster.
  s.kit.slots[0]=type;s.kit.active=0;
  if(type.startsWith('pistol'))kit.take('mag');
  s.external=true;
  const camera=new PerspectiveCamera(76,16/9,.021,18);
  const update=buildArms(camera,()=>new Group());
  const gun=camera.getObjectByName(({pistol:'sidearm',pistol2:'sidearm.heavy'})[type]??type);
  const clip=gun.getObjectByName(type==='smg'?'smg.magazine':'sidearm.magazine');
  const bolt=gun.getObjectByName('rifle.bolt');
  const cases=()=>camera.getObjectsByProperty('name','ejected').filter(o=>o.visible);
  const frame=()=>{tick(1/60);update(s,1/60,s.outdoor);};
  function advance(seconds){for(let n=Math.round(seconds*60);n>0;n--)frame();}
  advance(.35);
  return {s,kit,gun,clip,bolt,cases,frame,advance};
}

test('the last shot still cycles and ejects when the magazine change starts on that shot',()=>{
  for(const type of ['pistol','pistol2','smg']){
    const {s,kit,clip,cases,frame,advance}=rig(type);
    s.kit.loaded[type]=1;
    kit.trigger();frame();
    assert.ok(s.kit.reload>0);
    assert.equal(cases().length,1);
    advance(reloadPeriod(s.kit)/2);
    assert.ok(clip.position.y<-.12);
    assert.equal(cases().length,0);
    const low=clip.position.y;
    kit.interrupt();frame();
    assert.ok(clip.position.y>low&&clip.position.y<low*.75,'magazine returns smoothly');
    advance(.16);
    assert.equal(clip.position.length(),0);
    assert.equal(cases().length,0);
    assert.equal(s.kit.ammo,0);
    kit.trigger();frame();
    assert.ok(s.kit.reload>0);
    assert.equal(cases().length,0,'an empty click only resumes loading');
  }
});

test('a shot interrupts a half-full reload immediately while the hand returns to the fore-end',()=>{
  const {s,kit,gun,clip,cases,frame,advance}=rig('smg');
  s.kit.loaded.smg=10;
  kit.reload();advance(.82);
  const before=gun.quaternion.clone();
  kit.trigger();frame();
  assert.equal(s.kit.ammo,9);
  assert.equal(s.kit.reload,0);
  assert.equal(cases().length,1);
  assert.ok(clip.position.y<-.16);
  assert.ok(before.angleTo(gun.quaternion)<.2);
  advance(.2);
  assert.equal(clip.position.length(),0);
  assert.equal(s.kick.hand.count,1);
});

test('the last scoped shot opens one bolt and ejects one case, even if the reload is interrupted',()=>{
  const {s,kit,bolt,cases,frame,advance}=rig('rifle');
  s.kit.aiming=true;advance(.45);
  s.kit.loaded.rifle=1;
  kit.trigger();frame();
  assert.equal(cases().length,0);
  advance(.5);
  assert.ok(bolt.position.z>.08&&bolt.position.z<=.093);
  assert.equal(cases().length,1);
  kit.interrupt();
  advance(.7);
  assert.equal(bolt.position.z,0);
  assert.equal(cases().length,0);
  kit.trigger();advance(.58);
  assert.ok(bolt.position.z>.08);
  assert.equal(cases().length,0,'no fresh cartridge to eject');
});
