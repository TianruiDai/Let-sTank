import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim.js';
import { traveler, rotate } from '../src/walk.js';
import { hatchRoute, cupola, bySide } from '../src/hatch.js';
import { hullScale } from '../src/scale.js';

const distance = (a, b) => Math.hypot(a.x-b.x, a.z-b.z);

function cabin() {
  const sim = createSim(), { s } = sim, walk = traveler(sim);
  const hatch = hatchRoute(sim, walk);
  function advance(seconds) {
    for (let i=0; i<Math.round(seconds*60); i++) {
      sim.tick(1/60);
      hatch.step(1/60);
    }
  }
  function approach() {
    hatch.guide();
    advance(3);
    assert.ok(hatch.under() && !walk.walking);
    assert.ok(distance(walk.view, rotate(cupola, s.turret)) < .1);
    assert.ok(walk.view.pitch > 1.4);
  }
  function exit() {
    approach();
    hatch.interact();
    hatch.interact();
    advance(3);
    assert.ok(s.external && !s.climb && bySide(s.outdoor));
  }
  function move(key, seconds) {
    walk.keys.add(key);
    advance(seconds);
    walk.keys.delete(key);
  }
  return { sim, s, walk, hatch, advance, approach, exit, move };
}

test('V cannot teleport the player and no seat permits a direct exit', () => {
  for (const seat of [0,1,2,3,4]) {
    const { sim, s, walk, hatch, advance } = cabin();
    if (seat === 1 || seat === 2) {
      walk.press('ControlLeft',0);
      walk.go(seat===1?'drive':'mg');
      advance(4);
      walk.release('ControlLeft',4000);
    }
    if (seat) assert.ok(walk.enter(seat));
    advance(1);
    const before = { ...walk.p };
    sim.press('KeyV');
    sim.release('KeyV');
    if (seat) {
      hatch.guide();
      hatch.interact();
      sim.use('hatch');
    }
    advance(3);
    assert.deepEqual([s.seat,s.hatch,s.external,s.climb,walk.walking], [seat,false,false,null,false]);
    assert.deepEqual(walk.p, before);
  }
});

test('using a distant hatch only approaches it; opening, closing and climbing are separate actions', () => {
  const { s, walk, hatch, advance } = cabin();
  walk.press('ControlRight',0);
  walk.go('drive');
  advance(3);
  walk.release('ControlRight',3000);
  assert.ok(walk.p.z < -1.35);
  assert.ok(!hatch.under());
  const start = { ...walk.p };
  hatch.interact();
  assert.ok(walk.walking && !s.hatch && !s.climb);
  advance(.1);
  assert.ok(distance(start, walk.p) > 0 && distance(start, walk.p) < .2);
  advance(3);
  assert.ok(hatch.under() && !s.hatch && !s.external);
  hatch.interact();
  advance(3);
  assert.ok(s.hatch && !s.climb && !s.external);
  hatch.interact(true);
  assert.ok(!s.hatch && !s.climb);
  advance(1);
  hatch.interact();
  hatch.interact();
  assert.ok(s.hatch && s.climb && !s.external);
  const eye = walk.view.y;
  advance(.4);
  assert.equal(walk.view.y, eye);
  advance(.65);
  assert.ok(walk.view.y > eye && !s.external);
  advance(2);
  assert.ok(s.external && !s.climb);
});

test('carrying a round or tool and the put-down motion keep both hands occupied', () => {
  for (const item of ['slot0', 'wrench']) {
    const { sim, s, walk, hatch, approach, advance } = cabin();
    approach();
    hatch.interact();
    walk.go(item);
    advance(2);
    sim.use(item);
    advance(.5);
    assert.ok(s.holding);
    hatch.guide();
    assert.equal(walk.walking, false);
    walk.go('hatch');
    advance(2);
    assert.ok(hatch.under());
    hatch.interact();
    assert.ok(!s.climb && !s.external);
    sim.hands.drop({x:walk.p.x,y:0,z:walk.p.z});
    assert.ok(!s.holding && s.motion);
    hatch.interact();
    assert.equal(s.climb, null);
    advance(.5);
    hatch.interact();
    assert.ok(s.climb);
  }
});

test('the player can walk around the hull and return from the opposite side, never from afar', () => {
  const { sim, s, walk, hatch, exit, advance, move } = cabin();
  exit();
  const p = s.outdoor;
  assert.ok(Math.abs(p.x-2.83)<1e-6&&Math.abs(p.z-.94)<1e-6&&Math.abs(p.y-1.59)<1e-6);
  p.yaw = 0;
  move('KeyA', 2);
  assert.ok(p.x>1.61*hullScale&&p.x<1.61*hullScale+.05);
  move('KeyS', 1);
  assert.ok(p.z>3.05*hullScale&&Math.abs(p.z-.94-2.7)<1e-6);
  move('KeyA', 1.6);
  assert.ok(p.x < -1.61*hullScale);
  move('KeyW', 1);
  assert.ok(bySide(p));
  move('KeyA', 1);
  assert.ok(!bySide(p));
  hatch.guide();
  hatch.interact();
  sim.press('KeyV');
  sim.release('KeyV');
  walk.enter(1);
  advance(3);
  assert.ok(s.external && !s.climb && !s.seat && !walk.walking);
  assert.deepEqual([s.x,s.z,s.speed], [0,0,0]);
  move('KeyD', 1);
  assert.ok(bySide(p));
  hatch.interact();
  assert.ok(s.climb && s.external);
  advance(3);
  assert.ok(!s.external && !s.climb && s.hatch && hatch.under());
  hatch.interact(true);
  assert.equal(s.hatch, false);
});

test('the boarding zone, cupola height and a broadside barrel follow the scaled hull',()=>{
  const {s,walk,hatch,approach,advance}=cabin();
  assert.ok(bySide({x:3.15*hullScale,z:1.6*hullScale}));
  assert.ok(!bySide({x:1.49*hullScale,z:0}));
  approach();
  hatch.interact();
  hatch.interact();
  let peak=0;
  for(let i=0;i<180;i++){
    advance(1/60);
    if(s.external)peak=Math.max(peak,s.outdoor.y);
  }
  assert.ok(Math.abs(peak-3.63*hullScale)<.01);
  s.turret=Math.PI/2;
  s.pitch=-Math.PI/18;
  const along=2.49;
  Object.assign(s.outdoor,{x:(along+.88)*hullScale,z:-.29*hullScale});
  const limit=(2.17+along*Math.tan(s.pitch)-.23)*hullScale;
  walk.press('Space');
  peak=0;
  for(let i=0;i<45;i++){
    advance(1/60);
    peak=Math.max(peak,s.outdoor.y);
  }
  assert.ok(peak>1.59&&peak<=limit+1e-6);
});

test('a rotated cupola is the crossing point in both directions', () => {
  const { sim, s, walk, hatch, advance, approach } = cabin();
  walk.enter(3);
  // Reach a quarter turn, then dismount with an unconsumed sample.
  for(let i=0;i<60;i++){sim.aim(Math.PI/120,0);advance(3/60);}
  advance(.6);
  assert.ok(Math.abs(s.turret-Math.PI/2)<1e-6);
  sim.aim(.003,0);
  walk.leave();
  const cap = rotate(cupola, s.turret);
  approach();
  hatch.interact();
  for (const back of [false, true]) {
    hatch.interact();
    assert.ok(s.climb);
    const crossing = s.climb;
    hatch.interact(true);
    walk.enter(2);
    assert.ok(s.hatch && !s.seat && s.climb === crossing);
    let crossed = false;
    for (let i=0; i<180 && s.climb; i++) {
      const outside = s.external;
      advance(1/60);
      if (outside !== s.external) {
        assert.ok(!crossed && s.blink > .9);
        assert.ok(walk.view.y > cupola.y && distance(walk.view, cap) < .01);
        crossed = true;
      }
    }
    assert.ok(crossed && !s.climb && !s.blink);
    assert.equal(s.external, !back);
    if (!back) assert.ok(s.outdoor.x < 0 && bySide(s.outdoor));
  }
  assert.ok(hatch.under() && distance(walk.p, cap) < .1);
});

test('reset clears an unfinished climb or outdoor walk and restores the closed cabin', () => {
  for (const elapsed of [1,1.35,3]) {
    const { sim, s, walk, hatch, advance, approach } = cabin();
    const spawn = { ...walk.p }, ground = { ...s.outdoor };
    approach();
    hatch.interact();
    hatch.interact();
    advance(elapsed);
    assert.ok(s.climb || s.external);
    walk.keys.add('KeyW');
    sim.reset();
    walk.reset();
    advance(3);
    assert.deepEqual([s.hatch,s.external,s.climb,s.blink,walk.keys.size], [false,false,null,0,0]);
    assert.deepEqual(s.outdoor, ground);
    assert.deepEqual(walk.view, spawn);
  }
});
