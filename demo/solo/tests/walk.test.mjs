import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, wrap } from '../src/sim.js';
import { traveler, maxReach, rigOf, mountViews } from '../src/walk.js';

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
  walk.keys.add('KeyD');
  advance(.25);
  close(distance(corner, p), forward);
  assert.ok(p.x > corner.x && p.z > corner.z);
  assert.deepEqual([s.x, s.z, s.yaw, s.engine, s.seat], [0, 0, 0, false, 0]);
});

test('walking and floor clicks respect the same four workbench boundaries', () => {
  const { walk, p, advance } = cabin();
  for (const [keys, sign] of [[['KeyA', 'KeyW'], -1], [['KeyD', 'KeyS'], 1]]) {
    for (const key of keys) walk.keys.add(key);
    advance(5);
    const corner = { ...p };
    assert.ok(sign * p.x > .5 && sign * p.x < 1.1);
    assert.ok(sign * p.z > 1.5 && sign * p.z < 2.5);
    advance(1);
    assert.deepEqual(p, corner);
    walk.cancel();
    walk.go('floor', { x: 0, z: 0 });
    advance(2);
    close(distance(p, { x: 0, z: 0 }), 0);
    walk.go('floor', { x: 50 * sign, z: 50 * sign });
    advance(2);
    assert.equal(walk.walking, false);
    close(distance(p, corner), 0);
  }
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
  for (const [id, x, y, z] of [
    ['drive', -.88, 1.25, -2.94], ['mg', .88, 1.50, -2.64],
    ['breech', -1.40, 1.64, -.73], ['rack', -1.49, 1.86, .62],
    ['tools', -1.56, 1.66, 1.62], ['scope', 1.49, 1.92, -.4],
    ['radio', 0, 1.37, 2.76], ['hatch', 0, 2.38, 0]
  ]) {
    walk.go(id, { x, y, z });
    advance(3);
    assert.equal(walk.walking, false, id);
    assert.ok(Math.hypot(view.x - x, view.y - y, view.z - z) < maxReach, id);
    assert.deepEqual({ ...s, time: initial.time }, initial, id);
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
  walk.go('drive');
  advance(2);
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
