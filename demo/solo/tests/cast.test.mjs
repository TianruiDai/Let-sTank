import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {Group,Vector3} from 'three';
import {glovePair,bindFingerPoses} from '../src/riggedHands.js';
import {cast,handId} from '../src/cast.js';
import {crewCharacter} from '../src/crewHost.js';
import {loadModels,getCharacter,selectCharacter,instantiate,canSelect} from '../src/models.js';
import {performerPool} from '../src/gestures.js';

const assets=cast.flatMap(({id})=>[id,handId(id)]);
const local=name=>new URL('../../../art/local/'+name+'.glb.gz',import.meta.url);
const skip=!assets.every(id=>existsSync(local(id)));
test('room and settings use a closed set of five roster entries',()=>{
  assert.equal(new Set(assets).size,10);
  for(const {id} of cast)assert.equal(crewCharacter(id),id);
  for(const invalid of ['../ceobe','tideHands','constructor','__proto__','',0,null,{}]){
    assert.equal(crewCharacter(invalid),'crew');
    assert.equal(selectCharacter(invalid),false);
  }
});
if(!skip){
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  globalThis.__ASSETS__=Object.fromEntries(assets.map(id=>[id,readFileSync(local(id)).toString('base64')]));
  await loadModels();
}
test('changing characters detaches the previous avatar and reuses its own skeleton on return',{skip},()=>{
  const group=new Group(),current=performerPool(group),first=current();
  for(const {id} of cast){
    assert(canSelect(id)&&selectCharacter(id));
    const a=current();
    assert.equal(a.id,id);
    assert(a.isPlayer&&a.head?.isBone);
    a('salute',1.26,1.26);
    assert.equal(group.children.length,1);
    assert.equal(group.children[0],a.root);
    assert(!selectCharacter(handId(id)));
    assert.equal(getCharacter(),id);
  }
  selectCharacter('player');assert.equal(current(),first);
});
for(const {id:name} of cast)test(name+' full skeleton, weights, bind rotations and 15 paired grip poses',{skip},()=>{
  const {root:scene,clips}=instantiate(name);
  const {root,clips:animations}=instantiate(handId(name));
  assert.equal(clips.length,7);
  const body={scene},hands={scene:root,animations};
 const pair=glovePair({root:hands.scene,clips:hands.animations}),driver=bindFingerPoses(body.scene,hands.animations);
 assert(pair&&driver);
 let count=0;
 hands.scene.traverse(m=>{
   if(!m.isSkinnedMesh)return;
   let {skinIndex:j,skinWeight:w,normal:n,position:p}=m.geometry.attributes;
   for(let i=0;i<j.count;i++){let sum=0;
    for(let k=0;k<4;k++){assert(j.getComponent(i,k)<m.skeleton.bones.length);sum+=w.getComponent(i,k)}
    assert(Math.abs(1-sum)<.0001);
    const len=new Vector3().fromBufferAttribute(n,i).length();assert(Math.abs(len-1)<.005, name+' '+m.name+' norm '+len);
    count++;
   }
 });
 for(const [index,wrist] of [[0,90],[1,138]]){
  const h=pair[index];assert(h.pmx);
  const clip=hands.animations[index];assert.equal(clip.tracks.length,16);for(let t of clip.tracks){
    assert.equal(t.times.length,15);for(let j=0;j<15;j++){assert.equal(t.times[j],j*.5);assert(Math.abs(Math.hypot(...t.values.slice(j*4,j*4+4))-1)<1e-4)}
  }
  for(let i of [0,5,6,7,9,10,11,13,14,15,17,18,19,21,22,23]){
    const a=h.skin.getObjectByName('B'+(wrist+i)),b=body.scene.getObjectByName('B'+(wrist+i));
    assert(a.isBone&&b.isBone);assert.equal(a.parent.name,b.parent.name);assert(a.position.distanceTo(b.position)<1e-6);
  }
  for(const [item,seat,weapon,radius,kick] of [['AP',0,0,.070,0],['pistol2',0,'pistol',.019,.72],['rifle',0,'rifle',.018,.85],['',1,'drive',.044,0],['',2,'button',.044,1]]){
    if(seat===2&&index===0)continue;
    driver(item,seat,kick); h.bend(1,radius,0,weapon,kick);
    for(let i of [5,6,7,9,10,11,13,14,15,17,18,19,21,22,23]){
      const a=h.skin.getObjectByName('B'+(wrist+i)),b=body.scene.getObjectByName('B'+(wrist+i));assert(a.quaternion.angleTo(b.quaternion)<1e-4);
    }
  }
 }
  assert(count>4000);
});
