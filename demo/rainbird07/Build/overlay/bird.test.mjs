import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeBird} from './src/bird.js';
import {birdColors} from './src/profile.js';

test('ten plumages and all accessory families share pivots and use one draw per articulated part',()=>{
 const heads=new Set(),hats=new Set(),outfits=new Set();
 for(let color=0;color<birdColors.length;color++)for(let i=0;i<5;i++){
  const bird=makeBird({color,eyes:i%4,hat:i,outfit:i%4});
  const {root,head}=bird;
  let calls=0;
  root.traverse(o=>{if(o.isMesh){calls++;assert.ok(o.geometry.attributes.color);}});
  assert.ok(calls<=16);heads.add(head.geometry);hats.add(bird.height);outfits.add(root.getObjectByName('crew.jacket').geometry);
  const bounds=new T.Box3().setFromObject(root,true);
  assert.ok(Math.abs(bounds.min.y)<.008&&Math.abs(bounds.max.y-bird.height)<.037);
  bird.dispose();
 }
 assert.ok(heads.size>=40&&hats.size>=4&&outfits.size>=30);
});
test('independent wings grip assigned model-space sockets, head lowers for cover and remains animated',()=>{
 const a=makeBird(),b=makeBird();
 const right=new T.Vector3(-.14,.86,.375),left=new T.Vector3(-.1,1.125,.56),p=new T.Vector3();
 const before=a.head.getWorldPosition(p).y;
 assert.equal(a.head.geometry,b.head.geometry);
 for(let i=0;i<=15;i++){
  a.pose({time:i/10,phase:i*.3,walk:.3,crouch:i/15,aim:i/15,shot:i===4?1:0,armed:true,left,right});
  for(const [sign,pos] of [[-1,right],[1,left]]){
   a.root.getObjectByName('crew.glove'+sign).getWorldPosition(p);assert.ok(p.distanceTo(pos)<.002);
  }
 }
 assert.ok(a.head.getWorldPosition(p).y<before-.41);
 assert.equal(b.head.getWorldPosition(p).y,before);
});

test('the same nine rigid batches draw an entire flock and preserve separate joints',async()=>{
 const {birdBatches}=await import('./src/bird.js');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,90);
 const actors=Array.from({length:20},(_,i)=>{
  const b=makeBird(null,true);scene.add(b.root);b.root.position.set(i*.1,0,-10);
  b.pose({time:i,phase:i,walk:1});
  return {base:b.root,head:b.head};
 });
 const submit=birdBatches(scene,actors);submit(camera);
 const visible=scene.children.filter(m=>m.isInstancedMesh&&m.visible);
 assert.equal(visible.length,9);
 assert.equal(visible.reduce((n,m)=>n+m.count,0),20*15);
 const mask=visible.find(m=>m.geometry===actors[0].head.geometry);
 const mat=new T.Matrix4();mask.getMatrixAt(1,mat);
 assert.ok(new T.Vector3().setFromMatrixPosition(mat).distanceTo(actors[1].head.getWorldPosition(new T.Vector3()))<1e-5);
 actors[0].base.visible=false;actors[1].base.position.x=39;submit(camera);
 assert.equal(mask.count,18);
});
test('short rounded heads tuck close to the shoulders without moving the standing crown out of cover alignment',()=>{
 for(const enemy of [false,true]){
  const bird=makeBird({hat:0,outfit:0},enemy),p=new T.Vector3();
  const crown=()=>{bird.root.updateMatrixWorld(true);return new T.Box3().setFromObject(bird.head,true).max.y;};
  const height=bird.head.getWorldPosition(p).y;
  assert.ok(height>1.35&&height<1.42);
  assert.ok(crown()>1.70&&crown()<1.79);
  const shell=bird.head.geometry.attributes.position;
  let cheek=0;
  for(let i=0;i<shell.count;i++){
   p.fromBufferAttribute(shell,i);
   if(p.y<-.085&&p.y>-.14&&Math.abs(p.z)<.115)cheek=Math.max(cheek,Math.abs(p.x));
  }
  assert.ok(cheek>.248,'substantial round cheek under the eye');
  bird.pose({crouch:1});assert.ok(crown()<1.27);
 }
});
