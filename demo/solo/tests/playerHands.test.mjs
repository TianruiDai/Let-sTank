import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {glovePair,bindFingerPoses} from '../src/riggedHands.js';
import {createPerformer} from '../src/gestures.js';
import {loadModels} from '../src/models.js';
import {Scene} from 'three';

const local=id=>new URL('../../../art/local/'+id+'.glb.gz',import.meta.url);
const skip=!existsSync(local('hands'))||!existsSync(local('player'));
async function read(id){
  const data=gunzipSync(readFileSync(local(id)));
  return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
}
let body,hands,pair,pose;
if(!skip){
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  body=await read('player');hands=await read('hands');
  pair=glovePair({root:hands.scene,clips:hands.animations});
  pose=bindFingerPoses(body.scene,hands.animations);
}
const joint=(root,i)=>root.getObjectByName('B'+i);
const digits=[5,6,7,9,10,11,13,14,15,17,18,19,21,22,23];

test('first person uses the same rest positions, parents and PMX IDs as the third-person hands',{skip},()=>{
  assert.ok(pair&&pose);
  for(const [hand,wrist] of [[pair[0],90],[pair[1],138]]){
    assert.equal(hand.pmx,true);
    const mesh=hand.skin.getObjectByName(wrist===90?'Glove_L':'Glove_R');
    assert.ok(mesh.isSkinnedMesh&&mesh.material.map);
    for(const i of [0,...digits]){
      const a=joint(hand.skin,i+wrist),b=joint(body.scene,i+wrist);
      assert.equal(a.isBone,true);
      assert.ok(mesh.skeleton.bones.includes(a));
      assert.equal(a.parent.name,b.parent.name);
      assert.ok(a.position.distanceTo(b.position)<1e-6);
    }
    for(const m of [hand.skin,hand.sleeve])m.traverse(obj=>{
      if(!obj.isSkinnedMesh)return;
      const {skinWeight,skinIndex}=obj.geometry.attributes;
      for(let i=0;i<skinWeight.count;i++){
        let total=0;
        for(let j=0;j<4;j++){
          assert.ok(skinIndex.getComponent(i,j)<obj.skeleton.bones.length);
          total+=skinWeight.getComponent(i,j);
        }
        assert.ok(Math.abs(1-total)<.0001);
      }
    });
  }
});

test('two sets of 15 articulated hand poses use normalized rotations and independent trigger fingers',{skip},()=>{
  for(const clip of hands.animations){
    assert.equal(clip.tracks.length,16);
    for(const t of clip.tracks){
      assert.equal(t.times.length,15);
      for(let i=0;i<15;i++){
        assert.equal(t.times[i],i*.5);
        assert.ok(Math.abs(1-Math.hypot(...t.values.slice(i*4,i*4+4)))<1e-5);
      }
    }
  }
  const {skin,bend}=pair[1];
  for(const [mode,index,still] of [['pistol',148,152],['rifle',148,152],['button',144,148]]){
    bend(1,.019,0,mode,0);
    const a=joint(skin,index).quaternion.clone(),b=joint(skin,still).quaternion.clone();
    bend(1,.019,0,mode,1);
    assert.ok(a.angleTo(joint(skin,index).quaternion)>.02,mode);
    assert.ok(b.angleTo(joint(skin,still).quaternion)<1e-5);
  }
});

test('replicas and first-person view use identical joint rotations when firing, steering and loading',{skip},()=>{
  for(const [item,seat,weapon,radius,kick] of [['AP',0,0,.070,0],['pistol2',0,'pistol',.019,.72],
    ['rifle',0,'rifle',.018,.85],['',1,'drive',.044,0],['',2,'button',.044,1]]){
    pose(item,seat,kick);
    for(const [hand,wrist] of [[pair[0],90],[pair[1],138]]){
      if(seat===2&&wrist===90)continue;
      hand.bend(1,radius,0,weapon,kick);
      for(const i of digits){
        const a=joint(hand.skin,wrist+i).quaternion;
        const b=joint(body.scene,wrist+i).quaternion;
        assert.ok(a.angleTo(b)<.001,item+' joint '+(wrist+i));
      }
    }
  }
});

test('the local performer plays all six emotes with its own live rig and facial targets',{skip},async()=>{
  globalThis.__ASSETS__={player:readFileSync(local('player')).toString('base64')};
  await loadModels();
  delete globalThis.__ASSETS__;
  const actor=createPerformer(new Scene());
  assert.equal(actor.isPlayer,true);
  const face=actor.root.getObjectByName('Face');
  const clips=new Set(body.animations.map(a=>a.name));
  for(const mood of ['salute','happy','angry','shock','sad','wink']){
    assert.ok(clips.has(mood));
    actor(mood,1.17);
    assert.ok(face.morphTargetInfluences.some(x=>x>.3),mood);
    assert.ok(face.morphTargetInfluences.every(Number.isFinite));
  }
});
