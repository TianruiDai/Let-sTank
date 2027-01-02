import assert from 'node:assert/strict';
import test from 'node:test';
import {Box3,Group,PerspectiveCamera,Vector3} from 'three';
import {makeLongArm} from '../src/longarm.js';
import {buildArms} from '../src/arms.js';
import {equipDrill} from '../src/drill.js';
import {createSim} from '../src/sim.js';
import {inspectWeapon,updateInspection} from '../src/forgeMotion.js';

for(const [id,length] of [['pulse',.76],['forge',.72],['halo',1.04]]){
  test(id+' has a distinct finish, a bounded silhouette and shared, independently posed parts',()=>{
    const a=makeLongArm(id),b=makeLongArm(id);
    assert.equal(a.userData.finish,id);
    assert.equal(a.children.length,3);
    const tags=new Set();
    let tris=0;
    for(const suffix of ['body','magazine','bolt']){
      const part=a.getObjectByName(id+'.'+suffix);
      assert.ok(part?.isMesh);
      const other=b.getObjectByName(part.name);
      assert.notEqual(part,other);
      assert.equal(part.geometry,other.geometry);
      const {position,normal,color,_treatment}=part.geometry.attributes;
      tris+=position.count/3;
      for(const attr of [position,normal,color,_treatment]){
        assert.equal(position.count,attr.count);
        assert.ok(attr.array.every(Number.isFinite));
      }
      for(const tag of _treatment.array)tags.add(tag);
      const bounds=new Box3().setFromObject(part);
      if(suffix!=='body')assert.ok(bounds.intersectsBox(new Box3().setFromObject(a.getObjectByName(id+'.body'))));
    }
    assert.ok(tris<30000,tris);
    assert.ok(Math.abs(new Box3().setFromObject(a).getSize(new Vector3()).z-length)<.055);
    for(const tag of [0,1,8,9,10])assert.ok(tags.has(tag));
    if(id==='halo')assert.ok(tags.has(11));
    a.getObjectByName(id+'.bolt').position.z=.033;
    assert.equal(b.getObjectByName(id+'.bolt').position.z,0);
  });
  test(id+' draws and cycles only the equipped model, clears the sight and can be inspected',()=>{
    const sim=createSim(),s=sim.s;
    sim.reset(true,true,true);
    const k=s.kit;
    assert.ok(equipDrill(sim,[id,'smg','ak47','pistol'],0));
    const camera=new PerspectiveCamera(76,16/9,.021,18),draw=buildArms(camera,()=>new Group());
    const step=dt=>{s.time+=dt;draw(s,dt,s.outdoor);camera.updateMatrixWorld(true);};
    step(.4);
    const gun=camera.getObjectByName(id),bolt=gun.getObjectByName(id+'.bolt');
    assert.ok(gun.visible);
    const rest=gun.position.clone();
    assert.equal(inspectWeapon(s),true);
    updateInspection(s,.72);step(.72);
    assert.ok(gun.position.distanceTo(rest)>.023);
    updateInspection(s,2.5);step(.4);
    k.aiming=true;k.aim=1;
    for(const blend of [0,1]){
      k.opticBlend=blend;step(.4);
      const p=new Vector3();
      let highest=-Infinity;
      gun.traverse(n=>{
        if(!n.isMesh)return;
        const pos=n.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          p.fromBufferAttribute(pos,i).applyMatrix4(n.matrixWorld);
          if(p.z>-.021)continue;
          highest=Math.max(highest,p.project(camera).y);
        }
      });
      assert.ok(highest<-.12,'model intrudes into centre at '+highest);
    }
    k.aiming=false;k.aim=0;s.kick.hand.count++;k.cooldown[id]=.04;k.kick=1;
    step(.02);step(.018);
    assert.ok(bolt.position.z>.005);
    step(.3);assert.equal(bolt.position.z,0);
    sim.kit.select(2);step(.28);assert.ok(!gun.visible);
    assert.ok(camera.getObjectByName('ak47').visible);
  });
}
