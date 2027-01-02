import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createSim} from '../src/sim.js';
import {armed,ammoFor,gunTypes,rackGuns,slotCount,gunOnRack,magSize,reloadPeriod,reserve,weaponFov} from '../src/kit.js';
import {makeLongArm} from '../src/longarm.js';
import {buildArms} from '../src/arms.js';
import {traveler} from '../src/walk.js';
import {hatchRoute} from '../src/hatch.js';

function load(...types){
  const sounds=[],sim=createSim(()=>{},key=>sounds.push(key));
  const {s,kit}=sim,k=s.kit,walk=traveler(sim),hatch=hatchRoute(sim,walk);
  const advance=seconds=>{
    for(let n=0;n<Math.round(seconds*60);n++){
      sim.tick(1/60);hatch.step(1/60);
    }
  };
  // Equip legacy weapons directly for finite-ammo regression coverage. Only
  // rackGuns can enter through a real cabin interaction.
  for(const t of types){
    if(t==='mag'||rackGuns.includes(t))sim.use(t);
    else {
      assert.ok(gunTypes.includes(t));
      const slot=k.slots.indexOf(null);assert.notEqual(slot,-1);
      k.slots[slot]=t;k.active=slot;
    }
  }
  return {sim,s,k,kit,hatch,advance,sounds};
}

test('four physical rack hooks, independent rounds, no fifth item or duplicate',()=>{
  const {sim,s,k,kit,advance}=load(...rackGuns,'pistol','mag');
  assert.equal(slotCount,4);assert.equal(k.rounds.length,4);
  assert.deepEqual(k.slots,rackGuns);
  assert.equal(new Set(k.slots).size,4);
  for(const type of gunTypes)assert.equal(gunOnRack(s,type),false);
  kit.trigger();assert.equal(ammoFor(k,'pistol'),7);
  s.external=true;
  for(const [i,type] of rackGuns.entries()){
    if(k.active!==i)kit.select(i);
    kit.trigger();kit.trigger();
    assert.equal(ammoFor(k,type),magSize(type)-1);
    kit.select(i);assert.equal(armed(s),false);
    kit.select(i);kit.trigger();
    assert.equal(ammoFor(k,type),magSize(type)-1);
  }
  advance(2);
  s.external=false;
  const last=rackGuns.at(-1);
  kit.putAway();assert.equal(k.slots[3],null);
  assert.equal(gunOnRack(s,last),true);
  for(const t of gunTypes.filter(t=>!rackGuns.includes(t))){
    sim.use(t);assert.equal(k.slots[3],null);
    assert.equal(gunOnRack(s,t),false);
  }
  sim.use(last);assert.equal(k.ammo,magSize(last)-1);
  sim.use('ammo');assert.deepEqual(gunTypes.map(t=>ammoFor(k,t)),[7,30,5,7,30,30,27,8,12]);
});

test('selected long gun follows the player through the hatch and holsters on return',()=>{
  const {s,k,kit,hatch,advance}=load('pistol','rifle','r99');
  kit.select(1);
  hatch.guide();advance(2);hatch.interact();hatch.interact();advance(3);
  assert.ok(s.external&&armed(s));
  assert.equal(k.active,1);assert.equal(k.ammo,5);
  kit.select(2);kit.trigger();kit.reload();assert.ok(k.reload);
  hatch.interact();advance(3);
  assert.ok(!s.external&&!armed(s));
  assert.equal(k.reload,0);assert.equal(ammoFor(k,'r99'),29);
});

test('automatic fire obeys cooldown; switching or interruption does not create ammunition',()=>{
  const {sim,s,k,kit,advance}=load('pistol','mag','rifle','smg');
  s.external=true;
  for(let n=0;n<180;n++){kit.trigger();sim.tick(1/60);}
  assert.equal(k.ammo,0);assert.ok(s.field.effects.length);
  kit.reload();advance(.5);kit.select(2);advance(2);
  assert.equal(k.ammo,5);assert.equal(ammoFor(k,'smg'),0);
  assert.equal(reserve(k,'smg'),90);
  kit.select(3);kit.reload();advance(reloadPeriod(k));
  assert.equal(k.ammo,30);assert.equal(reserve(k),60);
  assert.equal(reserve(k,'pistol'),7);
  assert.equal(reserve(k,'rifle'),20);
  sim.use('ammo');assert.equal(reserve(k),60);
  s.external=false;sim.use('ammo');assert.equal(reserve(k),90);
});

test('bolt action lowers the scope, cycles once and returns to aim when held',()=>{
  const {s,kit,k,advance,sounds}=load('rifle');
  s.external=true;
  assert.equal(weaponFov(k),76);
  k.aiming=true;advance(1);assert.ok(Math.abs(Math.atan(Math.tan(76*Math.PI/360)/8)*360/Math.PI-weaponFov(k))<.001);
  kit.trigger();advance(.5);kit.trigger();
  assert.equal(k.ammo,4);assert.ok(k.aim<.1);
  advance(.6);assert.ok(k.aim>.75);
  assert.deepEqual(sounds.slice(-3),['rifle','bolt','lock']);
  kit.trigger();assert.equal(k.ammo,3);
  kit.reload();advance(reloadPeriod(k));
  assert.equal(k.ammo,5);assert.equal(reserve(k),18);
});

test('either pistol can use shared spare magazines and retains its own rounds',()=>{
  const {s,k,kit,advance}=load('pistol','mag','pistol2');
  s.external=true;
  kit.trigger();kit.select(1);advance(1.5);
  assert.equal(k.active,2);assert.equal(k.ammo,7);assert.equal(reserve(k),6);
  kit.select(0);kit.trigger();
  assert.equal(k.ammo,6);assert.equal(ammoFor(k,'pistol2'),7);
  s.hp=0;advance(.4);kit.trigger();assert.equal(k.ammo,6);
  s.hp=25;s.bandage=.01;kit.trigger();assert.equal(k.ammo,6);
});

test('R-99 and AK-47 run at their own full-auto cadence without inventing rounds',()=>{
  const {sim,s,k,kit,advance}=load('r99','ak47');
  s.external=true;
  const fire=(index,seconds)=>{
    kit.select(index);s.automatic=true;
    const before=k.ammo;
    advance(seconds);
    const used=before-ammoFor(k,k.slots[index]);
    s.automatic=false;kit.select(index);
    return used;
  };
  const fast=fire(0,1),heavy=fire(1,1);
  assert.ok(fast>=14&&fast<=17,fast);
  assert.ok(heavy>=9&&heavy<=11,heavy);
  assert.ok(fast>heavy);
  assert.equal(ammoFor(k,'r99'),30-fast);
  assert.equal(ammoFor(k,'ak47'),30-heavy);
  assert.ok(ammoFor(k,'pistol')===7&&ammoFor(k,'smg')===30&&ammoFor(k,'rifle')===5);
});

test('rack and hands use shared finite meshes with independent moving parts',()=>{
  for(const type of ['rifle','smg','r99','ak47']){
    const a=makeLongArm(type),b=makeLongArm(type);
    assert.equal(a.children[0].geometry,b.children[0].geometry);
    assert.notEqual(a.children[1],b.children[1]);
    const {s,k,kit,advance}=load(type);
    const camera=new T.PerspectiveCamera(),render=buildArms(camera,()=>new T.Group());
    s.external=true;kit.trigger();
    for(let frame=0;frame<28;frame++){
      if(frame===10)kit.reload();
      advance(.1);render(s,.1,s.outdoor);
      camera.updateMatrixWorld(true);
      camera.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
      assert.ok(camera.getObjectByName(type).visible);
    }
    k.aiming=true;advance(1);render(s,1,s.outdoor);
    assert.equal(camera.getObjectByName('crew.arms').visible,type!=='rifle');
  }
});
