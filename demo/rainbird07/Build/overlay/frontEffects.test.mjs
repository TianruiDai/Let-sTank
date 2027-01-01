import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createFront,frontSky} from './src/frontEffects.js';
import {lastBarrage,battlePan} from './src/battleClock.js';

test('barrage timing follows the shared range clock and respects the truce',()=>{
  const r={street:true,opposition:{time:0}};
  assert.equal(lastBarrage(r),null);
  r.opposition.time=5;
  const before=lastBarrage(r);
  assert.ok(before&&before.age>=0&&before.age<5);
  assert.deepEqual(before,lastBarrage(structuredClone(r)));
  r.ceasefire=true;assert.equal(lastBarrage(r),null);
  r.ceasefire=false;r.street=false;assert.equal(lastBarrage(r),null);
  assert.ok(battlePan(0,12,1)>0&&battlePan(Math.PI,12,1)<0);
});
test('front draws fires, smoke and impacts in fixed buffers without mutating a network frame',()=>{
  const root=new T.Group(),sky=frontSky(),camera=new T.PerspectiveCamera();
  camera.position.set(-32,2,30);
  const r={street:true,objects:[],opposition:{time:4.5},events:[],incoming:[]};
  const fx=createFront(root,sky);
  const buffers=root.children.map(o=>o.uuid);
  const s={range:r,time:4.5};
  fx(s,camera);
  const idle=root.getObjectByName('front.smoke').count;
  assert.ok(idle>20);
  r.objects.push({kind:'tank',index:12,x:-31,z:15,hp:0,max:160,yaw:0});
  r.events.push({kind:'blast',x:-33,y:1,z:12,age:.15,scale:1});
  const copy=structuredClone(r);
  for(let i=0;i<200;i++){s.time+=.01;fx(s,camera);}
  assert.deepEqual(r,copy);
  assert.ok(root.getObjectByName('front.smoke').count>idle);
  assert.deepEqual(buffers,root.children.map(o=>o.uuid));
  for(const mesh of root.children)if(mesh.isInstancedMesh){
    assert.ok(mesh.count<=mesh.instanceMatrix.count);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  }
  r.objects=[];r.events=[];fx(s,camera);
  assert.equal(root.getObjectByName('front.smoke').count,idle);
});

import {frontSound} from './src/frontSound.js';
test('positional salvo plays once after air delay and never replays in ceasefire or practice',()=>{
  const starts=[];
  const param=()=>({setValueAtTime(){},setTargetAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=()=>({connect(){},start(){starts.push(true);},stop(){},frequency:param(),pan:{},gain:param(),Q:{}});
  const ctx={currentTime:0,createGain:node,createBiquadFilter:node,createStereoPanner:node,createBufferSource:node,createOscillator:node};
  const s={combatLive:true,hp:100,seat:1,yaw:0,x:-32,z:30,range:{street:true,incoming:[],opposition:{time:1.88}}};
  const update=frontSound(ctx,{},node());
  update(s,false);assert.equal(starts.length,1);
  s.range.opposition.time=2.19;update(s,false);
  const count=starts.length;assert.ok(count>4);
  update(s,false);assert.equal(starts.length,count);
  s.range.opposition.time=5.13;s.range.ceasefire=true;update(s,false);
  s.range.ceasefire=false;update(s,true);
  s.range.street=false;update(s,false);assert.equal(starts.length,count);
});

test('main gun throws dust sideways, MG flash stays low and clears after the shot', async t=>{
  const {effects}=await import('./src/world.js');
  const ctx={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}};
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
  const root=new T.Group(),fx=effects(root),allocation=root.children.length;
  const s={x:0,yaw:0,z:0,range:{street:true},speed:0,round:'AP'},line={pitch:0,yaw:0};
  const snapshot=structuredClone(s);
  const puffs=()=>root.children.filter(o=>o.visible&&o.isSprite);
  const hot=()=>puffs().filter(o=>o.material.blending===T.AdditiveBlending);
  fx.shoot(s,'main',line);fx.update(s,.05);
  assert.ok(hot().length>=3);
  for(const sign of [-1,1])assert.ok(puffs().some(o=>o.position.y<.6&&sign*o.position.x>.35));
  for(let i=0;i<4;i++)fx.update(s,.04);
  assert.equal(hot().length,0);
  assert.ok(puffs().every(o=>Math.abs(o.position.x)>.35||o.position.y<.65));
  fx.clear();assert.equal(puffs().length,0);
  for(let i=0;i<50;i++){
    fx.shoot(s,'mg',line);fx.update(s,.04);
    assert.ok(hot().length&&hot().every(o=>o.position.y<1.57));
    assert.ok(puffs().length<=18);
    fx.update(s,.05);
  }
  for(let i=0;i<40;i++)fx.update(s,.05);
  assert.equal(puffs().length,0);
  assert.equal(root.children.length,allocation);
  assert.deepEqual(s,snapshot);
});

test('front only lights actual impact positions and projectile tips, using fixed buffers',()=>{
  const root=new T.Group(),fx=createFront(root,frontSky()),camera=new T.PerspectiveCamera();
  const r={street:true,objects:[],opposition:{time:.5},events:[],incoming:[],bullets:[]};
  const s={range:r,time:.5},glow=root.getObjectByName('front.glow');
  function present(x,y,z){
    const p=new T.Matrix4();
    for(let i=0;i<glow.count;i++){
      glow.getMatrixAt(i,p);
      if(new T.Vector3().setFromMatrixPosition(p).distanceTo(new T.Vector3(x,y,z))<.001)return true;
    }
    return false;
  }
  fx(s,camera);assert.ok(!present(2,2,-12));
  r.bullets.push({p:{x:2,y:2,z:-12},type:'AP'});
  fx(s,camera);assert.ok(present(2,2,-12));
  r.bullets.length=0;r.events.push({kind:'spark',x:2,y:1.8,z:-16,age:.03,scale:1.15});
  fx(s,camera);assert.ok(!present(2,2,-12)&&present(2,1.8,-16));
  r.events[0].age=.25;fx(s,camera);assert.ok(!present(2,1.8,-16));
});

test('a tracer ends at its real projectile with no trail before launch',async()=>{
  const {drawTracer}=await import('./src/battlefield.js');
  const trail=[],shot={p:{x:1,y:2,z:-8},v:{x:0,y:0,z:-100},age:0,type:'mg'};
  const add=(...v)=>trail.push(v);
  drawTracer(add,shot);assert.equal(trail.length,0);
  shot.age=.002;drawTracer(add,shot);
  const [,,y,z,,,length]=trail[0];
  assert.ok(Math.abs(z-length/2-shot.p.z)<1e-6);
  assert.ok(length<=.2&&length>0&&y===2);
  shot.age=.8;drawTracer(add,shot);
  assert.ok(trail[1][6]<1);
});
