import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';

// Put a few real range colliders beside the dismounted player. Keep height,
// durability and each object's shape identical to the live desert scene.
function scene(...kinds){
  const sounds=[],notes=[];
  const sim=createSim(text=>notes.push(text),name=>sounds.push(name)),{s}=sim;
  sim.reset(true);
  s.external=true;
  Object.assign(s.outdoor,{x:10,z:5});
  const objects=kinds.map((kind,i)=>({
    ...s.range.objects.find(o=>o.kind===kind),x:10,z:4-i*.35,yaw:0,sn:0,c:1
  }));
  s.range.objects=objects;
  return {...sim,objects,sounds,notes};
}

test('one knife contact per swing, with delayed impact, recovery and no cleave',()=>{
  const {s,slash,tick,objects:[a,b],sounds}=scene('soldier','soldier');
  assert.equal(slash(),true);
  assert.equal(slash(),false);
  tick(.199);
  assert.ok(s.melee&&a.hp===a.max);
  tick(.001);
  assert.ok(a.hp<a.max);
  const after=a.hp;
  assert.equal(slash(),false);
  tick(.36);
  assert.equal(s.melee,null);
  assert.deepEqual([a.hp,b.hp],[after,b.max]);
  assert.equal(sounds.filter(n=>n==='slash').length,1);
  assert.equal(sounds.filter(n=>n==='knifeHit').length,1);
  assert.ok(slash());
  tick(.75);
  assert.equal(s.melee,null);
  assert.equal(sounds.filter(n=>n==='knifeHit').length,2);
});

test('a crouching player on a rotated tank can turn into a swing during windup',()=>{
  const {s,slash,tick,objects:[enemy]}=scene('soldier');
  s.x=15;s.z=-6;s.yaw=Math.PI/2;
  // Local (10,5) -> world (10,4), facing +X when local yaw is zero.
  Object.assign(enemy,{x:11.2,z:4.53});
  Object.assign(s.outdoor,{y:.92,yaw:Math.PI});
  assert.ok(slash());
  tick(.14);s.outdoor.yaw=0;tick(.06);
  assert.ok(enemy.hp<enemy.max);
});

test('the blade misses distant, rear, side and out-of-height targets',()=>{
  for(const [distance,yaw,pitch] of [[1.75,0,0],[1,Math.PI,0],[1,-Math.PI/2,0],[1,0,1.39]]){
    const {s,slash,tick,sounds,objects:[enemy]}=scene('soldier');
    enemy.z=s.outdoor.z-distance;
    Object.assign(s.outdoor,{yaw,pitch});
    assert.ok(slash());tick(.23);
    assert.equal(enemy.hp,enemy.max);
    assert.ok(!sounds.includes('knifeHit')&&s.range.feedback.includes('挥空'));
  }
});

test('a wall, a fuel drum and a non-damageable tank block a swing',()=>{
  for(const kind of ['wall','drum','tank']){
    const {s,slash,tick,objects:[cover,enemy]}=scene(kind,'soldier');
    cover.z=s.outdoor.z-.35-cover.d/2;
    Object.assign(s.outdoor,{y:.92});
    assert.ok(slash());tick(.2);
    assert.deepEqual([cover.hp,enemy.hp],[cover.max,enemy.max]);
    assert.ok(!s.range.events.some(e=>e.kind==='blast'));
  }
});

test('the player vehicle occludes targets even when own-vehicle gun damage is enabled',()=>{
  const {s,slash,tick,objects:[enemy],sounds}=scene('soldier');
  s.testFire=true;
  Object.assign(s.outdoor,{x:2.2,z:0,yaw:-Math.PI/2});
  Object.assign(enemy,{x:1.15,z:0});
  assert.ok(slash());tick(.2);
  assert.deepEqual([s.hullHP,enemy.hp],[100,enemy.max]);
  assert.ok(sounds.includes('knifeHit')&&s.field.effects[0].impact==='metal');
});

test('a wooden crate absorbs a stroke and the target behind it remains unharmed',()=>{
  const {slash,tick,objects:[crate,enemy]}=scene('crate','soldier');
  assert.ok(slash());tick(.2);
  assert.ok(crate.hp<crate.max);
  assert.equal(enemy.hp,enemy.max);
});

test('the knife does not occupy a pocket or spend ammunition, even when a gun was aimed',()=>{
  const {s,kit,slash,tick}=scene();
  s.kit.slots=['rifle','pistol','smg','wrench'];s.kit.active=0;
  s.kit.aim=1;s.kit.aiming=true;
  const items=s.kit.slots.slice(),ammo={...s.kit.loaded};
  assert.ok(slash());
  assert.deepEqual([s.kit.aim,s.kit.aiming],[0,false]);
  kit.trigger();tick(.56);
  assert.deepEqual([s.kit.slots,s.kit.loaded,s.kit.active],[items,ammo,0]);
  kit.trigger();
  assert.equal(s.kit.loaded.rifle,ammo.rifle-1);
});

test('empty map, wrench, busy hands, climbing, bandaging and reset use the same guards',()=>{
  const {s,slash,tick,reset,notes}=scene();
  for(const busy of [{external:false},{climb:{}},{seat:2},{work:'repair'},
    {motion:{}},{hp:0},{bandage:.4},{holding:'AP'},{holding:'canA'}]){
    reset();s.external=true;Object.assign(s,busy);
    assert.equal(slash(),false);
  }
  reset();s.external=true;s.kit.slots[0]='smg';s.kit.active=0;
  s.kit.loaded.smg=13;s.kit.reload=.7;
  assert.ok(slash());assert.equal(s.kit.reload,0);
  tick(2);assert.equal(s.kit.ammo,13);assert.equal(s.kit.spares.smg,90);
  reset();s.external=true;s.outdoor.x=8;s.holding='wrench';
  assert.ok(slash());tick(.56);
  assert.ok(notes.includes('挥空'));
  assert.equal(s.holding,'wrench');
  assert.ok(slash());reset();
  assert.equal(s.melee,null);
});

test('leaving the ground scene before contact cancels all pending damage',()=>{
  const {s,slash,tick,objects:[enemy]}=scene('soldier');
  assert.ok(slash());tick(.1);s.external=false;tick(.2);
  assert.equal(s.melee,null);
  assert.equal(enemy.hp,enemy.max);
});

test('F is edge-triggered outdoors and still loads HE in the range turret',()=>{
  for(const hz of [12,60,144]){
    const {s,press,release,tick,reset,seat,objects:[a,b],sounds}=scene('soldier','soldier');
    for(let frame=0;frame<hz;frame++){
      press('KeyF');tick(1/hz);
    }
    assert.deepEqual([a.hp,b.hp,s.melee],[0,b.max,null]);
    release('KeyF');press('KeyF');tick(.56);
    assert.equal(b.hp,0);
    assert.equal(sounds.filter(n=>n==='knifeHit').length,2);
    reset(true);seat(3);press('KeyF');
    assert.deepEqual([s.melee,s.round],[null,'HE']);
  }
});
