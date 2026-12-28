import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {strike,traceRange,touches} from '../src/range.js';

function setup(){
  const sounds=[];
  const sim=createSim(undefined,id=>sounds.push(id));
  sim.reset(true,true);
  const {s}=sim,r=s.range;
  s.combatLive=true;
  const by=kind=>r.objects.filter(o=>o.kind===kind);
  function run(seconds){
    for(let i=0;i<Math.round(seconds*60);i++)sim.tick(1/60);
  }
  function only(...active){
    // Keep the collision scene intact while isolating one weapon.
    for(const o of r.objects)if(o.ai&&!active.includes(o))o.ai=null;
  }
  function inject(type,x,z,vz=60,y=1,source=-1){
    r.incoming.push({p:{x,z,y},v:{x:0,y:0,z:vz},source,type,age:0});
  }
  return {sim,s,r,by,run,only,inject,sounds};
}

test('live range needs explicit activation, starts with a steady target and preserves actor identities',()=>{
  const {s,r,by,run}=setup();
  const tank=by('tank')[0],plane=by('plane')[0],inf=by('soldier')[0];
  const scene=structuredClone(r.objects);
  s.combatLive=false;run(2);
  assert.deepEqual(r.objects,scene);
  s.combatLive=true;run(2);
  assert.equal(s.hullHP,100);
  assert.equal(tank.z,-34);assert.equal(tank.x,0);
  assert.ok(Math.abs(tank.turret)>.1);
  assert.ok(inf.stride>0&&by('tank')[1].stride>0);
  assert.ok(plane.y>4&&Math.abs(plane.z-scene[plane.index].z)>1);
  assert.ok(r.objects.every((o,i)=>o.index===i&&Math.abs(o.c-Math.cos(o.yaw))<1e-8));
  s.combatLive=false;
  const snapshot=structuredClone(r.objects);
  run(1);assert.deepEqual(r.objects,snapshot);
});

test('enemy gun gives a warning and the launched round can miss a displaced tank',()=>{
  for(const dodge of [false,true]){
    const {s,r,by,run,only}=setup(),gun=by('tank')[0];
    only(gun);run(5.4);
    assert.match(r.warning,/敌炮/);
    assert.equal(s.hullHP,100);assert.equal(r.incoming.length,0);
    run(1.1);
    assert.equal(r.incoming[0]?.type,'shell');
    assert.equal(s.hullHP,100);
    if(dodge)s.x=7;
    run(.8);
    assert.equal(s.hullHP<100,!dodge);
    assert.equal(s.hp,100);
  }
});

test('broken weapons stop firing, a turret jam holds azimuth, mobility kills do not disable the gun',()=>{
  for(const id of ['left','right','engine','barrel','turret']){
    const {s,by,run,only,sounds}=setup(),gun=by('tank')[0];
    only(gun);
    gun.modules[id].hp=0;gun.modules.mg.hp=0;
    if(id==='turret')gun.modules.engine.hp=0; // A moving hull could still point the jammed tube.
    run(9);
    if(id==='turret')assert.equal(gun.turret,0);
    const moving=id==='barrel';
    assert.equal(gun.stride>0,moving);
    assert.equal(sounds.includes('enemyGun'),!['turret','barrel'].includes(id));
    assert.equal(s.hullHP<100,!['turret','barrel'].includes(id));
  }
});

test('bow gun has its own flash, damage and disable switch even without a working main gun',()=>{
  const {s,by,run,only}=setup(),gun=by('tank')[0];
  only(gun);Object.assign(gun,{z:-22,yaw:0,c:1,sn:0});
  gun.modules.engine.hp=gun.modules.barrel.hp=0;
  gun.ai.secondary=0;run(.05);
  assert.ok(gun.mgFlash>0);assert.equal(gun.flash,0);
  run(1);assert.ok(s.hullHP<100);
  gun.modules.mg.hp=0;
  const shots=gun.ai.shots;run(9);assert.equal(gun.ai.shots,shots);
});

test('both aircraft bank, make strafing passes, damage the hull and fall when shot down',()=>{
  const {s,r,by,run,only,sounds}=setup(),planes=by('plane');
  only(...planes);run(1);
  for(const o of planes){
    assert.ok(o.y>4&&Math.abs(o.roll)>.01);
    assert.equal(touches(o,o,.3),false);
    const id=traceRange(r,{x:o.x,y:o.y+7,z:o.z},{x:o.x,y:o.y-3,z:o.z})?.object;
    assert.equal(id,o);
  }
  run(13);assert.ok(s.hullHP<100);
  assert.ok(planes.every(o=>o.ai.shots>0));
  assert.ok(sounds.includes('flyby'));
  for(const o of planes)strike(r,{object:o},{x:o.x,y:o.y+1,z:o.z},'AP');
  const fired=planes.map(o=>o.ai.shots);
  assert.ok(planes.every(o=>!o.hp&&o.y>0));
  run(7);
  assert.ok(planes.every(o=>o.y===0&&o.speed===0));
  assert.deepEqual(planes.map(o=>o.ai.shots),fired);
  assert.ok(sounds.filter(name=>name==='blast').length>=2);
});

test('infantry use real projectiles and stop firing at a downed player',()=>{
  const {s,by,run,only,sounds}=setup(),inf=by('soldier')[0];
  only(inf);
  s.external=true;Object.assign(s.outdoor,{x:5,z:-4});
  run(4);assert.equal(s.hp,100);
  run(19);assert.ok(s.hp<100&&sounds.includes('enemyRifle'));
  s.hp=0;const n=inf.ai.shots;run(7);
  assert.equal(inf.ai.shots,n);
});

test('hatch grace, crouch, solid cover and the hull stop incoming small arms',()=>{
  const {s,run,only,inject}=setup();
  only();s.external=true;Object.assign(s.outdoor,{x:0,z:5});
  inject('rifle',0,9,-60);run(.1);assert.equal(s.hp,100);
  run(4);
  inject('rifle',0,-12);run(.4);assert.equal(s.hp,100);
  assert.equal(s.hullHP,100);
  Object.assign(s.outdoor,{x:4,z:-12});
  inject('rifle',4,-19);run(.2);assert.equal(s.hp,100);
  s.outdoor.y=.92;inject('rifle',4,-13,60,1.4);run(.1);assert.equal(s.hp,100);
  s.outdoor.y=1.59;inject('rifle',4,-13,60,1.4);run(.1);assert.ok(s.hp<100);
});

test('incoming shells detonate fuel drums and trigger their neighbours',()=>{
  const {by,run,only,inject,r}=setup();
  only();
  const [a,b]=by('drum');
  inject('shell',a.x,a.z+2,-60,.65);run(.1);
  assert.equal(a.hp,0);assert.equal(b.hp,0);
  assert.equal(r.incoming.length,0);
  assert.ok(r.events.filter(e=>e.kind==='blast').length>=2);
});

test('holding fire preserves patrol and crash progression but clears warnings and enemy bullets',()=>{
  const {r,s,run,by,sounds}=setup();
  run(5.3);assert.ok(r.warningTime>0);
  r.ceasefire=true;sounds.length=0;
  const plane=by('plane')[0],soldier=by('soldier')[1],walked=soldier.stride;
  plane.hp=0;run(11);
  assert.equal(plane.y,0);assert.ok(soldier.stride>walked);
  assert.equal(r.warningTime,0);assert.equal(r.incoming.length,0);
  assert.equal(s.hullHP,100);assert.equal(s.hp,100);
  assert.ok(!sounds.some(name=>name.startsWith('enemy')));
  r.ceasefire=false;run(9);
  assert.ok(sounds.includes('enemyGun'));
});

// Move just the selected soldier to a clear test lane. All other actors
// remain as potential obstructions but their AI will not run.
function specialist(role){
  const ctx=setup(),{s,by,only}=ctx;
  const pair=by('soldier').filter(o=>o.role===role);
  assert.equal(pair.length,2);
  const [o]=pair;
  only(o);
  Object.assign(o,{x:48,z:37,yaw:Math.PI,c:-1,sn:0});
  Object.assign(o.ai,{homeX:o.x,homeZ:o.z,delay:6});
  s.external=true;
  Object.assign(s.outdoor,{x:48,z:6,y:1.59});
  return {...ctx,o};
}

test('sniper flash precedes a deliberate shot, loses lock behind cover and disappears on death',()=>{
  const {s,r,o,by,run}=specialist('sniper');
  run(5.2);
  assert.ok(o.glint>.5&&o.glint<1);
  assert.match(r.warning,/狙击/);assert.equal(o.ai.shots,0);
  const wall=by('wall')[0];
  Object.assign(wall,{x:48,z:12});
  run(1);assert.equal(o.glint,0);assert.equal(o.ai.shots,0);
  wall.hp=0;run(2);assert.equal(o.ai.shots,0);
  run(.5);assert.equal(r.incoming[0]?.type,'sniper');
  run(.5);assert.equal(s.hp,78);
  run(7);assert.equal(o.ai.shots,1);
  o.hp=0;run(4);assert.equal(o.glint,0);assert.equal(o.ai.shots,1);
});

test('infantry gunner shoots six-round bursts with increasing dispersion and a reload pause',()=>{
  const {sim,r,o,run}=specialist('gunner');
  run(5);
  const misses=[];
  for(let i=0;i<180;i++){
    sim.tick(1/60);
    if(misses.length<o.ai.shots){
      const {p,v,type}=r.incoming.at(-1);
      assert.equal(type,'mg');
      misses.push(Math.abs(p.x+v.x*(6-p.z)/v.z-48));
    }
  }
  assert.equal(misses.length,6);
  assert.ok(Math.max(...misses.slice(3))>Math.max(...misses.slice(0,3)));
  run(4);assert.equal(o.ai.shots,6);
  run(3);assert.ok(o.ai.shots>6);
});

test('enemy direct hits use the on-foot damage profile and preserve the hit grace period',()=>{
  for(const [type,loss] of [['rifle',10],['sniper',22],['mg',5],['shell',24]]){
    const {s,only,run,inject}=setup();
    only();s.external=true;Object.assign(s.outdoor,{x:4,z:-12});run(4.1);
    inject(type,4,-13);run(.1);assert.equal(s.hp,100-loss,type);
    inject(type,4,-13);run(.1);assert.equal(s.hp,100-loss,type);
  }
});

test('only vehicle guns and shells damage the struck vehicle module',()=>{
  const {s,only,run,inject,by}=setup();
  only();
  function front(type,kind){
    inject(type,0,-5,60,1,by(kind)[0].index);run(.1);
  }
  for(const type of ['rifle','sniper','mg'])front(type,'soldier');
  assert.equal(s.modules.armor.hp,100);
  front('mg','tank');assert.equal(s.modules.armor.hp,97.5);
  front('mg','plane');assert.equal(s.modules.armor.hp,95);
  front('shell','tank');assert.equal(s.modules.armor.hp,64);
  assert.equal(s.modules.engine.hp,100);assert.equal(s.hp,100);
});
