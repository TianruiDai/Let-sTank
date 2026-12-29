import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {PerspectiveCamera,Raycaster,Scene,Vector3} from 'three';
import {crewMates} from '../src/crewMates.js';
import {loadModels,modelClips} from '../src/models.js';

// Private character files are optional. Run the original pooled-crew tests
// independently so an asset-free checkout still exercises multiplayer.
const packed=new URL('../../../art/local/player.glb.gz',import.meta.url);
const source=new URL('../../../art/generated/player.glb',import.meta.url);
const optional=['ceobe','hands','ceobeHands'].map(k=>[k,new URL('../../../art/local/'+k+'.glb.gz',import.meta.url)]);
const skip=!existsSync(packed)&&!existsSync(source);
if(!skip){
  // Node has Blob URLs but no bitmap decoder. Keep the actual skin, morphs
  // and materials intact; rendering the texture itself needs WebGL.
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  const bytes=existsSync(packed)?readFileSync(packed):gzipSync(readFileSync(source),{level:1});
  globalThis.__ASSETS__={player:bytes.toString('base64')};
  for(const [key,path] of optional){
    if(existsSync(path))globalThis.__ASSETS__[key]=readFileSync(path).toString('base64');
  }
  await loadModels();
  delete globalThis.__ASSETS__;
  delete globalThis.createImageBitmap;
  delete globalThis.self;
}
function fixture(inside=false){
  const scene=new Scene(),camera=new PerspectiveCamera(),draw=crewMates(scene,inside);
  camera.position.set(0,1.4,3);
  const mates=[0,1,2].map(i=>({id:String(i),name:'Crew '+i,seat:0,hp:100,color:i,external:!inside,
    emote:'idle',emoteTime:0,view:{x:.5,y:1.36,z:-.3,yaw:0},outdoor:{x:i-1,y:1.59,z:0,yaw:Math.PI}}));
  const state={time:0,x:0,z:0,yaw:0,hatch:true,external:!inside,seat:0,mates};
  function frame(){
    state.time+=.1;draw(state,.1,camera);scene.updateMatrixWorld(true);
    const root=scene.getObjectByName('crew.mates');
    root.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name));
    return root;
  }
  return {state,camera,frame,mates};
}
const replicas=root=>root.children.filter(o=>o.visible&&o.name==='crew.player');
const props=root=>root.children.filter(o=>o.visible&&o.name!=='crew.player'&&!o.isInstancedMesh);

test('remote player rigs share geometry but animate independently and never block picking',{skip},()=>{
  const {state,frame,mates}=fixture();
  mates[0].emote='salute';mates[0].emoteTime=2;
  const root=frame(),actors=replicas(root);
  assert.equal(actors.length,3);
  const [a,b]=actors.map(o=>o.getObjectByProperty('isSkinnedMesh',true));
  assert.equal(a.geometry,b.geometry);
  assert.notEqual(a.skeleton,b.skeleton);
  const [r,l]=actors.map(o=>o.getObjectByName('B138'));
  assert.ok(r.getWorldPosition(new Vector3()).y>l.getWorldPosition(new Vector3()).y+.28);
  const ray=new Raycaster(new Vector3(0,1,3),new Vector3(0,0,-1));
  assert.equal(ray.intersectObject(root).length,0);
  state.mates=[mates[1]];frame();
  assert.equal(replicas(root).length,1);
  const head=actors[0].getObjectByName('B17'),height=()=>head.getWorldPosition(new Vector3()).y;
  const standing=height();
  mates[1].outdoor.y=.92;frame();
  assert.ok(height()<standing-.3);
  state.mates=[];assert.equal(frame().visible,false);
});

test('firearms and supplies follow a moving wrist and yield to gestures and climbing',{skip},()=>{
  const {state,frame,mates}=fixture();
  const m=mates[1];state.mates=[m];
  for(const id of ['canA','canB','AP','HE','wrench','rifle','smg','pistol','pistol2']){
    const gun=['rifle','smg','pistol','pistol2'].includes(id);
    m.gun=gun?id:null;m.holding=gun?null:id;
    const root=frame(),items=props(root);
    assert.equal(items.length,1,id);
    const wrist=replicas(root)[0].getObjectByName('B138').getWorldPosition(new Vector3());
    const pos=items[0].getWorldPosition(new Vector3());
    assert.ok(pos.distanceTo(wrist)<.56,id);
    m.outdoor.x+=.22;frame();
    assert.ok(items[0].getWorldPosition(new Vector3()).x>pos.x+.08,id);
  }
  m.emote='happy';m.emoteTime=2;assert.equal(props(frame()).length,0);
  m.emoteTime=0;m.climb=true;assert.equal(props(frame()).length,0);
  m.climb=false;m.hp=0;assert.equal(props(frame()).length,0);
});

test('station occupants stay below the roof and hide when switching to optics',{skip},()=>{
  const {state,frame,mates}=fixture(true);
  const m=mates[0];state.mates=[m];
  for(const seat of [1,2,3,4]){
    m.seat=seat;
    const [actor]=replicas(frame());
    const y=actor.getObjectByName('B17').getWorldPosition(new Vector3()).y;
    assert.ok(y>.65&&y<(seat<=2?1.15:1.65),seat+' head '+y);
  }
  state.seat=1;
  assert.equal(frame().visible,false);
});

test('mixed crews release replaced rigs and reset appearance when the roster shifts',{skip:skip||!existsSync(optional[0][1])},()=>{
  const {state,frame,mates}=fixture();
  mates[0].character='ceobe';mates[1].character='player';mates[2].character='crew';
  const root=frame();
  const ordered=()=>replicas(root).sort((a,b)=>a.position.x-b.position.x);
  const [ceobe,player]=ordered();
  assert.deepEqual(ordered().map(a=>a.userData.character),['ceobe','player']);
  assert.notEqual(ceobe.getObjectByName('Face').geometry,player.getObjectByName('Face').geometry);
  assert.ok(root.children.filter(o=>o.isInstancedMesh&&o.visible).length>5);
  const bone=ceobe.getObjectByName('B138');
  const y=bone.getWorldPosition(new Vector3()).y;
  mates[0].emote='salute';mates[0].emoteTime=2;frame();
  assert.ok(bone.getWorldPosition(new Vector3()).y>y+.2);
  mates[0].emoteTime=0;
  for(const [i,key] of ['ceobeHands','hands'].entries()){
    if(!modelClips(key))continue;
    mates[i].gun='pistol';mates[i].shot=true;frame();
    const clip=modelClips(key).find(c=>c.name==='Gauntlet_R');
    const trigger=clip.tracks.find(t=>t.name==='B148.quaternion');
    const expected=trigger.createInterpolant().evaluate(4); // Pose 8, firing.
    const angle=ordered()[i].getObjectByName('B148').quaternion;
    assert.ok(angle.angleTo(angle.clone().fromArray(expected).normalize())<.001,key);
  }
  state.mates=mates.slice(1);frame();
  assert.equal(ceobe.parent,null);
  assert.deepEqual(ordered().map(a=>a.userData.character),['player']);
  state.mates=[mates[0],mates[1]];frame();
  assert.deepEqual(ordered().map(a=>a.userData.character),['ceobe','player']);
  assert.ok(root.children.filter(o=>o.name==='crew.player').length<=3);
});
