import {equipDrill} from '../src/drill.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {footClear,footPosition,nearGate} from '../src/range.js';
import {traceVehicle} from '../src/impacts.js';

function practice(){
  const sim=createSim(),s=sim.s;
  sim.reset(true,true,true);s.combatLive=true;
  return {...sim,r:s.range,d:s.range.drill,run(seconds){
    for(let i=0;i<Math.round(seconds*60);i++)sim.tick(1/60);
  }};
}

test('practice opens on foot with four weapons, bounded lanes and no invisible vehicle',()=>{
  const {s,r,reset}=practice();
  assert.equal(s.external,true);
  assert.deepEqual(s.kit.slots,['pulse','forge','halo','r99']);
  assert.equal(footPosition(s).z,0);
  assert.equal(nearGate(s),false);
  assert.ok(footClear(s,0,-16));
  assert.ok(!footClear(s,17,-16)&&!footClear(s,0,-75)&&!footClear(s,0,-11));
  assert.ok(!traceVehicle(s,{x:0,y:1,z:0},{x:0,y:1,z:30}));
  assert.equal(r.objects.filter(o=>o.kind==='soldier').length,10);
  reset(true,true);
  assert.ok(!s.external&&!s.range.drill&&s.range.combat);
  assert.ok(!s.kit.slots.includes('rifle'));
});

test('scoring separates misses, paper rings and kills, respawns rotate and do not reset score',()=>{
  const {s,r,d,kit,run}=practice();
  r.ceasefire=true;
  assert.ok(equipDrill({s,kit},['pistol','smg','rifle','pistol2'],2));kit.trigger();
  const o=r.objects[0];
  assert.equal(o.hp,0);
  assert.equal(d.lethal,true);
  run(3.2);
  assert.ok(o.hp===100&&Math.abs(o.x)>1);
  const paper=r.objects.find(o=>o.kind==='paper'&&o.x>0);
  s.outdoor.yaw=Math.atan2(6,7);
  s.outdoor.pitch=Math.atan2(1.46-s.outdoor.y,Math.hypot(6,7));
  kit.trigger();
  assert.equal(paper.marks.length,1);
  assert.ok(Math.hypot(paper.marks[0].x,paper.marks[0].y)<.01);
  assert.match(r.feedback,/10 环/);
  assert.equal(d.lethal,false);
  run(1.2);s.outdoor.pitch=1;kit.trigger();
  assert.deepEqual([d.shots,d.hits,d.kills],[3,2,1]);
});

test('ceasefire leaves enemies moving, combat resumes and incoming shots hurt the shooter',()=>{
  const {s,r,run}=practice();
  const soldiers=r.objects.filter(o=>o.kind==='soldier');
  r.ceasefire=true;run(9);
  assert.ok(soldiers.every(o=>o.stride>1&&!o.ai.shots));
  assert.equal(s.hp,100);
  r.ceasefire=false;run(40);
  assert.ok(soldiers.some(o=>o.ai.shots>0));
  assert.ok(s.hp<100||r.drill.lives>1);
});

test('unlimited practice ammunition never requires a magazine swap, death restores the current weapon',()=>{
  const {s,d,r,kit,run,health}=practice();
  assert.ok(equipDrill({s,kit},['pistol','smg','rifle','pistol2'],1));
  s.kit.spares.smg=0;s.kit.loaded.smg=1;kit.trigger();kit.reload();assert.equal(s.kit.reload,0);
  run(1);assert.equal(s.kit.ammo,30);
  run(.8);assert.equal(s.kit.ammo,30);
  health.hurt(100);run(2.1);assert.equal(s.hp,0);
  run(.4);
  assert.equal(s.hp,100);
  assert.deepEqual([d.lives,d.shots,s.kit.active],[2,1,1]);
  assert.ok(r.opposition.grace>3.7);
  assert.equal(r.incoming.length,0);
});
