// Run in the merged Rainbird tree with node --test crewStreet.test.mjs.
// The transport is the normal ordered, chunked CrewLink over BroadcastChannel.
// No public signaling service or external network access is required.
import assert from 'node:assert/strict';
import test from 'node:test';
import {setTimeout as sleep} from 'node:timers/promises';
import {createCrewHost,hullFields,protocol} from './src/crewHost.js';
import {createCrewLink} from './src/crewLink.js';
import {applyRange,captureRange} from './src/crewRange.js';
import {createSim,wrap} from './src/sim.js';
import {enterBellfoundry,footPosition,strike,traceRange} from './src/range.js';

const tick=(host,n=1)=>{for(let i=0;i<n;i++)host.tick(1/60);};
const copy=p=>JSON.parse(JSON.stringify(p));
function replica(){
  const sim=createSim();
  sim.reset(true,true,false);enterBellfoundry(sim.s);
  return sim.s;
}
async function until(condition){
  const end=Date.now()+5000;
  while(!condition()){
    assert.ok(Date.now()<end,'crew transport timed out');
    await sleep(10);
  }
}

test('street owner + three linked peers share a moving hull, combat, damage, reconnect and late join',async t=>{
  const host=createCrewHost('street'),ship=host.tank.s;
  const options={code:'street07',signaling:null};
  const clients=[],failures=[];
  host.join('host','房主');
  const wire=createCrewLink({...options,host:true,onData(id,m){
    if(m.kind==='hello'){
      if(m.version!==protocol||m.map!=='street'||!host.join(id,m.name))return wire.drop(id);
      wire.send(id,host.snapshot()(id));
    }else if(m.kind==='input')host.input(id,m);
  },onClose:id=>host.disconnect(id)});
  t.after(()=>{for(const c of clients)c.wire.close();wire.close();});
  function join(i){
    const id='streetguest00'+i,c={id,s:replica(),seq:0,frames:0};
    clients.push(c);
    c.wire=createCrewLink({...options,id,host:false,
      onOpen:()=>c.wire.send('host',{kind:'hello',name:'乘员 '+i,map:'street',version:protocol}),
      onData(key,p){
        if(key!=='host'||p.kind!=='state'||p.map!=='street'||p.version!==protocol||!applyRange(c.s,p.range)){
          failures.push(id);return;
        }
        for(const field of hullFields)c.s[field]=p.world[field];
        c.last=p;c.frames++;
      }});
    c.send=(ops,pose={})=>assert.ok(c.wire.send('host',{kind:'input',seq:++c.seq,ops,...pose}));
    return c;
  }
  const guests=[join(1),join(2),join(3)];
  await until(()=>guests.every(c=>c.frames));
  const send=(...ops)=>host.input('host',{seq:host.members.get('host').seq+1,ops});
  async function sync(){
    const frame=host.snapshot(),owner=copy(frame('host'));
    const counts=guests.map(c=>c.frames);
    for(const c of guests){
      assert.ok(wire.canSnapshot(c.id));
      assert.ok(wire.send(c.id,frame(c.id)));
    }
    await until(()=>guests.every((c,i)=>c.frames>counts[i]));
    assert.deepEqual(failures,[]);
    for(const c of guests){
      assert.deepEqual(c.last.range,owner.range);
      assert.deepEqual(c.last.world,owner.world);
      assert.deepEqual(c.s.range.mission,ship.range.mission);
      assert.equal(c.s.range.goalReached,ship.range.goalReached);
    }
    return owner;
  }
  assert.equal(ship.range.ceasefire,true);
  assert.equal(host.join('fifth','五号'),null);
  assert.deepEqual([ship.round,...ship.slots],['AP',null,'HE','AP','HE']);
  const start=ship.z;
  send(['seat',1],['down','KeyW']);
  guests[0].send([['seat',2],['down','Space'],['cease']]);
  guests[1].send([['seat',3],['down','Space'],['up','Space']]);
  guests[2].send([['seat',4],['down','KeyE'],['down','KeyR']]);
  await until(()=>guests.every(c=>host.members.get(c.id).seq===1));
  assert.equal(ship.range.ceasefire,true,'guest may not toggle the ceasefire');
  send(['cease']);tick(host,35);
  const owner=await sync();
  assert.deepEqual(owner.roster.map(p=>p.seat).sort(),[1,2,3,4]);
  assert.deepEqual(guests.map(c=>c.last.me.seat),[2,3,4]);
  assert.ok(!ship.range.ceasefire&&ship.radio&&!ship.loaded&&ship.belt<100&&ship.z<start);
  send(['up','KeyW'],['cease']);
  const a={x:-10,y:1,z:4},b={...a,z:8},hit=traceRange(ship.range,a,b);
  assert.equal(hit.object.kind,'house');
  strike(ship.range,hit,{...a,z:7.5},'HE');
  tick(host,35);await sync();
  for(const c of guests)assert.equal(traceRange(c.s.range,a,b),null);
  const third=guests[2],prior=third.frames;
  wire.drop(third.id);
  assert.equal(host.members.get(third.id).online,false);
  assert.equal(host.members.get(third.id).s.seat,0);
  tick(host,30);
  await until(()=>third.frames>prior);
  assert.equal(third.last.me.seat,0);
  assert.equal(traceRange(third.s.range,a,b),null);
  // Recycle the slot and verify a new client needs no earlier delta frames.
  third.wire.close();
  await until(()=>!host.members.get(third.id).online);
  tick(host,730);
  assert.equal(host.members.has(third.id),false);
  guests[2]=join(4);
  await until(()=>guests[2].frames);
  assert.equal(traceRange(guests[2].s.range,a,b),null);
  assert.deepEqual(guests[2].s.range.mission,ship.range.mission);
  send(['restore']);tick(host);await sync();
  for(const c of guests)assert.equal(traceRange(c.s.range,a,b).object.hp,hit.object.max);

  // Feed real hatch/pose inputs over the wire. The host uses world positions
  // derived from those poses, never a progress claim from the client.
  const operator=guests[2],actor=host.members.get(operator.id);
  const command=async (ops,pose)=>{
    operator.send(ops,pose);
    await until(()=>actor.seq===operator.seq);
  };
  const stand=async (z,c=false)=>command([],{
    o:{x:0,z,y:1.59,yaw:0,pitch:0},h:[ship.x,ship.z,ship.yaw],e:true,c});
  Object.assign(ship,{x:5.5,z:-13,yaw:Math.PI/2,speed:0});
  await command([['use','hatch']]);
  await stand(16.1,true);tick(host,30);
  assert.equal(ship.range.mission.a,0,'an operator still climbing cannot contribute');
  await stand(16.1);tick(host,120);
  assert.ok(Math.abs(footPosition(actor.s).x+10.6)<1e-6);
  assert.ok(Math.abs(ship.range.mission.a-.5)<1e-6);
  await sync();
  const lost=operator.frames;
  wire.drop(operator.id);tick(host,60);
  assert.equal(ship.range.mission.count,3);
  assert.ok(ship.range.mission.a<.5,'disconnected operator no longer powers the switch');
  await until(()=>operator.frames>lost);
  tick(host,180);assert.equal(ship.range.mission.a,1);
  Object.assign(ship,{x:22,z:-23.5});
  await stand(-7.5);tick(host,360);await sync();
  assert.equal(ship.range.mission.b,1);
  Object.assign(ship,{x:40,z:-45,yaw:0});
  await stand(-13);tick(host,30);await sync();
  assert.ok(ship.range.gate.open&&guests.every(c=>c.s.range.gate.lift===1));
  for(let i=0;i<5;i++){send(['down','KeyW']);tick(host,50);}
  await sync();
  assert.ok(ship.range.goalReached);
  const late=replica();
  assert.ok(applyRange(late,copy(host.snapshot()('host').range)));
  assert.ok(late.range.goalReached&&late.range.mission.a===1&&late.range.mission.b===1);
});

test('dismounted guest keeps world position and facing after repeated hull turns',()=>{
  const host=createCrewHost('street'),ship=host.tank.s,guest=host.join('guest','乘员');
  const pose={x:7,z:2,y:1.59,yaw:-Math.PI+.1,pitch:0};
  const client={x:3,z:6,yaw:Math.PI-.1};
  const world=footPosition(client,pose.x,pose.z);
  Object.assign(ship,{x:3.1,z:6.2,yaw:-Math.PI+.1,hatch:true,speed:0});
  let seq=0;
  host.input('guest',{seq:++seq,ops:[],c:true,e:true,o:pose});
  assert.ok(guest.s.external);
  // Interpolation can carry the client's hull angle past either side of ±π.
  for(const turns of [0,-1,1,-4,4]){
    const h=[client.x,client.z,client.yaw+turns*2*Math.PI];
    host.input('guest',{seq:++seq,ops:[],e:true,o:pose,h});
    const actual=footPosition(guest.s);
    assert.ok(Math.hypot(actual.x-world.x,actual.z-world.z)<1e-9,`position after ${turns} turns`);
    const error=wrap(ship.yaw+guest.s.outdoor.yaw-client.yaw-pose.yaw);
    assert.ok(Math.abs(error)<1e-9,`facing after ${turns} turns`);
  }
});

test('street packets cannot be applied to the desert or inject invalid mission progress',()=>{
  const host=createCrewHost('street'),guest=replica(),desert=createCrewHost('battle').tank.s;
  const frame=captureRange(host.tank.s);
  assert.ok(applyRange(guest,copy(frame)));
  assert.ok(!applyRange(desert,frame));
  assert.ok(!applyRange(guest,captureRange(desert)));
  const before=captureRange(guest);
  for(const corrupt of [
    p=>{p.goalReached=1;},p=>{p.street=false;},p=>{p.mission.a=2;},
    p=>{p.mission.b=-1;},p=>{p.mission.count={};},p=>{p.mission.tooMany=Infinity;}
  ]){
    const p=copy(frame);p.gate[0]=true;corrupt(p);
    assert.equal(applyRange(guest,p),false);
    assert.deepEqual(captureRange(guest),before);
  }
});
