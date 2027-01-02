import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrewHost} from './src/crewHost.js';
import {createDelta} from './src/crewDelta.js';
import {createSim} from './src/sim.js';
import {enterEscape,strike} from './src/range.js';
import {applyRange} from './src/crewRange.js';

const remote='northbankguest003';
function convoy(){
  const h=createCrewHost('escape');
  for(const key of ['host','gunner','driver',remote])h.join(key,'步兵 '+key);
  return h;
}
function channel(){
  const tx=createDelta(),rx=createDelta();
  let wire;
  const link={send(key,p){
    assert.equal(key,remote);
    const text=JSON.stringify(p);
    assert.ok(text.length<=65536);
    wire=JSON.parse(text);
    return true;
  }};
  return {tx,rx,frame(p){assert.ok(tx.send(remote,p,link));return wire;}};
}
test('Northbank full crew, late attack and damaged city replay exact snapshots at a fraction of full size',t=>{
  const h=convoy(),{frame,rx}=channel(),r=h.tank.s.range;
  const guest=createSim();guest.reset(true,true);enterEscape(guest.s);
  h.input('driver',{seq:1,ops:[['seat',1],['down','KeyW']]});
  h.input('gunner',{seq:1,ops:[['seat',3],['down','KeyD']]});
  r.ceasefire=false;
  let full=0,bytes=0,keys=0;
  for(let i=0;i<100;i++){
    if(i===20){
      Object.assign(r.opposition.relief,{wave:5,elapsed:50-1/60});
    }
    if(i===52){
      for(const o of r.objects)if(o.kind==='house')strike(r,{object:o},{x:o.x,y:o.y+1,z:o.z},'HE');
    }
    if(i===27)h.disconnect('gunner');
    if(i===33)h.join('gunner','gunner');
    h.input(remote,{seq:i+1,ops:[],v:{x:.1,y:1.6,z:.6,yaw:i*.02,pitch:-.12}});
    for(let j=0;j<3;j++)h.tick(1/60);
    const state=h.snapshot()(remote);
    if(i%10===1)state.notice='装填 🧰 "左"\n'+i;
    const expected=JSON.stringify(state),msg=frame(state);
    if(msg.kind==='state')keys++;
    full+=Buffer.byteLength(expected);bytes+=Buffer.byteLength(JSON.stringify(msg));
    const replay=rx.read(msg);
    assert.ok(JSON.stringify(replay)===expected);
    assert.ok(applyRange(guest.s,replay.range));
    // Session interpolation, animations and the UI mutate these objects.
    replay.roster[0].view.yaw=31;replay.world.x=-300;
    replay.me.kit.slots.length=0;replay.range.run.parts=0;
    replay.range.units[0][1]=999;
  }
  t.diagnostic('100 states, bytes/state '+Math.round(full/100)+' → '+Math.round(bytes/100)+', '+keys+' keyframes');
  assert.ok(keys>=2&&keys<8);
  assert.ok(bytes<full*.35);
  assert.ok(r.objects.some(o=>o.kind==='plane'&&o.ai?.wave===6));
});
test('a rejected send preserves the baseline, loss needs resync, fresh links rejoin immediately',()=>{
  const h=convoy(),{tx,rx,frame}=channel();
  const next=()=>{h.tick(1/60);return h.snapshot()(remote);};
  assert.ok(rx.read(frame(next())));
  assert.equal(tx.send(remote,next(),{send:()=>false}),false);
  const b=frame(next());assert.equal(b.kind,'delta');assert.ok(rx.read(b));
  const lost=frame(next()),stale=frame(next());
  assert.equal(rx.read(stale),null);
  assert.equal(createDelta().read(lost),null);
  assert.ok(rx.read(lost));assert.ok(rx.read(stale));assert.equal(rx.read(stale),null);
  h.disconnect(remote);h.join(remote,remote);
  const fresh=channel().frame(next());
  assert.equal(fresh.kind,'state');
  assert.ok(rx.read(fresh));
  assert.ok(createDelta().read(fresh));
});
test('malformed copy instructions and oversized output cannot poison a working baseline',()=>{
  const h=convoy(),{tx,rx,frame}=channel(),state=h.snapshot()(remote);
  const first=frame(state);
  assert.ok(rx.read(first));
  state.ack=77;const good=frame(state);assert.equal(good.kind,'delta');
  for(const parts of [null,[],[''],[0],[-1,80],[0,1.2],[{},40],[1,65536],
    Array(4097).fill('x'),['x'.repeat(65537)],Array(8).fill([0,15000]).flat(),[0,16,'bad']])
    assert.equal(rx.read({...good,parts}),null);
  for(const v of [null,{},'state',{kind:'state'},{...good,base:'1'},{...good,id:0.5}])assert.equal(rx.read(v),null);
  state.notice='x'.repeat(65536);
  assert.equal(tx.send(remote,state,{send:()=>assert.fail()}),false);
  assert.equal(rx.read(state),null);
  assert.equal(rx.read(good).ack,77);
});

test('compact late-game inventory keeps a carried salvage crate and rejects invalid site IDs',()=>{
  const h=convoy(),s=h.tank.s,r=s.range;
  for(const o of r.objects)if(o.kind==='house')strike(r,{object:o},{x:o.x,y:o.y+1,z:o.z},'HE');
  const wreck=r.objects.find(o=>o.role==='wreck');
  r.run.looted[wreck.index]='carried';
  r.run.shells=['AP','HE','AP'];
  const guest=createSim();guest.reset(true,true);enterEscape(guest.s);
  const packet=JSON.parse(JSON.stringify(h.snapshot()(remote))).range;
  assert.ok(packet.compact&&applyRange(guest.s,packet));
  assert.deepEqual(guest.s.range.run,r.run);
  for(const looted of [[-wreck.index-1,wreck.index],[r.objects.length],['1'],[1.6],null]){
    assert.equal(applyRange(guest.s,{...packet,run:{...packet.run,looted}}),false);
    assert.deepEqual(guest.s.range.run,r.run);
  }
});
