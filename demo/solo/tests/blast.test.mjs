import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {restoreScene,strike} from '../src/range.js';

function site(combat=false){
  const sim=createSim();
  sim.reset(true,combat);
  const {s}=sim;
  const locations=s.range.objects.slice();
  s.range.objects=[];
  const put=(kind,x,z)=>{
    const o=locations.splice(locations.findIndex(a=>a.kind===kind),1)[0];
    Object.assign(o,{x,y:0,z,yaw:0,c:1,sn:0});
    s.range.objects.push(o);return o;
  };
  const fire=(o,sound)=>strike(s.range,{object:o},{x:o.x,y:.55,z:o.z},'AP',sound);
  const foot=(x,z)=>{s.external=true;Object.assign(s.outdoor,{x,z});};
  return {s,sim,put,fire,foot};
}

test('one drum reaches crew on foot, escort, infantry, stores and the exposed track',()=>{
  const {s,sim,put,fire,foot}=site();
  foot(4.1,0);
  s.field.escort.push({x:4.8,z:0,hp:100,moving:true});
  const soldier=put('soldier',4,1),box=put('crate',5,-1);
  fire(put('drum',3,0));
  assert.equal(s.hp,0);
  assert.ok(s.field.escort[0].hp<100);
  assert.equal(soldier.hp,0);assert.equal(box.hp,0);
  assert.equal(s.testFire,false);
  assert.ok(s.modules.right.hp<100&&s.hullHP<100);
  assert.equal(s.modules.left.hp,100);
  s.holding='wrench';sim.health.start();sim.health.step(2);
  assert.equal(s.hp,50);
});
test('steel shields the crew, but a second blast can break the front plate',()=>{
  const {s,put,fire}=site();
  fire(put('drum',0,-4));
  assert.equal(s.hp,100);assert.ok(s.modules.armor.hp<50);
  fire(put('drum',0,-4));
  assert.equal(s.damage.armor,true);assert.equal(s.hp,75);
});
test('a wall stops the current wave, a second wave travels through the breach',()=>{
  const {s,put,fire,foot}=site();
  foot(10,-3.5);
  const wall=put('wall',10,-2);
  fire(put('drum',10,0));
  assert.equal(s.hp,100);assert.ok(wall.hp<wall.max);
  fire(put('drum',10,0));
  assert.ok(s.hp<100&&s.hp>0);
});
test('drum, cache and drum detonate exactly once each, including the last beyond the original radius',()=>{
  const {put,fire}=site();
  const chain=[put('drum',10,0),put('cache',13,0),put('drum',16,0)];
  const sounds=[];
  for(const obj of chain)fire(obj,id=>sounds.push(id));
  assert.deepEqual(chain.map(o=>o.hp),[0,0,0]);
  assert.equal(sounds.filter(id=>id==='blast').length,3);
});
test('explosions reach an exposed enemy track but stop at the opposite side of a tank',()=>{
  const {put,fire,s,foot}=site();
  const tank=put('tank',14,0);
  foot(15.58,0);
  fire(put('drum',10.5,0));
  assert.ok(tank.hp<tank.max&&tank.modules.left.hp<tank.modules.left.max);
  assert.equal(tank.modules.right.hp,tank.modules.right.max);assert.equal(s.hp,100);
});
test('restoring a live scene keeps ceasefire and connects new drums to the same vehicle',()=>{
  const {s,fire}=site(true);
  s.range.ceasefire=true;
  assert.equal(restoreScene(s),true);
  assert.ok(s.range.ceasefire&&s.range.combat);
  const drum=s.range.objects.find(o=>o.kind==='drum');
  Object.assign(drum,{x:3,z:0});fire(drum);
  assert.ok(s.modules.right.hp<100);
});
