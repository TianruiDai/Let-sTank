import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim,rad} from '../src/sim.js';

test('bow sight and machine gun traverse together, independently of the turret',()=>{
  const rounds=[];
  const sim=createSim(undefined,undefined,(s,kind)=>rounds.push([kind,s.lookX,s.lookY]));
  const {s,seat,aim,press,release,tick}=sim;
  seat(3);
  for(let i=0;i<60;i++){aim(.42/60,.12/60);tick(1/60);}
  tick(.6);
  const turret=[s.turret,s.pitch];
  seat(2);
  aim(2,1);press('Space');
  aim(-4,-2);tick(.11);release('Space');
  assert.deepEqual(rounds,[['mg',65*rad,36*rad],['mg',-65*rad,-28*rad]]);
  assert.deepEqual([s.turret,s.pitch],turret);
  press('KeyZ');assert.ok(s.zoom);
  press('KeyC');assert.deepEqual([s.lookX,s.lookY],[0,0]);
});

test('bow aim survives dismount while driver and commander keep their own views',()=>{
  const {s,seat,aim,press,tick}=createSim();
  seat(2);aim(.84,-.37);press('Space');
  seat(1);aim(-.15,.24);
  seat(4);aim(.33,.08);
  tick(.2);
  seat(2);
  assert.deepEqual([s.lookX,s.lookY],[.84,-.37]);
  assert.equal(s.belt,99);
});
