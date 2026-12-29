import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {Scene,Raycaster,Vector3,PerspectiveCamera} from 'three';
import {cabinCamera} from '../src/perspective.js';
import {createBody} from '../src/body.js';
import {createKit} from '../src/kit.js';
import {loadModels,selectCharacter} from '../src/models.js';
import {propMotion} from '../src/propMotion.js';

function fixture(inside=false){
  const scene=new Scene(),draw=createBody(scene,inside);
  const p={x:0,y:inside?1.36:1.59,z:0,yaw:0,pitch:0,moveSpeed:0};
  const s={x:0,z:0,yaw:0,external:!inside,time:1,range:{drill:true},kit:createKit(),hp:100,outdoor:p};
  function frame(visible=true){
    draw(s,1/60,visible,p);
    scene.updateMatrixWorld(true);
    const root=scene.getObjectByName('crew.local');
    root?.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name));
    return root;
  }
  return {scene,s,p,frame};
}

test('the local crew model is lazy, non-blocking and hidden in dedicated views',()=>{
  for(const inside of [false,true]){
    const {s,frame}=fixture(inside);
    assert.equal(frame(false),undefined);
    s.holding='wrench';
    const root=frame();
    assert.ok(root.visible&&root.userData.nonBlocking);
    assert.ok(root.children.some(o=>o.isInstancedMesh&&o.visible&&o.count));
    const ray=new Raycaster(new Vector3(0,.92,2),new Vector3(0,0,-1));
    assert.equal(ray.intersectObject(root).length,0);
    for(const key of ['seat','climb','emoteTime','atTitle']){
      s[key]=1;assert.equal(frame().visible,false);
      s[key]=0;assert.equal(frame().visible,true);
    }
    assert.equal(frame(false).visible,false);
    assert.equal(frame(),root);
    s.external=!s.external;
    assert.equal(frame().visible,false);
  }
});

test('the cabin cut stays behind reachable controls and the boom stays above the shoulders',()=>{
  for(const aspect of [.55,1,16/9,2.2])for(const pitch of [-1.4,-.8,-.29,.14,1.51]){
    const camera=new PerspectiveCamera(71,aspect,.021,18);
    const eye=new Vector3(-.41,1.36,.74);
    camera.position.copy(eye);camera.rotation.set(pitch,.41,0,'YXZ');
    const control=camera.getWorldDirection(new Vector3()).multiplyScalar(.66).add(eye);
    const cut=cabinCamera(camera);
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    const depth=eye.sub(camera.position).dot(camera.getWorldDirection(new Vector3()));
    assert.ok(cut>camera.near&&cut<depth);
    assert.ok(camera.position.y>=1.36);
    control.project(camera);
    assert.ok(Math.hypot(control.x,control.y)<.10);
  }
});

test('crew action snapshots clear stale gun and bolt animation when drawing the knife',()=>{
  const {s}=fixture();
  const k=s.kit;
  k.slots[0]='rifle';k.active=0;k.cooldown.rifle=.55;k.aim=.85;
  const pose=propMotion(s);
  assert.equal(pose.gun,'rifle');
  assert.equal(pose.cycle,1);
  assert.equal(pose.aim,.85);
  k.reload=1.1;
  assert.equal(propMotion(s,pose).reload,.5);
  s.melee={elapsed:.28,duration:.56};
  propMotion(s,pose);
  assert.equal(pose.melee,.5);
  assert.equal(pose.gun,null);
  for(const key of ['aim','reload','cycle'])assert.equal(pose[key],undefined);
});

const path=id=>new URL('../../../art/local/'+id+'.glb.gz',import.meta.url);
const files=['player','hands','ceobe','ceobeHands'];
const skip=!files.every(id=>existsSync(path(id)));
test('the local rig stays in step with the camera and its rifle tracks the palm without body scaling',{skip},async()=>{
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  globalThis.__ASSETS__=Object.fromEntries(files.map(id=>[id,readFileSync(path(id)).toString('base64')]));
  try{await loadModels();}
  finally{delete globalThis.__ASSETS__;delete globalThis.createImageBitmap;delete globalThis.self;}
  const {s,p,frame}=fixture();
  s.yaw=Math.PI/2;s.x=3;s.z=4;p.x=1;p.z=2;
  s.kit.slots[0]='rifle';s.kit.active=0;s.kit.aim=1;
  const root=frame(),actor=root.getObjectByName('crew.player'),rifle=root.getObjectByName('rifle');
  const bone=name=>actor.getObjectByName(name).getWorldPosition(new Vector3());
  const standing=bone('B17').y;
  for(const [y,pitch,kick] of [[1.59,0,0],[.92,.53,.7],[1.59,-.6,0]]){
    p.y=y;p.pitch=pitch;s.kit.kick=kick;p.x+=.1;
    frame();
    assert.ok(actor.position.distanceTo(new Vector3(1,0,4+p.x))<1e-6);
    assert.equal(actor.scale.y,1);
    if(y<1)assert.ok(bone('B17').y<standing-.25);
    const palm=bone('B138').lerp(bone('B151'),.84);
    const grip=new Vector3(.024,-.032,.012).applyMatrix4(rifle.matrixWorld);
    assert.ok(grip.distanceTo(palm)<1e-5);
  }
  s.melee={elapsed:.2,duration:.56};frame();
  assert.equal(rifle.visible,false);
  assert.equal(root.children.filter(o=>o.visible&&o!==actor&&!o.isInstancedMesh).length,1);
  assert.ok(selectCharacter('ceobe'));frame();
  assert.equal(actor.parent,null);
  assert.equal(root.getObjectByName('crew.player').userData.character,'ceobe');
});
