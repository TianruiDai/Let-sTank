import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, rad } from '../src/sim.js';

// The room resolves interactive meshes before calling use() or seat().
// Held pedals and triggers share the keyboard press/release boundary.
function rig() {
  const shots = [], sounds = [];
  const sim = createSim(undefined, cue => sounds.push(cue), (s, kind) => {
    shots.push(kind === 'main' ? s.round : kind);
  });
  const tap = code => { sim.press(code); sim.release(code); };
  const advance = seconds => {
    for (let i = 0; i < Math.round(seconds * 60); i++) sim.tick(1/60);
  };
  return { ...sim, tap, advance, shots, sounds };
}

const inventory = s => [...s.slots, s.round].filter(Boolean).sort();
const pose = s => [s.x, s.z, s.yaw];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' differs from ' + b);

test('spawn on foot; numbers and legacy shortcuts cannot teleport or operate weapons', () => {
  const { s, keys, seat, press, release, advance, tap, shots } = rig();
  assert.equal(s.seat, 0);
  for (const mode of [0, 1, 2, 3, 4]) {
    seat(mode);
    for (const prefix of ['Digit', 'Numpad']) {
      for (let digit = 0; digit < 10; digit++) {
        const code = prefix + digit;
        press(code);
        assert.equal(s.seat, mode);
        assert.equal(keys.has(code), false);
        release(code);
      }
    }
    if (mode === 3) {
      tap('KeyR');
      assert.equal(s.seat, 3);
    }
    seat(0);
  }
  for (const invalid of [5, -1, 1.5, 99]) seat(invalid);
  assert.equal(s.seat, 0);
  for (const code of ['KeyW', 'KeyA', 'Space', 'KeyX', 'KeyF', 'KeyR', 'KeyZ']) press(code);
  advance(2);
  assert.deepEqual(pose(s), [0, 0, 0]);
  assert.deepEqual([s.engine, s.fault, s.work, s.throttle, s.steer], [false, false, '', 0, 0]);
  assert.ok(!s.zoom);
  assert.deepEqual(shots, []);
});

test('lamp, hatch and starter switches are independent and survive leaving the controls', () => {
  const { s, use, seat, tap, advance } = rig();
  assert.deepEqual([s.lights, s.hatch, s.engine], [true, false, false]);
  use('hatch');
  assert.deepEqual([s.lights, s.hatch], [true, true]);
  use('lamp');
  use('ignition');
  advance(1);
  assert.ok(s.rpm > 0 && s.engine && s.brake);
  assert.deepEqual(pose(s), [0, 0, 0]);
  seat(1);
  tap('KeyE');
  seat(0);
  advance(1);
  assert.deepEqual([s.lights, s.hatch, s.engine, s.rpm], [false, true, false, 0]);
  use('lamp');
  use('hatch');
  assert.deepEqual([s.lights, s.hatch], [true, false]);
});

test('driver pedals accelerate, brake, reverse and stop; steering turns the hull', () => {
  const { s, seat, press, release, tap, advance } = rig();
  seat(1);
  press('KeyW');
  advance(1);
  assert.ok(s.engine && s.speed > 0 && s.z < 0);
  assert.deepEqual([s.throttle, s.brake], [1, false]);
  press('KeyD');
  advance(.5);
  assert.ok(s.x > 0 && s.yaw > 0);
  assert.equal(s.steer, 1);
  release('KeyD');
  release('KeyW');
  press('Space');
  advance(1);
  assert.deepEqual([s.brake, s.steer, s.throttle, s.speed], [true, 0, 0, 0]);
  const parked = pose(s);
  advance(.5);
  assert.deepEqual(pose(s), parked);
  release('Space');
  press('KeyS');
  advance(1);
  assert.ok(s.speed < 0 && s.throttle === -1 && s.z > parked[1]);
  tap('KeyE');
  advance(1);
  assert.deepEqual([s.engine, s.rpm, s.speed], [false, 0, 0]);
});

test('dismount cancels held inputs, parks the hull and preserves each sight setting', () => {
  const { s, press, tap, seat, advance, aim, keys } = rig();
  seat(1);
  aim(.35, .04);
  press('KeyW');
  advance(1);
  const position = pose(s);
  seat(0);
  assert.equal(keys.size, 0);
  press('KeyA');
  advance(.6);
  assert.ok(s.brake && s.engine);
  assert.equal(s.speed, 0);
  seat(2);
  assert.equal(keys.size, 0);
  assert.equal(s.lookX, 0);
  assert.ok(!s.zoom);
  aim(-.2, -.1);
  tap('KeyZ');
  seat(0);
  seat(3);
  assert.ok(!s.zoom);
  aim(.7, .06);
  const turret = [s.turret, s.pitch];
  seat(0);
  seat(1);
  assert.deepEqual(pose(s), position);
  assert.deepEqual([s.lookX, s.lookY], [.35, .04]);
  seat(0);
  seat(2);
  assert.ok(s.zoom);
  assert.deepEqual([s.lookX, s.lookY], [-.2, -.1]);
  seat(0);
  seat(3);
  assert.deepEqual([s.turret, s.pitch], turret);
  tap('KeyC');
  assert.deepEqual([s.turret, s.pitch], [0, -2 * rad]);
});

test('MG stops on dismount, consumes one round per shot and reloads when unattended', () => {
  const { s, press, release, tap, use, seat, advance, shots } = rig();
  use('belt');
  assert.equal(s.mgReload, 0);
  seat(2);
  press('Space');
  advance(.6);
  assert.ok(shots.length > 1 && shots.length < 100);
  assert.equal(s.belt + shots.length, 100);
  const count = shots.length;
  seat(0);
  advance(1);
  assert.equal(shots.length, count);
  seat(2);
  press('Space');
  advance(16);
  release('Space');
  assert.equal(s.belt, 0);
  assert.deepEqual(shots, Array(100).fill('mg'));
  tap('KeyR');
  advance(.5);
  tap('Space');
  assert.equal(shots.length, 100);
  seat(0);
  use('belt'); // A second activation must not restart the reload.
  advance(1);
  assert.equal(s.belt, 100);
  seat(2);
  tap('Space');
  assert.equal(s.belt, 99);
  assert.equal(shots.length, 101);
  assert.equal(s.round, 'AP');
});

test('initial rack has space to unload and reload without firing or taking a seat', () => {
  const { s, use, advance, shots } = rig();
  const initial = inventory(s);
  use('slot2');
  use('breech');
  assert.equal(s.work, 'unload');
  assert.equal(s.slot, 0); // Occupied selection falls back to the only vacancy.
  advance(1);
  assert.equal(s.loaded, false);
  assert.deepEqual(s.slots, ['AP', 'HE', 'AP', 'HE']);
  use('breech');
  advance(1.3);
  assert.deepEqual([s.seat, s.loaded, s.round], [0, true, 'AP']);
  assert.deepEqual(inventory(s), initial);
  assert.deepEqual(shots, []);
});

test('loading locks shell choice and blocks firing until the transfer finishes', () => {
  const { s, tap, seat, use, advance, shots, press } = rig();
  use('rack');
  advance(1.4);
  const rack = [...s.slots];
  use('breech'); // A full rack cannot accept the chambered shell.
  assert.equal(s.work, '');
  seat(3);
  tap('Space');
  advance(1);
  tap('Space');
  assert.deepEqual(shots, ['AP']);
  assert.deepEqual([s.loaded, s.round], [false, null]);
  tap('KeyR');
  assert.equal(s.seat, 3);
  assert.equal(s.work, '');
  seat(0);
  use('slot1');
  use('breech');
  assert.equal(s.work, 'load');
  for (const id of ['slot2', 'rack', 'tools', 'breech']) use(id);
  press('KeyW');
  advance(.4);
  assert.ok(s.work === 'load' && s.progress > 0 && s.progress < 1);
  assert.deepEqual([s.slot, s.fault, s.engine], [1, false, false]);
  assert.deepEqual(inventory(s), [...rack].sort());
  seat(3);
  tap('Space');
  assert.equal(shots.length, 1);
  advance(1);
  assert.equal(s.round, 'HE');
  assert.equal(s.slots[1], null);
  assert.deepEqual(inventory(s), [...rack].sort());
  seat(0);
  use('slot2');
  use('breech');
  assert.equal(s.work, 'unload');
  seat(3);
  tap('Space');
  advance(1);
  assert.deepEqual(s.slots, rack);
  assert.deepEqual(shots, ['AP']);
  seat(0);
  use('slot1');
  use('breech');
  advance(1.3);
  seat(3);
  tap('Space');
  assert.deepEqual(shots, ['AP', 'HE']);
  assert.deepEqual(inventory(s), ['AP', 'AP', 'HE']);
});

test('empty rack stays empty until the reserve drawer is used', () => {
  const { s, tap, seat, use, advance, shots } = rig();
  const expected = [s.round, ...s.slots].filter(Boolean);
  for (let i = 0; i < expected.length; i++) {
    seat(3);
    tap('Space');
    seat(0);
    use('breech');
    advance(1.3);
  }
  assert.deepEqual(shots, expected);
  advance(5);
  assert.deepEqual(inventory(s), []);
  use('rack');
  assert.equal(s.work, 'refill');
  advance(1.4);
  assert.deepEqual(inventory(s), ['AP', 'AP', 'HE', 'HE']);
  assert.equal(s.loaded, false);
});

test('restocking fills vacancies without changing an intentionally relocated HE shell', () => {
  const { s, use, advance } = rig();
  use('fire');
  use('slot1');
  use('breech');
  advance(1.3);
  use('slot0');
  use('breech');
  advance(1);
  assert.deepEqual(s.slots, ['HE', null, 'AP', 'HE']);
  use('rack');
  advance(1.4);
  assert.deepEqual(s.slots, ['HE', 'HE', 'AP', 'HE']);
  assert.equal(s.round, null);
});

test('handwheels and gunner optics share turret angles and elevation limits', () => {
  const { s, use, seat, aim, tap } = rig();
  use('traverse');
  use('elevate', -1);
  const manual = [s.turret, s.pitch];
  assert.ok(s.turret > 0 && s.pitch < -2 * rad);
  seat(3);
  assert.deepEqual([s.turret, s.pitch], manual);
  aim(Math.PI, 1);
  assert.ok(s.turret < 0 && s.turret >= -Math.PI);
  close(s.pitch, 24 * rad);
  seat(0);
  for (let i = 0; i < 40; i++) use('elevate', -1);
  close(s.pitch, -10 * rad);
  seat(3);
  tap('KeyC');
  assert.deepEqual([s.turret, s.pitch], [0, -2 * rad]);
});

test('radio switches and commander keys share a channel and cancel pending transmissions', () => {
  const { s, tap, use, seat, aim, advance, sounds } = rig();
  const original = s.channel;
  use('channel', -1);
  assert.equal(s.channel, (original + 9) % 10);
  use('mic');
  assert.ok(s.radio && s.transmit);
  seat(4);
  advance(.8);
  assert.ok(s.echo > 0 && !s.transmit);
  assert.ok(sounds.includes('reply'));
  tap('Space');
  tap('KeyQ');
  advance(2);
  assert.equal(sounds.filter(c => c === 'reply').length, 1);
  assert.ok(s.radio && !s.transmit && !s.echo);
  for (let i = 0; i < 12; i++) tap('KeyR');
  assert.equal(s.channel, original);
  tap('Space');
  seat(0);
  use('power');
  advance(2);
  assert.equal(sounds.filter(c => c === 'reply').length, 1);
  assert.ok(!s.radio && !s.transmit && !s.echo);
  seat(4);
  aim(.52, .16);
  tap('KeyF');
  assert.equal(s.lookX, 0);
  seat(0);
  seat(3);
  close(s.turret, .52);
  close(s.pitch, .16);
});

test('a deliberate track fault blocks driving until the toolbox repair completes', () => {
  const { s, use, press, seat, advance } = rig();
  use('tools');
  assert.equal(s.fault, true);
  seat(1);
  press('KeyW');
  advance(2);
  assert.equal(s.speed, 0);
  seat(0);
  use('tools');
  advance(1);
  assert.equal(s.work, 'repair');
  seat(1);
  advance(1.7);
  assert.ok(!s.fault && !s.work);
  press('KeyW');
  advance(.5);
  assert.ok(s.speed > 0);
});

test('reset cancels input, work, echoes and saved views, and restores room switches', () => {
  const { s, use, press, tap, seat, advance, aim, reset, keys, sounds } = rig();
  const initial = structuredClone(s);
  use('lamp');
  use('hatch');
  seat(1);
  press('KeyW');
  advance(1);
  seat(0);
  seat(3);
  aim(.5, .1);
  tap('KeyZ');
  tap('Space');
  seat(0);
  use('mic');
  use('slot1');
  use('breech');
  press('KeyA');
  advance(.3);
  assert.equal(s.work, 'load');
  assert.ok(keys.size > 0 && s.transmit);
  reset();
  assert.deepEqual(s, initial);
  assert.equal(keys.size, 0);
  seat(3);
  advance(2);
  assert.ok(!s.zoom);
  assert.ok(!sounds.includes('reply'));
  assert.deepEqual(s.slots, initial.slots);
  assert.equal(s.round, initial.round);
});
