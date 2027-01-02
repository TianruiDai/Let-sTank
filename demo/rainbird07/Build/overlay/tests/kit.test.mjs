import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim.js';
import { traveler } from '../src/walk.js';
import { hatchRoute, bySide } from '../src/hatch.js';
import { atDesk } from '../src/panel.js';
import { armed, capacity, reserve } from '../src/kit.js';

function cabin(...items) {
  const sim=createSim(), {s,kit}=sim, walk=traveler(sim), hatch=hatchRoute(sim,walk);
  function advance(seconds) {
    for(let i=0;i<Math.round(seconds*60);i++){
      sim.tick(1/60);
      hatch.step(1/60);
    }
  }
  function armory() {
    walk.go('armory');
    advance(2);
    assert.equal(atDesk(walk,s),'armory');
  }
  function exit() {
    hatch.guide();
    advance(2);
    assert.ok(hatch.under());
    if(!s.hatch)hatch.interact();
    hatch.interact();
    advance(1.6);
    assert.ok(s.external&&s.climb&&!armed(s));
    const before=s.kit.ammo;
    kit.trigger();
    assert.equal(s.kit.ammo,before);
    advance(1.5);
    assert.ok(!s.climb&&s.external&&bySide(s.outdoor));
  }
  armory();
  items.forEach(id=>sim.use(id));
  return {sim,s,walk,hatch,advance,armory,exit,kit,k:s.kit};
}

test('four pockets are independent of the shell rack and returning gear frees its own slot',()=>{
  const {s,k,sim,kit}=cabin('mag','pistol','pistol','mag','mag','mag');
  assert.deepEqual(k.slots,['mag','pistol','mag','mag']);
  assert.equal(k.active,1);
  assert.equal(reserve(k),3*capacity);
  const rack=s.slots.slice();
  kit.select(2);
  kit.putAway();
  assert.deepEqual(k.slots,['mag','pistol',null,'mag']);
  assert.equal(reserve(k),2*capacity);
  sim.use('mag');
  assert.equal(k.slots[2],'mag');
  kit.select(1);
  kit.putAway();
  sim.use('mag');
  sim.use('pistol');
  assert.deepEqual(k.slots,['mag','mag','mag','mag']);
  assert.equal(reserve(k),4*capacity);
  kit.select(3);kit.putAway();sim.use('pistol');
  assert.deepEqual(k.slots,['mag','mag','mag','pistol']);
  assert.equal(reserve(k),3*capacity);
  assert.deepEqual(s.slots,rack);
  assert.equal(s.seat,0);
});

test('only a carried pistol can be drawn on leaving the hatch',()=>{
  for(const items of [[],['mag'],['mag','pistol']]){
    const {s,k,kit,exit,hatch,advance}=cabin(...items);
    if(items.length)kit.select(0);
    kit.trigger();
    assert.equal(k.ammo,capacity);
    exit();
    const hasGun=items.includes('pistol');
    assert.equal(armed(s),hasGun);
    kit.trigger();
    assert.equal(k.ammo,capacity-Number(hasGun));
    assert.equal(s.field.effects.length,Number(hasGun));
    hatch.interact();
    assert.ok(s.climb&&!armed(s));
    advance(3);
    assert.ok(hatch.under()&&!s.external&&!s.climb);
    kit.trigger();
    assert.equal(k.ammo,capacity-Number(hasGun));
    assert.deepEqual(k.slots.filter(Boolean),items);
  }
});

test('trigger cooldown, empty fire and timed reload conserve ammunition',()=>{
  const {s,kit,k,exit,advance}=cabin('pistol','mag');
  exit();
  kit.reload();
  assert.equal(k.reload,0);
  for(let i=0;i<capacity;i++){
    kit.trigger();
    kit.trigger();
    assert.equal(k.ammo,capacity-i-1);
    assert.ok(k.kick>0);
    advance(.3);
  }
  advance(.5);
  kit.trigger();
  assert.equal(k.ammo,0);
  assert.equal(s.field.effects.length,0);
  const remaining=k.reload;
  assert.ok(remaining>0&&remaining<.5);
  kit.reload();
  assert.equal(k.reload,remaining);
  advance(.25);
  assert.ok(k.reload>0);
  kit.trigger();
  assert.equal(k.ammo,0);
  assert.equal(reserve(k),capacity);
  advance(.8);
  assert.equal(k.ammo,capacity);
  assert.equal(reserve(k),0);
  assert.deepEqual(k.slots,['pistol',null,null,null]);
  kit.trigger();
  kit.reload();
  assert.equal(k.reload,0);
  assert.equal(k.ammo,capacity-1);
});

test('choosing a spare uses that pocket first and only the cabin resupplies it',()=>{
  const {s,k,sim,kit,exit,hatch,advance,armory}=cabin('pistol','mag','mag');
  exit();
  kit.trigger();
  kit.select(2);
  advance(1.5);
  assert.deepEqual(k.rounds,[0,capacity,capacity-1,0]);
  assert.equal(k.ammo,capacity);
  kit.trigger();
  sim.use('ammo');
  sim.use('mag');
  kit.putAway();
  assert.equal(k.ammo,capacity-1);
  assert.equal(reserve(k),2*capacity-1);
  assert.ok(armed(s));
  kit.reload();
  advance(.4);
  hatch.interact();
  assert.equal(k.reload,0);
  advance(3);
  armory();
  assert.equal(k.ammo,capacity-1);
  assert.equal(reserve(k),2*capacity-1);
  sim.use('ammo');
  assert.deepEqual(k.rounds,[0,capacity,capacity,0]);
  assert.equal(k.ammo,capacity);
});

test('clearing focus releases aim and movement, and reset cancels pending reloads',()=>{
  const {sim,s,k,kit,exit,advance,walk}=cabin('pistol','mag');
  exit();
  k.aiming=true;
  walk.press('KeyW');
  walk.press('ShiftLeft');
  advance(.3);
  assert.ok(k.aim>.9&&walk.body.running);
  const {x,z}=s.outdoor;
  // Same simulation and movement cleanup as the blur handler in main.js.
  sim.clear();
  walk.cancel();
  advance(.5);
  assert.ok(!k.aiming&&k.aim<.01&&!walk.body.running);
  assert.deepEqual([s.outdoor.x,s.outdoor.z],[x,z]);
  assert.equal(k.ammo,capacity);
  kit.trigger();
  kit.reload();
  assert.ok(k.reload&&s.field.effects.length);
  sim.reset();
  walk.reset();
  advance(2);
  assert.deepEqual(s.kit,createSim().s.kit);
  assert.deepEqual(s.field.effects,[]);
  assert.ok(!s.external&&!s.hatch&&!armed(s));
});
