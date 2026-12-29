import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, rad } from '../src/sim.js';

// The room resolves interactive meshes before calling use() or seat().
// Held pedals and triggers share the keyboard press/release boundary.
function rig(fps = 60) {
  const shots = [], sounds = [];
  const sim = createSim(undefined, cue => sounds.push(cue), (s, kind) => {
    shots.push(kind === 'main' ? s.round : kind);
  });
  const tap = code => { sim.press(code); sim.release(code); };
  const advance = seconds => {
    for (let i = 0; i < Math.round(seconds * fps); i++) sim.tick(1/fps);
  };
  return { ...sim, tap, advance, shots, sounds };
}

// Motion is visual only. Count each item by its physical owner.
const inventory = s => [...s.slots, ...s.kit.slots, s.round, s.holding, ...s.loose.map(x => x.type)]
  .filter(t => t === 'AP' || t === 'HE').sort();
const deck = { x: .2, y: .03, z: .4 };
const fullRack = ['AP', 'HE', 'AP', 'HE'];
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
  for(let i=0;i<60;i++){aim(.7/60, .06/60);advance(1/60);}
  advance(.6);
  close(s.turret,.7);close(s.pitch,.06-2*rad);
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
  advance(2);
  assert.deepEqual([s.turret, s.pitch], [0, -2 * rad]);
});

test('MG stops on dismount and automatically starts a belt change on the last shot', () => {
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
  for(let n=0;n<900&&s.belt;n++)advance(1/60);
  release('Space');
  assert.equal(s.belt, 0);
  assert.deepEqual(shots, Array(100).fill('mg'));
  close(s.mgReload,1.4);
  advance(.5);
  tap('KeyR');
  tap('Space');
  assert.equal(shots.length, 100);
  close(s.mgReload,.9);
  advance(.9);
  assert.equal(s.belt, 100);
  tap('Space');
  assert.equal(s.belt, 99);
  assert.equal(shots.length, 101);
  assert.equal(s.round, null);
  assert.deepEqual(s.slots, fullRack);
});

test('gunner changes cancel on dismount, a belt installed at the box can finish unattended',()=>{
  const {s,seat,advance,tap,shots,use}=rig();
  s.belt=1;seat(2);
  tap('Space');seat(0);
  assert.deepEqual([s.belt,s.mgReload],[0,0]);
  seat(2);tap('Space'); // Still in the last shot's cooldown.
  close(s.mgReload,1.4);
  advance(1.3);seat(0);advance(2);
  assert.deepEqual([s.belt,s.mgReload,shots.length],[0,0,1]);
  use('belt');advance(.5);use('belt');
  seat(2);seat(0);advance(.9);
  assert.deepEqual([s.belt,s.mgReload],[100,0]);
});

test('partial belt changes can be interrupted by a fresh trigger press, empty ones resume held fire',()=>{
  const {s,seat,advance,tap,shots,press,release}=rig(120);
  s.belt=3;seat(2);tap('KeyR');advance(.6);
  tap('Space');
  assert.deepEqual([s.belt,s.mgReload,shots.length],[2,0,1]);
  advance(1.5);
  assert.equal(s.belt,2);
  tap('KeyR');advance(.2);seat(0);advance(1.5);
  assert.deepEqual([s.belt,s.mgReload],[2,0]);
  seat(2);press('Space');advance(.2);
  assert.ok(s.mgReload>0);
  assert.deepEqual([s.belt,shots.length],[0,3]);
  advance(1.35);release('Space');
  assert.deepEqual([s.belt,s.mgReload,shots.length],[99,0,4]);
});

test('losing the gunner or the gun stops auto-loading without granting a new belt',()=>{
  for(const destroyed of [true,false]){
    const {s,seat,advance,tap,health,hit}=rig();
    s.belt=1;seat(2);tap('Space');advance(.6);
    assert.ok(s.mgReload>0);
    if(destroyed)hit('mg',s.modules.mg.hp);
    else health.hurt(100);
    advance(2);
    assert.deepEqual([s.belt,s.mgReload],[0,0]);
  }
});

test('the empty chamber needs a hand-carried round; occupied slots and other controls stay safe', () => {
  const { s, use, seat, advance, hands, shots } = rig();
  assert.deepEqual(s.slots, fullRack);
  assert.deepEqual([s.loaded, s.round, s.holding], [false, null, null]);
  use('breech');
  use('fire');
  use('rack');
  assert.equal(s.work, '');
  use('slot1');
  assert.deepEqual([s.holding, s.slots[1], s.motion.reverse], ['HE', null, false]);
  use('slot1');
  use('breech');
  hands.drop(deck);
  advance(.4);
  assert.deepEqual([s.holding, s.motion, s.work, s.loose.length], ['HE', null, '', 0]);
  for (const id of ['slot2', 'rack', 'tools', 'wrench', 'ignition', 'mic', 'fire']) use(id);
  for (const station of [1, 2, 3, 4]) seat(station);
  assert.deepEqual([s.seat, s.fault, s.engine, s.radio, s.work], [0, false, false, false, '']);
  assert.deepEqual([s.holding, ...s.slots], ['HE', 'AP', null, 'AP', 'HE']);
  use('slot1');
  assert.ok(!s.holding && s.motion.reverse);
  use('slot1');
  seat(3);
  advance(.4);
  assert.deepEqual([s.holding, s.seat, s.motion], [null, 0, null]);
  assert.deepEqual(s.slots, fullRack);
  assert.deepEqual(shots, []);
});

test('a steady push commits once, extraction returns the same round even if focus is lost', () => {
  const { s, use, advance, clear, shots } = rig();
  const initial = inventory(s);
  use('slot1');
  advance(.4);
  use('breech');
  advance(.6);
  assert.equal(s.work, 'load');
  assert.ok(s.progress > 0 && s.progress < 1);
  assert.deepEqual([s.loaded, s.round, s.holding], [false, null, 'HE']);
  use('breech');
  use('slot1');
  use('fire');
  advance(.6);
  assert.deepEqual([s.work, s.loaded, s.round, s.holding], ['', true, 'HE', null]);
  use('slot0');
  advance(.4);
  use('breech');
  use('fire');
  assert.deepEqual([s.loaded, s.round, s.holding], [true, 'HE', 'AP']);
  use('slot0');
  advance(.4);
  use('breech');
  assert.ok(s.motion.anchor.bore);
  assert.deepEqual([s.loaded, s.round, s.holding], [false, null, 'HE']);
  clear();
  use('breech');
  advance(.4);
  assert.deepEqual([s.work, s.motion, s.holding], ['', null, 'HE']);
  assert.deepEqual(inventory(s), initial);
  use('slot1');
  advance(.4);
  assert.deepEqual(s.slots, fullRack);
  assert.deepEqual(shots, []);
});

for (const interrupt of ['release', 'blur']) {
  test(interrupt + ' mid-push withdraws the shell, resets progress and allows an accelerated retry', () => {
    const { s, use, press, advance, clear, hands, keys, shots } = rig();
    const initial = inventory(s);
    use('slot2');
    advance(.4);
    use('breech');
    hands.shove(-120);
    advance(.35);
    const partial = s.progress;
    assert.ok(partial > .35 / 1.12 && partial < 1);
    hands.drop(deck);
    use('fire');
    if (interrupt === 'blur') {
      press('KeyA');
      clear();
      assert.equal(keys.size, 0);
    } else {
      hands.cancel();
    }
    assert.equal(s.motion.anchor.withdraw, partial);
    assert.deepEqual([s.work, s.progress, s.loadingTime, s.loadBoost], ['', 0, 0, 0]);
    assert.deepEqual([s.loaded, s.round, s.holding], [false, null, 'AP']);
    use('breech');
    hands.cancel();
    advance(1.5);
    assert.deepEqual([s.work, s.motion, s.holding, s.loose.length], ['', null, 'AP', 0]);
    assert.deepEqual(shots, []);
    use('breech');
    hands.shove(-120);
    advance(.55);
    hands.cancel(); // Releasing after the latch must not undo a completed load.
    assert.deepEqual([s.loaded, s.round, s.holding, s.motion], [true, 'AP', null, null]);
    assert.deepEqual(inventory(s), initial);
    use('fire');
    use('fire');
    assert.deepEqual(shots, ['AP']);
    assert.deepEqual(inventory(s), ['AP', 'HE', 'HE']);
  });
}

test('deck items have distinct positions and IDs; stale clicks cannot duplicate a recovered round', () => {
  const { s, use, hands, advance, clear, seat, tap } = rig();
  const initial = inventory(s);
  const other = { ...deck, z: .7 };
  for (const [index, point] of [deck, other].entries()) {
    use('slot' + index);
    advance(.4);
    hands.drop(point);
    hands.drop(point);
    clear();
    use(s.loose[index].id);
    advance(.4);
    assert.equal(s.holding, null);
    assert.equal(s.loose.length, index + 1);
    assert.deepEqual(inventory(s), initial);
  }
  const [a, b] = s.loose.map(x => x.id);
  assert.notEqual(a, b);
  assert.deepEqual(s.loose, [{ ...deck, type: 'AP', id: a }, { ...other, type: 'HE', id: b }]);
  seat(3);
  use(a);
  use('slot2');
  seat(0);
  tap('KeyV');
  assert.equal(s.external, false);
  s.external = true;
  use(a);
  use('slot2');
  s.external = false;
  assert.equal(s.holding, null);
  use(b);
  advance(.4);
  use(a);
  assert.deepEqual([s.holding, s.loose.length], ['HE', 1]);
  use('slot0');
  advance(.4);
  use(b);
  assert.equal(s.holding, null);
  use(a);
  advance(.4);
  use('slot1');
  advance(.4);
  assert.deepEqual(s.slots, ['HE', 'AP', 'AP', 'HE']);
  assert.deepEqual(s.loose, []);
  assert.deepEqual(inventory(s), initial);
});

test('a new push after recoil is accepted even before the firing cooldown ends', () => {
  const { s, use, advance, shots } = rig();
  use('slot0');
  advance(.4);
  use('breech');
  advance(1.2);
  use('fire');
  use('slot1');
  advance(.4);
  assert.ok(!s.motion && !s.recoil && s.gunDelay > 0);
  use('breech');
  assert.equal(s.work, 'load');
  use('fire');
  advance(1.2);
  assert.deepEqual([s.loaded, s.round, s.holding], [true, 'HE', null]);
  assert.deepEqual(shots, ['AP']);
  use('fire');
  assert.deepEqual(shots, ['AP', 'HE']);
});

test('the last frame of a grab or push accepts the next action at 75 Hz', () => {
  const { s, use, advance, hands } = rig(75);
  use('slot0');
  advance(.36);
  assert.equal(s.motion, null);
  use('breech');
  advance(1.12);
  assert.equal(s.round, 'AP');
  use('breech');
  advance(.36);
  use('breech');
  hands.shove(-120);
  advance(.48);
  assert.equal(s.round, 'AP');
});

test('a dropped shell blocks a refill until recovered; a dropped wrench does not', () => {
  const { s, use, advance, hands } = rig();
  use('slot0');
  advance(.4);
  hands.drop(deck);
  advance(.4);
  use('rack');
  assert.equal(s.work, '');
  use(s.loose[0].id);
  advance(.4);
  use('breech');
  advance(1.2);
  use('wrench');
  advance(.4);
  hands.drop(deck);
  advance(.4);
  use('rack');
  assert.equal(s.work, 'refill');
  advance(1.2);
  assert.deepEqual(s.slots, fullRack);
  assert.equal(s.round, 'AP');
  assert.equal(s.loose[0].type, 'wrench');
});

// These unit tests isolate the sim clock. repair.test.mjs exercises the actual hatch route.
function atTrack(s, kit, repair) {
  kit.select(0);
  s.external = true;
  Object.assign(s.outdoor, { x: 2.32, z: 0, yaw: -Math.PI/2, pitch: -Math.PI/4 });
  kit.select(0);
  repair.begin();
  assert.equal(s.work, 'repair');
}

test('repairs and belt changes unlock on their final frame at 120 Hz', () => {
  const { s, seat, tap, use, advance, kit, repair } = rig(120);
  use('tools');
  use('wrench');
  advance(.4);
  atTrack(s, kit, repair);
  advance(3 - 1/120);
  assert.deepEqual([s.fault, s.work], [true, 'repair']);
  advance(1/120);
  assert.deepEqual([s.fault, s.work], [false, '']);
  kit.select(0);
  s.external = false;
  seat(2);
  tap('Space');
  tap('KeyR');
  advance(1.4);
  assert.deepEqual([s.mgReload, s.belt], [0, 100]);
  tap('Space');
  assert.equal(s.belt, 99);
});

test('each manual load yields one shot; the exhausted rack needs a refill', () => {
  const { s, tap, seat, use, advance, shots } = rig();
  for (let i = 0; i < fullRack.length; i++) {
    use('slot' + i);
    advance(.4);
    use('breech');
    advance(1.2);
    seat(3);
    tap('Space');
    tap('KeyR');
    assert.deepEqual([s.loaded, s.round, s.work], [false, null, '']);
    seat(0);
    advance(.7);
  }
  assert.deepEqual(shots, fullRack);
  use('breech');
  use('slot0');
  advance(5);
  assert.deepEqual(inventory(s), []);
  use('rack');
  assert.equal(s.work, 'refill');
  use('wrench');
  use('slot2');
  advance(1.4);
  assert.deepEqual(s.slots, fullRack);
  assert.deepEqual([s.loaded, s.holding, s.work], [false, null, '']);
});

test('restocking fills vacancies without changing an intentionally relocated HE shell', () => {
  const { s, use, advance } = rig();
  use('slot0');
  advance(.4);
  use('breech');
  advance(1.2);
  use('fire');
  use('slot1');
  advance(.4);
  use('slot0');
  advance(.4);
  assert.deepEqual(s.slots, ['HE', null, 'AP', 'HE']);
  use('rack');
  use('slot0');
  advance(1.4);
  assert.deepEqual(s.slots, ['HE', 'HE', 'AP', 'HE']);
  assert.deepEqual([s.round, s.holding], [null, null]);
});

test('handwheels and gunner optics share turret angles and elevation limits', () => {
  const { s, use, seat, aim, tap, advance } = rig();
  use('traverse');
  use('elevate', -1);
  advance(.6);
  const manual = [s.turret, s.pitch];
  assert.ok(s.turret > 0 && s.pitch < -2 * rad);
  seat(3);
  assert.deepEqual([s.turret, s.pitch], manual);
  // Deliver a sustained turn rather than a single implausible mouse delta.
  for(let i=0;i<120;i++){
    aim(Math.PI/120, 1/120);
    advance(3/60);
  }
  advance(.6);
  assert.ok(s.turret < 0 && s.turret >= -Math.PI);
  close(s.pitch, 24 * rad);
  seat(0);
  for (let i = 0; i < 40; i++){use('elevate', -1);advance(.1);}
  advance(.6);
  close(s.pitch, -10 * rad);
  seat(3);
  tap('KeyC');
  advance(6);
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
  advance(2);
  assert.equal(s.lookX, 0);
  seat(0);
  seat(3);
  close(s.turret, .52);
  close(s.pitch, .16);
});

test('repair requires the unique wrench and the driver must put it away before driving', () => {
  const { s, use, press, seat, advance, hands, kit, repair } = rig();
  use('tools');
  assert.equal(s.fault, true);
  seat(1);
  press('KeyW');
  advance(2);
  assert.equal(s.speed, 0);
  seat(0);
  use('tools');
  advance(2.2);
  assert.ok(s.fault && !s.work);
  use('wrench');
  advance(.4);
  use('breech');
  use('slot0');
  assert.deepEqual([s.holding, s.work], ['wrench', '']);
  hands.drop(deck);
  advance(.4);
  use('wrench');
  assert.equal(s.holding, null);
  assert.equal(s.loose[0].type, 'wrench');
  use(s.loose[0].id);
  advance(.4);
  use('tools');
  assert.ok(s.motion.reverse && !s.holding);
  advance(3.2);
  assert.ok(s.fault && !s.work);
  use('wrench');
  advance(.4);
  atTrack(s, kit, repair);
  advance(1);
  assert.equal(s.work, 'repair');
  hands.drop(deck);
  seat(1);
  advance(2);
  assert.deepEqual([s.fault, s.work, s.holding, s.seat, s.loose.length],
    [false, '', 'wrench', 0, 0]);
  kit.select(0);
  s.external = false;
  kit.select(0);
  seat(1);
  assert.equal(s.seat, 0);
  use('tools');
  assert.ok(s.motion.reverse && !s.holding);
  advance(.4);
  seat(1);
  press('KeyW');
  advance(.5);
  assert.ok(s.speed > 0);
});

test('reset clears a partial push, deck items, input, echoes and saved views', () => {
  const { s, use, press, tap, seat, advance, aim, reset, keys, sounds, hands } = rig();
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
  seat(0);
  use('wrench');
  advance(.4);
  hands.drop(deck);
  advance(.4);
  use('mic');
  use('slot1');
  advance(.4);
  use('breech');
  hands.shove(-20);
  press('KeyA');
  advance(.12);
  assert.deepEqual([s.work, s.holding, s.loose.length], ['load', 'HE', 1]);
  assert.ok(keys.size > 0 && s.transmit && s.progress && s.loadBoost);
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
