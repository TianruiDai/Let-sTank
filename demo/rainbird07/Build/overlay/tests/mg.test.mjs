import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim,rad} from '../src/sim.js';
import {equipDrill} from '../src/drill.js';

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

test('sustained fire carries fractional time across refresh rates, never across a release',()=>{
  for(const hz of [30,60,90,120,144]){
    for(const heavy of [false,true]){
      const sim=createSim();
      if(heavy)sim.fit('mg','plus');
      sim.seat(2);sim.press('Space');
      for(let i=1;i<5*hz;i++)sim.tick(1/hz);
      assert.equal(100-sim.s.belt,heavy?60:48,'MG at '+hz);
      sim.release('Space');
      const n=sim.s.belt;
      sim.tick(1);
      assert.equal(sim.s.belt,n);
      sim.press('Space');assert.equal(sim.s.belt,n-1);
    }
    for(const drill of [false,true]){
      const sim=createSim(),{s,kit}=sim;
      if(drill){
        sim.reset(true,true,true);
        assert.ok(equipDrill(sim,['pistol','smg','rifle','ak47'],1));
      }else{
        // Keep the finite Thompson cadence check independent of the rack roster.
        s.external=true;s.outdoor.x=6;s.kit.slots[1]='smg';kit.select(1);
      }
      kit.trigger();s.automatic=true;
      for(let i=1;i<2*hz;i++)sim.tick(1/hz);
      assert.equal(s.kick.hand.count,20,'SMG at '+hz);
      assert.equal(s.kit.ammo,drill?30:10);
      s.automatic=false;sim.tick(.5);
      assert.equal(s.kick.hand.count,20);
      assert.equal(s.kit.ammo,drill?30:10);
      if(drill)assert.equal(s.range.drill.shots,20);
    }
  }
});
