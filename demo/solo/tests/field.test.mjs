import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createField,stepField,shootField} from '../src/field.js';
import {buildInfantry} from '../src/infantry.js';
import {stations} from '../src/intel.js';
import {hullScale} from '../src/scale.js';

function sceneState(){
  return {field:createField(),x:23,z:-17,yaw:0,external:true,time:0,
    outdoor:{x:2.8,y:1.59,z:.8,yaw:0,pitch:0},intel:{known:[],support:null}};
}
function elapse(s,time){
  for(let i=0;i<Math.round(time*60);i++){s.time+=1/60;stepField(s,1/60);}
}

test('field stays empty without contact, including while carrying the pistol',()=>{
  const s=sceneState(),initial=createField();
  s.kit={slots:['pistol',null,null,null]};
  elapse(s,90);assert.deepEqual(s.field,initial);
});

test('the pair moves with the radio report and then guards a fixed rendezvous',()=>{
  const s=sceneState(),team={id:3,x:29,z:-25,tx:29,tz:-16,arrived:false};
  s.intel.support=team;
  stepField(s,1/60);assert.equal(s.field.escort.length,2);
  for(let n=1;n<=120;n++){
    team.z=-25+n*9/120;stepField(s,1/60);
  }
  assert.ok(s.field.escort.every(actor=>actor.moving&&actor.stride>10));
  team.arrived=true;elapse(s,1);
  const held=s.field.escort.map(e=>[e.x,e.z]);
  assert.ok(s.field.escort.every(actor=>!actor.moving&&Math.abs(actor.z-team.tz)<.01));
  assert.ok(Math.abs(Math.abs(held[0][0]-held[1][0])-2*1.36*hullScale)<1e-6);
  s.x+=50;s.yaw=2.41;elapse(s,2);
  assert.deepEqual(s.field.escort.map(e=>[e.x,e.z]),held);
  s.intel.support=null;elapse(s,1);assert.deepEqual(s.field.escort,[]);
});

test('pistol sparks stop on a rotated hull; ground dust and sky tracers expire',()=>{
  const s=sceneState();
  s.yaw=Math.PI/2;s.outdoor.yaw=-Math.PI/2;
  assert.equal(shootField(s,'pistol'),true);
  const fx=s.field.effects[0];
  assert.equal(fx.impact,'metal');
  assert.ok(Math.abs(fx.b.z-s.z-1.41*hullScale)<1e-6);
  s.outdoor.yaw=Math.PI/2;s.outdoor.pitch=-.55;
  shootField(s,'pistol');assert.equal(s.field.effects[1].impact,'dust');
  assert.ok(Math.abs(s.field.effects[1].b.y)<1e-6);
  s.outdoor.pitch=.3;shootField(s,'pistol');assert.equal(s.field.effects[2].impact,'');
  elapse(s,.6);assert.deepEqual(s.field.effects,[]);
  s.climb={};shootField(s,'pistol');assert.deepEqual(s.field.effects,[]);
  s.external=false;s.climb=null;shootField(s,'pistol');assert.deepEqual(s.field.effects,[]);
});

test('a rotated hull pushes nearby reinforcements outside the enlarged tracks',()=>{
  const s=sceneState();
  s.yaw=Math.PI/2;
  s.intel.support={id:3,x:s.x,z:s.z,tx:s.x+10,tz:s.z,arrived:false};
  stepField(s,1/60);
  assert.equal(s.field.escort.length,2);
  for(const soldier of s.field.escort){
    assert.ok(Math.abs(soldier.z-s.z)>=1.9*hullScale-1e-6);
  }
});

test('known stations, walking reinforcements and ambient effects share bounded meshes',()=>{
  const s=sceneState(),scene=new T.Scene(),render=buildInfantry(scene);
  render(s);assert.ok(scene.children.every(m=>!m.visible));
  s.intel.known=stations.map(v=>v.id);
  s.intel.support={id:3,x:29,z:-25,tx:29,tz:-16,arrived:false};
  stepField(s,1/60);
  s.outdoor.pitch=-.4;
  const snapshot=structuredClone(s.field.escort);
  for(let i=0;i<20;i++)shootField(s,'pistol');
  assert.deepEqual(s.field.escort,snapshot);
  render(s);
  assert.ok(scene.children.some(m=>m.count===2*stations.length+2));
  assert.ok(scene.children.every(m=>m.count<=m.instanceMatrix.count&&m.instanceMatrix.array.every(Number.isFinite)));
  render(sceneState());assert.ok(scene.children.every(m=>!m.visible));
});
