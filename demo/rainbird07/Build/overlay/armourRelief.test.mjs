import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterEscape,touches} from './src/range.js';
import {heightAt,passable} from './src/escapeMap.js';
import {stepOpposition} from './src/opposition.js';
import {sendArmour} from './src/armourRelief.js';

function stage(x,z,roles){
  const sim=createSim();sim.reset(true,true);const {s}=sim;enterEscape(s);
  Object.assign(s,{x,z});
  const r=s.range;
  const candidates=roles.map(role=>{
    const base=r.objects.find(o=>o.role===role&&o.hp>0);
    const tank=structuredClone(base);
    Object.assign(tank,{index:r.objects.length,x:2100+r.objects.length*8,z:0,hp:0});
    r.objects.push(tank);return tank;
  });
  const tanks=sendArmour(s,candidates,s,0,[s],6);
  for(const o of tanks)o.hp=o.max;
  return {s,r,tanks};
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function clear(s,o){
  for(const d of [-1.44,0,1.44]){
    const p={x:o.x+o.sn*d,z:o.z+o.c*d};
    assert.ok(passable(p.x,p.z,1.51));
    assert.ok(!s.range.objects.some(b=>b!==o&&touches(b,p,1.51)));
  }
  assert.equal(o.y,heightAt(o.x,o.z));
}

test('armour columns enter from fog on clear approaches to the city, forest, bridge and ford',()=>{
  for(const [x,z] of [[0,430],[-267,38],[-248,-277],[240,-271]]){
    const {s,tanks}=stage(x,z,['heavy','medium']);
    assert.equal(tanks.length,2,'approach '+[x,z]);
    assert.ok(dist(tanks[0],tanks[1])>6);
    for(const o of tanks){
      assert.ok(dist(o,s)>=88);assert.equal(o.ai.wave,6);assert.ok(o.ai.march);
      assert.ok(o.ai.profile);clear(s,o);
    }
  }
});
test('reinforcing armour brakes for damage and ceasefire, then drives to a live firing solution',()=>{
  const {s,r,tanks:[o]}=stage(0,430,['light']);assert.ok(o);
  const actions={hit(){},hurt(){},sound(){}},run=n=>{
    for(let i=0;i<n;i++)stepOpposition(s,1/60,actions);
  };
  const before={x:o.x,z:o.z};
  r.ceasefire=true;run(30);assert.equal(dist(o,before),0);
  r.ceasefire=false;o.modules.left.hp=0;run(30);assert.equal(dist(o,before),0);
  o.modules.left.hp=o.modules.left.max;
  for(let i=0;i<32&&!o.ai.shots;i++){
    const prev={x:o.x,z:o.z};
    run(60);assert.ok(dist(o,prev)<8);clear(s,o);
  }
  assert.ok(o.ai.shots>0);
  assert.ok(dist(o,before)>40);assert.ok(!o.ai.march);
});

test('dispersed crew can screen every approach; a failed deployment leaves the slot alone',()=>{
  const {s,r}=stage(0,430,[]);
  const o=r.objects.find(b=>b.kind==='tank'&&b.hp>0);
  const before=structuredClone(o);
  // The southern edge of the map closes the fourth side.
  const crew=[s,{x:0,z:363},{x:-65,z:411},{x:65,z:411}];
  assert.deepEqual(sendArmour(s,[o],s,0,crew,3),[]);
  assert.deepEqual(o,before);
});
