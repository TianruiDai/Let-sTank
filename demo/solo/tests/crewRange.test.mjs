import assert from 'node:assert/strict';
import test from 'node:test';
import {createSim} from '../src/sim.js';
import {strike,traceRange,restoreScene,launch} from '../src/range.js';
import {captureRange,applyRange} from '../src/crewRange.js';

const wire=v=>JSON.parse(JSON.stringify(v));
const near=(a,b)=>assert.ok(Math.abs(a-b)<.0001);
function scene(combat=false){
  const sim=createSim();
  sim.reset(true,combat);
  return sim.s;
}

test('a late joiner receives module damage, shells, gate lift, craters and a fuel chain reaction',()=>{
  const host=scene(),guest=scene(),r=host.range,gr=guest.range;
  const tank=r.objects[0],drum=r.objects.find(o=>o.kind==='drum');
  const gate=gr.gate;
  strike(r,{object:tank,id:'left',part:'左履带'},tank,'AP');
  strike(r,{object:drum},drum,'pistol');
  strike(r,{object:drum},drum,'pistol');
  r.gate.open=true;r.gate.lift=.83;
  host.round='HE';launch(host,'main',()=>{});
  const packet=captureRange(host);
  assert.ok(applyRange(guest,packet));
  assert.equal(guest.range,gr);
  assert.equal(gr.gate,gate);
  assert.ok(gr.gate.open&&gr.gate.lift===.83);
  assert.equal(gr.objects[0].modules.left.hp,0);
  assert.equal(gr.bullets[0].type,'HE');
  assert.ok(gr.craters.length>=2&&gr.events.some(e=>e.kind==='blast'));
  assert.deepEqual(gr.objects.map(o=>o.hp),r.objects.map(o=>o.hp));
  assert.deepEqual(wire(captureRange(guest)),wire(packet));
  // Neither local loopback nor a later host tick shares mutable positions.
  r.bullets[0].p.x=21;
  assert.notEqual(gr.bullets[0].p.x,21);
  gr.events.length=0;
  assert.ok(packet.events.length);
});

test('broken masonry reconstructs the same collision volumes and unchanged frames reuse geometry',()=>{
  const host=scene(),guest=scene(),r=host.range;
  const buildings=r.objects.filter(o=>o.kind==='house'||o.kind==='wall');
  const rays=[];
  for(const o of buildings){
    const at=z=>({x:o.x+o.sn*z,y:.93,z:o.z+o.c*z});
    const a=at(3.2),b=at(-3.2);
    strike(r,{object:o},at(o.d*.5),'AP');
    rays.push([a,b]);
  }
  strike(r,null,{x:15,y:0,z:4},'AP');
  const p=wire(captureRange(host));
  assert.ok(applyRange(guest,p));
  const g=guest.range;
  for(const o of buildings){
    assert.ok(o.breakage);
    assert.deepEqual(g.objects[o.index].boxes,o.boxes);
    assert.deepEqual(g.objects[o.index].breakage,o.breakage);
  }
  for(const [a,b] of rays)assert.equal(traceRange(g,a,b)?.t,traceRange(r,a,b)?.t);
  const marks=g.craters,version=g.objects[buildings[0].index].breakage;
  assert.ok(applyRange(guest,wire(p)));
  assert.equal(g.craters,marks);assert.equal(g.objects[buildings[0].index].breakage,version);
  assert.ok(restoreScene(host));
  assert.ok(applyRange(guest,captureRange(host)));
  assert.equal(g.craters.length,0);
  for(const o of buildings){
    assert.equal(g.objects[o.index].breakage,undefined);
    assert.deepEqual(g.objects[o.index].boxes,host.range.objects[o.index].boxes);
  }
});

test('combat updates include aircraft, aim, incoming rounds and warnings in a bounded frame',()=>{
  const sim=createSim(),guest=scene(true);
  sim.reset(true,true);
  const s=sim.s,r=s.range;
  s.combatLive=true;
  let warned=false,fired=false,aimed=false;
  for(let frame=0;frame<132;frame++){
    for(let i=0;i<5;i++)sim.tick(1/60);
    const json=JSON.stringify(captureRange(s));
    assert.ok(Buffer.byteLength(json)<15000);
    assert.ok(applyRange(guest,JSON.parse(json)));
    const g=guest.range;
    warned||=!!g.warning;fired||=!!g.incoming.length;
    aimed||=g.objects.some(o=>o.kind==='soldier'&&o.aim>0);
    near(g.objects[2].y,r.objects[2].y);
    near(g.objects[0].turret,r.objects[0].turret);
    near(g.objects[0].c,Math.cos(r.objects[0].yaw));
    assert.equal(g.incoming.length,r.incoming.length);
    if(g.incoming.length)near(g.incoming[0].p.z,r.incoming[0].p.z);
  }
  assert.ok(warned&&fired&&aimed);
  r.ceasefire=true;sim.tick(1/60);
  assert.ok(applyRange(guest,captureRange(s)));
  assert.ok(guest.range.ceasefire&&!guest.range.incoming.length);
});

test('reinforcements travel in an empty desert too and keep guest radio and personal effect references',()=>{
  const sim=createSim(),guest=createSim().s,s=sim.s;
  s.intel.known.push(s.channel);sim.use('mic');
  for(let i=0;i<90;i++)sim.tick(1/60);
  s.field.posts['3:-1']={x:17.65,z:-34.48,hp:0,fall:1};
  guest.intel=wire(s.intel);
  const fx=guest.field.effects;
  assert.ok(applyRange(guest,wire(captureRange(s))));
  assert.equal(guest.field.escort.length,2);near(guest.field.escort[1].x,s.field.escort[1].x);
  assert.equal(guest.field.call.team,guest.intel.support);
  assert.equal(guest.field.posts['3:-1'].hp,0);
  assert.equal(guest.field.effects,fx);
  assert.equal(guest.range,null);
});

test('wrong maps and malformed or oversized packets leave the whole guest frame untouched',()=>{
  const guest=scene(true),s=scene(true),before=captureRange(guest);
  s.range.gate.open=true;s.range.objects[0].hp=1;
  for(const change of [
    p=>{p.units[0][0]='__proto__';},
    p=>{p.damage[0][0]=10000;},
    p=>{p.units[3][1]=Infinity;},
    p=>{p.units[0].pop();},
    p=>{p.events=Array(33).fill(['spark',1,2,3,0,1]);},
    p=>{p.field.posts=[['__proto__',0,0,10,0,0]];},
    p=>{p.feedback='x'.repeat(2000);},
    p=>{p.craters=[null];}
  ]){
    const packet=captureRange(s);change(packet);
    assert.equal(applyRange(guest,packet),false);
    assert.deepEqual(captureRange(guest),before);
  }
  assert.equal(applyRange(guest,captureRange(scene())),false);
  assert.equal(applyRange(scene(),captureRange(createSim().s)),false);
  assert.equal(applyRange(createSim().s,captureRange(scene())),false);
});
