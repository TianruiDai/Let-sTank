import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrewHost} from '../src/crewHost.js';

test('the host owns one belt timer, interrupted only by the gunner who initiated the change',()=>{
  const host=createCrewHost('empty'),ship=host.tank.s;
  const gunner=host.join('bow','bow'),driver=host.join('host','host');
  const send=(p,...ops)=>host.input(p.id,{seq:p.seq+1,ops});
  const advance=n=>{for(let i=0;i<n;i++)host.tick(1/60);};
  const trigger=[['down','Space'],['up','Space']];
  ship.belt=1;
  send(gunner,['seat',2],...trigger);
  advance(42);
  send(driver,['seat',1],['seat',0]);
  const frame=host.snapshot();
  for(const p of [driver,gunner]){
    const {belt,mgReload}=frame(p.id).world;
    assert.equal(belt,0);
    assert.ok(Math.abs(mgReload-.7)<1e-8);
  }
  send(gunner,['seat',0]);
  advance(84);
  assert.deepEqual([ship.belt,ship.mgReload],[0,0]);

  send(gunner,['seat',2],...trigger);
  advance(40);host.disconnect(gunner.id);
  assert.deepEqual([ship.belt,ship.mgReload],[0,0]);
  send(driver,['use','belt']);
  advance(39);
  host.join(gunner.id,gunner.name);
  send(gunner,['seat',2],['seat',0]);
  advance(45);
  assert.deepEqual([ship.belt,ship.mgReload],[100,0]);
});
