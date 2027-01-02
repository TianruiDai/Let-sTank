import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterEscape,strike,touches,moveRange} from './src/range.js';
import {wireHit} from './src/wire.js';

function approach(){
 const sim=createSim(),{s}=sim;sim.reset(true,true);enterEscape(s);
 const r=s.range,o=r.objects.find(o=>o.role==='tangle'&&Math.abs(o.x)<.1&&o.z>325);
 assert.ok(o,'first checkpoint');
 Object.assign(s,{x:o.x,z:o.z+8,external:true,seat:0,yaw:0,speed:0,holding:'wrench'});
 Object.assign(s.outdoor,{x:0,z:-6.4,y:1.59,yaw:0,pitch:-.54});
 return {s,r,o,sim};
}
test('wire spans the approach, stops the hull and resists both cannon rounds',()=>{
 const {s,r,o}=approach();
 for(const gun of ['AP','HE','mg','rifle'])strike(r,{object:o},{x:o.x,y:o.y+.6,z:o.z},gun);
 assert.equal(o.hp,o.max);
 const prev={x:s.x,z:o.z+4,yaw:0};
 s.external=false;s.speed=10;s.z=o.z+3.6;moveRange(s,prev,()=>{});
 assert.equal(s.z,prev.z);assert.equal(s.speed,0);
});
test('a dismounted mechanic can stop, restart and open a lane without spending a repair part',()=>{
 const {s,r,o,sim}=approach(),a=sim.repair,parts=r.run.parts;
 assert.equal(wireHit(s),o);
 s.holding=null;assert.equal(a.begin(),false);
 s.holding='wrench';s.outdoor.airborne=true;assert.equal(a.begin(),false);
 s.outdoor.airborne=false;
 assert.equal(a.begin(),true);a.step(1);a.cancel();assert.equal(s.progress,0);assert.ok(o.hp);
 assert.equal(a.begin(),true);s.outdoor.yaw=2;a.step(.1);assert.equal(s.work,'');
 s.outdoor.yaw=0;assert.equal(a.begin(),true);a.step(3.95);assert.ok(o.hp);a.step(.05);
 assert.equal(s.work,'');assert.equal(s.holding,'wrench');assert.equal(r.run.parts,parts);
 for(const v of r.objects.filter(x=>x.fence===o.fence)){assert.equal(v.hp,0);assert.ok(!touches(v,v,1.75));}
 assert.ok(r.objects.some(x=>x.role==='tangle'&&x.fence!==o.fence&&x.hp));
 s.external=false;const prev={x:s.x,z:o.z+4,yaw:0};
 s.speed=4;s.z=o.z+3.6;moveRange(s,prev,()=>{});assert.notEqual(s.z,prev.z);
});
test('a cleared garrison stays cleared on cut, interruption and completion',()=>{
  const {s,r,o,sim}=approach(),guards=r.objects.filter(b=>b.guard===o.fence);
  assert.equal(guards.length,7);
  for(const enemy of guards){assert.ok(enemy.hp>0);enemy.hp=0;}
  const roster=()=>r.objects.filter(b=>b.kind==='soldier'&&b.hp).map(b=>b.index);
  const before=roster();
  for(const duration of [1,4]){
    assert.ok(sim.repair.begin());assert.deepEqual(roster(),before);
    sim.repair.step(duration);sim.repair.cancel();assert.deepEqual(roster(),before);
  }
  assert.ok(!o.hp&&!s.work);
});
