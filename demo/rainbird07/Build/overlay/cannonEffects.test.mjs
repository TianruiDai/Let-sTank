import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {cannonEffects,shellFragments} from './src/cannonEffects.js';
import {heightAt} from './src/escapeMap.js';
import {strike} from './src/range.js';

function scene(){
 const root=new T.Group(),fx=cannonEffects(root),camera=new T.PerspectiveCamera();
 const range={run:{},objects:[],incoming:[],bullets:[],events:[]};
 const s={range,time:1};
 camera.position.set(0,heightAt(0,123)+2,123);
 return {s,root,fx,range,camera,hot:root.getObjectByName('cannon.glow'),dust:root.getObjectByName('cannon.dust')};
}
function positions(mesh){
 const p=new T.Matrix4();
 return Array.from({length:mesh.count},(_,i)=>{
  mesh.getMatrixAt(i,p);return new T.Vector3().setFromMatrixPosition(p);
 });
}
test('Northbank bore flash clears the optic while its pressure front travels over local terrain',()=>{
 const {s,range,fx,hot,dust,camera}=scene();
 const pos=new T.Vector3(0,heightAt(0,119)+2.4,119);
 fx.fire(range,pos,new T.Vector3(0,0,-1));
 fx.update(s,.19,camera);
 assert.ok(hot.count>=6);
 assert.ok(positions(hot).some(v=>v.distanceTo(pos)<.05));
 const side=()=>Math.max(...positions(dust).map(p=>Math.abs(p.x)));
 const start=side();
 fx.update(s,.2,camera);
 assert.equal(hot.count,0);
 assert.ok(side()>start+1);
 assert.ok(positions(dust).every(p=>p.y>heightAt(p.x,p.z)));
 fx.update(s,1,camera);assert.equal(dust.count,0);
});
test('guest replay uses the real tank barrel once per flash, never MG or off-map fire',()=>{
 const {s,range,fx,hot,camera}=scene();
 const enemy={kind:'tank',x:2,z:90,y:heightAt(2,90),turret:0,yaw:0,elevation:0,hp:160,mgFlash:.18,flash:0};
 range.objects.push(enemy);fx.update(s,.02,camera);assert.equal(hot.count,0);
 enemy.flash=.18;fx.update(s,.02,camera);assert.ok(hot.count);
 assert.ok(positions(hot).some(p=>Math.abs(p.z-94.765)<.05));
 fx.update(s,.3,camera);assert.equal(hot.count,0);
 enemy.flash=0;fx.update(s,.1,camera);
 enemy.z=-50;enemy.flash=.18;fx.update(s,.1,camera);assert.equal(hot.count,0);
});
test('shell hits replay in bounded pools and do not mutate the snapshot or illuminate distant terrain',()=>{
 const {s,root,range,fx,hot,dust,camera}=scene(),ids=root.children.map(v=>v.uuid);
 const p={x:0,y:heightAt(0,105),z:105};
 strike(range,null,p,'AP');fx.update(s,.016,camera);assert.ok(dust.count);
 range.events=[{...p,kind:'blast',age:.09,scale:1.15}];
 const snapshot=structuredClone(s);
 fx.update(s,.016,camera);
 assert.ok(hot.count>5&&dust.count>12);
 assert.deepEqual(s,snapshot);
 range.events=Array.from({length:32},()=>({...range.events[0]}));
 fx.update(s,.016,camera);
 for(const m of [hot,dust]){
  assert.ok(m.count<=m.instanceMatrix.count&&m.instanceMatrix.array.every(Number.isFinite));
 }
 assert.deepEqual(ids,root.children.map(v=>v.uuid));
 camera.position.z=340;fx.update(s,.016,camera);assert.equal(hot.count+dust.count,0);
 fx.clear();assert.ok(!dust.visible&&!hot.visible);
});
test('heavy impacts throw ballistic spall, ordinary bullet hits keep their own path',()=>{
 const e={x:0,y:heightAt(0,122)+1,z:122,kind:'spark',scale:.4,age:.08};
 const debris=[],add=(...v)=>debris.push(v);
 assert.equal(shellFragments(e,add,add),false);assert.equal(debris.length,0);
 e.scale=1.15;
 assert.ok(shellFragments(e,add,add));assert.ok(debris.length>=10);
 assert.ok(debris.every(([,x,y,z])=>y>=heightAt(x,z)));
 assert.ok(debris.some(([,x,,z])=>Math.hypot(x,z-122)>1));
});

test('a delayed crew frame locates a moving enemy gun from the original flight path',async()=>{
 const {captureRange,applyRange}=await import('./src/crewRange.js');
 const {createSim}=await import('./src/sim.js');
 const {enterEscape}=await import('./src/range.js');
 function replica(){
  const sim=createSim();sim.reset(true,true,false);enterEscape(sim.s);return sim.s;
 }
 const host=replica(),guest=replica();
 const o=host.range.objects.find(q=>q.kind==='tank'&&q.hp);
 const age=.23,muzzle=new T.Vector3(3,heightAt(3,93)+2.08,93);
 host.range.incoming.push({type:'shell',source:o.index,age,
   p:{x:3,y:muzzle.y-4.9*age*age,z:93+48*age},v:{x:0,y:-9.8*age,z:48}});
 assert.ok(applyRange(guest,captureRange(host,true)));
 const {fx,hot,camera}=scene();
 fx.update(guest,.02,camera);
 assert.ok(positions(hot).some(p=>p.distanceTo(muzzle)<.04));
 fx.update(guest,.18,camera);
 assert.equal(hot.count,1,'only the projectile tip continues to glow');
});
