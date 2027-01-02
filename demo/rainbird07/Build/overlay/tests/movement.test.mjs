import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {gameKey,acceptsKey} from '../src/movement.js';
import {traveler,lowAt,eyeLimit,clearPath,rotate,approachPoint} from '../src/walk.js';
import {hatchRoute} from '../src/hatch.js';

function setup(toggleCrouch=true){
  const sim=createSim(),s=sim.s,walk=traveler(sim),hatch=hatchRoute(sim,walk);
  walk.body.setModes({toggleCrouch});
  const step=(n=1)=>{
    for(let i=0;i<n;i++){sim.tick(1/60);hatch.step(1/60);}
  };
  const tap=(key='ControlLeft',ms=100)=>{
    walk.press(key,1000);walk.release(key,1000+ms);
  };
  return {sim,s,walk,hatch,step,tap,body:walk.body,p:walk.p,view:walk.view};
}

test('web leaves modified shortcuts to the browser and the Windows game accepts Ctrl+W',()=>{
  for(const code of ['ControlLeft','ControlRight','KeyW','KeyA','KeyS','KeyD','Space']){
    const chord={code,ctrlKey:true};
    assert.equal(acceptsKey(chord,false),false);
    assert.equal(acceptsKey(chord,true),true);
  }
  for(const desktop of [false,true]){
    assert.ok(acceptsKey({code:'KeyC'},desktop));
    assert.ok(!acceptsKey({code:'KeyW',metaKey:true},desktop));
    assert.ok(!acceptsKey({code:'KeyD',altKey:true},desktop));
  }
});

test('crouch works with W held first or second, including overlapping crouch keys',()=>{
  for(const key of ['ControlLeft','ControlRight','KeyC']){
    for(const order of [['KeyW',key],[key,'KeyW']]){
      const {walk,step,body,p}=setup(false);
      const z=p.z;
      for(const code of order)walk.press(code,100);
      step(12);assert.ok(body.crouched&&p.z<z);
      walk.press('KeyC',300);
      if(key!=='KeyC'){walk.release(key,350);step();assert.ok(body.crouched);}
      walk.release('KeyC',630);walk.release('KeyW',640);step();
      assert.ok(!body.crouched);
    }
  }
});

test('both Ctrl keys and C obey the selected mode even across the old tap threshold',()=>{
  const {walk,body,step,tap,view}=setup();
  for(const key of ['ControlLeft','ControlRight','KeyC']){
    assert.ok(gameKey(key));
    tap(key);step(30);
    assert.ok(body.crouched&&view.y<.8);
    tap(key);step(30);
    assert.ok(!body.crouched&&view.y>1.35);
    body.setModes({toggleCrouch:false});
    walk.press(key,0);step(32);
    assert.ok(body.crouched&&view.y<.8);
    walk.release(key,533);step(30);
    body.setModes({toggleCrouch:true});
    assert.ok(!body.crouched&&view.y>1.35);
  }
});

test('both Shift keys speed up walking, ducking wins, and standing cannot cross the ring',()=>{
  const distance=(modifier,duck)=>{
    const {walk,step,p,tap}=setup();
    if(modifier){assert.ok(gameKey(modifier));walk.press(modifier);}
    if(duck)tap();
    const z=p.z;
    walk.press('KeyW');step(12);
    return z-p.z;
  };
  const ordinary=distance();
  for(const key of ['ShiftLeft','ShiftRight']){
    assert.ok(distance(key)>ordinary*1.5);
    assert.ok(distance(key,true)<ordinary);
  }
  const {walk,body,step,p,tap,view}=setup();
  walk.press('ShiftLeft');walk.press('KeyW');step(90);
  assert.ok(body.waiting&&!lowAt(p)&&view.y>1.3);
  tap();step(66);
  assert.ok(lowAt(p)&&view.y<.86&&!body.running);
  walk.release('KeyW');tap();step(30);
  assert.ok(body.crouched&&view.y<.86);
  tap('Space');step(4);
  assert.ok(!body.airborne&&view.y<.86);
  walk.press('KeyS');step(74);
  assert.ok(!lowAt(p)&&!body.crouched&&view.y>1.31);
});

test('click navigation pauses at the bow and resumes at the original target only after ducking',()=>{
  for(const [id,seat] of [['drive',1],['mg',2]]){
    const {s,walk,body,step,p,tap,view}=setup();
    walk.go(id);step(240);
    assert.ok(body.waiting&&walk.walking&&!lowAt(p)&&view.y>1.32);
    assert.equal(walk.enter(seat),false);
    assert.equal(s.seat,0);
    tap();step(180);
    const q=approachPoint(id);
    assert.ok(lowAt(p)&&Math.hypot(p.x-q.x,p.z-q.z)<.001&&!walk.walking);
    assert.ok(walk.enter(seat));
    step(30);
    assert.ok(!body.airborne&&!body.running&&view.y>1.07);
    walk.leave();step(20);
    assert.ok(body.crouched&&view.y<.86);
    walk.go('hatch');step(210);
    assert.ok(!body.crouched&&!walk.walking&&view.y>1.32);
  }
});

test('jump rises, respects local headroom, lands once, and never exits through an open hatch',()=>{
  const {s,walk,body,step,hatch,view}=setup();
  hatch.guide();step(90);hatch.interact();step(50);
  assert.ok(s.hatch);
  walk.press('Space');
  let max=0;
  for(let n=0;n<90;n++){
    step();max=Math.max(max,view.y);
    if(n===3){
      hatch.interact();
      assert.ok(!s.climb&&!walk.enter(3));
    }
    if(n===10){walk.release('Space');walk.press('Space');}
    if(n>=30)assert.ok(!body.airborne);
    assert.ok(view.y<=eyeLimit(walk.p,s.turret)+1e-9&&!s.external);
  }
  assert.ok(max>1.55&&Math.abs(view.y-1.36)<1e-5);
  walk.press('Space');step(3);
  assert.equal(body.airborne,false);
  walk.release('Space');walk.press('Space');step(3);
  assert.equal(body.airborne,true);
});

test('jump does not steal any mounted action and cannot interrupt loading, repairs or a climb',()=>{
  const {sim,s,walk,tap,body,step,hatch}=setup();
  for(const seat of [1,2,3,4]){
    sim.seat(seat);tap('Space');step();
    assert.ok(!body.airborne&&s.seat===seat);
    sim.seat(0);
  }
  sim.use('slot0');step(30);sim.use('breech');
  tap('Space');step(5);
  assert.equal(s.work,'load');assert.ok(!body.airborne);
  step(80);assert.ok(s.loaded);
  sim.use('tools');sim.use('wrench');step(30);sim.kit.select(0);
  hatch.guide();step(120);hatch.interact();hatch.interact();
  tap('Space');step(30);
  assert.ok(s.climb&&!body.airborne);
  step(150);
  assert.ok(s.external&&!s.climb);
  Object.assign(s.outdoor,{x:2.32,z:0,yaw:-Math.PI/2,pitch:-Math.PI/4});
  sim.kit.select(0);sim.repair.begin();
  tap('Space');step(5);
  assert.ok(s.work==='repair'&&!body.airborne);
  step(175);
  assert.ok(!s.fault&&!s.work);
});

test('outside has independent ground height, sprinting, crouching and landing before reboarding',()=>{
  const {walk,s,hatch,step,tap,body}=setup();
  hatch.guide();step(120);hatch.interact();hatch.interact();step(180);
  const p=s.outdoor;
  assert.ok(s.external);
  tap('Space');step(13);
  assert.ok(body.airborne&&p.y>1.95);
  hatch.interact();assert.ok(!s.climb);
  step(60);assert.ok(!body.airborne&&Math.abs(p.y-1.59)<.001);
  tap('ControlRight');step(40);assert.ok(p.y<.94);
  tap();step(40);assert.ok(p.y>1.58);
  p.yaw=0;walk.press('ShiftRight');walk.press('KeyS');
  const z=p.z;step(12);
  assert.ok(body.running&&p.z-z>.9);
  walk.cancel();step(40);assert.ok(!body.running&&Math.abs(p.y-1.59)<.001);
});

test('rotating obstacles stay solid beyond the turret floor',()=>{
  for(const {x,z} of [{x:-1,z:0},{x:.55,z:-1.04},{x:-.86,z:.62},{x:1.033,z:.44}]){
    const a=-Math.PI*.5-Math.atan2(z,x),world=rotate({x,z},a);
    assert.ok(!clearPath(world,a));
  }
  assert.equal(clearPath({x:.37,z:.11}),false);
  assert.equal(clearPath({x:-.36,z:-.76}),false);
});

test('clearing input and resetting never leave the next session crouched, jumping or running',()=>{
  const {sim,walk,body,tap,step,view}=setup();
  tap();walk.press('ShiftRight');walk.press('KeyW');step(5);
  walk.cancel();step(60);
  assert.ok(!body.crouched&&!body.running);
  tap('Space');step(3);assert.ok(body.airborne);
  sim.reset();walk.reset();step(30);
  assert.ok(!body.airborne&&body.status()===''&&view.y===1.36);
});
