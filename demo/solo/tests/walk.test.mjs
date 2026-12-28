import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, wrap } from '../src/sim.js';
import { traveler, maxReach, rigOf, mountViews, approachPoint, clearPath, rotate } from '../src/walk.js';
import { mouth, hook, socket } from '../src/cargo.js';
import { canSockets, fillPoint } from '../src/fuel.js';

function cabin() {
  const sim = createSim(), walk = traveler(sim);
  const advance = seconds => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      sim.tick(1/60);
      walk.step(1/60);
    }
  };
  return { sim, s: sim.s, walk, p: walk.p, view: walk.view, advance };
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' differs from ' + b);
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('walking follows the view, normalizes diagonals and leaves the tank parked', () => {
  const { walk, p, s, advance } = cabin();
  const start = { ...p };
  walk.turn(Math.PI / 2, 0);
  walk.keys.add('KeyW');
  advance(.25);
  const forward = distance(start, p);
  assert.ok(p.x > start.x);
  close(p.z, start.z);
  const corner = { ...p };
  walk.keys.add('KeyA');
  advance(.25);
  close(distance(corner, p), forward);
  assert.ok(p.x > corner.x && p.z < corner.z);
  assert.deepEqual([s.x, s.z, s.yaw, s.engine, s.seat], [0, 0, 0, false, 0]);
});

test('walking and floor clicks stop at the breech, tool box and rear bulkhead', () => {
  for (const [key, target] of [
    ['KeyW', {x:0,z:.2}], ['KeyA', {x:-1,z:.74}], ['KeyS', {x:0,z:1.8}]
  ]) {
    const { walk, p, advance } = cabin();
    walk.go('floor', {x:0,z:.74});
    advance(1);
    const start = { ...p };
    assert.equal(clearPath(target), false);
    walk.keys.add(key);
    advance(1);
    const edge = { ...p };
    assert.ok(clearPath(edge) && distance(edge, start) > .1);
    advance(1);
    assert.deepEqual(p, edge);
    walk.cancel();
    walk.go('floor', start);
    advance(1);
    close(distance(p, start), 0);
    walk.go('floor', target);
    advance(2);
    assert.equal(walk.walking, false);
    assert.ok(clearPath(p) && distance(p, edge) < .1);
  }
});

test('a floor route from the loader to the gunner walks around the rear of the breech', () => {
  const { walk, p, advance } = cabin();
  const from = {x:-.51,z:-.24}, to = {x:.57,z:-.24};
  walk.go('floor', from);
  advance(2);
  close(distance(from, p), 0);
  walk.go('floor', to);
  let crossed = false;
  for (let i=0; i<180 && walk.walking; i++) {
    const before = { ...p };
    advance(1/60);
    assert.ok(clearPath(p) && distance(p, before) < .03);
    if (Math.abs(p.x) < .34) {
      assert.ok(p.z >= .31);
      crossed = true;
    }
  }
  assert.ok(crossed);
  close(distance(to, p), 0);
});

test('looking wraps yaw and clamps pitch, crouching lowers the camera only while held', () => {
  const { walk, p, view, advance } = cabin();
  const eye = p.y;
  walk.turn(5 * Math.PI / 2, 9);
  close(p.yaw, Math.PI / 2);
  assert.ok(p.pitch > 1 && p.pitch < Math.PI / 2);
  walk.turn(0, -9);
  assert.ok(p.pitch < -1 && p.pitch > -Math.PI / 2);
  walk.keys.add('KeyC');
  advance(1);
  assert.ok(view.y < eye - .2);
  walk.keys.delete('KeyC');
  advance(1);
  close(view.y, eye);
});

test('approaching each marker reaches arm’s length without engaging its controls', () => {
  const { walk, view, s, advance } = cabin();
  advance(.1);
  const initial = structuredClone(s);
  const markers = {
    drive:{x:-.625,y:.86,z:-2.25}, mg:{x:.625,y:1.1,z:-2.18},
    breech:mouth, rack:{x:-1,y:.52,z:.04}, wrench:hook,
    scope:{x:.55,y:1.36,z:-.70}, radio:{x:0,y:1.44,z:1.06},
    hatch:{x:.46,y:2.02,z:.43}, ...canSockets, filler:fillPoint
  };
  // The socket is the foot of the round. Aim at the body exposed above it.
  for (let i=0; i<4; i++) markers['slot'+i] = {...socket(i),y:.59};
  for (const [id, {x,y,z}] of Object.entries(markers)) {
    if (id==='drive' || id==='mg') walk.press('ControlLeft',0);
    walk.go(id, { x, y, z });
    advance(3);
    walk.release('ControlLeft',3000);
    assert.equal(walk.walking, false, id);
    close(distance(view, approachPoint(id)), 0);
    assert.ok(Math.hypot(view.x - x, view.y - y, view.z - z) < maxReach, id);
    assert.deepEqual({ ...s, time: initial.time }, initial, id);
  }
});

test('the rotating platform carries the player and turret equipment, leaving the bow fixed', () => {
  const { sim, s, walk, p, view, advance } = cabin();
  const start = { ...p };
  for (let i=0; i<36; i++) {
    sim.use('traverse');
    advance(1/60);
    close(distance(p, rotate(start, s.turret)), 0);
    close(wrap(p.yaw - start.yaw - s.turret), 0);
  }
  for (const id of ['slot0', 'breech', 'scope', 'radio', 'hatch', 'canA', 'canB', 'filler']) {
    const original = approachPoint(id), target = approachPoint(id, null, s.turret);
    close(distance(target, rotate(original, s.turret)), 0);
    close(wrap(target.yaw - original.yaw - s.turret), 0);
  }
  for (const id of ['drive', 'mg']) {
    assert.deepEqual(approachPoint(id, null, s.turret), approachPoint(id));
  }
  walk.press('ControlLeft');
  walk.go('drive');
  advance(4);
  const parked = { ...p };
  sim.use('traverse');
  advance(1);
  assert.deepEqual(p, parked);
  assert.ok(view.y < 1.1);
});

test('while aiming, mounted views and the exit point follow turret rotation', () => {
  const { walk, sim, view, p, s, advance } = cabin();
  walk.enter(rigOf('scope'));
  sim.aim(Math.PI/2, 0);
  advance(2);
  close(distance(view, rotate(mountViews[3], s.turret)), 0);
  close(view.yaw, s.turret);
  walk.leave();
  close(distance(p, approachPoint('scope', null, s.turret)), 0);
  assert.ok(clearPath(p, s.turret));
});

test('the bow and turret stay connected through a full turn, including oblique angles', () => {
  for (let degrees=0; degrees<360; degrees+=15) {
    const { walk, p, view, s, advance } = cabin();
    s.turret = wrap(degrees * Math.PI / 180);
    advance(1/60);
    for (const id of ['drive','canA','filler','canRack','canB','drive','mg','breech','rack','scope','radio','hatch','drive']) {
      const target = approachPoint(id, null, s.turret);
      walk.press('ControlLeft',0);
      walk.go(id);
      advance(4);
      walk.release('ControlLeft',4000);
      advance(1);
      assert.ok(!walk.walking && clearPath(p, s.turret) && distance(p, target) < .001,
        id + ' unreachable at ' + degrees + '°');
      if (id === 'hatch') {
        const depth = (2.02 - view.y) / Math.tan(view.pitch);
        const aim = {x:view.x+Math.sin(view.yaw)*depth,z:view.z-Math.cos(view.yaw)*depth};
        const center = rotate({x:.46,z:.43}, s.turret);
        assert.ok(distance(view, center) < .10 && distance(aim, center) < .05);
      }
    }
  }
});

test('manual movement, turning and cancel interrupt an approach before arrival', () => {
  for (const interrupt of [w => w.keys.add('KeyS'), w => w.turn(.5, 0), w => w.cancel()]) {
    const { walk, p, advance } = cabin();
    const start = p.z;
    walk.go('drive');
    advance(.2);
    assert.ok(walk.walking && p.z < start && p.z > 0);
    interrupt(walk);
    advance(.1);
    assert.equal(walk.walking, false);
    walk.keys.clear();
    const stop = { ...p };
    advance(3);
    assert.deepEqual(p, stop);
  }
});

test('leaving a moving tank parks it and returns the player to the nearby aisle', () => {
  const { walk, s, sim, p, view, advance } = cabin();
  walk.press('ControlLeft');
  walk.go('drive');
  advance(3);
  walk.enter(rigOf('drive'));
  sim.press('KeyW');
  advance(1);
  assert.ok(s.speed > 0 && s.z < 0);
  close(view.x, mountViews[1].x);
  close(view.z, mountViews[1].z);
  const parked = s.z;
  walk.leave();
  assert.deepEqual([s.seat, s.speed, s.brake, sim.keys.size], [0, 0, true, 0]);
  assert.ok(p.z > mountViews[1].z && distance(p, mountViews[1]) < 1);
  advance(1);
  close(view.z, p.z);
  const aisle = p.z;
  walk.keys.add('KeyS');
  advance(.5);
  assert.ok(p.z > aisle);
  close(s.z, parked);
});

test('legacy shortcuts cannot move the camera or switch equipment', () => {
  const { walk, sim, view, s, advance } = cabin();
  for (const seat of [0, rigOf('scope')]) {
    if (seat) walk.enter(seat);
    advance(2);
    const before = { ...view };
    for (const code of ['Digit1', 'Digit2', 'Numpad4', 'Digit5', 'KeyR']) {
      sim.press(code);
      advance(.1);
      sim.release(code);
      assert.equal(s.seat, seat);
      close(distance(view, before), 0);
      close(wrap(view.yaw - before.yaw), 0);
      assert.equal(s.work, '');
    }
  }
});

test('reset clears the path, held keys and pose including the blended camera', () => {
  const { walk, sim, p, view, advance } = cabin();
  const spawn = { ...p };
  walk.turn(1, -.7);
  walk.keys.add('KeyC');
  walk.go('radio');
  advance(.2);
  assert.ok(walk.walking && p.y < spawn.y);
  sim.reset();
  walk.reset();
  assert.equal(walk.keys.size, 0);
  assert.equal(walk.walking, false);
  assert.deepEqual(view, spawn);
  advance(1);
  assert.deepEqual(p, spawn);
  assert.deepEqual(view, spawn);
});
