// The ordered local transport uses the same chunking as the game. No remote
// signaling or mock server. Foot positions are supplied by the walking client.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {createCrewHost,hullFields,protocol} from './src/crewHost.js';
import {createCrewLink} from './src/crewLink.js';
import {captureRange,applyRange} from './src/crewRange.js';
import {createSim} from './src/sim.js';
import {enterEscape,strike,advanceRange} from './src/range.js';
import {atlas} from './src/escapeMap.js';
import {lastReport,messages} from './src/escapeMission.js';

function replica(){
  const sim=createSim();
  sim.reset(true,true,false);
  enterEscape(sim.s);
  return sim.s;
}
function tick(host,count=1){
  for(let i=0;i<count;i++)host.tick(1/60);
}
async function until(ready){
  const deadline=Date.now()+6000;
  while(!ready()){
    assert.ok(Date.now()<deadline,'timed out waiting for the local crew link');
    await wait(5);
  }
}

test('four connected crew share reports, salvage, crises and a single rescue, including a late join',async t=>{
  const host=createCrewHost('escape'),ship=host.tank.s,m=ship.range.run;
  host.join('host','车长');
  const peers=[],options={code:'rivercrew07',signaling:null};
  const wire=createCrewLink({...options,host:true,onData(id,msg){
    if(msg.kind==='hello'){
      if(msg.version!==protocol||msg.map!=='escape'||!host.join(id,msg.name))return wire.drop(id);
      assert.ok(wire.send(id,host.snapshot()(id)));
    }else if(msg.kind==='input')host.input(id,msg);
    else if(msg.kind==='bye'){host.disconnect(id,true);wire.drop(id);}
  },onClose:id=>host.disconnect(id)});
  t.after(()=>{for(const p of peers)p.wire.close();wire.close();});
  function join(number){
    const id='riverguest00'+number,p={id,s:replica(),frames:0,seq:0};
    peers.push(p);
    p.wire=createCrewLink({...options,host:false,id,
      onOpen:()=>p.wire.send('host',{kind:'hello',map:'escape',version:protocol,name:'队员 '+number}),
      onData(key,state){
        assert.equal(key,'host');
        assert.equal(state.kind,'state');
        assert.equal(state.version,protocol);
        assert.equal(state.map,'escape');
        for(const field of hullFields)p.s[field]=state.world[field];
        assert.ok(applyRange(p.s,state.range));
        p.last=state;p.frames++;
      }
    });
    p.send=async(ops,pose={})=>{
      const seq=++p.seq;
      assert.ok(p.wire.send('host',{kind:'input',seq,ops,...pose}));
      await until(()=>host.members.get(id)?.seq===seq);
    };
    return p;
  }
  const guests=[join(1),join(2),join(3)];
  await until(()=>guests.every(p=>p.frames));
  const [a,b,c]=guests;
  const broadcast=async()=>{
    const packet=host.snapshot(),owner=JSON.parse(JSON.stringify(packet('host')));
    await Promise.all(guests.map(async p=>{
      const frames=p.frames;
      const state=packet(p.id);
      assert.ok(wire.canSnapshot(p.id)&&wire.send(p.id,state));
      await until(()=>p.frames>frames);
      assert.deepEqual(p.last.range,owner.range);
      assert.deepEqual(p.last.world,owner.world);
      assert.deepEqual(p.s.range.run,m);
      assert.deepEqual(p.last.roster,owner.roster);
      assert.equal(p.last.me.hp,host.members.get(p.id).s.hp);
      assert.equal(p.last.me.pack,host.members.get(p.id).s.pack);
    }));
  };
  const pose=(x,z,e=true,c=false)=>({
    h:[ship.x,ship.z,ship.yaw],o:{x,z,y:1.59,yaw:0,pitch:0},e,c
  });
  async function climb(p,outside){
    await p.send([],pose(2.83,.94,outside,true));
    await p.send([],pose(2.83,.94,outside));
    assert.equal(host.members.get(p.id).s.external,outside);
  }
  tick(host);
  assert.equal(m.staff,4);
  assert.equal(host.join('fifth','候补'),null);
  host.input('host',{seq:1,ops:[['use','ignition'],['use','hatch']]});
  assert.ok(!ship.engine&&ship.hatch);

  // B only works for the person in range. The other three clients get the
  // same partial report, without a new report being generated outside it.
  await c.send([['report']]);assert.deepEqual(m.known,[]);
  await climb(a,true);await climb(b,true);
  const station=atlas.signals[0];
  await a.send([['report']],pose(station.x+6-ship.x,station.z-ship.z));
  assert.equal(m.report,0);assert.deepEqual(m.known,[0]);
  await broadcast();
  assert.ok(guests.every(p=>p.s.radio));
  assert.ok(lastReport(m).includes(station.intel));
  await a.send([['report',2]],pose(station.x+6-ship.x,station.z-ship.z));
  await broadcast();
  assert.ok(guests.every(p=>p.s.range.run.call===2&&p.s.range.run.operator===1));
  await c.send([['report',4]]);
  assert.equal(m.call,2);
  await a.send([['report',999]],pose(station.x+6-ship.x,station.z-ship.z));
  assert.equal(m.call,2);
  for(let i=1;i<messages.length;i++){
    await a.send([['report',i]],pose(station.x+6-ship.x,station.z-ship.z));
    await broadcast();
    assert.equal(m.operator,host.members.get(a.id).color);
    assert.equal(m.call,i);
    for(const guest of guests)assert.ok(lastReport(guest.s.range.run).includes(messages[i]));
  }
  const previous=lastReport(m),expiry=m.until;
  tick(host,60);await c.send([['report']]);
  assert.deepEqual(m.known,[0]);
  assert.equal(lastReport(m),previous,'an out-of-range guest cannot replace the report');
  assert.equal(m.until,expiry);

  // G from two guests at the same wreck. A second click away from the
  // parked tank must not complete the transfer or create another pack.
  const wreck=ship.range.objects.find(o=>o.role==='wreck'&&o.x===-26&&o.z===405);
  const fuel=ship.fuel,rounds=m.mg;
  const near=pose(wreck.x+2.3-ship.x,wreck.z-1.7-ship.z);
  await Promise.all([a,b].map(p=>p.send([['salvage']],near)));
  await broadcast();
  const carrying=[a,b].filter(p=>p.last.me.pack===wreck.index);
  assert.equal(carrying.length,1);assert.equal(m.looted[wreck.index],'carried');
  const runner=carrying[0];
  await runner.send([['salvage']],near);
  assert.equal(ship.fuel,fuel);
  await runner.send([['salvage'],['salvage']],pose(2.83,.94));
  await (runner===a?b:a).send([['salvage']],near);
  assert.equal(ship.fuel,fuel+24);assert.equal(m.mg,rounds+80);
  assert.equal(m.looted[wreck.index],true);
  await broadcast();
  assert.ok(guests.every(p=>p.last.me.pack==null));
  await climb(a,false);await climb(b,false);

  // Damage comes from the host's module pipeline. H consumes the relevant
  // stock once and leaves the broken engine in need of a physical repair.
  const {ext,parts,meds}=m;
  host.tank.hit('engine',100);host.tank.hit('armor',51);
  assert.ok(m.fire&&m.lamp&&!ship.lights);
  await broadcast();
  await a.send([['crisis']]);
  assert.ok(!m.fire&&m.lamp);assert.equal(m.ext,ext-1);
  await b.send([['crisis'],['crisis']]);
  assert.ok(!m.lamp&&ship.lights&&ship.damage.engine);
  assert.equal(m.parts,parts-1);
  await broadcast();

  // Y cannot revive oneself. Both helpers finish in the same host tick,
  // but the treatment is paid for only once.
  const wounded=host.members.get(c.id);
  wounded.sim.health.hurt(100);
  await c.send([['bandage',true]]);tick(host,130);
  assert.equal(wounded.s.hp,0);assert.equal(m.meds,meds);
  await Promise.all([a,b].map(p=>p.send([['bandage',true]])));
  tick(host,60);await broadcast();
  assert.ok(a.last.me.bandage>0&&b.last.me.bandage>0);
  tick(host,66);await broadcast();
  assert.equal(c.last.me.hp,50);assert.equal(m.meds,meds-1);
  assert.ok(!a.last.me.bandage&&!b.last.me.bandage);

  // A new ID starts with no delta history and receives the spent stocks,
  // damage, report, settled wreck and roster in its very first packet.
  assert.ok(c.wire.send('host',{kind:'bye'}));
  await until(()=>!host.members.has(c.id));c.wire.close();
  guests[2]=join(4);
  await until(()=>guests[2].frames);
  const late=guests[2].s;
  assert.deepEqual(late.range.run,m);
  assert.equal(late.range.objects[wreck.index].hp,0);
  assert.equal(late.modules.engine.hp,0);
  tick(host);await broadcast();
  t.diagnostic('four-crew snapshot '+JSON.stringify(guests[2].last).length+' characters');
});

test('escape state rejects incompatible maps and impossible stock, trail and report data atomically',()=>{
  const source=createCrewHost('escape').tank.s,client=replica();
  const frame=captureRange(source);
  assert.ok(applyRange(client,structuredClone(frame)));
  const before=structuredClone(captureRange(client));
  for(const corrupt of [
    p=>delete p.run,p=>p.run.known.push(atlas.signals.length),
    p=>p.run.trail.push([402,0]),p=>p.run.shells.push('invalid'),
    p=>p.run.meds=-1,p=>p.run.staff=5,p=>p.run.fire=1,
    p=>p.run.call=messages.length,p=>p.run.operator=4
  ]){
    const packet=structuredClone(frame);
    corrupt(packet);packet.gate[0]=!packet.gate[0];
    assert.equal(applyRange(client,packet),false);
    assert.deepEqual(captureRange(client),before);
  }
  assert.equal(applyRange(client,captureRange(createCrewHost('street').tank.s)),false);
});

// Synthetic packet-size stress, independent of the player's ammunition budget.
// Leave walls partly standing since they cost more to transmit than rubble.
test('a long escape with damage in all districts fits a four-person CrewLink snapshot',t=>{
  const host=createCrewHost('escape');
  for(const id of ['host','riverguest001','riverguest002','riverguest003'])host.join(id,id);
  tick(host);
  const r=host.tank.s.range;
  for(const o of r.objects){
    if(o.hp)strike(r,{object:o},{x:o.x,y:o.y+1,z:o.z+1},'HE');
  }
  r.run.trail=Array.from({length:240},(_,i)=>[-248,430-i*3]);
  advanceRange(r,.4);
  const frame=JSON.stringify(host.snapshot()('riverguest002'));
  assert.ok(frame.length<65536,'snapshot over local transport limit');
  const guest=replica(),snapshot=JSON.parse(frame);
  assert.ok(snapshot.range.damage.length>400);
  assert.ok(applyRange(guest,snapshot.range));
  assert.deepEqual(guest.range.run.trail,r.run.trail);
  for(const o of r.objects)assert.equal(guest.range.objects[o.index].hp,o.hp);
  t.diagnostic('synthetic damage snapshot '+frame.length+' characters');
});
