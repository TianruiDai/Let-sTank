import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {gunTypes,magSize,reloadPeriod,reserve} from '../src/kit.js';
import {traveler} from '../src/walk.js';
import {hatchRoute} from '../src/hatch.js';

function range(type,rounds=1){
  const sounds=[],notes=[];
  const sim=createSim(text=>notes.push(text),name=>sounds.push(name)),{s,kit}=sim;
  const k=s.kit,walk=traveler(sim),hatch=hatchRoute(sim,walk);
  k.active=0;k.slots=[type,'mag','mag',type==='rifle'?'smg':'rifle'];
  k.loaded[type]=rounds;k.rounds=[0,2,3,0];k.spares.smg=13;k.spares.rifle=3;k.spares.r99=5;k.spares.ak47=5;
  // Exercise finite ammunition even for range-only weapons, independently
  // of current unlocks. The accompanying two magazines are pistol ammo.
  Object.assign(k.spares,{pulse:5,forge:5,halo:5});
  s.external=true;s.outdoor.x=6;
  const advance=frames=>{
    for(let i=0;i<frames;i++){sim.tick(1/60);hatch.step(1/60);}
  };
  return {sim,s,k,kit,walk,advance,sounds,notes};
}
for(const gun of gunTypes)test(gun+' starts on the last shot and commits only available rounds at the deadline',()=>{
  const {kit,k,advance,sounds}=range(gun);
  const before=reserve(k);
  kit.trigger();
  assert.equal(k.reload,reloadPeriod(k));assert.equal(k.ammo,0);
  const end=Math.round(60*reloadPeriod(k));
  for(let i=1;i<end;i++){
    advance(1);
    const old=k.reload;kit.trigger();kit.reload();
    assert.ok(old>0);assert.equal(k.reload,old);
    assert.equal(reserve(k),before);assert.equal(k.ammo,0);
  }
  advance(1);
  assert.equal(k.ammo,Math.min(before,magSize(gun)));
  assert.equal(reserve(k),0);assert.equal(k.reload,0);
  if(gun.startsWith('pistol'))assert.deepEqual(k.slots.slice(1,3),[null,null]);
  assert.equal(sounds.filter(x=>x===gun).length,1);
  assert.equal(sounds.filter(x=>x==='clunk').length,1);
  assert.equal(sounds.filter(x=>x==='latch').length,1);
});

test('without reserve there is no reload loop or free ammunition',()=>{
  for(const gun of gunTypes){
    const {kit,k,s,advance,notes,sounds}=range(gun);
    k.slots[1]=k.slots[2]=null;k.rounds.fill(0);
    for(const id of gunTypes)k.spares[id]=0;
    kit.trigger();s.automatic=gun==='smg';advance(120);
    for(let i=0;i<20;i++)kit.trigger();
    advance(180);
    assert.equal(k.ammo,0);assert.equal(k.reload,0);
    assert.equal(sounds.filter(x=>x==='switch').length,1);
    assert.ok(notes.includes('弹药用尽 · 回车补给'));
  }
});

test('only the real sprint or jump interrupts, walking and crouching keep the exchange',()=>{
  for(const action of ['jump','sprint']){
    const {k,s,kit,walk,advance}=range('smg');
    kit.trigger();s.automatic=true;
    walk.press('ShiftLeft');advance(4);assert.ok(k.reload>0);
    walk.release('ShiftLeft');walk.press('KeyW');advance(10);
    walk.press('KeyC',0);walk.press('ShiftLeft');advance(8);
    assert.ok(k.reload>0&&walk.body.crouched&&!walk.body.running);
    walk.release('KeyC',450);
    if(action==='jump'){walk.release('ShiftLeft');walk.press('Space');}
    advance(1);
    assert.ok(action==='jump'?walk.body.airborne:walk.body.running);
    assert.equal(k.reload,0);assert.equal(s.automatic,false);
    walk.cancel();advance(140);
    assert.equal(k.ammo,0);assert.equal(reserve(k),13);
    kit.trigger();assert.equal(k.reload,reloadPeriod(k));
    advance(105);assert.equal(k.ammo,13);
  }
});

test('a partial reload can be interrupted with a live shot, but never bypasses the bolt',()=>{
  const {k,kit,advance}=range('rifle',4);
  kit.trigger();kit.reload();advance(12);kit.trigger();
  assert.equal(k.ammo,3);assert.ok(k.reload>0);
  advance(55);kit.trigger();
  assert.equal(k.ammo,2);assert.equal(k.reload,0);
  advance(160);assert.equal(reserve(k),3);assert.equal(k.ammo,2);
});

test('empty gun re-equips from scratch and pauses on a real bandage, emote or death',()=>{
  for(const action of ['heal','emote','down','knife']){
    const {s,sim,k,kit,advance}=range('pistol');
    kit.trigger();advance(40);kit.select(3);advance(60);
    assert.equal(k.loaded.pistol,0);assert.equal(reserve(k,'pistol'),5);
    kit.select(0);assert.equal(k.reload,reloadPeriod(k));
    advance(74);
    sim.health.start();assert.ok(k.reload>0,'full health does not interrupt');
    if(action==='heal'){sim.health.hurt(34);sim.health.start();assert.ok(s.bandage);}
    if(action==='emote'){s.emote='sad';s.emoteTime=3;}
    if(action==='down')sim.health.hurt(100);
    if(action==='knife')assert.ok(sim.press('KeyF'));
    advance(200);assert.equal(k.reload,0);
    assert.equal(k.loaded.pistol,0);assert.deepEqual(k.rounds,[0,2,3,0]);
  }
});

test('holding automatic fire resumes after the magazine seats, releasing prevents the next shot',()=>{
  for(const held of [false,true]){
    const {s,k,kit,advance}=range('smg',2);
    s.automatic=true;kit.trigger();advance(6);
    assert.equal(k.ammo,0);assert.equal(k.reload,reloadPeriod(k));
    advance(90);s.automatic=held;advance(15);
    assert.equal(k.ammo,13);advance(1);assert.equal(k.ammo,held?12:13);
  }
});
test('releasing aim during a reload suppresses automatic re-aim',()=>{
  for(const held of [false,true]){
    const {k,kit,advance}=range('pistol2');
    k.aiming=true;advance(24);assert.ok(k.aim>.98);
    kit.trigger();advance(20);assert.ok(k.aim<.02);
    k.aiming=held;advance(95);assert.ok(held?k.aim>.98:k.aim<.02);
  }
});

test('range-only long guns cannot consume unrelated carried pistol magazines',()=>{
  for(const gun of ['pulse','forge','halo']){
    const {s,kit}=createSim(),k=s.kit;
    k.slots[0]=gun;k.slots[1]='mag';k.rounds[1]=7;
    k.active=0;k.loaded[gun]=1;
    s.external=true;s.outdoor.x=6;
    assert.equal(reserve(k),0,gun);
    kit.trigger();kit.reload();kit.step(3);
    assert.equal(k.reload,0);assert.equal(k.ammo,0);
    assert.equal(k.rounds[1],7);
  }
});
