import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrewLink} from '../src/crewLink.js';

// Exercise real handshake handlers without opening a public room or allowing
// the same-browser transport to make a failed WebRTC connection look healthy.
async function fixture(t,{lan=false,host=false}={}){
  let now=10000,update;
  const f={status:[],opened:[],closed:[]};
  function install(name,value){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
    t.after(()=>previous?Object.defineProperty(globalThis,name,previous):delete globalThis[name]);
  }
  install('BroadcastChannel',undefined);
  install('location',new URL(lan?'http://test.invalid:8765/':'https://test.invalid/'));
  install('WebSocket',class {
    constructor(){f.socket=this;this.readyState=1;this.sent=[];}
    send(data){this.sent.push(JSON.parse(data));}
    emit(msg){this.onmessage({data:JSON.stringify(msg)});}
    close(){this.readyState=3;}
  });
  install('RTCPeerConnection',class {
    constructor(){f.pc=this;}
    createDataChannel(label){return this.channel={label,readyState:'open',bufferedAmount:0,send(){}};}
    async createOffer(){return {type:'offer'};}
    async createAnswer(){return {type:'answer'};}
    async setLocalDescription(sdp){this.localDescription=sdp;}
    async setRemoteDescription(sdp){this.remoteDescription=sdp;}
    close(){this.closed=true;}
  });
  t.mock.method(Date,'now',()=>now);
  t.mock.method(globalThis,'setInterval',fn=>{update=fn;});
  f.tick=async ms=>{now+=ms;update();await new Promise(setImmediate);};
  f.link=createCrewLink({host,id:'guest00000001',code:'crewtest',
    signaling:lan?'ws://test.invalid:8765/peerjs':undefined,
    onStatus:(text,mode)=>f.status.push(mode+' '+text),
    onOpen:id=>f.opened.push(id),onClose:id=>f.closed.push(id)});
  t.after(()=>f.link.close());
  await f.tick(500);
  f.socket.emit({type:'OPEN',lan});
  await f.tick(500);
  return f;
}

function answer(f){
  const {dst,payload}=f.socket.sent.find(m=>m.type==='OFFER');
  f.socket.emit({type:'ANSWER',src:dst,payload:{...payload,sdp:{type:'answer'}}});
}

test('PeerServer EXPIRE identifies unanswered offers without disrupting late answers or a live channel',async t=>{
  const f=await fixture(t);
  const src=f.socket.sent[0].dst;
  f.socket.emit({type:'EXPIRE',src:'another-room-host'});
  f.socket.emit({type:'EXPIRE',src,payload:{connectionId:'oldconnection'}});
  assert.match(f.status.at(-1),/公网直连 正在连接房主/);
  f.socket.emit({type:'EXPIRE',src});
  assert.match(f.status.at(-1),/房主未回应.*房间码/);
  answer(f);
  f.socket.emit({type:'EXPIRE',src});
  assert.match(f.status.at(-1),/房主已回应/);
  f.pc.channel.onopen();
  f.socket.emit({type:'EXPIRE',src});
  f.socket.onerror();
  assert.match(f.status.at(-1),/公网直连 已连接房主/);
  assert.deepEqual(f.opened,['host']);
  assert.deepEqual(f.closed,[]);
  assert.ok(f.link.send('host',{kind:'input'}));
});

test('signal loss retries unanswered offers and distinguishes a failed direct connection',async t=>{
  const f=await fixture(t),first=f.socket,pc=f.pc;
  first.onerror();first.onclose();
  assert.match(f.status.at(-1),/信令暂不可用/);
  assert.equal(pc.closed,true);
  await f.tick(3600);
  assert.notEqual(first,f.socket);
  f.socket.emit({type:'OPEN'});
  await f.tick(500);
  assert.notEqual(pc,f.pc);
  answer(f);
  f.pc.connectionState='failed';
  f.pc.onconnectionstatechange();
  assert.match(f.status.at(-1),/房主已回应，直连失败/);
});

test('missing LAN room and unavailable local server show distinct LAN hints',async t=>{
  const f=await fixture(t,{lan:true});
  await f.tick(6500);
  assert.match(f.status.at(-1),/局域网 房主未回应.*局域网地址/);
  f.socket.onclose();
  assert.match(f.status.at(-1),/局域网 连接中断.*局域网服务/);
});

test('a host reports when the signaling server becomes unavailable and recovers',async t=>{
  const f=await fixture(t,{host:true});
  assert.match(f.status.at(-1),/公网直连 房间已就绪/);
  f.socket.onerror();
  assert.match(f.status.at(-1),/信令暂不可用/);
  await f.tick(3600);
  f.socket.emit({type:'OPEN'});
  assert.match(f.status.at(-1),/公网直连 房间已就绪/);
});

test('snapshot backlog is isolated to the congested RTC peer and recovers when drained',async t=>{
  const f=await fixture(t,{host:true});
  async function join(id){
    const payload={type:'data',label:'tank',connectionId:id,sdp:{type:'offer'}};
    f.socket.emit({type:'OFFER',src:'lt13-crewtest-'+id,payload});
    await f.tick(10);
    const channel=f.pc.createDataChannel('tank');
    f.pc.ondatachannel({channel});
    assert.equal(f.link.canSnapshot(id),false);
    channel.onopen();
    return channel;
  }
  const a='guest00000001',b='guest00000002';
  const slow=await join(a);
  await join(b);
  assert.equal(f.link.canSnapshot(a),true);
  slow.bufferedAmount=12*1024;
  assert.equal(f.link.canSnapshot(a),false);
  assert.equal(f.link.canSnapshot(b),true);
  assert.ok(f.link.send(a,{kind:'state'}),'first sync bypasses the periodic cutoff');
  assert.ok(f.link.send(a,{kind:'end'}));
  slow.bufferedAmount=4096;
  assert.equal(f.link.canSnapshot(a),true);
  slow.onclose();
  assert.equal(f.link.canSnapshot(a),false);
});

test('RTC input and handshake messages bypass the periodic snapshot cutoff',async t=>{
  const f=await fixture(t);
  answer(f);
  f.pc.channel.onopen();
  f.pc.channel.bufferedAmount=24*1024;
  assert.ok(f.link.send('host',{kind:'hello'}));
  assert.ok(f.link.send('host',{kind:'input',ops:[['up','KeyW']]}));
});

test('the shared LAN relay remains eligible when its queue exceeds the per-peer RTC cutoff',async t=>{
  const f=await fixture(t,{host:true,lan:true});
  const id='guest00000001';
  f.socket.emit({type:'LAN',src:'lt13-crewtest-'+id,payload:{nonce:id,body:'hello'}});
  f.socket.bufferedAmount=24*1024;
  assert.equal(f.link.canSnapshot(id),true);
});
