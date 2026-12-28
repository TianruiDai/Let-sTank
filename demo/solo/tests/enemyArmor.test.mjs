import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {shootField} from '../src/field.js';
import {createRange,strike,traceRange} from '../src/range.js';

function target(r=createRange()){
  const o=r.objects.find(o=>o.kind==='tank');
  Object.assign(o,{x:0,z:0,yaw:0,c:1,sn:0});r.objects=[o];
  const ray=([x,y,z],[u,v,w])=>traceRange(r,{x,y,z},{x:u,y:v,z:w});
  return {o,r,ray};
}
test('each component resolves from the exposed side and belongs to its own vehicle',()=>{
  const {o,ray}=target();
  const rays=[
    ['left',[-4,.6,0]],['right',[4,.6,0]],['armor',[0,1,6]],['engine',[0,1,-5]],
    ['mg',[.63,1.48,5]],['turret',[.77,2,5]],['barrel',[-.3,2.08,4.4],[.3,2.08,4.4]]
  ];
  for(const [id,a,b] of rays)assert.equal(ray(a,b??[a[2]?a[0]:0,a[1],0])?.id,id);
  assert.notEqual(o.modules.left,target().o.modules.left);
});
test('turning and losing the main gun move and shorten its hit volume',()=>{
  const {o,ray,r}=target();
  o.turret=Math.PI/2;
  assert.equal(ray([-.3,2.08,4.4],[.3,2.08,4.4]),null);
  const shot=()=>ray([4.4,2.08,-.3],[4.4,2.08,.3]);
  assert.equal(shot()?.id,'barrel');
  strike(r,shot(),{x:4.4,y:2.08,z:0},'AP');
  assert.equal(o.modules.barrel.hp,0);assert.ok(o.hp>0);
  assert.equal(shot(),null);
});
test('a track hit immobilizes a tank and a hull kill disables every remaining part',()=>{
  const {o,ray,r}=target();o.speed=2;
  strike(r,ray([4,.6,0],[0,.6,0]),{x:1.5,y:.6,z:0},'AP');
  assert.equal(o.modules.right.hp,0);assert.equal(o.speed,0);
  assert.equal(o.modules.left.hp,o.modules.left.max);assert.ok(o.hp>110);
  for(let i=0;i<2;i++)strike(r,ray([0,1,6],[0,1,0]),{x:0,y:1,z:2.8},'AP');
  assert.equal(o.hp,0);assert.ok(Object.values(o.modules).every(m=>!m.hp));
});
test('own vehicle live-fire drill never mistakes an enemy module for a friendly one',()=>{
  const sim=createSim();sim.reset(true);const {s}=sim;
  target(s.range);s.x=10;s.external=s.testFire=true;
  Object.assign(s.outdoor,{x:-10,y:1,z:6,pitch:0,yaw:0});
  shootField(s,'rifle',()=>assert.fail('hit wrong vehicle'));
  assert.match(s.range.feedback,/敌军坦克/);
});
