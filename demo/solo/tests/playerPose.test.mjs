import test from 'node:test';
import assert from 'node:assert/strict';
import {Bone,Group,Vector3} from 'three';
import {createPlayerPose} from '../src/playerPose.js';

// A minimal synthetic bind rig keeps the motion tests independent of the
// optional personal character asset. Two meshes use different morph orders.
function rig(ceobe=false){
  const root=new Group(),b=[];
  function bone(i,parent,x=0,y=0,z=0){
    const node=b[i]=new Bone();
    node.name='B'+i;
    node.position.set(x,y,z);
    (b[parent]??root).add(node);
  }
  if(ceobe)root.userData.character='ceobe';
  bone(2,null,0,1);bone(34,2,0,-.425);
  bone(13,2);bone(14,13);bone(15,14,0,.47);
  bone(16,15,0,.06);bone(17,16,0,.1);
  for(const [a,s] of [[74,1],[122,-1]]){
    bone(a,15,.09*s);
    bone(a+7,a,.17*s,-.17);
    bone(a+16,a+7,.17*s,-.17);
    bone(a+29,a+16,.07*s,-.07);
    bone(a===74?518:542,a);
  }
  const face=new Group(),eyes=new Group();
  if(ceobe){
    bone(294,17);bone(301,17);bone(662,13);
  }
  const count=ceobe?40:35;
  face.morphTargetDictionary=Object.fromEntries(Array.from({length:count},(_,i)=>['M'+i,i]));
  face.morphTargetInfluences=Array(count).fill(0);
  eyes.morphTargetDictionary=ceobe?{M10:0,M11:1,Other:2}:{M9:0,M3:1,Other:2};
  eyes.morphTargetInfluences=[0,0,.37];
  root.add(face,eyes);
  const pose=createPlayerPose(root);
  function sample(params){
    pose(params);root.updateMatrixWorld(true);
    const all=b.flatMap(n=>n.matrixWorld.toArray());
    assert.ok(all.every(Number.isFinite));
    return [...all,...face.morphTargetInfluences,...eyes.morphTargetInfluences];
  }
  const point=i=>b[i].getWorldPosition(new Vector3());
  return {root,b,sample,point,face:face.morphTargetInfluences,eyes:eyes.morphTargetInfluences};
}

test('missing character rigs fall back without changing the model',()=>{
  assert.equal(createPlayerPose(new Group()),null);
});

test('Ceobe uses her own expression channels and replays ear and tail motion from the clock',()=>{
  const {sample,b,face,eyes}=rig(true),idle=sample({time:1});
  for(const [mood,id] of Object.entries({happy:1,salute:33,angry:36,shock:7,sad:34,wink:2})){
    sample({mood,elapsed:1,time:1});
    assert.ok(face[id]>.45,mood);
    assert.deepEqual(eyes,[face[10],face[11],.37]);
    if(mood==='shock')assert.ok(eyes[0]>.6);
    if(mood==='sad')assert.ok(Math.abs(b[294].rotation.z)>.18&&Math.abs(b[301].rotation.z)>.18);
    if(mood==='happy')assert.ok(Math.abs(b[662].rotation.y)>.1);
    assert.deepEqual(sample({mood,elapsed:3,time:1}),idle);
  }
  sample({time:2.2});
  assert.equal(face[0],1);
});

test('pose preserves the world anchor and can be sampled in any order',()=>{
  const {root,sample}=rig();
  root.position.set(2,3,4);root.rotation.y=1.2;root.scale.setScalar(.6);
  root.updateMatrix();
  const anchor=root.matrix.clone(),idle=sample({time:1});
  const entry={time:2,mood:'salute',elapsed:1};
  const salute=sample(entry);
  for(const held of ['pistol','pistol2','smg','rifle','HE','AP','canA','canB','wrench'])
    sample({time:3,stride:2,walk:.9,held,aim:.98,pitch:.6,yaw:-.3});
  assert.deepEqual(sample(entry),salute);
  assert.deepEqual(sample({mood:'salute',elapsed:3,time:1}),idle);
  assert.deepEqual(root.matrix,anchor);
});

test('all six gestures move the face and reset, with per-mesh morph order',()=>{
  const {sample,eyes,face}=rig(),idle=sample();
  for(const [mood,id] of Object.entries({happy:3,salute:13,angry:16,shock:9,sad:14,wink:1})){
    sample({mood,elapsed:1});
    assert.ok(face[id]>.45,mood);
    assert.deepEqual(eyes,[face[9],face[3],.37]);
    assert.deepEqual(sample({mood,elapsed:3}),idle);
  }
});

test('hands fall to the sides, salute reaches the brow and legs lower the head',()=>{
  const {sample,point}=rig();
  sample();
  const y=point(17).y;
  assert.ok(point(90).y<1.06&&point(138).y<1.06);
  sample({mood:'salute',elapsed:1});
  assert.ok(point(138).y>y-.1&&point(90).y<1.08);
  for(const state of [{crouch:1},{seat:1}]){
    sample(state);
    assert.ok(point(17).y<y-.3);
  }
  sample({held:'rifle'});
  assert.ok(point(90).z>point(138).z+.13);
});
