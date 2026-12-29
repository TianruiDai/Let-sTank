import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Matrix4,PerspectiveCamera,Scene} from 'three';
import {createPerformer,gesturePose} from '../src/gestures.js';
import {crewMates} from '../src/crewMates.js';
import {expressions} from '../src/expressions.js';

test('every wheel choice animates the whole character and returns to rest',()=>{
  const actor=createPerformer(new Scene());
  const children=actor.root.children.length;
  assert.ok(actor.root.userData.nonBlocking);
  const box=new Box3(),matrix=new Matrix4(),signatures=new Set();
  for(const [emotion] of expressions){
    const mid=gesturePose(emotion,.97);
    assert.equal(mid.face,emotion);
    signatures.add(JSON.stringify([mid.left,mid.right]));
    assert.notDeepEqual(mid.right,gesturePose(emotion,.16).right);
    for(let i=0;i<=60;i++){
      actor(emotion,i/20,37+i/20);
      box.makeEmpty();
      for(const mesh of actor.root.children){
        if(!mesh.visible||!mesh.isInstancedMesh)continue;
        assert.ok(mesh.count<=mesh.instanceMatrix.count);
        for(let j=0;j<mesh.count;j++){
          mesh.getMatrixAt(j,matrix);
          assert.ok(matrix.elements.every(Number.isFinite));
          assert.ok(matrix.determinant()>0);
        }
        mesh.computeBoundingBox();box.union(mesh.boundingBox);
      }
      assert.ok(Math.abs(box.min.y)<.003,emotion+' should have a planted boot');
      assert.ok(box.min.x>-.91&&box.max.x<.91);
      assert.equal(actor.root.children.length,children);
    }
    for(const t of [0,3]){
      const pose=gesturePose(emotion,t);
      assert.equal(pose.face,'idle');
      assert.equal(pose.right.hand,'fist');
      assert.equal(pose.left.hand,'fist');
      assert.equal(pose.right.y,.073);
      assert.equal(pose.left.y,.073);
      assert.equal(pose.knees,0);
    }
  }
  assert.equal(signatures.size,expressions.length);
  assert.equal(gesturePose('idle',1),null);
});

test('remote gestures animate between packets and free both hands temporarily',()=>{
  const scene=new Scene(),draw=crewMates(scene,false),camera=new PerspectiveCamera();
  const mates=[0,1,2].map(i=>({id:'player'+i,color:i,hp:1,seat:0,gun:'pistol',external:true,
    emote:'idle',emoteTime:0,outdoor:{x:4+i*2,y:1.59,z:2,yaw:0,pitch:0}}));
  const state={x:0,z:0,yaw:0,time:0,mates};
  const frame=()=>{
    draw(state,1/60,camera);
    const root=scene.getObjectByName('crew.mates');
    for(const mesh of root.children){
      if(mesh.isInstancedMesh)assert.ok(mesh.count<=mesh.instanceMatrix.count);
    }
    return root.children.filter(o=>o.visible&&!o.isInstancedMesh).length;
  };
  assert.equal(frame(),3);
  for(const mate of mates)Object.assign(mate,{emote:'shock',emoteTime:2.8});
  assert.equal(frame(),0);
  // The unlit contact shadow is static. The first opaque batch is the torso.
  const torso=scene.getObjectByName('crew.mates').children.find(o=>o.isInstancedMesh&&o.visible&&!o.material.transparent);
  const start=torso.instanceMatrix.array.slice();
  assert.equal(frame(),0);
  assert.notDeepEqual(torso.instanceMatrix.array,start);
  for(const mate of mates)Object.assign(mate,{emote:'idle',emoteTime:0});
  assert.equal(frame(),3);
});
