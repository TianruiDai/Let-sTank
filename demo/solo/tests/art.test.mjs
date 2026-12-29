import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene,Group} from 'three';
import {loadModels,instantiate,geometry} from '../src/models.js';
import {vehicle} from '../src/world.js';
import {buildHull} from '../src/hull.js';
import {buildFront} from '../src/front.js';
import {buildRack} from '../src/rack.js';
import {buildEquipment} from '../src/equipment.js';
import {buildFuelStation} from '../src/fuelmesh.js';
import {buildGloves} from '../src/gloves.js';
import {buildAxis} from '../src/axis.js';
import {buildProp} from '../src/oasis.js';
import {weaponModel} from '../src/weaponModel.js';
import {cabinParts,refitCabin,actorKey} from '../src/refit.js';

const ctx=new Proxy({measureText:s=>({width:s.length*12})},{get:(o,k)=>o[k]??(()=>ctx)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.Path2D=class{moveTo(){}lineTo(){}closePath(){}};
const models=['sherman','cabin','opposition','oasis','crew','hands','guns'];
globalThis.__ASSETS__={};
for(const id of models){
  const packed=await readFile(new URL('../../../art/runtime/'+id+'.glb.gz',import.meta.url));
  __ASSETS__[id]=packed.toString('base64');
}
await loadModels();
delete globalThis.__ASSETS__;
test('all seven Blender libraries decode to bounded, coloured geometry',()=>{
  for(const id of models){
    const {root}=instantiate(id);
    let meshes=0;
    root.traverse(m=>{
      if(!m.isMesh)return;
      const g=m.geometry;
      if(!g.boundingSphere)g.computeBoundingSphere();
      assert.ok(g.boundingSphere.radius>0&&Number.isFinite(g.boundingSphere.radius),id+' '+m.name);
      assert.ok(g.attributes.normal,id+' '+m.name);
      if(['sherman','cabin','oasis','opposition'].includes(id))assert.ok(g.attributes.color,id+' '+m.name);
      meshes++;
    });
    assert.ok(meshes>0,id);
  }
});
test('the vehicle retains elevation, azimuth, upgrades and 168 linked shoes',()=>{
  const {hull,tower,gun}=vehicle(new Scene());
  for(const name of ['Hull','SuspensionL','SuspensionR','Turret','Mantlet','BowGun','LongGun','Cannon','HeavyMG']){
    assert.ok(hull.getObjectByName(name)?.geometry===geometry('sherman',name)&&geometry('sherman',name),name);
  }
  assert.ok(tower.getObjectByName('Turret')&&gun.getObjectByName('Cannon'));
  assert.ok(hull.children.some(o=>o.isInstancedMesh&&o.count===168&&o.geometry===geometry('sherman','Link')));
});
test('all cockpit castings fit their original interaction targets including movable controls',()=>{
  const root=new Group(),front=new Group(),tower=new Group();
  root.add(tower,front);
  const tag=(k,o)=>{o.userData.interact=k};
  buildHull(root,tag,tower);buildFront(front,tag);buildRack(tower,tag);
  buildEquipment(tower,tag);buildFuelStation(tower,tag);buildGloves(front);
  const before=new Map(cabinParts(root));
  const {root:library}=instantiate('cabin');
  refitCabin(root);
  let count=0;
  library.traverse(m=>{
    if(!m.isMesh)return;
    assert.ok(before.get(m.name)?.geometry===m.geometry,m.name);
    count++;
  });
  assert.equal(count,70);
});
test('every hostile pivot and all eight scenery pieces use Blender meshes',()=>{
  for(const key of ['tank','plane','rifle','sniper','gunner']){
    const kind=['plane','tank'].includes(key)?key:'soldier';
    const group=buildAxis(kind,key);
    group.traverse(m=>{
      if(!m.isMesh||!m.name.startsWith('axis.')||m.name==='axis.shadow')return;
      const name=actorKey(kind,key,m.name.slice(5));
      assert.ok(m.geometry===geometry('opposition',name),name);
    });
  }
  for(const k of ['house','wall','drum','crate','tower','cache','tent','sandbags']){
    assert.ok(buildProp(k).children[0].geometry===geometry('oasis',k),k);
  }
});
test('grip transforms are independent, including the slide, bolt and detachable magazines',()=>{
  for(const [type,end] of [['pistol','slide'],['pistol2','slide'],['smg','magazine'],['rifle','bolt']]){
    const a=weaponModel(type),b=weaponModel(type);
    assert.ok(a&&b);
    const find=o=>o.children.find(c=>c.name.endsWith('.'+end));
    assert.ok(find(a)&&find(b)&&find(a)!==find(b),type);
    assert.ok(find(a).geometry===find(b).geometry);
  }
});
