import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrewHost,protocol} from '../src/crewHost.js';
import {createSim} from '../src/sim.js';
import {applyRange} from '../src/crewRange.js';
import {footPosition} from '../src/range.js';

const ids=['host','bow','turret','radio'];
const json=o=>JSON.parse(JSON.stringify(o));
function crew(map='africa'){
  const host=createCrewHost(map),ship=host.tank.s;
  const actors=ids.map(id=>host.join(id,id));
  function send(i,ops=[],pose={}){
    const p=actors[i];
    host.input(p.id,{seq:p.seq+1,ops,...pose});
  }
  function tick(n=1){for(let i=0;i<n;i++)host.tick(1/60);}
  return {host,ship,actors,send,tick};
}
test('crew cap includes the owner, preserves a reconnect slot and recycles it after expiry',()=>{
  const {host,actors,tick}=crew('empty');
  assert.equal(new Set(actors.map(p=>p.color)).size,4);
  assert.equal(host.join('extra','fifth'),null);
  host.disconnect('radio');
  assert.equal(host.join('extra','fifth'),null);
  tick(40);
  assert.equal(host.join('radio','new'),actors[3]);
  assert.equal(actors[3].online,true);
  host.disconnect('radio');tick(730);
  assert.equal(host.members.has('radio'),false);
  const fifth=host.join('extra','  五号  ');
  assert.equal(fifth.name,'五号');
  assert.equal(fifth.color,actors[3].color);
});
test('four members drive, traverse, burst and tune the radio on a single simulation clock',()=>{
  const {send,ship,actors,tick,host}=crew();
  send(0,[['seat',1],['down','KeyW']]);
  send(1,[['seat',2],['down','Space']]);
  send(2,[['seat',3],['down','Space'],['up','Space'],['down','KeyD']]);
  send(3,[['seat',4],['down','KeyE'],['down','KeyR']]);
  tick(6);
  send(1,[],{dx:-.3,dy:.16});
  tick(40);
  assert.equal(ship.channel,4);
  assert.ok(ship.radio&&ship.engine&&ship.speed>0&&ship.z<0);
  assert.ok(ship.bowYaw<-.2&&ship.bowPitch>.1&&ship.turret>.3);
  assert.ok(ship.belt<99&&ship.belt>=90&&!ship.loaded);
  assert.equal(ship.kick.main.count,1);
  assert.ok(Math.abs(ship.time-46/60)<1e-9);
  const packet=host.snapshot();
  const data=actors.map(p=>json(packet(p.id)));
  for(const [i,p] of data.entries()){
    assert.equal(p.kind,'state');
    assert.equal(p.version,protocol);
    assert.deepEqual(p.world,data[0].world);
    assert.deepEqual(p.range,data[0].range);
    assert.equal(p.me.seat,i+1);
    assert.equal(p.ack,actors[i].seq);
    assert.deepEqual(p.roster.map(a=>a.seat),[1,2,3,4]);
    assert.equal(p.audio.filter(a=>a==='main').length,1);
    assert.ok(JSON.stringify(p).length<48000);
  }
  assert.equal(host.snapshot()('host').audio.length,0);
  const replica=createSim();
  replica.reset(true);
  assert.ok(applyRange(replica.s,data[1].range));
  assert.equal(replica.s.range.objects[0].hp,ship.range.objects[0].hp);
});
test('seat races and alternate click commands cannot operate someone else’s station',()=>{
  const {send,host,ship,actors,tick}=crew();
  send(0,[['seat',1]]);
  send(1,[['seat',1],['down','KeyW'],['use','ignition']]);
  send(2,[['seat',3]]);
  send(3,[['seat',3],['down','Space'],['use','fire'],['use','traverse']]);
  tick(4);
  assert.deepEqual(actors.map(p=>p.s.seat),[1,0,3,0]);
  assert.ok(ship.loaded&&!ship.engine&&ship.turret===0);
  assert.ok(host.snapshot()('radio').notice);
  send(0,[['seat',0]]);
  send(1,[['seat',1],['down','KeyW']]);tick(15);
  assert.ok(ship.speed>0);
  host.disconnect('bow');
  assert.equal(ship.speed,0);
  send(3,[['seat',1]]);
  assert.equal(actors[3].s.seat,1);
  assert.equal(host.join('bow','bow').s.seat,0);
  send(3,[['down','KeyW']]);tick(80);
  assert.equal(ship.speed,0);
  assert.equal(actors[3].sim.keys.size,0);
});
test('late or repeated input packets do not replay shots, aiming or inventory use',()=>{
  const {host,actors,send,ship,tick}=crew();
  send(2,[['seat',3],['down','Space'],['up','Space']]);
  send(2,[['down','KeyR']]);tick(40);
  assert.ok(ship.loaded);
  for(const seq of [0,1,2,-1,NaN,2.5]){
    host.input('turret',{seq,dx:.3,ops:[['down','Space']]});
  }
  host.input('nobody',{seq:2,ops:[['use','wrench']]});
  host.input('turret',{seq:8,ops:Array(33).fill(['down','Space'])});
  tick(4);
  assert.equal(actors[2].seq,2);assert.equal(ship.kick.main.count,1);
  assert.ok(ship.loaded&&ship.turret===0);
  send(2,[['down','Space']]);
  assert.equal(ship.kick.main.count,2);
  assert.equal(ship.loaded,false);
});
test('a shell is transferred once, manual loading locks the breech and a gunner cannot duplicate it',()=>{
  const {send,actors,ship,tick}=crew();
  send(2,[['seat',3],['down','Space'],['up','Space']]);
  send(0,[['use','slot1']]);
  send(1,[['use','slot1']]);tick(25);
  assert.equal(actors[0].s.holding,'HE');
  assert.equal(actors[1].s.holding,null);
  send(0,[['use','breech']]);tick(20);
  assert.equal(actors[0].s.work,'load');
  send(2,[['down','KeyR'],['down','Space']]);
  send(1,[['use','breech']]);
  assert.equal(ship.loaded,false);
  assert.deepEqual(ship.slots,[null,null,'AP','HE']);
  tick(60);
  assert.ok(ship.loaded&&ship.round==='HE'&&!actors[0].s.holding);
  send(2,[['down','Space']]);
  assert.equal(ship.range.bullets.at(-1).type,'HE');
});
test('disconnect and return preserve one owner for every tool, firearm and shell',()=>{
  const {host,send,actors,tick,ship}=crew();
  send(1,[['use','r99'],['use','wrench'],['select',1],['use','slot2'],['select',2]]);
  assert.deepEqual(actors[1].s.kit.slots,['r99','wrench','AP',null]);
  send(0,[['use','wrench'],['use','r99']]);
  assert.ok(!actors[0].s.holding&&actors[0].s.kit.slots.every(x=>!x));
  host.disconnect('bow');tick(45);
  send(3,[['use','wrench']]);assert.equal(actors[3].s.holding,null);
  host.join('bow','bow');
  send(1,[['return',0]]);
  send(0,[['use','r99']]);
  assert.equal(actors[0].s.kit.slots[0],'r99');
  host.disconnect('bow',true);tick(1);
  assert.equal(ship.slots.filter(x=>x==='AP').length,1);
  send(3,[['use','wrench']]);assert.equal(actors[3].s.holding,'wrench');
});
test('the hatch gates exits, and someone on foot stays in world space while the driver moves',()=>{
  const {send,actors,ship,tick,host}=crew('empty');
  const o={x:4,y:1.59,z:1,pitch:-.2,yaw:.67};
  const foot=actors[1];
  send(1,[],{o,e:true,c:true});
  assert.equal(foot.s.external,false);
  send(0,[['use','hatch']]);assert.equal(ship.hatch,true);
  send(1,[],{o,e:true,c:true});
  send(2,[['seat',1]]);
  assert.equal(actors[2].s.seat,0);
  send(1,[],{o,e:true,c:false});
  assert.equal(foot.s.external,true);
  send(0,[['use','hatch']]);assert.equal(ship.hatch,true);
  const point=footPosition(foot.s);
  send(2,[['seat',1],['down','KeyW'],['down','KeyD']]);
  tick(40);
  const current=footPosition(foot.s);
  assert.ok(Math.abs(ship.yaw)>.1&&ship.z<0);
  assert.ok(Math.hypot(current.x-point.x,current.z-point.z)<1e-6);
  assert.ok(Math.abs(ship.yaw+foot.s.outdoor.yaw-o.yaw)<1e-6);
  send(1,[],{o,h:[0,0,0],e:true});
  const stale=footPosition(foot.s);
  assert.ok(Math.hypot(stale.x-point.x,stale.z-point.z)<1e-6);
  assert.ok(!host.snapshot()('bow').me.seat);
});
test('only the host changes the battlefield, armour hurts the crew but numerical health stays personal',()=>{
  const {host,send,actors,ship,tick}=crew('battle');
  send(1,[['cease'],['practiceHit','armor',120]]);
  assert.equal(ship.range.ceasefire,true);
  assert.ok(!ship.damage.armor);
  send(0,[['cease'],['practiceHit','armor',120]]);tick(1);
  assert.equal(ship.range.ceasefire,false);
  assert.ok(ship.damage.armor);
  for(const p of actors)assert.ok(p.s.hp>0&&p.s.hp<100);
  actors[1].sim.health.hurt(7);
  const packet=host.snapshot();
  assert.notEqual(packet('bow').me.hp,packet('host').me.hp);
  assert.ok(packet('host').roster.every(o=>o.hp===1));
  send(0,[['cease']]);tick();
  assert.equal(ship.range.ceasefire,true);
});
test('once the crew goes live enemy tanks can detect and evade the actual gunner',()=>{
  const {send,ship,tick}=crew('battle');
  send(2,[['seat',3]]);send(0,[['cease']]);
  const target=ship.range.objects[0];
  const start={x:target.x,z:target.z};
  let aimed=false;
  for(let i=0;i<330;i++){
    tick();
    if(target.ai.evasion?.plan?.reason==='aim')aimed=true;
  }
  assert.ok(aimed);
  assert.ok(Math.hypot(target.x-start.x,target.z-start.z)>.5);
});
test('resupply locks the rack against manual and shortcut grabs until the refill ends',()=>{
  const {send,actors,ship,tick}=crew();
  send(2,[['seat',3],['down','Space'],['up','Space']]);
  send(0,[['use','rack']]);
  send(1,[['use','slot1']]);
  send(2,[['down','KeyR']]);
  tick(90);
  assert.equal(actors[1].s.holding,null);
  assert.equal(ship.loaded,false);
  assert.deepEqual(ship.slots,['AP','HE','AP','HE']);
  send(1,[['use','slot1']]);
  assert.equal(actors[1].s.holding,'HE');
});

test('gestures keep their remaining time on the wire and clear on the next input',()=>{
  const {host,send,tick}=crew('empty');
  const read=()=>host.snapshot()('bow').roster.find(a=>a.id==='host');
  send(0,[],{face:'salute',faceLeft:8});
  assert.equal(read().emoteTime,3);
  send(0,[],{face:'salute',faceLeft:2});tick(6);
  assert.equal(read().emote,'salute');
  assert.ok(Math.abs(read().emoteTime-1.9)<.001);
  send(0,[],{face:'idle',faceLeft:1});
  assert.equal(read().emoteTime,0);
  send(0,[],{face:'unknown',faceLeft:2});
  assert.equal(read().emote,'idle');
});

test('character selection is per member, validated on join and preserved on reconnect',()=>{
  const room=createCrewHost('empty');
  room.join('host','车长','ceobe');
  room.join('gunner','炮手','player');
  room.join('legacy','老版'); // No appearance in a v0.17 greeting.
  room.join('guest','驾驶员',{character:'ceobe'});
  const roster=()=>json(room.snapshot()('host')).roster;
  assert.deepEqual(roster().map(m=>m.character),['ceobe','player','player','crew']);
  room.input('gunner',{seq:1,character:'ceobe',ops:[['seat',3],['character','ceobe']]});
  const guest=json(room.snapshot()('gunner'));
  assert.equal(guest.me.seat,3);
  assert.equal(guest.roster[1].character,'player');
  room.disconnect('gunner');
  room.join('gunner','炮手','ceobe');
  assert.equal(roster()[1].character,'player');
  room.disconnect('gunner',true);
  room.join('new','新炮手','ceobe');
  assert.equal(roster().at(-1).character,'ceobe');
  room.disconnect('new',true);
  for(const value of ['bad-id','__proto__',null,123,['player'],'crew']){
    room.join('new','新炮手',value);
    assert.equal(roster().at(-1).character,'crew');
    room.disconnect('new',true);
  }
});

test('four rack weapons have one owner each and no reserve slot or range-only command',()=>{
  const {host,actors,send}=crew('escape'),ids=['pistol','r99','ak47','rifle'];
  send(0,['pistol2','smg','pulse','forge','halo'].map(id=>['use',id]));
  assert.deepEqual(actors[0].s.kit.slots,[null,null,null,null]);
  ids.forEach((id,i)=>{
    send(i,[['use',id],['select',4],['return',5]]);
    send((i+1)%4,[['use',id]]);
    assert.equal(actors[i].s.kit.active,0);
  });
  const snapshot=host.snapshot();
  for(const [i,{id}] of actors.entries()){
    const packet=json(snapshot(id));
    assert.deepEqual(packet.me.kit.slots,[ids[i],null,null,null]);
    assert.equal(packet.me.kit.rounds.length,4);
    assert.deepEqual(packet.claimed,ids.filter((_,j)=>i!==j));
  }
  host.disconnect('bow');
  send(0,[['use','r99']]);assert.equal(actors[0].s.kit.slots[1],null);
  host.disconnect('bow',true);
  send(0,[['use','r99']]);assert.equal(actors[0].s.kit.slots[1],'r99');
  send(0,[['return',4],['return',5],['select',-1],['select','2'],['return',1.1]]);
  assert.equal(actors[0].s.kit.active,1);
  assert.deepEqual(actors[0].s.kit.slots,['pistol','r99',null,null]);
});
