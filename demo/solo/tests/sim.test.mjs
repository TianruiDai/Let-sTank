import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim, rad} from '../src/sim.js';

// Exercise the same press/release boundary as keyboard and touch controls.
function rig() {
  const shots = [], sounds = [];
  const sim = createSim(undefined, cue => sounds.push(cue), (s, kind) => {
    shots.push(kind === 'main' ? s.round : kind);
  });
  const tap = code => { sim.press(code); sim.release(code); };
  const seat = n => tap('Digit' + n);
  const advance = seconds => {
    for (let i = 0; i < Math.round(seconds * 60); i++) sim.tick(1/60);
  };
  return {...sim, tap, seat, advance, shots, sounds};
}
const inventory = s => [...s.slots, s.round].filter(Boolean).sort();

test('driver can start, turn, brake, reverse and stop the engine', () => {
  const {s, press, release, tap, advance} = rig();
  assert.equal(s.engine, false);
  press('KeyW');
  advance(1);
  assert.ok(s.engine && s.speed > 0 && s.z < 0);
  press('KeyD');
  advance(.5);
  assert.ok(s.x > 0 && s.yaw > 0);
  release('KeyD');
  release('KeyW');
  press('Space');
  advance(1);
  assert.equal(s.speed, 0);
  release('Space');
  press('KeyS');
  advance(1);
  assert.ok(s.speed < 0);
  tap('KeyE');
  advance(1);
  assert.equal(s.engine, false);
  assert.equal(s.rpm, 0);
  assert.equal(s.speed, 0);
});

test('changing stations clears held inputs and brakes, preserving private views and turret', () => {
  const {s, press, tap, seat, advance, aim, keys} = rig();
  tap('KeyZ');
  aim(.35, .04);
  press('KeyW');
  advance(1);
  const position = [s.x, s.z];
  seat(2);
  advance(.5);
  assert.ok(s.brake && s.engine);
  assert.equal(keys.size, 0);
  assert.equal(s.speed, 0);
  assert.equal(s.lookX, 0);
  assert.ok(!s.zoom);
  aim(-.2, -.1);
  seat(3);
  aim(.7, .06);
  const turret = [s.turret, s.pitch];
  seat(1);
  assert.deepEqual([s.x, s.z], position);
  assert.ok(s.zoom);
  assert.deepEqual([s.lookX, s.lookY], [.35, .04]);
  seat(2);
  assert.deepEqual([s.lookX, s.lookY], [-.2, -.1]);
  seat(3);
  assert.deepEqual([s.turret, s.pitch], turret);
  tap('KeyC');
  assert.deepEqual([s.turret, s.pitch], [0, -2 * rad]);
});

test('MG has a finite belt, blocks firing during reload and only fires while staffed', () => {
  const {s, press, release, tap, seat, advance, shots} = rig();
  seat(2);
  press('Space');
  advance(.6);
  assert.ok(shots.length > 1 && shots.length < 100);
  assert.equal(s.belt + shots.length, 100);
  const count = shots.length;
  seat(1);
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
  advance(1);
  assert.equal(s.belt, 100);
  tap('Space');
  assert.equal(s.belt, 99);
  assert.equal(shots.length, 101);
  assert.equal(s.round, 'AP');
});

test('main gun requires manual loading and preserves every shell through a seat change', () => {
  const {s, tap, seat, select, advance, shots} = rig();
  const rack = [...s.slots];
  seat(5);
  tap('KeyF');
  advance(1.4);
  rack[0] = 'AP';
  tap('KeyR');  // no place to unload when the rack is filled
  assert.equal(s.work, '');
  seat(3);
  tap('Space');
  advance(1);
  tap('Space');
  assert.deepEqual(shots, ['AP']);
  assert.equal(s.loaded, false);
  assert.equal(s.round, null);
  tap('KeyR');
  assert.equal(s.seat, 5);
  select(1);
  tap('Space');
  assert.equal(s.work, 'load');
  select(2);
  tap('KeyF');
  tap('KeyR');
  advance(.4);
  seat(3);
  tap('Space');
  assert.equal(shots.length, 1);
  advance(1);
  assert.ok(s.loaded);
  assert.equal(s.round, 'HE');
  assert.equal(s.slots[1], null);
  assert.deepEqual(inventory(s), [...rack].sort());
  seat(5);
  select(2); // occupied, so unload into the actual vacancy
  tap('KeyR');
  assert.equal(s.work, 'unload');
  seat(3);
  tap('Space');
  advance(1);
  assert.equal(s.loaded, false);
  assert.deepEqual(s.slots, rack);
  assert.deepEqual(shots, ['AP']);
  seat(5);
  select(1);
  tap('KeyR');
  advance(1.3);
  seat(3);
  tap('Space');
  assert.deepEqual(shots, ['AP', 'HE']);
  assert.deepEqual(inventory(s), ['AP', 'AP', 'HE']);
});

test('empty rack remains empty until a manual refill', () => {
  const {s, tap, seat, advance, shots} = rig();
  const expected = [s.round, ...s.slots].filter(Boolean);
  for (let i = 0; i < expected.length; i++) {
    seat(3);
    tap('Space');
    seat(5);
    tap('KeyR');
    advance(1.3);
  }
  assert.deepEqual(shots, expected);
  advance(5);
  assert.deepEqual(inventory(s), []);
  tap('KeyF');
  advance(1.4);
  assert.deepEqual(inventory(s), ['AP', 'AP', 'HE', 'HE']);
  assert.equal(s.loaded, false);
});

test('commander controls radio, cancels pending echo and hands off turret direction', () => {
  const {s, tap, seat, aim, advance, sounds} = rig();
  seat(4);
  const original = s.channel;
  for (let i = 0; i < 10; i++) tap('KeyR');
  assert.equal(s.channel, original);
  tap('KeyQ');
  assert.equal(s.channel, (original + 9) % 10);
  tap('Space');
  assert.ok(s.radio && s.transmit);
  advance(.8);
  assert.ok(s.echo > 0 && !s.transmit);
  assert.ok(sounds.includes('reply'));
  tap('Space');
  tap('KeyE');
  advance(2);
  assert.equal(sounds.filter(c => c === 'reply').length, 1);
  assert.ok(!s.radio && !s.transmit && !s.echo);
  aim(.52, .16);
  tap('KeyF');
  assert.equal(s.lookX, 0);
  seat(3);
  assert.ok(Math.abs(s.turret - .52) < 1e-8);
  assert.equal(s.pitch, .16);
});

test('a manually simulated track fault stops movement until the repair completes', () => {
  const {s, tap, press, seat, advance} = rig();
  seat(5);
  tap('KeyX');
  assert.equal(s.fault, true);
  seat(1);
  press('KeyW');
  advance(2);
  assert.equal(s.speed, 0);
  seat(5);
  tap('KeyX');
  advance(1);
  assert.equal(s.work, 'repair');
  seat(1);
  advance(1.7);
  assert.ok(!s.fault && !s.work);
  press('KeyW');
  advance(.5);
  assert.ok(s.speed > 0);
});

test('reset cancels held keys, partial work, audio events and saved views', () => {
  const {s, press, tap, seat, advance, aim, reset, keys, sounds} = rig();
  const initial = structuredClone(s);
  press('KeyW');
  advance(1);
  seat(3);
  aim(.5, .1);
  tap('KeyZ');
  tap('Space');
  seat(4);
  tap('Space');
  seat(5);
  press('KeyR');
  advance(.3);
  assert.equal(s.work, 'load');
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

test('first visit to loader allows unloading and reloading immediately without firing', () => {
  const {s, tap, seat, advance} = rig();
  const initial = inventory(s);
  seat(5);
  tap('KeyR');
  advance(1);
  assert.equal(s.loaded, false);
  assert.deepEqual(s.slots, ['AP', 'HE', 'AP', 'HE']);
  tap('KeyR');
  advance(1.3);
  assert.equal(s.round,'AP');
  assert.deepEqual(inventory(s),initial);
});
