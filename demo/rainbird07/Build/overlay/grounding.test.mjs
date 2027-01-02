import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Object3D,Vector3,Group,Matrix4} from 'three';
import {atlas,heightAt,deckHeight,riverZ,passable,railHit} from './src/escapeMap.js';
import {fitGround,foundations} from './src/terrainPose.js';
import {loadModels} from './src/models.js';
import {buildAxis} from './src/axis.js';
import {poseAxis} from './src/axisMotion.js';
import {breachLayer} from './src/breachMesh.js';
import {createRange,traceRange,strike} from './src/range.js';

test('support heights match the ford mesh and the actual two bridge decks',()=>{
 for(const x of [-248,0,240]){
   const z=riverZ(x);
   for(const u of [-5.8,-1,1,5.8])for(let j=-200;j<=200;j++){
     const a=x+u,b=z+j*.2;
     const ground=heightAt(a,b);
     assert.ok(Math.abs(ground-heightAt(a,b+.001))<.002,'step at '+a+','+b);
     if(x!==240&&Math.abs(b-z)<=21.99)assert.ok(Math.abs(ground-1.7575)<.004);
     else assert.ok(Math.abs(ground-deckHeight(a,b))<.003);
   }
 }
});
test('radio bases and both bridge rails block feet and sight lines only within the metal',()=>{
 for(const t of atlas.signals){
   assert.equal(passable(t.x,t.z,.26),false);
   assert.equal(railHit({...t,y:heightAt(t.x,t.z)+.8},{...t,y:heightAt(t.x,t.z)+2}),0);
 }
 for(const x of [-248,0]){
   const z=riverZ(x)+21.42;
   assert.equal(passable(x,z,1.75),true);
   for(const side of [-1,1]){
     assert.equal(passable(x+side*5.9,z,.25),false);
     const across=y=>railHit({x,y,z},{x:x+7*side,y,z});
     assert.ok(across(2.62)<1);
     assert.equal(across(3.6),Infinity);
   }
 }
});
test('six-point local surface fit seats both tracks on compound slopes in either heading',t=>{
 const actor=new Object3D();
 let max=0;
 for(const b of atlas.sites.filter(b=>b.kind==='tank')){
   const u=b.role==='light'?.9:b.role==='heavy'?1.085:1;
   const w=1.23*u,d=2.06*u;
   fitGround(actor,b.x,b.z,b.angle*Math.PI/180,w,d);
   for(const i of [-w,w])for(const j of [-d,0,d]){
     const p=actor.localToWorld(new Vector3(i,0,j));
     max=Math.max(max,Math.abs(p.y-heightAt(p.x,p.z)));
   }
 }
 assert.ok(max<.055,'track gap '+max);
 t.diagnostic('max track gap (m) '+max);
});

test('an aircraft lands on a hill, then clears its wheels and casts its shadow on the hill',()=>{
 const x=-338,z=291,y=heightAt(x,z);
 const actor=buildAxis('plane'),o={terrain:true,kind:'plane',x,y,z,yaw:2.3,hp:1};
 const gear=actor.getObjectByName('axis.gear'),body=actor.getObjectByName('axis.body');
 const shadow=actor.getObjectByName('axis.shadow');
 for(const altitude of [0,34,0]){
   poseAxis(actor,{...o,y:y+altitude},1);
   assert.equal(gear.visible,!altitude);
   const p=shadow.getWorldPosition(new Vector3());
   assert.ok(Math.abs(p.y-y)<.06);
   const normal=shadow.getWorldQuaternion(actor.quaternion.clone());
   assert.ok(new Vector3(0,1,0).applyQuaternion(normal).y<.99);
   const origin=body.getWorldPosition(p);
   assert.ok(Math.abs(origin.y-y-altitude)<.06);
 }
});

test('an articulated body and the released rifle settle against the same inclined plane',async()=>{
 globalThis.__ASSETS__={crew:readFileSync(new URL('./src/fieldCrew.glb.gz',import.meta.url)).toString('base64')};
 await loadModels();
 const g=buildAxis('soldier','sniper');
 const x=-338,z=291;
 const o={kind:'soldier',terrain:true,x,z,y:heightAt(x,z),yaw:.6};
 const p=new Vector3();
 for(const sign of [-1,1]){
   poseAxis(g,{...o,hp:1},0);
   poseAxis(g,{...o,hp:0,fall:1,death:{dx:sign,dz:0,force:.4,seed:.34}},2);
   g.updateMatrixWorld(true);
   for(const id of ['rifle','jacket']){
     const part=g.getObjectByName('axis.'+id),pos=part.geometry.attributes.position;
     let min=Infinity;
     for(let i=0;i<pos.count;i++){
       p.fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld);
       min=Math.min(min,p.y-heightAt(p.x,p.z));
     }
     assert.ok(min>-.025&&min<.06,id+' clearance '+min);
   }
 }
});

test('hillside foundations reach the slope, clear a shell breach and settle debris with its shadow',()=>{
 const r=createRange(true,false,true,true),o=r.objects.find(o=>o.kind==='house'&&o.x===-323&&o.z===-390);
 const root=new Group(),draw=breachLayer(root),actors=r.objects.map(()=>({base:new Group()}));
 draw(r,actors,0);
 const footing=root.getObjectByName('masonry.footings');
 assert.ok(footing.count>0&&footing.count<=footing.instanceMatrix.count);
 let support=0;
 foundations(o,(_,x,y,z,w,h,d)=>{
   assert.ok(y+h/2>=o.y&&y-h/2<heightAt(x,z));
   support=Math.max(h,support);
 });
 assert.ok(support>1);
 const start={x:o.x+4,y:o.y-.15,z:o.z},end={x:o.x+1.9,y:o.y-.15,z:o.z};
 assert.equal(traceRange(r,start,end)?.object,o);
 strike(r,{object:o},{x:o.x+2.4,y:o.y+.34,z:o.z},'HE');
 assert.ok(o.breakage&&o.hp);
 assert.equal(traceRange(r,start,end),null);
 draw(r,actors,.01);draw(r,actors,6);
 foundations(o,(_,x,y,z)=>{
   const dx=x-o.x,dz=z-o.z,u=dx*o.c-dz*o.sn,v=dx*o.sn+dz*o.c;
   assert.ok(o.boxes.some(([l,r,b,,f,k])=>!b&&l<=u&&u<=r&&f<=v&&v<=k));
 });
 const debris=root.getObjectByName('masonry.debris'),shadow=debris.getObjectByName('debris.contact');
 const grade=shadow.geometry.attributes.groundPlane,matrix=new Matrix4();
 assert.ok(debris.count>0&&shadow.count===debris.count);
 for(let i=0;i<debris.count;i++){
   debris.getMatrixAt(i,matrix);
   const m=matrix.elements;
   assert.ok(Math.abs(grade.getY(i)-heightAt(m[12],m[14]))<.001);
   assert.ok(m[13]-grade.getY(i)<.3&&m[13]>=grade.getY(i));
 }
});
