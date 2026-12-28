import test from 'node:test';
import assert from 'node:assert/strict';
import {survey} from '../src/chart.js';
import {createIntel,stations} from '../src/intel.js';

function state(){
  return {x:0,z:0,yaw:0,external:false,channel:3,radio:true,intel:createIntel()};
}

test('the chart shows received reports only and remembers them after switching off',()=>{
  const s=state();
  assert.deepEqual(survey(s).units,[]);
  s.intel.known.push(3,1);
  s.channel=2;s.radio=false;
  assert.deepEqual(survey(s).units,[stations[1],stations[3]]);
  assert.equal(survey(s).span,320);
});

test('a dismounted player reveals the ground at the same world position as the camera',()=>{
  const s=state();
  Object.assign(s,{x:12,z:-9,yaw:Math.PI/2,outdoor:{x:3,z:-6,yaw:-Math.PI/2}});
  assert.deepEqual(survey(s).player,{x:12,z:-9,yaw:Math.PI/2});
  s.external=true;
  const {player}=survey(s);
  assert.equal(player.x,18);
  assert.ok(Math.abs(player.z+6)<1e-8);
  assert.equal(player.yaw,0);
});

test('the chart bounds include the player, tank and an earlier rally point',()=>{
  const s=state();
  Object.assign(s,{x:-177,z:13,external:true,outdoor:{x:-65,z:30,yaw:0}});
  s.intel.known.push(4);
  s.intel.support={id:4,x:12,z:333,arrived:true,eta:0};
  const result=survey(s);
  for(const p of [s,result.player,result.support,...result.units]){
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))+10<result.span/2);
  }
});
