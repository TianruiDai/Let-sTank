import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {traveler} from '../src/walk.js';
import {hatchRoute} from '../src/hatch.js';
import {damagePart,immobile,parts,reach,targets,trackHit,trackName,visibleTarget} from '../src/repair.js';

// Real interaction poses in hull-relative metres. The rear faces +Z.
const positions={left:[-2.5,0],right:[2.5,0],armor:[0,-4.15],engine:[0,4.15]};
function face(s,id,y=1.59){
  const t=parts[id],[x,z]=positions[id];
  const yaw=Math.atan2(t.x-x,z-t.z),pitch=Math.atan2(t.y-y,Math.hypot(t.x-x,t.z-z));
  Object.assign(s.outdoor,{x,y,z,yaw,pitch});
}

test('stack four failures, repair in arbitrary order and return every HP exactly once',()=>{
  const {s,maintenance,repair,tick,reset}=createSim();
  assert.equal(s.hullHP,100);
  for(const [i,id] of Object.keys(positions).entries()){
    maintenance(id);
    assert.equal(damagePart(s,id),false);
    assert.equal(s.hullHP,75-i*25);
    assert.equal(targets(s).length,i+1);
  }
  assert.equal(damagePart(s,'invalid'),false);
  assert.equal(s.hullHP,0);
  assert.ok(s.fault&&immobile(s));
  s.external=true;s.holding='wrench';
  for(const [i,id] of ['right','engine','left','armor'].entries()){
    face(s,id,i%2?.98:1.59);
    const t=trackHit(s);
    assert.equal(t.id,id);
    assert.ok(t.near&&t.aimed&&visibleTarget(s,t));
    assert.equal(trackName(s),parts[id].name);
    assert.ok(repair.begin());
    tick(2.99);
    assert.equal(s.hullHP,i*25);
    tick(.01);
    assert.equal(s.hullHP,(i+1)*25);
    assert.ok(!s.damage[id]&&!s.work&&!s.repairId);
    assert.equal(s.holding,'wrench');
    assert.equal(immobile(s),i<2);
    assert.equal(s.fault,i<3);
    assert.equal(repair.begin(),false);
  }
  assert.deepEqual(targets(s),[]);
  assert.equal(trackHit(s),null);
  reset();
  assert.ok(!s.fault&&!s.repairId&&!immobile(s));
  assert.equal(s.hullHP,100);
});

for(const id of Object.keys(positions)){
  test(id+' requires the proper exterior face, reticle, wrench, footing and range',()=>{
    const {s,maintenance,repair,tick}=createSim();
    maintenance(id);
    const t=parts[id];
    face(s,id);
    s.holding='wrench';
    assert.equal(repair.begin(),false);
    s.external=true;
    for(const change of [
      {holding:null},{climb:{}},{speed:1},{hp:0},{bandage:.4},{seat:1}
    ]){
      const key=Object.keys(change)[0],value=s[key];
      Object.assign(s,change);
      assert.equal(repair.begin(),false);
      s[key]=value;
    }
    const p=s.outdoor;
    for(const miss of [
      {x:t.x+(reach+.3)*t.nx,z:t.z+(reach+.3)*t.nz},
      {x:t.x-.4*t.nx,z:t.z-.4*t.nz,yaw:p.yaw+Math.PI},
      {yaw:p.yaw+Math.PI},{pitch:1.33},{airborne:true}
    ]){
      face(s,id);p.airborne=false;
      assert.ok(repair.begin());
      tick(1.5);
      Object.assign(p,miss);
      tick(.05);
      assert.deepEqual([s.work,s.repairId,s.progress,s.hullHP],['',null,0,75]);
      assert.equal(repair.begin(),false);
    }
  });
}

test('turning to another live socket cannot transfer work between components',()=>{
  const {s,maintenance,repair,tick,reset}=createSim();
  maintenance('armor');maintenance('engine');
  s.external=true;s.holding='wrench';face(s,'armor');
  assert.ok(repair.begin());
  tick(2.5);
  face(s,'engine');
  tick(.5);
  assert.deepEqual([s.work,s.progress,s.repairId,s.hullHP],['',0,null,50]);
  repair.begin();tick(1);
  reset();
  assert.deepEqual([s.work,s.progress,s.repairId,s.hullHP,targets(s)],['',0,null,100,[]]);
});

test('armor alone permits driving; either track arrests travel; engine failure cuts ignition',()=>{
  const sim=createSim(),{s,seat,use,press,tick,reset}=sim;
  for(const id of ['armor','left','right','engine']){
    reset();seat(1);press('KeyW');tick(.25);
    assert.ok(s.engine&&s.speed>0);
    damagePart(s,id);
    tick(.25);
    if(id==='armor')assert.ok(s.speed>0);
    else assert.ok(s.brake&&s.speed===0);
    if(id==='engine'){
      assert.equal(s.engine,false);
      use('ignition');
      assert.equal(s.engine,false);
    }
  }
});

test('one wrench and one hatch trip suffice to walk the full circuit and repair all four sites',()=>{
  const sim=createSim(),{s,kit,repair}=sim,walk=traveler(sim),hatch=hatchRoute(sim,walk);
  function frames(n){
    for(let i=0;i<n;i++){sim.tick(1/60);hatch.step(1/60);}
  }
  walk.go('tools');frames(120);
  for(const id of Object.keys(positions))sim.maintenance(id);
  assert.equal(s.hullHP,0);
  sim.use('wrench');frames(24);kit.select(0);
  hatch.guide();frames(120);hatch.interact();hatch.interact();frames(180);
  assert.ok(s.external&&!s.climb);
  kit.select(0);
  const p=s.outdoor;
  function walkTo([x,z]){
    p.yaw=Math.atan2(x-p.x,p.z-z);
    walk.press('KeyW');
    for(let i=0;i<180&&Math.hypot(x-p.x,z-p.z)>.04;i++)frames(1);
    walk.release('KeyW');frames(12);
    assert.ok(Math.hypot(x-p.x,z-p.z)<.05,'path blocked at '+[p.x,p.z]);
  }
  function service(id){
    walkTo(positions[id]);
    const t=parts[id];
    p.yaw=Math.atan2(t.x-p.x,p.z-t.z);
    p.pitch=Math.atan2(t.y-p.y,Math.hypot(t.x-p.x,t.z-p.z));
    assert.ok(repair.begin());
    assert.equal(s.repairId,id);
    frames(180);
    assert.ok(!s.damage[id]&&s.holding==='wrench');
  }
  service('right');walkTo([2.5,-4.15]);
  service('armor');walkTo([-2.5,-4.15]);
  service('left');walkTo([-2.5,4.15]);
  service('engine');walkTo([2.5,4.15]);
  walkTo(positions.right);
  kit.select(0);hatch.interact();frames(150);
  assert.deepEqual([s.hullHP,s.external,s.fault,s.kit.slots[0]],[100,false,false,'wrench']);
});
