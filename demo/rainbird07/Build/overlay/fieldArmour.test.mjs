import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {Scene} from 'three';
import {loadModels,geometry} from './src/models.js';
import {vehicle} from './src/world.js';
import {createSim} from './src/sim.js';
import {buildAxis} from './src/axis.js';
import {poseAxis} from './src/axisMotion.js';

const ctx=new Proxy({}, {get:()=>()=>ctx});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.__ASSETS__={};
for(const [key,file] of [['sherman','FieldTank'],['opposition','FieldEnemy']]){
  __ASSETS__[key]=(await readFile(new URL('./src/'+file+'.glb.gz',import.meta.url))).toString('base64');
}
await loadModels();
delete globalThis.__ASSETS__;

test('field armour keeps a single surface batch per part and separate protected and rubbed finishes',()=>{
  for(const [pack,name] of [['sherman','Hull'],['sherman','Turret'],['sherman','Cannon'],
    ['sherman','LongGun'],['opposition','Axis_tank_armor'],['opposition','Axis_tank_turret']]){
    const g=geometry(pack,name),{position,_armour:finish}=g.attributes;
    assert.equal(g.groups.length,0);
    assert.ok(position.count<65536,'Unity rigid mesh index limit');
    assert.ok(finish?.normalized&&finish.count===position.count,name);
    const metal=new Set(),matte=new Set();
    for(let i=0;i<position.count;i++){
      metal.add(finish.getX(i));matte.add(finish.getY(i));
    }
    assert.ok(metal.size>1&&matte.size>1,name);
  }
});
test('track shoes stay batched on the original belts through motion and breakage',()=>{
  const {s}=createSim(),model=vehicle(new Scene());
  model.roll(.1,s);
  const pads=model.hull.children.find(o=>o.geometry===geometry('sherman','Link'));
  assert.equal(pads.count,168);
  s.damage.left=true;model.roll(.1,s);assert.ok(pads.count<168);
  const enemy=buildAxis('tank'),left=enemy.getObjectByName('axis.left');
  const links=left.children.filter(o=>o.isInstancedMesh);
  assert.equal(links.length,1);
  assert.ok(links[0].geometry.attributes.color,'contact ridges and inset pad');
  poseAxis(enemy,{x:0,y:0,z:0,hp:1,yaw:0,stride:.35},.1);
  const before=links[0].instanceMatrix.array.slice();
  poseAxis(enemy,{x:0,y:0,z:0,hp:0,yaw:0,stride:.35},.2);
  assert.notDeepEqual(links[0].instanceMatrix.array,before);
});

test('the field pack keeps fighter glazing and gear attached to their own pivots',()=>{
  const fighter=buildAxis('plane');
  const gear=fighter.getObjectByName('axis.gear');
  const body=fighter.getObjectByName('axis.body');
  assert.equal(body.geometry.attributes._armour.normalized,true);
  assert.equal(gear.geometry.attributes._armour.normalized,true);
  const airborne={x:0,y:8,z:0,hp:1,yaw:0};
  poseAxis(fighter,airborne,0);
  assert.equal(gear.visible,false);
  poseAxis(fighter,{...airborne,y:0},.1);
  assert.equal(gear.visible,true);
});
