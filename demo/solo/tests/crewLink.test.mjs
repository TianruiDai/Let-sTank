import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {createCrewLink} from '../src/crewLink.js';

async function until(condition){
  const deadline=Date.now()+5000;
  while(!condition()){
    if(Date.now()>deadline)assert.fail('crew transport timed out');
    await sleep(10);
  }
}

function member(t,n,code){
  const id='guest0000000'+n,opened=[],closed=[],data=[];
  const link=createCrewLink({id,host:n===0,code,signaling:null,
    onOpen:key=>opened.push(key),onClose:key=>closed.push(key),
    onData:(key,body)=>data.push([key,body])});
  t.after(()=>link.close());
  return {...link,id,opened,closed,data};
}

test('same-browser fallback routes packets between the host and only the addressed crew member',async t=>{
  const [host,a,b,c]=[0,1,2,3].map(n=>member(t,n,'crewtest1'));
  const other=member(t,4,'crewtest2');
  await until(()=>host.opened.length===3&&[a,b,c].every(p=>p.opened.length));
  assert.deepEqual(host.opened.sort(),[a.id,b.id,c.id]);
  assert.deepEqual(a.opened,['host']);
  assert.equal(a.send(b.id,{chat:1}),false);
  assert.equal(host.send(other.id,{hello:true}),false);
  host.send(a.id,{seat:2});
  b.send('host',['seat',3]);
  await until(()=>a.data.length&&host.data.length);
  assert.deepEqual(a.data,[['host',{seat:2}]]);
  assert.deepEqual(host.data,[[b.id,['seat',3]]]);
  assert.deepEqual([...b.data,...c.data,...other.opened],[]);
});

test('ordered packets reassemble Unicode across the chunk boundary and reject excessive lengths',async t=>{
  const host=member(t,0,'crewtest3'),guest=member(t,1,'crewtest3');
  await until(()=>guest.opened.length);
  const snapshot={m:'A'.repeat(3993)+'😄'+'雨'.repeat(1024)+'B'.repeat(40000)};
  assert.equal(host.send(guest.id,{m:'x'.repeat(70000)}),false);
  assert.equal(host.send(guest.id,snapshot),true);
  assert.equal(host.send(guest.id,['next']),true);
  await until(()=>guest.data.length===2);
  assert.deepEqual(guest.data,[['host',snapshot],['host',['next']]]);
});

test('final reply arrives before disconnect, guest retries automatically, close is idempotent',async t=>{
  const host=member(t,0,'crewtest4'),guest=member(t,1,'crewtest4');
  await until(()=>guest.opened.length);
  host.send(guest.id,{bye:'full'});
  host.drop(guest.id);host.drop(guest.id);
  await until(()=>guest.closed.length);
  assert.deepEqual(guest.data,[['host',{bye:'full'}]]);
  assert.deepEqual(guest.closed,['host']);
  assert.deepEqual(host.closed,[guest.id]);
  await until(()=>guest.opened.length===2);
  guest.send('host',{ready:true});
  guest.close();guest.close();
  await until(()=>host.closed.length===2);
  assert.deepEqual(host.data,[[guest.id,{ready:true}]]);
  assert.equal(guest.send('host',{}),false);
});

test('transport rejects unsafe room names and reserved or malformed client IDs',()=>{
  for(const input of [
    {host:true,code:'?hello#x'},
    {host:false,code:'crewtest5',id:'host'},
    {host:false,code:'crewtest5',id:'<bad-name-123>'}
  ])assert.throws(()=>createCrewLink(input),/房间码/);
});
