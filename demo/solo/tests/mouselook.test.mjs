import test from 'node:test';
import assert from 'node:assert/strict';
import {mouseLook} from '../src/mouselook.js';
import {traveler} from '../src/walk.js';
import {createSim} from '../src/sim.js';

function rig(){
  const doc=new EventTarget(),canvas=new EventTarget(),log=[];
  const emit=(target,type,props)=>target.dispatchEvent(Object.assign(new Event(type),props));
  function lock(element){
    doc.pointerLockElement=element;
    emit(doc,'pointerlockchange');
  }
  canvas.ownerDocument=doc;
  canvas.requestPointerLock=()=>{lock(canvas);};
  doc.exitPointerLock=()=>lock(null);
  const look=mouseLook(canvas,{
    reset:()=>log.push('reset'), notice:()=>log.push('notice'),
    move:(x,y)=>log.push([x,y]),press:n=>log.push('press '+n),release:n=>log.push('release '+n)
  });
  return {look,canvas,doc,log,emit,lock,click:(button=0)=>emit(canvas,'mousedown',{button}),
    move:(movementX,movementY)=>emit(doc,'mousemove',{movementX,movementY,buttons:0})};
}

test('locking click is consumed, subsequent relative motion needs no held button',()=>{
  const {look,click,move,log,doc,emit}=rig();
  move(22,7);
  click(2);
  assert.equal(look.state,'ready');
  click();
  assert.equal(look.locked(),true);
  move(0,0);move(15,-9);click();emit(doc,'mouseup',{button:0});click(2);
  assert.deepEqual(log.filter(v=>v!=='reset'),[[15,-9],'press 0','release 0','press 2']);
  assert.equal(look.locked(),true);
});

test('Escape and browser unlock clear held inputs and eat the recapture click',()=>{
  const {look,click,doc,log,move}=rig();
  click();click();
  assert.equal(look.consumeEscape(),true);
  assert.equal(look.state,'ready');
  move(120,0);
  assert.equal(log.at(-1),'reset');
  click();
  doc.exitPointerLock();
  assert.equal(look.locked(),false);
  assert.equal(log.at(-1),'reset');
  assert.equal(log.filter(x=>x==='press 0').length,1);
});

test('a late lock after opening a menu is relinquished',()=>{
  const {look,click,lock,canvas,doc}=rig();
  canvas.requestPointerLock=()=>undefined;
  click();assert.equal(look.state,'pending');
  look.exit();lock(canvas);
  assert.equal(doc.pointerLockElement,null);
  assert.equal(look.state,'ready');
});

test('a denied lock keeps the old controls available, with a manual retry',async()=>{
  const {look,canvas,doc,emit,log,click,lock}=rig();
  canvas.requestPointerLock=()=>Promise.reject(new Error('not available'));
  click();await Promise.resolve();emit(doc,'pointerlockerror');
  assert.equal(look.state,'fallback');
  assert.equal(log.filter(x=>x==='notice').length,1);
  canvas.requestPointerLock=()=>lock(canvas);
  look.request();
  assert.ok(look.locked());
});

test('turning the head preserves an approach, manual movement takes over',()=>{
  const walk=traveler(createSim());
  walk.go('drive');
  walk.step(.1);
  walk.look(Math.PI/2,.3);
  assert.ok(walk.walking);
  assert.equal(walk.view.yaw,walk.p.yaw);
  assert.equal(walk.view.pitch,walk.p.pitch);
  for(let i=0;i<120;i++)walk.step(1/60);
  assert.equal(walk.walking,false);
  assert.ok(Math.abs(walk.p.yaw-Math.PI/2)<1e-6);
  assert.ok(Math.abs(walk.p.z+1.60)<.02);
  walk.go('radio');walk.keys.add('KeyW');walk.step(.1);
  assert.equal(walk.walking,false);
});

test('an origin warp after lock does not swing the aim, fast real movement still works',()=>{
  const {doc,emit,click,log}=rig();
  click();
  const motion={clientX:319,clientY:285,movementX:-319,movementY:-285};
  emit(doc,'mousemove',motion);
  assert.equal(log.at(-1),'reset');
  emit(doc,'mousemove',{...motion,movementY:15});
  assert.deepEqual(log.at(-1),[-319,15]);
});
