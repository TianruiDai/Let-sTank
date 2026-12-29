import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {preset,valid} from '../src/adventure/layout.js';
import {ground,refreshGround,disposeRoute,slope} from '../src/adventure/surface.js';
import {sculpt,dunes,elevation,count} from '../src/adventure/terrain.js';
import {buildRoute} from '../src/adventure/route.js';
import {historyOf} from '../src/adventure/tools.js';
import {stroke} from '../src/adventure/brush.js';
const brush={mode:'raise',power:4,radius:50};
test('flat legacy layout, sculpt, lower, level, smooth and history',()=>{
 const m=preset(),h=historyOf();
 assert.equal(elevation(m,0,0),0);h.record(structuredClone(m));
 const dab=(mode,target=0)=>sculpt(m,0,900,{...brush,mode,target});
 dab('raise');assert.equal(elevation(m,0,900),4);assert.equal(elevation(m,50,900),0);
 dab('smooth');assert.ok(elevation(m,0,900)<4);
 dab('level',2);assert.equal(elevation(m,0,900),2);
 dab('lower');assert.equal(elevation(m,0,900),-2);
 assert.equal(h.undo(m).terrain,undefined);
 assert.equal(elevation(h.redo(preset()),0,900),-2);
});
test('terrain validates and survives JSON; edges clamp and invalid maps fail',()=>{
 const m=preset();dunes(m);assert.ok(valid(JSON.parse(JSON.stringify(m))));
 assert.equal(m.terrain.length,count);assert.equal(elevation(m,0,1800),0);
 for(let i=0;i<40;i++)sculpt(m,600,1900,brush);
 assert.equal(elevation(m,620,1960),120);assert.ok(valid(m));
 m.terrain[0]=NaN;assert.ok(!valid(m));m.terrain=[];assert.ok(!valid(m));
});
test('mouse sampling density does not affect straight brush strokes',()=>{
 const a=preset(),b=preset();
 for(const [m,d] of [[a,100],[b,1]]){
   const paint=stroke(m,{x:100,y:0},brush);
   for(let i=d;i<=100;i+=d)paint({x:100+i,y:0});
 }
 assert.deepEqual(a,b);
});
test('camera height samples match raycast on both terrain triangles',()=>{
 const m=preset();dunes(m);
 const mesh=ground(m);
 for(const [e,n] of [[3,1088],[9,1081],[-314.1,1184.1],[550,80]]){
   const ray=new Raycaster(new Vector3(e,150,-n),new Vector3(0,-1,0));
   assert.ok(Math.abs(ray.intersectObject(mesh)[0].point.y-elevation(m,e,n))<1e-4);
 }
 m.terrain.fill(0);refreshGround(mesh,m);assert.equal(mesh.geometry.attributes.position.getY(125),0);
});
test('roadside props follow elevation, pitch follows travel direction',()=>{
 const m=preset();dunes(m);
 const r=buildRoute(m),truck=r.children.find(o=>o.name==='oasis.truck'&&o.position.z===-718);
 assert.equal(truck.position.y,elevation(m,18,718));
 const a=slope(m,0,-500,0),b=slope(m,0,-500,Math.PI);
 assert.ok(Math.abs(a.pitch+b.pitch)<1e-6&&Math.abs(a.roll+b.roll)<1e-6);
 disposeRoute(r);
});

import {createViewport} from '../src/adventure/preview.js';
test('3D orbit, pan, zoom, ray picking and terrain edits use the same coordinates',()=>{
 const canvas={clientWidth:1000,clientHeight:600,getBoundingClientRect:()=>({left:0,top:0,width:1000,height:600})};
 let scene;
 const view=createViewport(canvas,{domElement:canvas,getPixelRatio:()=>1,setSize(){},
   render(s,c){scene=s;s.updateMatrixWorld();c.updateMatrixWorld();}});
 const m=preset(),middle=()=>view.point({clientX:500,clientY:300});
 view.update(m,'',false);
 assert.ok(Math.abs(middle().p.x-900)<.01);
 view.focus(18,718,95);view.shift(20,15,true);view.zoom(1.1);
 assert.ok(Math.abs(middle().p.y-18)<.01);
 assert.equal(middle().id,'p1');
 view.update(m,'',true);assert.equal(middle().id,'');
 sculpt(m,18,718,brush);view.cursor({x:718,y:18},60,true);view.update(m,'',false);
 const prop=scene.getObjectByName('p1');
 assert.equal(prop.position.y,elevation(m,18,718)+1);
 view.shift(200,0,false);assert.ok(Math.abs(middle().p.y-18)>1);
 view.update(preset(),'',false);assert.equal(scene.getObjectByName('p1').position.y,1);
});
