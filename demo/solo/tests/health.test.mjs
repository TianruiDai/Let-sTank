import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {visibleHull} from '../src/health.js';
import {sector} from '../src/expressions.js';
import {traveler} from '../src/walk.js';
import {hatchRoute} from '../src/hatch.js';

test('hull durability vanishes throughout both hatch transitions and outside',()=>{
  const sim=createSim(),{s}=sim,walk=traveler(sim),route=hatchRoute(sim,walk);
  sim.maintenance('left');assert.equal(visibleHull(s),75);
  route.guide();
  for(let i=0;i<125;i++){sim.tick(1/60);route.step(1/60);}
  route.interact();route.interact();
  for(let pass=0;pass<2;pass++){
    assert.ok(s.climb);
    while(s.climb){
      assert.equal(visibleHull(s),null);
      sim.tick(.05);route.step(.05);
    }
    if(!pass){
      assert.equal(visibleHull(s),null);route.interact();
    }
  }
  assert.equal(visibleHull(s),75);
  assert.equal(s.hp,100);
});
test('armour failure injures once, first aid never repairs armour',()=>{
  const {maintenance,s,health,tick,reset}=createSim();
  maintenance('armor');maintenance('armor');maintenance('engine');
  assert.deepEqual([s.hullHP,s.hp],[50,75]);
  health.start();tick(2);
  assert.deepEqual([s.hullHP,s.hp,s.bandage],[50,100,0]);
  reset();assert.deepEqual([s.hp,s.hullHP,s.hurt,s.bandage],[100,100,0,0]);
});
test('a held bandage can revive, cancelling or losing focus never completes the heal',()=>{
  const {health,tick,clear,s}=createSim();
  for(const a of [NaN,Infinity,0,-10])health.hurt(a);
  assert.equal(s.hp,100);
  health.hurt(999);assert.equal(s.hp,0);
  health.start();tick(1.9);clear();tick(.5);assert.equal(s.hp,0);
  health.start();tick(1.1);health.stop();tick(1);assert.equal(s.hp,0);
  health.start();tick(2);assert.equal(s.hp,50);
  health.start();tick(2);assert.equal(s.hp,100);
  health.start();assert.equal(s.bandage,0);
});
test('four failures block mounted weapons but leave the wrench accessible',()=>{
  const {s,use,maintenance,seat,press,tick}=createSim();
  for(const part of ['left','engine','armor','right'])maintenance(part);
  s.loaded=true;s.round='AP';use('fire');assert.equal(s.round,'AP');
  seat(2);press('Space');tick(.5);assert.equal(s.belt,100);
  seat(0);use('wrench');tick(.5);assert.equal(s.holding,'wrench');
});
test('emote sectors follow the pointer clockwise and expire independently of the seat',()=>{
  const {s,tick,reset}=createSim();
  assert.equal(sector(-5,10),-1);
  for(let i=0;i<6;i++)assert.equal(sector(90*Math.sin(i*Math.PI/3),-90*Math.cos(i*Math.PI/3)),i);
  s.emote='happy';s.emoteTime=3;tick(2.9);assert.equal(s.emote,'happy');
  tick(.1);assert.equal(s.emote,'idle');
  s.emote='sad';reset();assert.equal(s.emote,'idle');
});
