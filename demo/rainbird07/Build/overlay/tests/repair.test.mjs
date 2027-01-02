import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {traveler} from '../src/walk.js';
import {hatchRoute} from '../src/hatch.js';
import {hullScale} from '../src/scale.js';
import {armed,capacity,reserve} from '../src/kit.js';

const track=(side=1)=>({x:2.32*side,y:1.59,z:0,yaw:-side*Math.PI/2,pitch:-Math.PI/4});

function setup(){
  const sim=createSim(),{s,kit,use}=sim,walk=traveler(sim),hatch=hatchRoute(sim,walk);
  function step(frames){
    for(let i=0;i<frames;i++){sim.tick(1/60);hatch.step(1/60);}
  }
  function grab(id){
    use(id);step(24);
    assert.equal(s.motion,null);
  }
  function outside(){
    hatch.guide();step(120);
    assert.ok(hatch.under());
    if(!s.hatch)hatch.interact();
    hatch.interact();step(180);
    assert.ok(s.external&&!s.climb);
  }
  return {sim,s,kit,use,walk,hatch,step,grab,outside};
}

test('walk from the toolbox through the hatch, fix the track and drive away',()=>{
  const {sim,s,use,kit,walk,hatch,step,grab,outside}=setup();
  walk.go('tools');step(120);
  use('tools');
  assert.deepEqual([s.fault,s.faultSide],[true,1]);
  grab('wrench');
  sim.repair.begin();
  assert.equal(s.work,'');
  kit.select(2);
  assert.deepEqual([s.holding,...s.kit.slots],[null,null,null,'wrench',null,null,null]);
  outside();
  // Walk from the right-hand landing spot to the middle of the track.
  s.outdoor.yaw=-Math.PI/2;
  walk.press('KeyD');step(21);walk.release('KeyD');
  walk.press('KeyW');step(11);walk.release('KeyW');
  s.outdoor.pitch=-Math.PI/4;
  sim.repair.begin(); // The tool is still in a pocket.
  assert.equal(s.work,'');
  kit.select(2);
  assert.equal(s.holding,'wrench');
  hatch.interact();
  assert.ok(!s.climb&&s.external);
  sim.repair.begin();step(90);
  assert.ok(s.fault&&s.work==='repair'&&Math.abs(s.progress-.5)<1e-8);
  step(90);
  assert.deepEqual([s.fault,s.work,s.progress,s.holding],[false,'',0,'wrench']);
  hatch.interact();
  assert.ok(!s.climb);
  kit.select(1);
  hatch.interact();step(180);
  assert.ok(!s.external&&!s.climb&&hatch.under());
  assert.equal(s.kit.slots[1],'wrench');
  walk.press('KeyC',0);walk.go('drive');step(200);walk.release('KeyC',3300);
  assert.ok(walk.enter(1));
  sim.press('KeyW');step(45);
  assert.ok(s.speed>0&&s.z<0);
});

test('a stowed wrench never respawns on the hook and X cannot discard it',()=>{
  const {s,kit,use,grab,step}=setup();
  grab('wrench');kit.select(3);
  kit.putAway();use('wrench');step(24);
  assert.deepEqual([s.holding,s.kit.slots[3],s.loose.length],[null,'wrench',0]);
  kit.select(3);
  assert.deepEqual([s.holding,s.kit.slots[3]],['wrench',null]);
  use('tools');step(24);
  assert.ok(!s.fault&&!s.holding&&!s.work);
  grab('wrench');
  assert.equal(s.holding,'wrench');
});

test('quick stow finishes a grab once and a return animation cannot refill a second slot',()=>{
  const {s,kit,use,step}=setup();
  use('slot0');kit.select(0);
  assert.deepEqual([s.motion,s.holding,s.slots[0],s.kit.slots[0]],[null,null,null,'AP']);
  kit.select(0);use('slot0');
  assert.ok(s.motion.reverse);
  kit.select(1);step(24);
  assert.deepEqual(s.kit.slots,[null,null,null,null,null,null]);
  assert.deepEqual(s.slots,['AP','HE','AP','HE']);
});

test('AP and HE have one owner across pockets, loading, firing and refill',()=>{
  const {s,kit,use,grab,step}=setup();
  grab('slot0');kit.select(3);
  grab('slot1');kit.select(0);
  assert.deepEqual(s.kit.slots,['HE',null,null,'AP',null,null]);
  kit.putAway();use('rack');step(90);
  assert.deepEqual(s.slots,[null,null,'AP','HE']);
  assert.deepEqual(s.kit.slots,['HE',null,null,'AP',null,null]);
  kit.select(0);use('breech');step(15);kit.select(1);
  assert.deepEqual([s.work,s.holding,s.kit.slots[1]],['load','HE',null]);
  step(60);
  assert.equal(s.round,'HE');
  use('fire');
  assert.equal(s.round,null);
  kit.select(3);use('slot1');step(24);
  assert.deepEqual(s.slots,[null,'AP','AP','HE']);
  assert.deepEqual(s.kit.slots,[null,null,null,null,null,null]);
  use('rack');step(80);
  assert.deepEqual(s.slots,['AP','AP','AP','HE']);
});

test('full or invalid pockets never overwrite carried equipment or lose the held shell',()=>{
  const {s,kit,use,grab}=setup();
  use('pistol');use('mag');
  grab('wrench');kit.select(3);
  grab('slot0');kit.select(2);
  grab('slot1');
  for(const index of [0,1,2,3,-1,1.5,6]){
    kit.select(index);
    assert.equal(s.holding,'HE');
    assert.deepEqual(s.kit.slots,['pistol','mag','AP','wrench',null,null]);
    assert.equal(reserve(s.kit),capacity);
  }
  grab('slot1');
  assert.equal(s.slots[1],'HE');
});

test('a pistol can travel with the wrench and shells, but cannot fire through either',()=>{
  const {s,kit,use,grab,outside,hatch,step}=setup();
  use('pistol');use('mag');
  grab('wrench');kit.select(2);
  grab('slot1');kit.select(3);
  outside();
  assert.ok(armed(s));
  for(const [index,item] of [[2,'wrench'],[3,'HE']]){
    kit.select(index);
    assert.equal(s.holding,item);
    assert.ok(!armed(s));
    kit.trigger();kit.reload();
    assert.deepEqual([s.kit.ammo,s.kit.reload],[capacity,0]);
    hatch.interact();
    assert.equal(s.climb,null);
    kit.select(index);
    assert.deepEqual([s.holding,s.kit.slots[index]],[null,item]);
    kit.select(0);assert.ok(armed(s));
  }
  kit.trigger();
  assert.equal(s.kit.ammo,capacity-1);
  kit.reload();step(90);
  assert.equal(s.kit.ammo,capacity);
  assert.equal(reserve(s.kit),capacity-1);
  assert.deepEqual(s.kit.slots,['pistol','mag','wrench','HE',null,null]);
});

function byTrack(){
  const rig=setup(),{s,kit,use,grab}=rig;
  use('tools');grab('wrench');kit.select(0);
  s.external=true;Object.assign(s.outdoor,track());
  kit.select(0);
  return rig;
}

test('a repair needs solid footing, works while crouched and keeps the wrench in hand',()=>{
  const {s,sim,walk,kit,step}=byTrack();
  walk.press('Space');step(2);walk.release('Space');
  assert.ok(s.outdoor.airborne);
  sim.repair.begin();
  assert.equal(s.work,'');
  step(60);
  walk.press('KeyC',0);step(30);
  assert.ok(walk.body.crouched&&!s.outdoor.airborne);
  s.outdoor.pitch=-.22;
  sim.repair.begin();step(30);
  kit.select(1);
  assert.deepEqual([s.work,s.holding,s.kit.slots[1]],['repair','wrench',null]);
  step(150);
  assert.ok(!s.fault&&!s.work);
});

test('repair requires the damaged side in reach and under the crosshair, alternating right then left',()=>{
  const {sim,s,use,step,kit}=byTrack();
  for(const side of [1,-1]){
    assert.equal(s.faultSide,side);
    for(const miss of [track(-side),{x:side*8,pitch:-.17},{z:5},{yaw:0},{pitch:.4}]){
      Object.assign(s.outdoor,track(side),miss);
      sim.repair.begin();step(3);
      assert.deepEqual([s.work,s.progress,s.fault],['',0,true]);
    }
    Object.assign(s.outdoor,track(side));
    sim.repair.begin();step(180);
    assert.ok(!s.fault);
    sim.repair.begin();
    assert.equal(s.work,'');
    if(side===1){
      kit.select(0);s.external=false;
      use('tools');
      s.external=true;kit.select(0);
    }
  }
});

for(const reason of ['release','blur','turn away','walk away']){
  test(reason+' cancels track work and the next attempt takes the full three seconds',()=>{
    const {sim,s,step}=byTrack();
    sim.repair.begin();step(110);
    assert.ok(s.progress>.5&&s.progress<1);
    if(reason==='release')sim.repair.cancel();
    if(reason==='blur')sim.clear();
    if(reason==='turn away')s.outdoor.yaw=Math.PI/2;
    if(reason==='walk away')s.outdoor.x=10;
    step(1);
    assert.deepEqual([s.work,s.progress,s.fault,s.holding],['',0,true,'wrench']);
    Object.assign(s.outdoor,track());step(90);
    assert.equal(s.work,'');
    sim.repair.begin();step(179);
    assert.ok(s.fault&&s.work==='repair');
    step(1);sim.repair.cancel();
    assert.deepEqual([s.work,s.progress,s.fault,s.holding],['',0,false,'wrench']);
  });
}

test('reset removes pending repairs, carried items and the alternating side history',()=>{
  const {sim,s,kit,use,step,grab,outside,walk}=setup();
  const initial=structuredClone(s);
  use('tools');use('pistol');
  grab('slot1');kit.select(1);
  grab('wrench');kit.select(2);
  outside();
  Object.assign(s.outdoor,track());kit.select(2);
  sim.repair.begin();step(90);
  assert.equal(s.work,'repair');
  sim.reset();walk.reset();
  assert.deepEqual(s,initial);
  step(200);use('tools');
  assert.deepEqual([s.fault,s.faultSide,s.progress],[true,1,0]);
});

test('a protruding broken track leaves room to see and repair the coupling',()=>{
  const {s,walk,sim,step}=byTrack();
  const p=s.outdoor;
  walk.press('KeyW');step(40);walk.release('KeyW');
  assert.ok(p.x>2.09&&p.x<2.2);
  p.pitch=Math.atan2(.72*hullScale-p.y,p.x-1.53*hullScale);
  sim.repair.begin();step(180);
  assert.ok(!s.fault);
  walk.press('KeyW');step(20);walk.release('KeyW');
  assert.ok(p.x<2);
});

test('a carried sidearm stays holstered when heading out for a repair and toggles by slot',()=>{
  const {s,sim,use,grab,kit,outside}=setup();
  use('tools');use('pistol');grab('wrench');kit.select(3);
  outside();
  assert.ok(!armed(s));
  kit.select(0);assert.ok(armed(s));
  kit.select(0);assert.ok(!armed(s));
  kit.select(3);assert.equal(s.holding,'wrench');
  kit.trigger();
  assert.equal(s.kit.ammo,capacity);
  assert.equal(sim.repair.begin(),false);
});
