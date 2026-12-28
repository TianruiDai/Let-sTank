import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {footClear,nearGate,restoreScene,strike,toggleGate,traceRange} from '../src/range.js';

function setup(){
  const sim=createSim(),{s}=sim;
  sim.reset(true);
  function advance(seconds){
    for(let i=0;i<Math.round(seconds*60);i++)sim.tick(1/60);
  }
  function fire(round){
    s.round=round;s.loaded=true;sim.use('fire');
    assert.deepEqual([s.round,s.loaded],[null,false]);
  }
  const find=(kind,x)=>s.range.objects.find(o=>o.kind===kind&&(x===undefined||o.x===x));
  return {...sim,find,advance,fire};
}

test('the range is opt-in, targets stay passive and reset clears projectiles and effects',()=>{
  const {s,fire,advance,reset}=setup();
  const initial=structuredClone(s.range);
  advance(12);
  assert.deepEqual(s.range,initial);
  assert.deepEqual([s.hullHP,s.hp],[100,100]);
  fire('AP');advance(.8);fire('AP');
  assert.ok(s.range.bullets.length&&s.range.events.length);
  reset(true);advance(1);
  assert.deepEqual(s.range,initial);
  reset();
  assert.equal(s.range,null);
  assert.equal(restoreScene(s),false);
  assert.equal(footClear(s,0,-34),true);
});

test('AP travels before impact and a wreck still blocks shots and walking',()=>{
  const {s,find,fire,advance}=setup();
  const tank=find('tank',0);
  fire('AP');
  assert.equal(s.range.bullets[0].type,'AP');
  assert.equal(tank.hp,tank.max);
  advance(.8);
  assert.ok(tank.hp>0&&tank.hp<tank.max&&tank.part);
  fire('AP');advance(.8);
  assert.equal(tank.hp,0);
  assert.ok(s.range.events.some(e=>e.kind==='blast'));
  assert.equal(footClear(s,tank.x,tank.z),false);
  const hit=traceRange(s.range,{x:0,y:1,z:0},{x:0,y:1,z:tank.z});
  assert.equal(hit.object,tank);
  advance(3);
  assert.deepEqual([s.range.events,s.range.bullets],[[],[]]);
});

test('a short segment across a protruding muzzle still hits beyond the hull bounds',()=>{
  const {s}=setup(),tank=s.range.objects.find(o=>o.kind==='tank'&&o.z>0);
  // The rear tank faces almost due south. The tip overhangs its hull.
  const x=tank.x+4.71*tank.sn,z=tank.z+4.71*tank.c;
  const hit=traceRange(s.range,{x:x-.35,y:2,z},{x:x+.35,y:2,z});
  assert.equal(hit?.object,tank);
  assert.ok(hit.t>0&&hit.t<1);
});

test('ground HE sets off nearby drums and crates without damaging distant targets',()=>{
  const {s,find,fire,advance}=setup();
  s.turret=-.30;s.pitch=-.17;
  fire('HE');advance(.5);
  const blasts=s.range.events.filter(e=>e.kind==='blast');
  assert.ok(blasts.length>1&&Math.abs(blasts[0].y)<1e-6);
  assert.equal(find('drum',-5.18).hp,0);
  assert.equal(find('crate',-6.3).hp,0);
  assert.equal(find('soldier',-4.65).hp,0);
  const plane=find('plane');
  assert.equal(plane.hp,plane.max);
});

test('AP can strike the rotated wing of a parked plane while a low shot passes underneath',()=>{
  const {s,find,fire,advance}=setup(),plane=find('plane',23);
  const at=(z,y)=>({x:plane.x+3*plane.c+z*plane.sn,y,z:plane.z-3*plane.sn+z*plane.c});
  assert.equal(traceRange(s.range,at(3,.5),at(-1,.5)),null);
  const wing=traceRange(s.range,at(3,1.15),at(-1,1.15));
  assert.equal(wing.object,plane);
  s.turret=.62;s.pitch=-.026;
  fire('AP');advance(.6);
  assert.equal(plane.hp,0);
  assert.equal(plane.part,wing.part);
});

test('the bow gun fires from its offset mount and uses the current traverse',()=>{
  const {s,find,seat,aim,press,release,advance}=setup();
  const soldier=find('soldier',-4.65);
  seat(2);aim(-.41,-.02);press('Space');release('Space');
  assert.equal(s.range.bullets[0].type,'mg');
  advance(.4);
  assert.ok(soldier.hp>0&&soldier.hp<soldier.max);
  assert.equal(s.belt,99);
});

test('a wall stops a pistol round until destroyed, then the same shot hits the soldier',()=>{
  const {s,find,kit,use,advance}=setup();
  const soldier=find('soldier',4.2),wall=find('wall',4);
  use('pistol');s.external=true;
  const p=s.outdoor;
  Object.assign(p,{x:soldier.x,y:1.12,z:-12,yaw:0,pitch:0});
  const behind={x:p.x,y:p.y,z:soldier.z};
  const hit=traceRange(s.range,p,behind);
  assert.equal(hit.object,wall);
  kit.trigger();
  assert.deepEqual([wall.hp,soldier.hp],[wall.max,soldier.max]);
  assert.ok(s.field.effects.at(-1).b.z>wall.z);
  strike(s.range,hit,{x:p.x,y:p.y,z:wall.z},'AP');
  assert.ok(wall.hp>0&&wall.hp<wall.max);
  assert.equal(traceRange(s.range,p,behind).object,soldier);
  advance(.3);kit.trigger();
  assert.ok(soldier.hp>0&&soldier.hp<soldier.max);
  advance(.3);kit.trigger();
  assert.equal(soldier.hp,0);
  assert.equal(traceRange(s.range,p,behind),null);
});

test('gate interaction is on foot, raising clears the arm but not the post and closing checks occupancy',()=>{
  const {s,advance}=setup(),g=s.range.gate;
  const ray=()=>traceRange(s.range,{x:g.x,y:1.14,z:g.z+1},{x:g.x,y:1.14,z:g.z-1});
  Object.assign(s.outdoor,{x:g.x-2.92,z:g.z+1});
  assert.equal(nearGate(s),false);
  s.external=true;
  assert.ok(nearGate(s));
  assert.equal(footClear(s,g.x,g.z),false);
  assert.equal(ray().object,g);
  toggleGate(s);advance(1);
  assert.ok(g.open&&footClear(s,g.x,g.z));
  assert.equal(footClear(s,g.x-2.92,g.z),false);
  assert.equal(ray(),null);
  Object.assign(s.outdoor,{x:g.x-1.5,z:g.z});
  assert.ok(nearGate(s));
  toggleGate(s);advance(1);
  assert.ok(g.open);
  s.outdoor.z+=1;toggleGate(s);advance(1);
  assert.ok(!g.open&&!footClear(s,g.x,g.z));
});

test('a moving tank crushes a crate, restoring scenery waits for both vehicle and crew to clear it',()=>{
  const {s,find,seat,press,advance}=setup(),crate=find('crate',6.25);
  s.x=crate.x;seat(1);press('KeyW');advance(2);
  assert.equal(crate.hp,0);
  assert.equal(restoreScene(s),false);
  seat(0);s.z=0;s.external=true;
  Object.assign(s.outdoor,{x:0,z:crate.z});
  assert.equal(restoreScene(s),false);
  s.outdoor.z=0;s.outdoor.x=3;
  assert.ok(restoreScene(s));
  assert.equal(find('crate',crate.x).hp,crate.max);
  assert.equal(footClear(s,0,crate.z),false);
});

test('heavy obstacles and the desert perimeter stop the tank but allow reversing',()=>{
  for(const x of [0,66]){
    const {s,seat,press,release,advance,find}=setup();
    s.x=x;seat(1);press('KeyW');advance(12);
    const z=s.z;
    assert.equal(s.speed,0);
    assert.ok(x===0?z>find('tank',0).z&&z<-20:z>-95&&z<-90);
    release('KeyW');press('KeyS');advance(1);
    assert.ok(s.z>z&&s.speed<0);
  }
});

test('the optics shortcut consumes actual rounds, leaves a loaded round alone and stays in the sandbox',()=>{
  const {s,press,release,seat,advance,reset,hit}=setup();
  const tap=key=>{press(key);release(key);};
  seat(3);tap('KeyR');
  assert.deepEqual([s.round,...s.slots],['AP',null,'HE','AP','HE']);
  tap('KeyF');tap('Space');
  assert.ok(s.loaded&&s.round==='AP');
  advance(.7);tap('Space');tap('KeyF');
  assert.deepEqual([s.round,...s.slots],['HE',null,null,'AP','HE']);
  advance(.7);tap('Space');advance(.7);
  hit('barrel',100);tap('KeyR');
  assert.deepEqual([s.round,...s.slots],[null,null,null,'AP','HE']);
  reset();seat(3);tap('KeyR');tap('KeyF');
  assert.deepEqual([s.round,...s.slots],[null,'AP','HE','AP','HE']);
});

test('scene-only reset preserves vehicle wear, carried equipment, fuel and ammunition',()=>{
  const {s,fit,hit,use,find,seat,press,advance}=setup();
  fit('mg','plus');hit('mg',50);s.fuel=4;
  use('pistol');seat(3);press('KeyF');advance(.6);press('Space');advance(1);
  const before=s.kit.slots.slice();
  assert.ok(before.includes('pistol'));
  assert.ok(find('tank',0).hp<160);
  assert.ok(restoreScene(s));
  assert.deepEqual([s.modules.mg,s.fuel,s.round,s.slots[1],s.kit.slots,find('tank',0).hp],
    [{variant:'plus',hp:100},4,null,null,before,160]);
});
