import test from 'node:test';
import assert from 'node:assert/strict';
import {actionText} from './src/panel.js';
import {createSim} from './src/sim.js';
import {visibleFuel} from './src/fuel.js';
import {createBindings} from './src/controls.js';
import {sanitizeName} from './src/identity.js';

test('only the current interaction gets a short, rebind-aware cue',()=>{
  const {s}=createSim(),user=createBindings({bindings:{KeyM:'KeyP'}});
  assert.equal(user.hint(actionText('chart',s,true)),'P · 地图');
  assert.equal(actionText('drive',s,true),'左键 · 驾驶');
  assert.equal(actionText('mg',s,true),'左键 · 接手机枪');
  assert.equal(actionText('scope',s,false),'左键 · 靠近主炮瞄具');
  s.holding='canA';
  assert.equal(actionText('filler',s,true),'按住左键 · 加油');
  assert.equal(actionText('drive',s,true),'');
  assert.equal(sanitizeName('\u200d\u200b\u200e\t'),'雨燕号');
  assert.equal(sanitizeName('小熊👩‍🚀'),'小熊👩‍🚀');
});
test('moving, leaving, firing and reloading use the same simulation',()=>{
  const sim=createSim(),{s}=sim;
  sim.reset(true);sim.seat(1);
  const level=visibleFuel(s);
  sim.press('KeyW');for(let i=0;i<40;i++)sim.tick(1/60);
  assert.ok(s.speed>0&&s.rpm>0&&visibleFuel(s)<level);
  sim.release('KeyW');sim.seat(0);assert.equal(visibleFuel(s),null);
  sim.seat(2);assert.equal(visibleFuel(s),null);
  sim.press('Space');for(let i=0;i<12;i++)sim.tick(1/60);
  sim.release('Space');assert.ok(s.kick.heat>0&&s.belt<100);
  sim.press('KeyR');assert.ok(s.mgReload>0);
  for(let i=0;i<90;i++)sim.tick(1/60);
  assert.equal(s.belt,100);assert.equal(s.mgReload,0);assert.equal(s.kick.heat,0);
});
