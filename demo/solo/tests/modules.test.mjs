import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {moduleInfo} from '../src/modules.js';
import {parts} from '../src/repair.js';

const weapons=['barrel','mg'];
const ids=['left','right','engine','armor',...weapons];
function check(s,id,variant,hp){
  const info=moduleInfo(s,id),maxHP=variant==='plus'?150:100;
  const state=hp===0?'broken':hp===maxHP?'intact':'worn';
  assert.deepEqual([s.modules[id].variant,s.modules[id].hp],[variant,hp],id);
  assert.deepEqual([info.variant,info.hp,info.maxHP,info.state],[variant,hp,maxHP,state],id);
  assert.ok(Math.abs(info.ratio-hp/maxHP)<1e-8,id);
  assert.equal(s.damage[id],hp===0,id);
}

test('each vehicle owns its equipment and damage, reset restores all six stock parts',()=>{
  const a=createSim(),b=createSim();
  for(const id of ids){
    assert.equal(a.fit(id,'plus'),true);
    check(a.s,id,'plus',150);
    check(b.s,id,'stock',100);
  }
  a.hit('engine',30);a.maintenance('right');
  b.hit('left',20);
  check(a.s,'left','plus',150);
  check(b.s,'engine','stock',100);
  check(b.s,'right','stock',100);
  a.reset();
  for(const id of ids)check(a.s,id,'stock',100);
  assert.deepEqual([a.s.fault,a.s.hullHP],[false,100]);
  check(b.s,'left','stock',80);
  assert.deepEqual([b.s.fault,b.s.hullHP],[true,95]);
});

test('weapon wear and failure need repairs without reducing hull durability',()=>{
  for(const id of weapons){
    const {s,hit,maintenance,fit}=createSim();
    hit(id,20);
    check(s,id,'stock',80);
    assert.deepEqual([s.fault,s.hullHP],[true,100]);
    assert.equal(fit(id,'plus'),false);
    maintenance(id);
    check(s,id,'stock',0);
    assert.deepEqual([s.fault,s.hullHP],[true,100]);
    hit('engine',20);
    assert.equal(s.hullHP,95);
    for(const other of weapons)if(other!==id)check(s,other,'stock',100);
  }
});

test('fitting requires an idle player with empty hands in a stopped, powered-down tank',()=>{
  const {s,fit,reset}=createSim();
  for(const busy of [
    {external:true},{seat:1},{climb:{}},{holding:'wrench'},{motion:{}},{work:'refill'},
    {speed:1},{speed:-1},{engine:true},{hp:0},{bandage:.5}
  ]){
    reset();Object.assign(s,busy);
    assert.equal(fit('engine','plus'),false,JSON.stringify(busy));
    check(s,'engine','stock',100);
  }
  reset();
  assert.equal(fit('engine','plus'),true);
  check(s,'engine','plus',150);
  assert.equal(fit('engine','stock'),true);
  check(s,'engine','stock',100);
});

test('wear blocks swapping only the affected part, with equal weight per module in hull HP',()=>{
  const {s,fit,hit,maintenance}=createSim();
  for(const amount of [NaN,Infinity,-Infinity,0,-5])hit('left',amount);
  check(s,'left','stock',100);
  assert.deepEqual([s.fault,s.hullHP],[false,100]);
  hit('left',20);
  assert.deepEqual([s.fault,s.hullHP],[true,95]);
  assert.equal(fit('left','plus'),false);
  check(s,'left','stock',80);
  assert.equal(fit('right','plus'),true);
  hit('right',30);
  assert.equal(fit('right','stock'),false);
  check(s,'right','plus',120);
  assert.equal(s.hullHP,90);
  maintenance('right');
  assert.equal(fit('right','stock'),false);
  check(s,'right','plus',0);
  assert.equal(s.hullHP,70);
  hit('left',999);
  check(s,'left','stock',0);
  assert.equal(s.hullHP,50);
  check(s,'engine','stock',100);
  check(s,'armor','stock',100);
});

test('exterior wrench repairs both wear and breakage to the fitted maximum in three seconds',()=>{
  for(const damage of [30,150]){
    const {s,fit,hit,repair,tick}=createSim();
    fit('right','plus');hit('right',damage);
    const t=parts.right;
    Object.assign(s.outdoor,{x:t.x+.6,z:t.z,yaw:-Math.PI/2,pitch:Math.atan2(t.y-s.outdoor.y,.6)});
    s.holding='wrench';
    assert.equal(repair.begin(),false);
    s.external=true;s.holding=null;
    assert.equal(repair.begin(),false);
    s.holding='wrench';
    assert.ok(repair.begin());
    tick(2);repair.cancel();tick(1);
    check(s,'right','plus',150-damage);
    assert.ok(repair.begin());
    tick(2.99);
    check(s,'right','plus',150-damage);
    tick(.01);
    check(s,'right','plus',150);
    assert.deepEqual([s.fault,s.hullHP,s.holding],[false,100,'wrench']);
  }
});

function drive(upgrades,wear,key,seconds){
  const sim=createSim();
  for(const id of upgrades)assert.ok(sim.fit(id,'plus'));
  for(const id of wear)sim.hit(id,60);
  sim.seat(1);sim.press(key);
  for(let frame=0;frame<seconds*60;frame++)sim.tick(1/60);
  return sim;
}

test('the upgraded engine trades fuel for speed, wear reduces speed and failure cuts ignition',()=>{
  const stock=drive([],[],'KeyW',8).s;
  const upgraded=drive(['engine'],[],'KeyW',8).s;
  const {s,hit,tick,use}=drive(['engine'],['engine'],'KeyW',8);
  assert.ok(upgraded.speed>stock.speed&&upgraded.fuel<stock.fuel);
  assert.ok(s.speed>0&&s.speed<upgraded.speed);
  hit('engine',100);tick(.25);
  assert.deepEqual([s.engine,s.speed],[false,0]);
  use('ignition');tick(.25);
  assert.deepEqual([s.engine,s.speed],[false,0]);
});

test('each upgraded track improves turning and partial wear reduces turning without immobilizing',()=>{
  const turn=(upgrades,wear)=>Math.abs(drive(upgrades,wear,'KeyD',1).s.yaw);
  const stock=turn([],[]);
  for(const track of ['left','right']){
    const upgraded=turn([track],[]),worn=turn([track],[track]);
    assert.ok(upgraded>stock);
    assert.ok(worn>0&&worn<upgraded);
  }
});

test('armor hurts the crew only on the breaking hit, with less injury behind upgraded armor',()=>{
  for(const plus of [false,true])for(const outside of [false,true]){
    const {s,hit,fit}=createSim();
    if(plus)fit('armor','plus');
    s.external=outside;
    hit('armor',plus?149:99);
    assert.equal(s.hp,100);
    hit('armor',1);
    const hp=outside?100:plus?90:75;
    assert.equal(s.hp,hp);
    s.external=false;hit('armor',100);
    assert.equal(s.hp,hp);
    check(s,'armor',plus?'plus':'stock',0);
  }
  const {s,fit,maintenance}=createSim();
  fit('armor','plus');maintenance('armor');maintenance('armor');
  assert.equal(s.hp,90);
});
