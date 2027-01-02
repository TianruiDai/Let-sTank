import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterEscape,touches,footPosition,advanceRange} from './src/range.js';
import {stepOpposition} from './src/opposition.js';
import {passable,heightAt} from './src/escapeMap.js';
import {captureRange,applyRange} from './src/crewRange.js';
import {createCrewHost} from './src/crewHost.js';
import {salvage} from './src/escapeSupply.js';

const actions={sound(){},hit(){},hurt(){}};
const setup=()=>{
  const sim=createSim();sim.reset(true,true);const {s}=sim;enterEscape(s);
  return s;
};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function tick(s,n){
  for(let i=0;i<n;i++){
    advanceRange(s.range,1/60,actions.sound);stepOpposition(s,1/60,actions);
  }
}
const living=(r,k)=>r.objects.filter(o=>o.kind===k&&o.hp);
const wave=(r,n)=>r.objects.filter(o=>o.ai?.wave===n);

test('reinforcements follow active combat time only, staying out of view until they march in',()=>{
  const s=setup(),r=s.range,count=r.objects.length;
  assert.equal(living(r,'tank').length,24);assert.equal(living(r,'soldier').length,206);
  for(const o of r.objects.filter(b=>b.mobile&&b.hp)){
    assert.ok(passable(o.x,o.z,.36));
    assert.ok(!r.objects.some(b=>b!==o&&touches(b,o,.36)));
  }
  r.ceasefire=true;tick(s,91*60);assert.equal(living(r,'soldier').length,206);
  r.ceasefire=false;tick(s,50*60-1);assert.equal(living(r,'soldier').length,206);
  tick(s,1);
  const first=wave(r,1);
  assert.equal(first.length,8);assert.equal(living(r,'soldier').length,214);
  for(const o of first){
    assert.ok(dist(o,s)>87&&passable(o.x,o.z,.36));
    assert.equal(o.y,heightAt(o.x,o.z));assert.ok(!o.ai.seen&&!o.ai.shots);
    assert.ok(!r.objects.some(q=>q!==o&&touches(q,o,.36)));
  }
  tick(s,23*60);
  assert.ok(first.some(o=>o.stride>30&&o.ai.shots),'attackers must reach firing range');
  tick(s,27*60);assert.equal(wave(r,2).filter(o=>o.kind==='soldier').length,10);
  assert.equal(wave(r,2).filter(o=>o.kind==='tank').length,1);assert.equal(r.objects.length,count);
  r.run.failed=true;tick(s,91*60);assert.equal(wave(r,3).length,0);
});

test('a wiped wave stays lootable once per body, recycling only after the crew has left',()=>{
  const s=setup(),r=s.range,m=r.opposition.relief;
  const next=()=>{m.elapsed=50-1/60;tick(s,1);};
  const count=r.objects.length;
  next();const first=wave(r,1);
  assert.equal(first.length,8);
  for(const o of first){o.hp=0;o.fall=1;o.ai.engaged=true;}
  const [body]=first;
  const before=s.kit.spares.smg;
  Object.assign(s,{seat:0,external:true});
  Object.assign(s.outdoor,{x:body.x-s.x,z:body.z-s.z});
  salvage(s);salvage(s);
  assert.equal(s.kit.spares.smg,before+15);assert.ok(r.run.looted[body.index]);
  tick(s,1);r.opposition.time+=100;
  for(let i=2;i<=4;i++){
    next();assert.ok(wave(r,i).some(o=>o.kind==='soldier'));
    assert.equal(body.hp,0);assert.ok(r.run.looted[body.index]);
  }
  s.external=false;
  // Once the crew moves on the old corpse may be reused after fresher
  // reserves, without extending the entity list or carrying its looted flag.
  Object.assign(s,{x:0,z:-190});
  for(let i=5;i<=10&&!body.hp;i++)next();
  assert.ok(body.hp===body.max&&body.ai.wave>=5&&!body.death);
  assert.ok(!r.run.looted[body.index]);
  assert.equal(count,r.objects.length);assert.ok(dist(s,body)>87);
});

test('the host schedules one squad for four crew, and a late join sees the same soldiers',()=>{
  const host=createCrewHost('escape');
  const keys=['host','scout','driver','gunner'];
  for(const k of keys)host.join(k,k);
  const s=host.tank.s,r=s.range;
  const scout=host.members.get('scout').s;
  scout.external=true;Object.assign(scout.outdoor,{x:0,z:-80});
  const m=r.opposition.relief;
  m.elapsed=50-1/60;
  host.tick(1/60);assert.equal(m.wave,0,'staging lobby is under ceasefire');
  r.ceasefire=false;host.tick(1/60);
  const attackers=wave(r,1),guest=setup();
  assert.equal(attackers.length,8);
  for(const o of attackers)assert.ok(dist(o,s)>87&&dist(o,footPosition(scout))>87);
  const frame=JSON.parse(JSON.stringify(host.snapshot()('driver')));
  assert.ok(applyRange(guest,frame.range));
  assert.deepEqual(captureRange(guest),frame.range);
  assert.equal(guest.range.opposition.relief.wave,0,'guest has no independent wave clock');
  for(const o of attackers){
    const p=guest.range.objects[o.index];
    assert.ok(dist(p,o)<.001);assert.equal(p.hp,o.hp);
  }
});
function mixed(soldiers){
  const squads=new Map();
  for(const o of soldiers){
    assert.ok(o.squad);if(!squads.has(o.squad))squads.set(o.squad,[]);
    squads.get(o.squad).push(o.role);
  }
  for(const [name,roles] of squads){
    assert.ok(roles.length>=7,name);
    assert.deepEqual([...new Set(roles)].sort(),['gunner','rifle','sniper'],name);
  }
}
test('field and checkpoint squads, then every relief tier, are mixed and seven or more',()=>{
  mixed(living(setup().range,'soldier'));
  for(const [n,inf,tank,air] of [[1,8,0,0],[2,10,1,0],[3,12,1,0],[4,14,1,1],[5,16,2,1],[6,18,2,2],[20,18,2,2]]){
    const s=setup(),r=s.range,m=r.opposition.relief;
    m.wave=n-1;m.elapsed=50-1/60;tick(s,1);
    for(let i=0;i<6&&m.pending;i++){m.pending.retry=0;tick(s,1);}
    const count=k=>wave(r,n).filter(o=>o.kind===k);
    assert.deepEqual(['soldier','tank','plane'].map(k=>count(k).length),[inf,tank,air],'tier '+n);
    mixed(count('soldier'));
  }
});

test('six increasing orders draw only on fresh reserves before recycling',()=>{
  const s=setup(),r=s.range,m=r.opposition.relief;
  const roster=living(r,'soldier').map(o=>o.index);
  const previous=new Set(roster);
  for(const [i,size] of [8,10,12,14,16,18].entries()){
    // Move the crew to an open approach. Leave all earlier soldiers
    // marching so none can be reassigned to fill missing roles.
    Object.assign(s,{x:0,z:[430,207,126,-190,-355,-430][i]});
    m.elapsed=50-1/60;tick(s,1);
    for(let retry=0;retry<6&&m.pending;retry++){m.pending.retry=0;tick(s,1);}
    const people=wave(r,i+1).filter(o=>o.kind==='soldier');
    assert.equal(people.length,size,'wave '+(i+1));
    mixed(people);
    for(const o of people){assert.ok(o.reserve&&!previous.has(o.index));previous.add(o.index);}
  }
  assert.equal(previous.size,roster.length+78);
});
