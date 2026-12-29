import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fieldNotes,trainingActions} from '../src/pause.js';
import {mouseLook} from '../src/mouselook.js';
import {createBindings} from '../src/controls.js';

test('Esc menu shows the actual scenario and station without disclosing fuel or tank health',()=>{
  for(const [range,id] of [[null,'empty'],[{},'desert'],[{combat:true},'combatMap'],[{combat:true,drill:{}},'practiceMap']]){
    const n=fieldNotes({range,seat:3,hp:57,fuel:92});
    assert.equal(n.id,id);
    assert.equal(n.seat,range?.drill?'射击线':'主炮瞄具');
    assert.ok(!/57|92|耐久|油量/.test(JSON.stringify(n)));
  }
  assert.equal(fieldNotes({external:true,seat:0}).seat,'车外步行');
  assert.equal(fieldNotes({seat:2},true).seat,'联机仍在进行');
});

test('shortcuts adapt to the current station and custom keys',()=>{
  const b=createBindings();
  assert.equal(b.bind('KeyE','KeyD'),'D 已用于「向右」，请先改绑该项');
  assert.equal(b.bind('KeyE','Digit8'),'');
  assert.equal(b.hint(fieldNotes({seat:0}).hints[0][0]),'8');
  assert.ok(fieldNotes({seat:1}).hints.some(row=>row[1]==='制动'));
  assert.ok(fieldNotes({seat:2}).hints.some(row=>row[1]==='换带'));
  assert.ok(fieldNotes({seat:4}).hints.some(row=>row[0]==='F'));
  assert.ok(!fieldNotes({range:{drill:{},ceasefire:true}}).hints.some(row=>row[0]==='O'));
});

function lockRig(){
  const doc=new EventTarget(),canvas=new EventTarget();
  let pauses=0;
  function change(to){doc.pointerLockElement=to;doc.dispatchEvent(new Event('pointerlockchange'));}
  canvas.ownerDocument=doc;
  canvas.requestPointerLock=()=>change(canvas);
  doc.exitPointerLock=()=>change(null);
  const look=mouseLook(canvas,{reset(){},unlocked(){pauses++;}});
  return {look,doc,count:()=>pauses};
}
test('browser Escape opens the menu once even with a delayed keydown',()=>{
  const {look,doc,count}=lockRig();look.request();doc.exitPointerLock();
  assert.equal(look.state,'ready');
  assert.equal(count(),1);assert.equal(look.lateEscape(),true);assert.equal(look.lateEscape(),false);
  look.request();assert.ok(look.active());doc.exitPointerLock();assert.equal(count(),2);
});
test('intentional unlock for settings, room or pause never opens another menu',()=>{
  const {look,count}=lockRig();look.request();look.exit();
  assert.equal(look.state,'ready');assert.equal(count(),0);
  look.request();assert.equal(look.lateEscape(),false);assert.ok(look.active());
});
test('game, loading screen and pause controls all have a single DOM target',()=>{
  const markup=readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
  const ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ['game','boot','overlay','settings','modes','manual','pauseRoom','pauseSound','pauseTraining','training','close','menuHome','pauseHints','confirm'])assert.ok(ids.includes(id),id);
  assert.match(markup,/\/\* POSTCARD \*\//);
});

test('training menu respects context, movement and host authority',()=>{
  const s={seat:0,hp:100,speed:0,fuel:60};
  const active=(shared=false,host=false,airborne=false)=>trainingActions(s,shared,host,airborne).filter(o=>!o[3]).map(o=>o[0]);
  assert.deepEqual(active(),['hurt']);
  assert.deepEqual(active(false,false,true),[]);
  s.seat=1;
  assert.deepEqual(active(),['fuel']);
  s.speed=2;
  assert.deepEqual(active(),[]);
  s.range={combat:true};
  assert.deepEqual(active(true,true),['cease','restore']);
  assert.deepEqual(active(true,false),[]);
  s.range.drill={};s.range.ceasefire=true;
  assert.deepEqual(active(),['cease','restart']);
  assert.equal(trainingActions(s,false,false,false)[0][1],'恢复交战');
});
