// Exercise the live cabin and exterior renderers with production weapon and
// round sockets. The nickname canvas is mocked, the skeleton and transforms are real.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Scene,PerspectiveCamera,Vector3,Raycaster} from 'three';
import {crewMates} from './src/crewMates.js';
import {loadModels} from './src/models.js';
import {heightAt} from './src/escapeMap.js';
import {roundPose} from './src/loadingStroke.js';

const asset=path=>readFileSync(new URL(path,import.meta.url)).toString('base64');
globalThis.__ASSETS__={guns:asset('../../art/runtime/frontline/guns.glb.gz'),items:asset('../../art/runtime/rainbird07/items.glb.gz')};
await loadModels();
const V=(...args)=>new Vector3(...args);
const member=(id,x=0)=>({id,bird:{color:1,eyes:2,hat:3,outfit:2},name:id,color:0,hp:1,
  external:true,seat:0,emote:'idle',gun:'rifle',aim:.91,outdoor:{x,y:1.59,z:0,yaw:Math.PI,pitch:.13},
  view:{x,y:1.36,z:0,yaw:0,pitch:0}});
function setup(inside=false){
  const cam=new PerspectiveCamera(55,16/9,.03,150),scene=new Scene(),draw=crewMates(scene,inside);
  cam.position.set(0,1,3.8);
  const s={x:0,z:0,yaw:0,time:.2,hatch:true,external:!inside,turret:0,seat:0,mates:[]};
  function visible(name){
    const result=[];
    scene.traverseVisible(o=>{if(name==='tag'?o.isSprite:o.name===name)result.push(o);});
    return result;
  }
  function frame(n=1){
    while(n--){s.time+=1/60;draw(s,1/60,cam);}
    scene.updateMatrixWorld(true);
  }
  return {scene,cam,s,visible,frame};
}
test('wardrobe and nameplates follow each slot through a roster shuffle and reconnect',()=>{
  const noop=()=>{},ctx={measureText:t=>({width:t.length*42}),clearRect:noop,beginPath:noop,roundRect:noop,arc:noop,fill:noop};
  globalThis.document={createElement(){return {getContext(){return {...ctx,fillText:t=>this.text=t};}};}};
  try{
    const {s,cam,frame,visible}=setup(),a=member('蛋黄上校',-1.34),b=member('白羽'),c=member('蓝莓',1.34);
    c.bird={color:3,eyes:1,hat:4,outfit:1};
    s.mates=[a,b,c];cam.position.set(0,.87,2.43);s.zoom=true;frame();
    const first=visible('crew.goose');
    assert.equal(first.length,3);
    assert.deepEqual(visible('tag').map(t=>t.material.map.image.text),s.mates.map(m=>m.name));
    assert.ok(visible('tag')[1].position.y>2.1,'name clears tall hat when seen from below');
    b.bird={...b.bird};frame();
    assert.equal(visible('crew.goose')[1],first[1]);
    b.bird.hat=1;s.mates=[b,c];frame();
    assert.equal(first[0].parent,null);
    assert.equal(visible('crew.goose').length,2);
    assert.deepEqual(visible('tag').map(t=>t.material.map.image.text),[b.name,c.name]);
    assert.deepEqual(visible('crew.goose').find(o=>o.userData.crewId===b.id).userData.profile,b.bird);
    s.mates=[];frame();assert.equal(visible('crew.goose').length+visible('tag').length,0);
    s.mates=[c];frame();assert.equal(visible('crew.goose')[0].userData.profile.hat,4);
    assert.equal(visible('tag')[0].material.map.image.text,c.name);
  }finally{delete globalThis.document;}
});
test('both feathers align with raised, reloading and firing guns while moving',()=>{
  const {s,scene,frame,visible}=setup(),m=member('Loader');s.mates=[m];
  for(const [id,name,handY] of [['smg','smg',-.061],['rifle','rifle',-.032],['pistol','sidearm',-.057],['pistol2','sidearm.heavy',-.057]]){
    m.gun=id;
    for(let i=0;i<=20;i++){
      m.outdoor.x+=.015;m.outdoor.moveSpeed=1.6;
      m.outdoor.pitch=.38-i*.04;m.reload=i/20;m.shot=i===0;frame();
      const gun=visible(name)[0];
      assert.ok(gun?.userData.nonBlocking,id);
      const grip=gun.localToWorld(V(.024,handY,.012));
      const palm=visible('crew.glove-1')[0].getWorldPosition(V());
      assert.ok(palm.distanceTo(grip)<.001);
      const support=gun.worldToLocal(visible('crew.glove1')[0].getWorldPosition(V()));
      assert.ok(Math.abs(support.x)<.062&&support.z<0&&support.z>-.22);
      assert.equal(new Raycaster(grip.clone().add(V(0,0,2)),V(0,0,-1)).intersectObject(scene,true).length,0);
    }
  }
  m.gun=null;m.pack=0;frame();
  const box=visible('crew.salvage')[0];
  for(const side of [-1,1]){
    const wing=visible('crew.glove'+side)[0].getWorldPosition(V());
    assert.ok(wing.distanceTo(box.localToWorld(V(side*.277,0,0)))<.001);
  }
  m.pack=null;m.melee=.31;frame();assert.equal(visible('crew.salvage').length,0);
});
test('crew follow tank rotation, crouch, slide, jump, lean and fall, with no upright armed casualty',()=>{
  const {s,frame,visible}=setup(),m=member('Scout',.52);s.mates=[m];
  Object.assign(s,{x:14,z:179,yaw:Math.PI/2,range:{run:{}}});frame();
  const actor=visible('crew.goose')[0],head=visible('crew.head')[0],level=heightAt(14,179.52);
  assert.ok(actor.position.distanceTo(V(14,level,179.52))<.001);
  const height=()=>head.getWorldPosition(V()).y-level;
  const stand=height();
  m.outdoor.lean=.95;frame(12);assert.ok(actor.rotation.z>.19);
  Object.assign(m.outdoor,{lean:0,slide:1});frame(18);assert.ok(height()<stand-.41);
  Object.assign(m.outdoor,{slide:0,y:.92});frame(18);assert.ok(height()<stand-.41);
  Object.assign(m.outdoor,{y:2.07,airborne:true});frame(18);assert.ok(height()>stand+.3);
  Object.assign(m.outdoor,{y:1.59,airborne:false});m.hp=0;frame(75);
  assert.ok(height()<.59);assert.equal(visible('rifle').length,0);
});
test('inside the hull, seats face the turret and the loading wing tracks the primer',()=>{
  const {s,frame,visible}=setup(true),m=member('Loader');s.mates=[m];
  Object.assign(m,{gun:null,external:false,seat:3});s.turret=.63;frame();
  const actor=visible('crew.goose')[0];
  assert.ok(Math.abs(actor.rotation.y-Math.PI+.63)<.0001);
  assert.ok(actor.position.y>.35);
  Object.assign(m,{seat:0,holding:'AP',feed:.95});
  for(const angle of [0,.42,-.93]){
    s.turret=angle;frame();
    const base=V(),axis=V();roundPose(m.feed,angle,0,base,axis);
    const shell=visible('item.AP')[0];
    assert.ok(shell.getWorldPosition(V()).distanceTo(base)<.001);
    assert.ok(shell.localToWorld(V(0,.5,0)).distanceTo(base.clone().addScaledVector(axis,.5))<.001);
    assert.ok(visible('crew.glove-1')[0].getWorldPosition(V()).distanceTo(base)<.15);
  }
  m.seat=2;m.holding=null;delete m.feed;frame();
  assert.equal(visible('item.AP').length,0);
  assert.equal(actor.position.x,.625);
  s.external=true;frame();assert.equal(visible('crew.goose').length,0);
});
