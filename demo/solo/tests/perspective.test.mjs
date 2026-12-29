import test from 'node:test';
import assert from 'node:assert/strict';
import {MathUtils,PerspectiveCamera,Vector3} from 'three';
import {createChase,cabinCamera,wantsThird} from '../src/perspective.js';
import {createKit} from '../src/kit.js';
import {createField,sightLine,shootField} from '../src/field.js';
import {steel} from '../src/knifeMesh.js';

function setup(){
  const s={x:0,z:0,yaw:0,hp:100,thirdPerson:true,external:true,
    field:createField(),kit:createKit(),outdoor:{x:12,y:1.59,z:0,yaw:0,pitch:0}};
  const camera=new PerspectiveCamera(76,16/9,.04,400);
  const follow=createChase();
  const step=()=>{
    const p=s.outdoor;
    camera.position.set(p.x,p.y,p.z);
    camera.rotation.set(p.pitch,-p.yaw,0,'YXZ');
    return follow.place(camera,s,1/60);
  };
  return {s,p:s.outdoor,k:s.kit,camera,step,follow};
}
test('seats, climbs, actions and ADS keep the saved walk camera intact',()=>{
  const {s,k,step}=setup();
  for(const key of ['seat','climb','atTitle','emoteTime']){
    s[key]=1;assert.equal(step(),false);s[key]=0;assert.ok(step());
  }
  k.aiming=true;assert.equal(step(),false);
  k.aiming=false;k.aim=.12;assert.equal(step(),false);
  k.aim=.01;assert.ok(step());
  s.external=false;assert.ok(wantsThird(s));
  s.thirdPerson=false;assert.equal(wantsThird(s),false);
});
test('cabin convergence preserves the device at arm’s reach in portrait and landscape',()=>{
  for(const aspect of [.56,1.78,2.33])for(const pitch of [-1,-.4,0,.55,1.4]){
    const lens=new PerspectiveCamera(70,aspect,.02,18);
    lens.position.set(.46,1.36,.39);lens.rotation.set(pitch,2.74,0,'YXZ');
    const distance=.82-.235*MathUtils.smoothstep(pitch,.28,1.49);
    const focus=lens.getWorldDirection(new Vector3()).multiplyScalar(distance).add(lens.position);
    const cut=cabinCamera(lens);
    lens.updateProjectionMatrix();lens.updateMatrixWorld();
    focus.project(lens);
    assert.ok(Number.isFinite(cut)&&cut>0);
    assert.ok(Math.hypot(focus.x,focus.y)<1e-6);
  }
});
test('a wall retracts the boom, opens smoothly when destroyed and never shifts the simulated eye',()=>{
  const {s,p,camera,step}=setup();
  const wall={kind:'wall',hp:5,x:p.x,y:0,z:1.4,sn:0,c:1,radius:3,boxes:[[-3,3,0,3,-.12,.12]]};
  const start={...p};
  s.range={objects:[wall]};assert.ok(step());assert.ok(camera.position.z<1.27);
  wall.z=.39;assert.equal(step(),false);assert.equal(camera.position.z,0);
  wall.hp=0;
  for(let i=0;i<6;i++)step();
  assert.ok(camera.position.z>1.3&&camera.position.z<2.91);
  for(let i=0;i<40;i++)step();
  assert.ok(camera.position.z>2.89);
  assert.deepEqual(p,start);
  p.x=0;p.z=-3.5;assert.equal(step(),false);
  p.x=12;p.pitch=1.25;step();
  assert.ok(camera.position.y>.085);
});
test('over-shoulder reticle projects the same shot, even with kick and motion',()=>{
  const {s,k,p,camera,step,follow}=setup();
  k.active=0;k.slots[0]='rifle';
  p.pitch=-.12;p.yaw=.4;p.moveSpeed=3.3;p.stride=3.4;s.kick={hand:{pitch:.02,yaw:-.035}};
  assert.ok(step());
  const hit=sightLine(s,'rifle').contact;
  const projected=new Vector3().copy(hit).project(camera);
  assert.ok(Math.hypot(projected.x-follow.reticle.x,projected.y-follow.reticle.y)<1e-6);
  shootField(s,'rifle');
  s.thirdPerson=false;assert.equal(step(),false);shootField(s,'rifle');
  for(const effect of s.field.effects)assert.deepEqual(effect.b,hit);
  assert.equal(s.field.effects.length,2);
});
test('the same sight trace still reports a test shot at a vehicle module',()=>{
  const {s,p}=setup();
  Object.assign(s,{testFire:true,modules:{},recoil:0,pitch:0,turret:0,bowYaw:0,bowPitch:0,weapons:{extension:0}});
  Object.assign(p,{x:0,z:5,y:1.23});
  const hits=[];
  assert.ok(shootField(s,'pistol',id=>hits.push(id)));
  assert.deepEqual(hits,['engine']);
});
test('the candy knife has one vertex-coloured mesh, bevel normals and the original reach',()=>{
  const blade=steel(),g=blade.geometry;
  for(const k of ['color','position','normal']){
    assert.equal(g.attributes[k].count,g.attributes.position.count);
    assert.ok(g.attributes[k].array.every(Number.isFinite));
  }
  g.computeBoundingBox();
  assert.ok(Math.abs(g.boundingBox.max.y-.327)<.001);
  assert.ok(blade.material.vertexColors);
  g.dispose();blade.material.dispose();
});
