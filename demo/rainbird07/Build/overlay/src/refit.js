import {Workshop} from './toolFinish.js';
import {Armour} from './armour.js';
import {Enamel} from './enamel.js';

// Each named component is authorable in its own pivot frame. Keep existing
// nodes, contacts, hit targets and the dynamic dials mounted on those frames.
import * as T from 'three';
import {geometry} from './models.js';

const clean=name=>name.replaceAll('-','L').replaceAll('.','_').replace(/[^A-Za-z0-9_]/g,'');
export const actorKey=(kind,role,pivot)=>'Axis_'+(kind==='soldier'?role:kind)+'_'+clean(pivot);

export function cabinParts(root){
  const serial=new Map(),parts=[];
  function visit(o,parent){
    const id=o.userData.interact||parent;
    // Weapons are independent assets. Do not depend on their mesh ordering.
    if(o.userData.chamberRound||['rifle','pistol','pistol2','smg','r99','ak47'].includes(id))return;
    if(o.isMesh&&o.geometry?.attributes.color?.itemSize===3&&o.material.vertexColors&&!o.material.transparent&&!o.material.map){
      const b='Station_'+clean(id||o.name||'fixed');
      const i=serial.get(b)||0;serial.set(b,i+1);
      parts.push([b+'_'+i,o]);
    }
    for(const c of o.children)visit(c,id);
  }
  visit(root,'');return parts;
}
export function refitCabin(root){
  for(const [k,mesh] of cabinParts(root)){
    const g=geometry('cabin',k);
    // Portable equipment already has a material and geometry in its own
    // pivot frame. Never replace one of those parts with baked rack props.
    if(mesh.userData.portablePart)continue;
    if(g){
      mesh.geometry=g;
      // Recess only the bulkhead behind the live controls, clearing the port.
      if(k==='Station_drive_4')mesh.scale.y=.764;
      if(k.startsWith('Station_breech_'))mesh.material=new Workshop(4);
      else if(/^Station_(channel|power|mic|mg|elevate|traverse|fire|drive|gun)_/.test(k))mesh.material=new Workshop(0);
      else mesh.material=new Enamel({roughness:.46});
    }
  }
}
export function vehicleParts({hull,tower,gun}){
  const named=name=>hull.getObjectByName(name);
  const map={Hull:hull,Turret:tower,Mantlet:gun,Cannon:named('stock.barrel'),
    BowGun:named('stock.mg'),LongGun:named('module.barrel'),HeavyMG:named('module.mg')};
  return Object.entries(map).map(([k,obj])=>[k,obj,obj.children.filter(c=>c.isMesh&&!c.isInstancedMesh&&!c.material.map&&!c.material.transparent)]);
}
export function refitVehicle(model){
  const finish=new Armour();
  for(const [name,owner,sources] of vehicleParts(model)){
    const keys=name==='Hull'?['Hull','SuspensionL','SuspensionR']: [name];
    const shapes=keys.map(k=>geometry('sherman',k));
    if(shapes.some(x=>!x))continue;
    // The GLB has raised stars and hull number plates of its own.
    if(name==='Hull'||name==='Turret')for(const o of owner.children.slice()){
      if(o.isMesh&&o.material.map&&o.material.transparent&&o.position.y===0)owner.remove(o);
    }
    for(const o of sources){owner.remove(o);o.geometry.dispose();}
    for(const [i,g] of shapes.entries()){
      const mesh=new T.Mesh(g,finish);mesh.castShadow=mesh.receiveShadow=true;
      if(name==='Cannon'||name==='LongGun'){
        mesh.scale.x=mesh.scale.y=.65;
      }
      mesh.name=keys[i];owner.add(mesh);
    }
  }
}
