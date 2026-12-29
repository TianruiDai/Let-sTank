import test from 'node:test';
import assert from 'node:assert/strict';
import {preset,valid} from '../src/adventure/layout.js';
import {whole,pan,zoom,duplicate,historyOf,move} from '../src/adventure/tools.js';
import {buildRoute} from '../src/adventure/route.js';

test('zoom keeps north/east pointer anchor, clamps pan and resets',()=>{
 const v=whole(),p=zoom(v,5,970,-100);
 assert.equal((970-p.x)*5,970-v.x);assert.equal((-100-p.y)*5,-100-v.y);
 assert.deepEqual(pan(2,5000,-8000),{z:2,x:900,y:-600});
 assert.deepEqual(zoom(p,.001,0,0),v);
 assert.equal(zoom(p,100,0,0).z,48);
});
test('drag a shared road node from either route without breaking minimum spacing',()=>{
 const m=preset();
 move(m,'r1-0',67,550,10);
 assert.deepEqual(m.roads[0][1],[70,520]);
 assert.deepEqual(m.roads[1][0],m.roads[0][1]);
 move(m,'r0-1',2,4,5);
 assert.deepEqual(m.roads[1][0],[0,30]);
 move(m,'r0-0',200,140);assert.ok(valid(m));
});
test('legacy maps and degrees round trip into rendered mesh; reject invalid rotations',()=>{
 const m=preset();assert.ok(valid(m));
 const original=buildRoute(m).children.find(o=>o.name==='oasis.truck'&&o.position.x===18&&o.position.z===-718);
 assert.equal(Math.abs(original.rotation.y),0);
 m.props[1][3]=90;move(m,'p1',32,478,5);
 const data=JSON.parse(JSON.stringify(m));assert.ok(valid(data));
 const mesh=buildRoute(data).children.find(o=>o.name==='oasis.truck'&&o.position.x===30);
 assert.equal(mesh.position.z,-480);assert.equal(mesh.rotation.y,-Math.PI/2);
 for(const invalid of [null,'45',360,-1,Infinity,NaN]){m.props[1][3]=invalid;assert.ok(!valid(m));}
});
test('copy respects edge, angle and count; history invalidates redo after new edit',()=>{
 const m=preset(),h=historyOf();
 m.props[0]=['tower',-550,0,75];h.record(structuredClone(m));
 assert.equal(duplicate(m,0,25),'p5');assert.deepEqual(m.props[5],['tower',-550,25,75]);
 const old=h.undo(m);assert.equal(old.props.length,5);
 assert.equal(h.redo(old).props.length,6);h.undo(m);h.record(old);assert.ok(!h.canRedo);
 while(m.props.length<80)assert.ok(duplicate(m,0,25));
 assert.equal(duplicate(m,0,25),null);assert.ok(valid(m));
});
