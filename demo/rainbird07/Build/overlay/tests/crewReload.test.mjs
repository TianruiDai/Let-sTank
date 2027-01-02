import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrewHost} from '../src/crewHost.js';
import {magSize,reserve,reloadPeriod} from '../src/kit.js';

function outside(gun,id='guest'){
  const host=createCrewHost('empty');
  host.join('host','Driver');
  const member=host.join(id,'Gunner'),s=member.s;
  const send=(ops=[],extra={})=>host.input(id,{seq:member.seq+1,ops,...extra});
  const tick=n=>{for(let i=0;i<n;i++)host.tick(1/60);};
  send([['use',gun],['use','mag'],['use','hatch']]);
  const o={x:4,y:1.59,z:1,pitch:0,yaw:.25};
  send([],{o,e:true,c:true});
  send([],{o,e:true,c:false});
  assert.equal(s.external,true);
  return {host,member,s,k:s.kit,send,tick};
}

test('the last shot starts a private transfer and broadcasts only the reload pose',()=>{
  for(const gun of ['pistol','r99','ak47','rifle']){
    const {host,s,k,send,tick}=outside(gun);
    k.loaded[gun]=1;
    const before=reserve(k),size=magSize(gun);
    send([['trigger']],{scope:true});
    assert.equal(k.ammo,0);assert.equal(k.reload,reloadPeriod(k));
    tick(20);
    const packet=host.snapshot();
    const remote=packet('host').roster.find(p=>p.id==='guest');
    assert.ok(remote.reload>0&&remote.reload<1);
    assert.equal(remote.kit,undefined);
    assert.equal(packet('guest').me.kit.reload,k.reload);
    assert.equal(reserve(k),before);
    tick(145);
    assert.equal(k.ammo,size);assert.equal(reserve(k),before-size);
    assert.equal(s.kit.reload,0);assert.ok(k.aim>.95);
    assert.equal(host.snapshot()('host').roster.find(p=>p.id==='guest').reload,undefined);
  }
});

test('cancel survives old inputs, then an empty click restarts before bolt cooldown',()=>{
  const {host,k,member,send,tick}=outside('rifle');
  k.loaded.rifle=1;
  send([['trigger']]);
  const last=member.seq;
  tick(5);send([['interrupt']]);
  assert.equal(k.reload,0);assert.ok(k.delay>0);
  host.input('guest',{seq:last,ops:[['reload'],['trigger']]});
  assert.equal(k.reload,0);
  send([['trigger']]);assert.equal(k.reload,reloadPeriod(k));
  tick(80);send([['interrupt']]);tick(140);
  assert.equal(k.reload,0);assert.equal(k.ammo,0);assert.equal(reserve(k),20);
});

test('holding a guest R-99 resumes fire after the exchange and can break a partial reload',()=>{
  const {k,s,send,tick}=outside('r99');
  k.loaded.r99=1;
  send([['trigger']],{auto:true});
  for(let i=0;i<6;i++){tick(15);send([],{auto:true});}
  assert.ok(k.reload>0);assert.equal(reserve(k),90);
  tick(8);
  assert.equal(k.ammo,29);assert.equal(reserve(k),60);
  send([['reload']]);tick(20);
  assert.ok(k.reload>0);
  send([['trigger']],{auto:true});tick(5);
  assert.equal(k.ammo,27);assert.equal(reserve(k),60);
  assert.equal(k.reload,0);assert.equal(s.automatic,true);
  send([['reload']]);tick(4);send([['interrupt']],{auto:true});tick(50);
  assert.equal(k.ammo,27);assert.equal(s.automatic,false);
});

test('melee, aid, the hatch and disconnect interrupt an empty magazine without consuming a spare',()=>{
  for(const action of ['knife','aid','hatch','disconnect']){
    const {host,k,s,send,tick}=outside('pistol');
    k.loaded.pistol=1;s.hp=80;
    send([['trigger']]);tick(43);
    assert.ok(k.reload>0);
    if(action==='knife'){send([['down','KeyF']]);assert.ok(s.melee);}
    if(action==='aid'){send([['bandage',true]]);assert.ok(s.bandage);}
    if(action==='hatch'){send([],{c:true});assert.ok(s.climb);}
    if(action==='disconnect')host.disconnect('guest');
    assert.equal(k.reload,0);tick(90);
    assert.equal(k.loaded.pistol,0);assert.equal(reserve(k,'pistol'),7);
  }
});

test('guest input preserves held aim and ignores stale reload progress until host acknowledgement',async t=>{
  // Use the actual session dispatch, with a deterministic same-tab wire so
  // an earlier host frame can be delivered between a click and its ACK.
  const played=[],posted=[],nodes={};
  const element=()=>({style:{setProperty(){}},classList:{toggle(){}},replaceChildren(){},
    append(){},querySelectorAll(){return [];},value:''});
  let wire,flush;
  function install(name,value){
    const original=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
    t.after(()=>original?Object.defineProperty(globalThis,name,original):delete globalThis[name]);
  }
  install('location',new URL('file:///game.html#crew=cooptest'));
  install('document',{getElementById:id=>nodes[id]??=element(),createElement:element});
  install('addEventListener',()=>{});
  install('RTCPeerConnection',undefined);
  install('BroadcastChannel',class{constructor(){wire=this;}postMessage(m){posted.push(m);}close(){}});
  t.mock.method(globalThis,'setInterval',(fn,ms)=>{if(ms===16)flush=fn;});
  const {crewSession}=await import('../src/crewSession.js');
  const {createSim}=await import('../src/sim.js');
  const sim=createSim(),s=sim.s;
  const client=crewSession({sim,walk:{p:{},view:{}},ui:{format:a=>a,toast(){}},
    audio:{play(type){played.push(type);}},look:{exit(){}},begin(){s.external=true;}});
  nodes.joinCrew.onclick();
  const {src:id,nonce}=posted.shift();
  function receive(body){wire.onmessage({data:{src:'host',dst:id,nonce,body}});}
  receive('ack');
  const {host,k,member}=outside('r99',id);
  member.seq=0;
  const deliver=mutate=>{
    const packet=structuredClone(host.snapshot()(id));
    mutate?.(packet.me.kit);
    let text=JSON.stringify(packet);
    while(text.length>3900){receive('+'+text.slice(0,3900));text=text.slice(3900);}
    receive('='+text);
  };
  const transmit=()=>{
    flush();
    const packet=JSON.parse(posted.at(-1).body.slice(1));
    host.input(id,packet);
    return packet;
  };
  k.loaded.r99=1;
  deliver(k=>{k.slots.push(null,null);k.rounds.push(0,0);});
  assert.ok(!client.ready);
  deliver(k=>{k.slots[0]='smg';});assert.ok(!client.ready);
  deliver(k=>{k.active=4;});assert.ok(!client.ready);
  deliver();assert.ok(client.ready);
  s.kit.aiming=true;client.advance(.08);
  assert.ok(s.kit.aim>0&&s.kit.aim<1);
  sim.kit.trigger();assert.equal(s.kit.ammo,1);assert.equal(s.kick.hand.count,1);
  assert.equal(played.filter(x=>x==='r99').length,1);
  client.advance(.02);const lift=s.kick.hand.pitch;assert.ok(lift>0);
  deliver();assert.equal(s.kick.hand.pitch,lift);assert.equal(s.kit.ammo,1);
  transmit();deliver();
  assert.equal(played.filter(x=>x==='r99').length,1);
  assert.equal(s.kick.hand.count,1);assert.equal(s.kit.ammo,0);
  assert.ok(s.kit.aiming&&s.kit.reload>0&&s.kit.delay>0);
  sim.kit.interrupt();deliver();
  assert.equal(s.kit.reload,0);
  assert.equal(transmit().ops[0][0],'interrupt');deliver();
  assert.equal(k.ammo,0);assert.equal(k.reload,0);
  // Empty click during cooldown predicts only the animation. Holding the
  // trigger must not be dropped while this fresh exchange awaits its ACK.
  sim.kit.trigger();s.automatic=true;deliver();
  assert.ok(s.kit.reload>0);assert.equal(reserve(s.kit),90);
  assert.equal(transmit().ops[0][0],'trigger');deliver();
  assert.ok(s.kit.aiming&&k.reload>0&&member.s.automatic);
  k.loaded.r99=10;k.cooldown.r99=0;deliver();
  sim.kit.trigger();deliver();
  assert.equal(s.kit.reload,0);assert.equal(s.kit.ammo,10);
  transmit();deliver();
  assert.equal(k.ammo,9);assert.equal(s.kit.ammo,9);assert.equal(k.reload,0);
  assert.ok(member.s.automatic);assert.equal(reserve(s.kit),90);
});
