import test from 'node:test';
import assert from 'node:assert/strict';
import {mouseLook} from '../src/mouselook.js';
import {traveler,approachPoint} from '../src/walk.js';
import {createSim} from '../src/sim.js';

function rig(options={}){
  const doc=new EventTarget(),canvas=new EventTarget(),log=[];
  const emit=(target,type,props)=>target.dispatchEvent(Object.assign(new Event(type),props));
  function lock(element){
    doc.pointerLockElement=element;
    emit(doc,'pointerlockchange');
  }
  canvas.ownerDocument=doc;doc.defaultView=new EventTarget();
  canvas.requestPointerLock=()=>{lock(canvas);};
  doc.exitPointerLock=()=>lock(null);
  const look=mouseLook(canvas,{
    ...options,reset:()=>log.push('reset'), notice:()=>log.push('notice'),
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
  assert.equal(look.active(),true);
  move(0,0);move(15,-9);click();emit(doc,'mouseup',{button:0});click(2);
  assert.deepEqual(log.filter(v=>v!=='reset'),[[15,-9],'press 0','release 0','press 2']);
  assert.equal(look.active(),true);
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
  assert.equal(look.active(),false);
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

test('a denied lock still offers hands-free look, Esc and recapture',async()=>{
  const {look,canvas,doc,emit,log,click,lock}=rig();
  canvas.requestPointerLock=()=>Promise.reject(new Error('not available'));
  click();await Promise.resolve();emit(doc,'pointerlockerror');
  assert.equal(look.state,'free');
  assert.equal(log.filter(x=>x==='notice').length,1);
  emit(doc,'mousemove',{movementX:41,movementY:-2,clientX:400,clientY:250});
  assert.deepEqual(log.at(-1),[41,-2]);
  assert.equal(look.consumeEscape(),true);
  assert.equal(look.state,'ready');
  canvas.requestPointerLock=()=>lock(canvas);
  look.request();
  assert.ok(look.active());
});

test('turning the head preserves an approach, manual movement takes over',()=>{
  const walk=traveler(createSim());
  walk.press('ControlLeft');
  walk.go('drive');
  walk.step(.1);
  walk.look(Math.PI/2,.3);
  assert.ok(walk.walking);
  assert.equal(walk.view.yaw,walk.p.yaw);
  assert.equal(walk.view.pitch,walk.p.pitch);
  for(let i=0;i<120;i++)walk.step(1/60);
  assert.equal(walk.walking,false);
  assert.ok(Math.abs(walk.p.yaw-Math.PI/2)<1e-6);
  const drive=approachPoint('drive');
  assert.ok(Math.hypot(walk.p.x-drive.x,walk.p.z-drive.z)<.02);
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

test('fallback never turns without physical movement, even at the edge',()=>{
  const {look,canvas,doc,click,emit,log}=rig();
  canvas.requestPointerLock=undefined;
  canvas.clientWidth=800;canvas.clientHeight=500;
  click();
  assert.equal(look.state,'free');
  emit(doc,'mousemove',{movementX:15,movementY:0,clientX:799,clientY:250});
  for(let i=0;i<120;i++)look.step(1/60);
  assert.deepEqual(log.filter(Array.isArray),[[15,0]]);
  emit(doc,'mousemove',{movementX:-164,movementY:8,clientX:635,clientY:258,altKey:true});
  assert.deepEqual(log.at(-1),[15,0]);
  emit(doc,'mousemove',{movementX:-65,movementY:0,clientX:734,clientY:250});
  look.step(.02);
  assert.deepEqual(log.at(-1),[-65,0]);
  emit(doc,'mousemove',{movementX:-730,movementY:0,clientX:4,clientY:250});
  emit(canvas,'mouseleave');
  look.step(.02);
  assert.equal(log.at(-1),'reset');
});

test('menu capture filters repeated jumps to zero without losing deliberate flicks',()=>{
  const {doc,emit,look,log}=rig();
  emit(doc,'mousedown',{clientX:555,clientY:481});
  look.request();
  const warp={clientX:0,clientY:0,movementX:-555,movementY:-481};
  emit(doc,'mousemove',warp);emit(doc,'mousemove',warp);
  assert.equal(log.at(-1),'reset');
  emit(doc,'mousemove',{...warp,movementY:-480});
  assert.deepEqual(log.at(-1),[-555,-480]);
});

test('prefer unaccelerated motion and handle the legacy lock after unsupported raw input',async()=>{
  const {look,canvas,doc,emit,lock,log}=rig(),calls=[];
  canvas.requestPointerLock=opts=>{
    calls.push(opts);
    if(opts)return Promise.reject(new DOMException('raw unavailable','NotSupportedError'));
    lock(canvas);
  };
  look.request();await Promise.resolve();
  emit(doc,'pointerlockerror');
  assert.deepEqual(calls,[{unadjustedMovement:true},undefined]);
  assert.equal(look.state,'locked');
  assert.ok(!log.includes('notice'));
});

test('regular input opt-out requests lock only once',()=>{
  const {look,canvas,lock}=rig({raw:false}),calls=[];
  canvas.requestPointerLock=opts=>{calls.push(opts);lock(canvas);};
  look.request();assert.deepEqual(calls,[undefined]);
  assert.equal(look.state,'locked');
});

test('legacy event-only host gets one retry, denied lock emits one notice',()=>{
  const {look,canvas,doc,emit,log}=rig();
  let calls=0;
  canvas.requestPointerLock=()=>{calls++;};
  look.request();emit(doc,'pointerlockerror');emit(doc,'pointerlockerror');
  assert.equal(calls,2);assert.equal(look.state,'free');
  assert.equal(log.filter(x=>x==='notice').length,1);
});

test('old rejection cannot replace a fresh request after a pause',async()=>{
  const {look,canvas,lock}=rig();
  let fail;
  canvas.requestPointerLock=()=>new Promise((ok,no)=>{fail=no;});
  look.request();look.exit();canvas.requestPointerLock=()=>{};
  look.request();fail(new Error('late'));await Promise.resolve();
  assert.equal(look.state,'pending');lock(canvas);assert.equal(look.state,'locked');
});

test('capture mouseup and stray releases do nothing; blur cancels held controls',()=>{
  const {look,doc,click,emit,move,log}=rig();
  click();emit(doc,'mouseup',{button:0});emit(doc,'mouseup',{button:2});
  click(2);emit(doc.defaultView,'blur');move(50,60);emit(doc,'mouseup',{button:2});
  assert.deepEqual(log.filter(x=>x!=='reset'),['press 2']);
  assert.equal(look.active(),false);assert.equal(log.at(-1),'reset');
});

test('one motion stream, no velocity tail, no invalid samples, retain repeated valid deltas',()=>{
  const {look,doc,emit,click,move,log}=rig();
  click();
  emit(doc,'pointermove',{movementX:9,movementY:-2});
  move(9,-2);move(9,-2);move(NaN,5);move(7,Infinity);
  for(let i=0;i<30;i++)look.step(1/30);
  assert.deepEqual(log.filter(Array.isArray),[[9,-2],[9,-2]]);
});

test('warp to origin and corresponding return are both suppressed',()=>{
  const {doc,emit,look,log}=rig();
  emit(doc,'mousedown',{clientX:310,clientY:410});look.request();
  for(const s of [-1,1])emit(doc,'mousemove',{clientX:0,clientY:0,movementX:s*310,movementY:s*410});
  emit(doc,'mousemove',{clientX:0,clientY:0,movementX:310,movementY:410});
  assert.deepEqual(log.filter(Array.isArray),[[310,410]]);
});

function windowsRig(options){
  const r=rig(options),host=r.doc.defaultView,sent=[];
  host.swiftRelativeAvailable=true;
  host.chrome={webview:{postMessage:m=>sent.push(m)}};
  r.canvas.requestPointerLock=undefined;
  const packet=(id,type,dx=0,dy=0)=>r.emit(host,'swiftrelative',{detail:{id,type,dx,dy}});
  return {...r,sent,packet,host};
}

test('desktop turns beyond window edges, accepts one stream and drops late packets',()=>{
  const {look,move,canvas,lock,doc,emit,log,click,packet,sent}=windowsRig();
  click();
  assert.deepEqual(sent,['cabin:relative-on:1']);
  assert.equal(look.active(),false);
  packet(1,'move',50);move(50,0);
  packet(1,'ready');assert.equal(look.state,'locked');assert.ok(look.active());
  // A late DOM lock must not steal or duplicate the native session.
  lock(canvas);assert.equal(doc.pointerLockElement,null);assert.ok(look.active());
  for(let i=0;i<40;i++){packet(1,'move',250,-2);move(250,-2);}
  packet(1,'move',NaN,0);
  click();emit(doc,'mouseup',{button:0});
  assert.equal(log.filter(Array.isArray).length,40);
  assert.equal(log.filter(Array.isArray).reduce((n,[x])=>n+x,0),10000);
  assert.deepEqual(log.slice(-2),['press 0','release 0']);
  look.consumeEscape();assert.equal(look.state,'ready');
  click();packet(1,'ready');packet(1,'lost');packet(1,'move',300);
  assert.equal(look.active(),false);
  packet(2,'ready');packet(2,'move',-10,4);
  assert.deepEqual(log.at(-1),[-10,4]);
  emit(doc.defaultView,'blur');packet(2,'move',600,400);
  assert.equal(look.active(),false);assert.equal(log.at(-1),'reset');
  assert.deepEqual(sent,['cabin:relative-on:1','cabin:relative-off:1','cabin:relative-on:2','cabin:relative-off:2']);
});

test('desktop timeout releases capture and does not silently enable bounded input',()=>{
  const {canvas,look,sent,packet,log,move,host,emit}=windowsRig({raw:false});
  const callbacks=new Map();let id=0;
  host.setTimeout=fn=>{callbacks.set(++id,fn);return id;};
  host.clearTimeout=n=>callbacks.delete(n);
  const expire=()=>{assert.equal(callbacks.size,1);[...callbacks.values()][0]();};
  canvas.requestPointerLock=()=>{};
  look.request();expire();
  assert.equal(sent[0],'cabin:relative-on:1');
  expire();assert.equal(look.state,'ready');
  assert.equal(sent.at(-1),'cabin:relative-off:1');
  packet(1,'ready');move(45,-2);assert.equal(look.active(),false);
  look.exit();canvas.requestPointerLock=undefined;
  look.request();packet(2,'failed');assert.equal(look.state,'ready');
  look.exit();look.request();emit(host,'blur');packet(3,'ready');packet(3,'move',100);
  assert.equal(look.state,'ready');assert.equal(callbacks.size,0);
  assert.deepEqual(log.filter(Array.isArray),[]);
});

test('system mouse option prefers regular pointer lock, only falls back to native once',async()=>{
  let lost=0;
  const {look,canvas,doc,emit,lock,sent,packet,log}=windowsRig({raw:false,unlocked:()=>lost++});
  canvas.requestPointerLock=()=>Promise.reject(new Error('denied'));
  look.request();await Promise.resolve();emit(doc,'pointerlockerror');
  assert.deepEqual(sent,['cabin:relative-on:1']);
  packet(1,'ready');packet(1,'lost');packet(1,'move',2000);
  assert.equal(lost,1);assert.equal(look.state,'ready');assert.equal(log.at(-1),'reset');
  canvas.requestPointerLock=()=>lock(canvas);look.request();
  assert.equal(look.state,'locked');
  assert.equal(sent.filter(m=>m.includes('relative-on')).length,1);
});

test('Windows raw pins at entry, Esc releases, resume and middle click do not trigger fire',()=>{
  const {canvas,look,sent,packet,doc,emit,log,click,lock}=windowsRig();
  let attempts=0;
  canvas.requestPointerLock=()=>{attempts++;lock(canvas);};
  look.request();look.request();
  assert.deepEqual(sent,['cabin:relative-on:1']);
  assert.equal(attempts,0);
  assert.equal(look.state,'pending');
  click();packet(1,'ready');emit(doc,'mouseup',{button:0});
  packet(1,'move',1200,0);click(1);emit(doc,'mouseup',{button:1});
  assert.deepEqual(log.filter(it=>it!=='reset'),[[1200,0],'press 1','release 1']);
  assert.ok(look.consumeEscape());
  assert.equal(sent.at(-1),'cabin:relative-off:1');
  packet(1,'move',30,40);
  look.request();packet(2,'ready');
  assert.equal(look.state,'locked');assert.equal(attempts,0);
  assert.equal(sent.at(-1),'cabin:relative-on:2');
  doc.hidden=true;emit(doc,'visibilitychange');
  assert.equal(sent.at(-1),'cabin:relative-off:2');
  doc.hidden=false;emit(doc,'visibilitychange');emit(doc.defaultView,'focus');
  assert.equal(look.state,'ready');assert.equal(sent.length,4);
});

test('failed Windows capture at entry or after raw movement switches to one DOM stream',()=>{
  for(const ready of [false,true]){
    const {canvas,look,sent,packet,log,lock,move}=windowsRig();
    const opts=[];
    canvas.requestPointerLock=o=>{opts.push(o);lock(canvas);};
    look.request();assert.equal(opts.length,0);
    if(ready)packet(1,'ready');
    packet(1,'failed');
    assert.deepEqual(opts,[{unadjustedMovement:true}]);
    assert.ok(look.active());assert.equal(sent.at(-1),'cabin:relative-off:1');
    packet(1,'move',8,-1);move(8,-1);
    assert.deepEqual(log.filter(Array.isArray),[[8,-1]]);
    look.exit();
  }
});

test('window focus and menu boundaries reject capture, and exhausted input paths notify pause once',()=>{
  let active=false;
  const lost=[];
  const {canvas,look,sent,packet,log,doc,click,emit}=windowsRig({canCapture:()=>active,unlocked:why=>lost.push(why)});
  look.request();click();assert.equal(sent.length,0);
  active=true;doc.hidden=true;look.request();assert.equal(sent.length,0);
  doc.hidden=false;look.request();packet(1,'failed');
  assert.equal(look.state,'ready');assert.equal(look.active(),false);
  assert.deepEqual(lost,['failed']);
  emit(doc,'pointerlockerror');packet(1,'ready');packet(1,'move',8,-1);
  assert.deepEqual(log.filter(Array.isArray),[]);
  active=false;click();assert.equal(sent.length,2);
  active=true;look.request();packet(2,'ready');emit(doc.defaultView,'pagehide');
  assert.equal(sent.at(-1),'cabin:relative-off:2');assert.equal(look.state,'ready');
});

test('Windows clip routes a click over a HUD layer exactly once to the logical reticle',()=>{
  const {doc,emit,log,look,packet}=windowsRig();
  look.request();packet(1,'ready');
  emit(doc,'mousedown',{button:0});emit(doc,'mouseup',{button:0});
  assert.deepEqual(log.filter(it=>it!=='reset'),['press 0','release 0']);
  look.exit();emit(doc,'mousedown',{button:0});emit(doc,'mouseup',{button:0});
  assert.equal(log.filter(it=>it==='press 0').length,1);
});
