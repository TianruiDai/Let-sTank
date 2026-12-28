import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeMitt} from '../src/mitt.js';
import {buildArms} from '../src/arms.js';
import {createSim} from '../src/sim.js';

// In glove-local space the fingers extend along -Z, regardless of wrist pose.
function reach(skin){
  const {position,normal}=skin.geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));
  assert.equal(normal.count,position.count);
  assert.ok(normal.array.every(Number.isFinite));
  let length=0;
  for(let i=0;i<position.count;i++)length=Math.max(length,-position.getZ(i));
  return length;
}

test('the palm, thumb and fingers form one closed, consistently wound surface',()=>{
  const {skin,bend}=makeMitt(new T.Group(),new T.MeshStandardMaterial());
  bend(0,.069,0,0,0,0,0,1);
  const {index,attributes:{position,normal}}=skin.geometry;
  const faces=index.array,n=position.count,edges=new Set(),used=new Set(faces);
  const v=new T.Vector3();
  for(const i of used){
    assert.ok(i<n);
    assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<1e-4);
  }
  for(let i=0;i<faces.length;i+=3){
    for(let j=0;j<3;j++){
      const a=faces[i+j],b=faces[i+(j+1)%3];
      assert.notEqual(a,b);
      assert.ok(!edges.has(a*n+b),'duplicate or reversed face');
      edges.add(a*n+b);
    }
  }
  for(const edge of edges){
    const a=Math.floor(edge/n),b=edge%n;
    assert.ok(edges.has(b*n+a),'open seam');
  }
  // A glove has the topology of a sphere, even with the thumb opening.
  assert.equal(used.size-edges.size/2+faces.length/3,2);
});

test('fingers curl farther around a thin handle and return to rest on release',()=>{
  const {skin,bend}=makeMitt(new T.Group(),new T.MeshStandardMaterial());
  function pose(grip,radius){
    bend(grip,radius,0,0,0,0,0,1);
    return reach(skin);
  }
  const open=pose(0,.017),half=pose(.5,.017),closed=pose(1,.017);
  assert.ok(open>half&&half>closed);
  const shell=pose(1,.069);
  assert.ok(open>shell&&shell>closed);
  assert.equal(pose(0,.017),open);
});

test('two independent gloves reuse their meshes and buffers across handoffs and firing',()=>{
  const {s}=createSim(),camera=new T.PerspectiveCamera();
  const update=buildArms(camera,()=>new T.Group());
  const gloves=()=>camera.getObjectsByProperty('name','glove');
  const hands=gloves();
  assert.equal(hands.length,2);
  update(s,1/60,{});
  camera.updateMatrixWorld();
  const left=hands.find(o=>o.matrixWorld.determinant()<0);
  const right=hands.find(o=>o.matrixWorld.determinant()>0);
  assert.ok(left&&right);
  assert.notEqual(left.geometry,right.geometry);
  for(const attr of ['position','normal']){
    assert.notEqual(left.geometry.attributes[attr].array.buffer,right.geometry.attributes[attr].array.buffer);
  }
  function resources(){
    return gloves().flatMap(hand=>{
      const g=hand.geometry,{position,normal}=g.attributes;
      return [hand,g,g.index,g.index.array,position,position.array,normal,normal.array];
    });
  }
  const initial=resources();
  function frame(holding,pose={},dt=1/60){
    s.holding=holding;update(s,dt,{},pose);
    const current=resources();
    assert.equal(current.length,initial.length);
    assert.ok(current.every((ref,i)=>ref===initial[i]),'glove or buffer replaced');
    return [reach(left),reach(right)];
  }
  const [openL,openR]=frame(null);
  const [shellL,shellR]=frame('AP');
  assert.ok(shellL<openL&&shellR<openR);
  const [pushL,pushR]=frame('AP',{push:1});
  assert.ok(pushL>shellL&&pushR<openR);
  const [free,tool]=frame('wrench');
  assert.ok(free>shellL&&tool<shellR);
  const [,easing]=frame(null);
  assert.ok(tool<easing&&easing<openR);
  assert.ok(Math.abs(frame(null,{},.25)[1]-openR)<.002);
  const [handle,base]=frame('canA');
  assert.ok(handle<base&&base<openR);
  s.external=true;s.kit.slots[0]='pistol';s.kit.active=0;
  const [support,trigger]=frame(null,{},.25);
  s.kit.kick=1;
  const [braced,fired]=frame(null);
  assert.equal(braced,support);
  assert.ok(fired<trigger);
});
