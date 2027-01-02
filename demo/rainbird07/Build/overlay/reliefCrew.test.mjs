import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrewHost,protocol} from './src/crewHost.js';
import {applyRange,captureRange} from './src/crewRange.js';
import {advanceRange,strike,enterEscape} from './src/range.js';
import {createSim} from './src/sim.js';
import {salvage} from './src/escapeSupply.js';

function guest(){
  const {s,reset}=createSim();reset(true,true);enterEscape(s);return s;
}
function hostCrew(){
  const h=createCrewHost('escape');
  for(const id of ['host','riverguest001','riverguest002','riverguest003'])h.join(id,id);
  h.tick(1/60);return h;
}
const frame=h=>JSON.parse(JSON.stringify(h.snapshot()('riverguest003')));
const waveUnit=(r,kind)=>r.objects.find(o=>o.reserve&&o.kind===kind&&o.ai.wave===6&&o.hp);

test('a late crew receives the host assault and can replay deaths, respawns and a clean reset',()=>{
  assert.equal(protocol,18);
  const h=hostCrew(),s=h.tank.s,r=s.range;
  const before=frame(h);
  assert.ok(r.objects.filter(o=>o.reserve).every(o=>!o.hp&&o.x>1000));
  const guests=guest();
  assert.ok(applyRange(guests,before.range));
  guests.external=true;guests.seat=0;Object.assign(guests.outdoor,{x:2.8,z:0});
  salvage(guests);assert.equal(guests.pack,null);
  const schedule=r.opposition.relief;
  schedule.wave=5;schedule.elapsed=50-1/60;
  r.ceasefire=false;h.tick(1/60);
  const active=['tank','soldier','plane'].map(k=>waveUnit(r,k));
  assert.ok(active.every(Boolean),'mixed assault must reach the host roster');
  const [tank,infantry,plane]=active;
  const fresh=frame(h);assert.ok(applyRange(guests,fresh.range));
  assert.deepEqual(captureRange(guests),fresh.range);
  assert.equal(guests.range.opposition.relief.wave,0,'guests must not schedule their own attacks');
  tank.modules.left.hp=0;tank.modules.engine.hp=5;
  r.incoming.push({type:'mg',p:{x:3,y:4,z:412},v:{x:4,y:5,z:300},age:.1,source:plane.index});
  strike(r,{object:infantry},{x:infantry.x,y:infantry.y+1,z:infantry.z},'HE');
  assert.equal(infantry.hp,0);r.run.looted[infantry.index]=true;
  const hit=frame(h);
  const late=guest();
  for(const g of [guests,late]){
    assert.ok(applyRange(g,hit.range));
    assert.equal(g.range.objects[tank.index].modules.left.hp,0);
    assert.ok(g.range.objects[infantry.index].death);
    assert.equal(g.range.run.looted[infantry.index],true);
    assert.equal(g.range.incoming[0].source,plane.index);
    assert.ok(applyRange(g,fresh.range));
    assert.deepEqual(captureRange(g),fresh.range);
    assert.ok(!g.range.objects[infantry.index].death);
    assert.ok(applyRange(g,before.range));
    assert.deepEqual(captureRange(g),before.range);
  }
});

test('four-player worst case with deployed reserves, damaged districts and both shot queues fits a single crew frame',t=>{
  const h=hostCrew(),r=h.tank.s.range;
  for(const o of r.objects){
    if(o.reserve)Object.assign(o,{hp:o.max,fall:0,x:Math.sin(o.index)*390,z:Math.cos(o.index*37)*430,y:4.124,yaw:1.482});
    if(o.kind==='soldier')Object.assign(o,{yaw:2.3422,stride:71.3567,speed:3.82,glint:.222});
    if(!o.hp)continue;
    const j=o.index,dx=Math.sin(753.22*j)*2,dz=Math.sin(322.894*j)*2;
    if(o.kind==='soldier'||o.kind==='tank')Object.assign(o,{x:o.x+dx*.312,z:o.z+dz*.528});
    strike(r,{object:o},{x:o.x+dx,y:o.y+1+Math.sin(345.2*j)*.96,z:o.z+dz},o.kind==='house'&&j%4===0?'AP':'HE');
  }
  r.run.trail=Array.from({length:240},(_,i)=>[-248,430-i*3]);
  advanceRange(r,.4);
  for(const o of r.objects)if((o.kind==='soldier'||o.kind==='tank')&&!o.hp)r.run.looted[o.index]=true;
  r.incoming=Array.from({length:64},(_,i)=>({type:'shell',source:i,age:.5124,
    p:{x:-342.4321,y:12.5432,z:-435.7899},v:{x:425.3333,y:10.5555,z:-312.3456}}));
  r.bullets=r.incoming.slice(0,32).map(q=>({...q,type:'AP'}));
  r.run.shells=Array(200).fill('HE');
  const packet=frame(h),size=JSON.stringify(packet).length;
  t.diagnostic('late assault transport '+size+' characters');
  assert.ok(size<65536-3000,'room for player movement, sounds and notifications');
  const client=guest();
  assert.ok(applyRange(client,packet.range));
  const canonical=JSON.parse(JSON.stringify(captureRange(h.tank.s)));
  assert.deepEqual(captureRange(client),canonical);
  const rows=packet.range.damage;
  const i=rows.findIndex(d=>d.length===2);
  assert.ok(i>0);
  assert.equal(typeof packet.range.impulses,'string');
  for(const impulses of [packet.range.impulses.slice(1),'!'.repeat(15),'z'.repeat(15)]){
    assert.equal(applyRange(client,{...packet.range,impulses}),false);
    assert.deepEqual(captureRange(client),canonical);
  }
  const broken=structuredClone(packet.range);
  broken.units[0][1]=2**24;
  assert.equal(applyRange(client,broken),false);
  for(const bad of [i,i+1,-1,1.5]){
    rows[i][1]=bad;
    assert.equal(applyRange(client,packet.range),false);
    assert.deepEqual(captureRange(client),canonical);
  }
});

test('off-map reserves have no loot and repeated deliveries never overflow crew supply limits',()=>{
  const host=guest(),client=guest(),m=host.range.run;
  const dormant=host.range.objects.find(o=>o.reserve&&o.kind==='tank');
  host.external=true;host.seat=0;Object.assign(host.outdoor,{x:dormant.x-host.x,z:dormant.z-host.z});
  salvage(host);assert.equal(host.pack,null);
  const wreck=host.range.objects.find(o=>o.role==='wreck');
  Object.assign(host.outdoor,{x:2.7,z:0});host.slots.fill('AP');
  m.shells=Array(199).fill('AP');
  Object.assign(m,{mg:1e7-2,meds:1e7,ext:1e7,parts:1e7});
  function deliver(expected){
    m.looted[wreck.index]='carried';host.pack=wreck.index;
    let msg='';salvage(host,text=>msg=text);
    assert.ok(msg.includes('炮弹 +'+expected),msg);
    assert.equal(m.shells.length,200);
    assert.ok(applyRange(client,JSON.parse(JSON.stringify(captureRange(host)))));
    assert.deepEqual(client.range.run,m);
  }
  deliver(1);deliver(0);
  host.slots[0]=null;deliver(1);
});

test('a remote engineer can cancel and resume a cut, then a late join sees the entire opening',()=>{
  const h=hostCrew(),ship=h.tank.s,r=ship.range,id='riverguest003',p=h.members.get(id);
  const target=r.objects.find(o=>o.role==='tangle'&&Math.abs(o.x)<.1&&Math.abs(o.z-350)<.1);
  assert.ok(target);
  const wire=r.objects.filter(o=>o.role==='tangle'&&o.fence===target.fence);
  assert.equal(wire.length,3);
  const parts=r.run.parts;
  const pose={x:target.x-ship.x,z:target.z-ship.z+1.55,y:1.59,yaw:0,pitch:-.52};
  Object.assign(p.s,{external:true,holding:'wrench'});
  let seq=0;
  function press(value){
    h.input(id,{seq:++seq,ops:[['repair',value]],e:true,c:false,o:pose,h:[ship.x,ship.z,ship.yaw]});
  }
  function run(n){for(let i=0;i<n;i++)h.tick(1/60);}
  const deployed=r.objects.filter(o=>o.guard===target.fence&&o.hp);
  assert.ok(deployed.length>=7,'the post is already manned before the first cut');
  const initial=guest(),standing=frame(h);
  assert.ok(applyRange(initial,standing.range));
  assert.ok(deployed.every(o=>initial.range.objects[o.index].hp===o.hp));
  // Starting an interaction should not spawn or relocate any defenders.
  const positions=deployed.map(o=>[o.index,o.x,o.z]);
  r.ceasefire=false;press(true);
  assert.deepEqual(r.objects.filter(o=>o.guard===target.fence&&o.hp).map(o=>[o.index,o.x,o.z]),positions);
  // Keep the operator alive while verifying release, restart and replication.
  r.ceasefire=true;run(60);
  const inProgress=frame(h).me;
  assert.ok(inProgress.progress>0&&inProgress.progress<1&&inProgress.repairId);
  press(false);run(8);
  assert.equal(frame(h).me.progress,0);
  assert.ok(wire.every(o=>o.hp));
  press(true);run(245);
  assert.ok(wire.every(o=>!o.hp));
  assert.equal(r.run.parts,parts);
  const client=guest(),after=frame(h);
  assert.ok(applyRange(client,after.range));
  assert.ok(wire.every(o=>!client.range.objects[o.index].hp));

  for(const o of deployed){
    const replica=client.range.objects[o.index];
    assert.equal(replica.hp,o.hp);assert.ok(Math.hypot(replica.x-o.x,replica.z-o.z)<.001);
  }
  assert.equal(client.range.objects.filter(o=>o.guard===target.fence&&o.hp).length,deployed.length);
});
