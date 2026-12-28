import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {buildAxis} from '../src/axis.js';
import {poseAxis} from '../src/axisMotion.js';
import {enemyModules,aircraftLocal} from '../src/enemyArmor.js';

const origin={x:0,y:0,z:0,yaw:0,hp:1};
const part=(g,id)=>g.getObjectByName('axis.'+id);
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' vs '+y);

test('enemy hull, turret and barrel articulate independently around the collision pivots',()=>{
  const g=buildAxis('tank'),modules=enemyModules();
  const turret=.69,elevation=.15,yaw=-.32;
  const o={...origin,yaw,turret,elevation,modules};
  poseAxis(g,o,0);
  const barrel=part(g,'barrel'),p=barrel.localToWorld(new Vector3(0,0,3.515));
  const reach=1.25+Math.cos(elevation)*3.515;
  close(p.x,reach*Math.sin(yaw+turret));close(p.z,reach*Math.cos(yaw+turret));
  close(p.y,2.08+Math.sin(elevation)*3.515);
  modules.barrel.hp=0;modules.left.hp=0;
  poseAxis(g,o,1);
  assert.ok(barrel.scale.z<.6);
  assert.ok(part(g,'left').material.color.r<part(g,'right').material.color.r);
  poseAxis(g,origin,2);close(barrel.scale.z,1);
  close(part(g,'left').material.color.r,part(g,'right').material.color.r);
});

test('airborne wing, wheels and ground contact use the correct reference frame',()=>{
  const g=buildAxis('plane'),o={...origin,y:22,pitch:.42,roll:-.71};
  poseAxis(g,o,1);
  const q=part(g,'body').localToWorld(new Vector3(3,1.25,.82));
  const [x,y,z]=aircraftLocal(o,[q.x,q.y-o.y,q.z]);
  close(x,3);close(y,1.25);close(z,.82);
  close(part(g,'shadow').getWorldPosition(new Vector3()).y,0);
  assert.equal(part(g,'gear').visible,false);
  const spin=part(g,'prop').rotation.z;
  poseAxis(g,o,1.01);
  assert.notEqual(part(g,'prop').rotation.z,spin);
  poseAxis(g,origin,2);
  assert.equal(part(g,'gear').visible,true);
  close(part(g,'body').position.y,0);
});

test('enemy infantry aim, stride and optical warning are instance-local, even on reused meshes',()=>{
  const a=buildAxis('soldier','sniper'),b=buildAxis('soldier','sniper');
  const mg=buildAxis('soldier','gunner'),rifle=buildAxis('soldier','rifle');
  assert.equal(part(a,'rifle').geometry,part(b,'rifle').geometry);
  assert.notEqual(part(mg,'rifle').geometry,part(rifle,'rifle').geometry);
  assert.equal(part(mg,'lens'),undefined);
  const star=g=>part(g,'lens').children.find(o=>o.isSprite);
  poseAxis(a,{...origin,aim:1,glint:.81,stride:.34,speed:1},.25);
  assert.ok(star(a).visible&&!star(b).visible);
  assert.notEqual(part(a,'left').rotation.x,part(b,'left').rotation.x);
  assert.notEqual(part(a,'rifle').quaternion.y,part(b,'rifle').quaternion.y);
  poseAxis(a,{...origin,hp:0,glint:1},1);
  assert.ok(!star(a).visible);
  poseAxis(a,origin,0);close(part(a,'left').rotation.x,0);
});
