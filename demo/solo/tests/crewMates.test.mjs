import assert from 'node:assert/strict';
import test from 'node:test';
import {Matrix4,PerspectiveCamera,Scene} from 'three';
import {crewMates} from '../src/crewMates.js';

function mock(inside=false){
  const scene=new Scene(),draw=crewMates(scene,inside),cam=new PerspectiveCamera();
  cam.position.set(0,1.4,inside?.7:3);
  const mate={id:'p1',name:'Alice',seat:0,hp:100,color:2,external:!inside,
    emote:'idle',gun:null,holding:null,view:{x:.56,y:1.36,z:-.26,yaw:0,pitch:0},
    outdoor:{x:4,y:1.59,z:0,yaw:0,pitch:0}};
  const s={time:0,x:0,z:0,yaw:0,hatch:true,external:!inside,seat:0};
  const frame=()=>{
    s.time+=1/30;draw(s,1/30,cam);
    scene.updateMatrixWorld(true);
    const root=scene.getObjectByName('crew.mates');
    if(root)for(const mesh of root.children){
      if(!mesh.isInstancedMesh)continue;
      assert.ok(mesh.count<=mesh.instanceMatrix.count);
      for(let i=0;i<mesh.count;i++){
        const m=new Matrix4();
        mesh.getMatrixAt(i,m);
        assert.ok(m.elements.every(Number.isFinite));
      }
    }
    return root;
  };
  return {s,mate,cam,frame};
}
const batches=root=>root.children.filter(o=>o.isInstancedMesh&&o.visible);
test('team drawing is lazy, keeps an occupied cabin non-blocking and yields to optics',()=>{
  const {s,mate,cam,frame}=mock(true);
  assert.equal(frame(),undefined);
  s.mates=[mate];
  const root=frame();
  assert.equal(root.userData.nonBlocking,true);
  assert.ok(batches(root).length>6);
  cam.position.copy(mate.view);
  frame();assert.equal(batches(root).length,0);
  s.seat=2;assert.equal(frame().visible,false);
  s.seat=0;s.external=true;assert.equal(frame().visible,false);
  s.external=false;s.mates=[];assert.equal(frame().visible,false);
});
test('three teammates share batches, sit in hull space, emote and swap actual carried items',()=>{
  const {s,mate,frame}=mock();
  s.yaw=Math.PI/2;s.x=10;s.z=5;
  s.mates=[mate,{...mate,id:'p2',emote:'salute'},{...mate,id:'p3',emote:'wink'}];
  const root=frame();
  const torso=batches(root).find(b=>b.count===3);
  const pos=new Matrix4();
  torso.getMatrixAt(0,pos);
  assert.ok(Math.abs(pos.elements[12]-10)<.1);
  assert.ok(Math.abs(pos.elements[14]-9)<.1);
  for(const item of ['wrench','canA','AP','HE',null]){
    mate.holding=item;mate.gun=item?null:'smg';frame();
    assert.equal(root.children.filter(m=>!m.isInstancedMesh&&m.visible).length,1);
  }
  for(const gun of ['pistol','pistol2','rifle','smg']){
    mate.gun=gun;mate.shot=true;
    frame();
  }
  mate.hp=0;frame();
  assert.equal(root.children.filter(m=>!m.isInstancedMesh&&m.visible).length,0);
});
test('hatch crossing exposes a climber at the rim in both coordinate spaces',()=>{
  const {s,mate,frame,cam}=mock(true);
  cam.position.set(-1,1.4,.2);
  s.mates=[mate];
  mate.external=true;mate.climb=true;
  Object.assign(mate.outdoor,{x:.48,y:3.57,z:.09});
  const root=frame();
  assert.ok(batches(root).length>6);
  s.hatch=false;frame();assert.equal(batches(root).length,0);
  const world=mock();
  Object.assign(world.mate,{external:false,climb:true});
  world.s.mates=[world.mate];world.mate.view.y=2.17;
  assert.ok(batches(world.frame()).length>6);
  world.mate.climb=false;assert.equal(batches(world.frame()).length,0);
});

test('clients without the requested character still show a non-blocking standard crew',()=>{
  const {s,mate,frame}=mock(true);
  s.mates=[mate];
  for(const character of ['ceobe','player','crew','__proto__']){
    mate.character=character;
    const root=frame();
    assert.ok(batches(root).length>6);
    assert.ok(!root.getObjectByName('crew.player'));
  }
});
