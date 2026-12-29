import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Matrix4,PerspectiveCamera,Scene,Vector3} from 'three';
import {createPerformer,gesturePose} from '../src/gestures.js';
import {crewMates} from '../src/crewMates.js';
import {crewLegs} from '../src/crewman.js';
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
  // A first packet received mid-sob should put every classic replica on
  // the floor immediately, then restore the original stance and props.
  for(const mate of mates)Object.assign(mate,{emote:'sad',emoteTime:1.67});
  assert.equal(frame(),0);
  const sitting=torso.instanceMatrix.array.slice();
  for(const mate of mates)Object.assign(mate,{emote:'idle',emoteTime:0});
  assert.equal(frame(),3);
  for(let i=0;i<3;i++){
    const y=16*i+13;
    assert.ok(sitting[y]+.23<torso.instanceMatrix.array[y]);
    assert.ok(Math.abs(start[y]-torso.instanceMatrix.array[y])<.08);
  }
});

test('classic crew fold the legs outwards, sob into both gloves and push up from the ground',()=>{
  const seated=gesturePose('sad',1.33),brace=gesturePose('sad',2.36);
  for(const side of ['left','right']){
    const glove=seated[side];
    assert.equal(glove.hand,'fist');
    assert.ok(Math.abs(glove.x)<.25&&glove.y>.7&&glove.z>.44);
    assert.equal(brace[side].hand,'palm');
    assert.ok(brace[side].y<0&&Math.abs(brace[side].x)>.48);
  }
  for(const peak of [.92,1.33,1.84]){
    assert.ok(gesturePose('sad',peak).pitch<gesturePose('sad',peak+.21).pitch);
  }
  for(const detail of [false,true]){
    const batches=[],base=new Matrix4();
    const draw=crewLegs(geometry=>{
      const transforms=[];
      batches.push({geometry,transforms});
      return m=>transforms.push(m.clone());
    },1,detail);
    const [thigh,boot]=batches;
    let previous;
    for(let frame=0;frame<=180;frame++){
      thigh.transforms.length=boot.transforms.length=0;
      draw(base.identity(),0,false,false,gesturePose('sad',frame/60));
      const height=base.elements[13];
      if(frame===0||frame===180)assert.ok(height>.59);
      if(previous!=null)assert.ok(Math.abs(height-previous)<.046);
      previous=height;
      assert.equal(boot.transforms.length,2);
      for(const [i,transform] of boot.transforms.entries()){
        const bounds=boot.geometry.boundingBox.clone().applyMatrix4(transform);
        assert.ok(Math.abs(bounds.min.y)<.001);
        if(frame<45||frame>140)continue;
        assert.ok(height<.23);
        const knee=new Vector3().setFromMatrixPosition(transform);
        const heel=new Vector3(0,-.30,0).applyMatrix4(transform);
        assert.ok(knee.distanceTo(new Vector3(0,-.271,0).applyMatrix4(thigh.transforms[i]))<1e-6);
        assert.ok(knee.z>base.elements[14]+.25&&heel.z<knee.z-.1);
        assert.ok(heel.x*(i===0?-1:1)>.4);
      }
    }
  }
});
