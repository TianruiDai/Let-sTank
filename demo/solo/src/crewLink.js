// Host-star transport. Public PeerServer only sees the SDP/ICE handshake.
// The ordered RTC channel carries game packets. Local tabs may use the same
// protocol directly via BroadcastChannel even when the network is unavailable.
// The optional LAN helper can also relay frames over the local network when
// both players deliberately open its own HTTP page (not GitHub Pages).
const cloud='wss://0.peerjs.com/peerjs';
const discovery=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}];
const validPeer=id=>typeof id==='string'&&/^[a-zA-Z0-9]{12,24}$/.test(id);
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
const limit=65536,chunk=4000;
const noop=()=>{};

export function createCrewLink({host,code,id,onOpen=noop,onClose=noop,onData=noop,onStatus=noop,
  signaling=cloud,iceServers=signaling===cloud?discovery:[]}){
  if(!/^[a-z0-9]{8,12}$/.test(code)||!host&&!validPeer(id))throw new Error('房间码或成员编号有误');
  const me=host?'host':id,prefix='lt13-'+code+'-',token=random();
  const valid=p=>host?validPeer(p):p==='host';
  const peers=new Map();
  const canRelay=typeof location!=='undefined'&&location.protocol==='http:'&&
    signaling==='ws://'+location.host+'/peerjs';
  const sameOnly=!signaling||!canRelay&&typeof RTCPeerConnection!=='function';
  const mode=sameOnly?'同机':canRelay?'局域网':'公网直连';
  let relay=false,done=false,local,ws,online=false,started=0,retry=0,dial=0,ping=0,lastStatus='';
  function status(msg,via=mode){
    if(done||via+msg===lastStatus)return;
    lastStatus=via+msg;onStatus(msg,via);
  }
  function unavailable(){
    status(canRelay?'连接中断 · 请确认房主的局域网服务仍在运行，正在重试':
      '信令暂不可用 · 正在重试'+(local?'，仍可同机开多页':''));
  }
  function same(p){return !done&&peers.get(p.key)===p;}
  function broadcast(dst,nonce,body){
    local?.postMessage({src:me,dst,nonce,body});
  }
  function forward(dst,nonce,body){
    if(!relay||!online||ws?.readyState!==1)return false;
    ws.send(JSON.stringify({type:'LAN',dst:prefix+dst,payload:{nonce,body}}));
    return true;
  }
  function output(p,body){
    if(p.relay){
      if(!forward(p.key,p.nonce,body))return false;
    }else if(p.channel){
      if(p.channel.readyState!=='open')return false;
      p.channel.send(body);
    }else broadcast(p.key,p.nonce,body);
    p.sent=Date.now();
    return true;
  }
  function end(p,tell=false){
    if(!p||peers.get(p.key)!==p)return;
    peers.delete(p.key);
    if(tell&&p.open){
      // Queue the departure after any final game message (e.g. room full).
      try{output(p,'!');}catch{}
    }
    if(p.pc){
      if(tell&&p.open)setTimeout(()=>p.pc.close(),350);
      else p.pc.close();
    }
    if(!host&&!done){
      dial=Date.now()+900;
      if(!sameOnly&&!online)unavailable();
      else if(p.open)status('连接中断 · 正在重连');
      else if(p.answered)status('房主已回应，直连失败 · 正在重试，可尝试切换网络');
      else if(!p.expired)status('暂未连上房主 · 正在重试');
    }
    if(p.open)onClose(p.key);
  }
  function record(key,nonce,viaLAN=false){
    const now=Date.now();
    const p={key,nonce,relay:viaLAN,received:now,sent:now,rateAt:now,frames:0,bytes:0,partial:''};
    peers.set(key,p);
    return p;
  }
  function ready(p){
    if(!same(p)||p.open)return;
    p.open=true;p.received=Date.now();
    if(!host)status('已连接房主',p.relay||p.pc?mode:'同机');
    onOpen(p.key);
  }
  function receive(p,s){
    if(!same(p)||!p.open)return;
    const now=Date.now();
    if(now-p.rateAt>=1000){p.rateAt=now;p.frames=p.bytes=0;}
    if(typeof s!=='string'||s.length>chunk+1||++p.frames>1200||
       (p.bytes+=s.length)>4*limit*16||!s||s==='!')return end(p);
    p.received=now;
    if(s==='.')return;
    if(s[0]!=='+'&&s[0]!=='=')return end(p);
    p.partial+=s.slice(1);
    if(p.partial.length>limit)return end(p);
    if(s[0]==='+')return;
    let data;
    try{data=JSON.parse(p.partial);}catch{return end(p);}
    p.partial='';
    if(data&&typeof data==='object')onData(p.key,data);
  }
  // Check before building a periodic snapshot. An ordered RTC queue full of
  // stale poses delays fresh state. The LAN socket is shared by all guests,
  // so a per-peer cutoff there would starve whoever is last in the loop.
  function canSnapshot(key){
    const p=peers.get(key);
    if(!p?.open)return false;
    return !p.channel||p.channel.readyState==='open'&&p.channel.bufferedAmount<12*1024;
  }
  function send(key,data){
    const p=peers.get(key);
    if(!p?.open||(p.relay?ws:p.channel)?.bufferedAmount>524288)return false;
    const s=JSON.stringify(data);
    if(!s||s.length>limit)return false;
    // Keep every SCTP message below 16 KiB, even for UTF-8 names. Never
    // split a surrogate pair as individual frames are encoded separately.
    for(let i=0;i<s.length;){
      let next=Math.min(i+chunk,s.length);
      if(/[\uD800-\uDBFF]/.test(s[next-1]))next--;
      try{
        if(!output(p,(next<s.length?'+':'=')+s.slice(i,next)))return false;
      }catch{end(p);return false;}
      i=next;
    }
    return true;
  }

  // The hello/ack runs before the first guest WebRTC offer. A per-session
  // nonce prevents an old channel's queued messages contaminating a rejoin.
  function nearby({data},viaLAN=false){
    if(done||!data||data.dst!==me||!valid(data.src))return;
    const {src,nonce,body}=data;
    if(!validPeer(nonce))return;
    let p=peers.get(src);
    if(host&&body==='hello'){
      if(p?.open&&(p.nonce!==nonce||p.relay!==viaLAN)||!p&&peers.size>=12)return;
      if(p&&!p.open)end(p);
      p=peers.get(src)||record(src,nonce,viaLAN);
      if(viaLAN)forward(src,nonce,'ack');else broadcast(src,nonce,'ack');
      ready(p);
    }else if(!host&&body==='ack'&&nonce===token){
      if(p?.open)return;
      if(p)end(p);
      ready(record(src,nonce,viaLAN));
    }else if(p&&!p.pc&&p.relay===viaLAN&&p.nonce===nonce)receive(p,body);
  }
  try{
    local=new BroadcastChannel(prefix+'room');
    local.onmessage=nearby;
  }catch{} // Unsupported or disabled by the browser's storage policy.

  function signal(p,type,details){
    if(!same(p)||!online||ws?.readyState!==1)return;
    ws.send(JSON.stringify({type,dst:prefix+p.key,payload:{
      type:'data',connectionId:p.nonce,...details
    }}));
  }
  function channel(p,c){
    if(!same(p)||p.channel||c.label!=='tank'){c.close();return;}
    p.channel=c;
    c.onopen=()=>ready(p);
    c.onmessage=e=>receive(p,e.data);
    c.onerror=c.onclose=()=>end(p);
  }
  async function remote(p,sdp){
    await p.pc.setRemoteDescription(sdp);
    for(const candidate of p.pending)await p.pc.addIceCandidate(candidate);
    p.pending=null;
  }
  async function connect(key,nonce,sdp){
    const p=record(key,nonce);
    p.pending=[];
    try{
      const pc=p.pc=new RTCPeerConnection({iceServers});
      pc.onconnectionstatechange=()=>{
        if(pc.connectionState==='failed'||pc.connectionState==='closed')end(p);
      };
      let announced=false;
      const outgoing=[];
      pc.onicecandidate=({candidate})=>{
        if(!candidate?.candidate)return;
        if(!announced)outgoing.push(candidate);
        else signal(p,'CANDIDATE',{candidate});
      };
      if(host){
        pc.ondatachannel=({channel:c})=>channel(p,c);
        await remote(p,sdp);
      }else channel(p,pc.createDataChannel('tank',{ordered:true}));
      if(!same(p))return;
      await pc.setLocalDescription(host?await pc.createAnswer():await pc.createOffer());
      signal(p,host?'ANSWER':'OFFER',{sdp:pc.localDescription,label:'tank',serialization:'raw',reliable:true});
      announced=true;
      for(const candidate of outgoing)signal(p,'CANDIDATE',{candidate});
    }catch{end(p);}
  }
  function negotiate({type,payload,src}){
    if(typeof src!=='string'||!src.startsWith(prefix))return;
    const key=src.slice(prefix.length),nonce=payload?.connectionId;
    if(!valid(key))return;
    const p=peers.get(key);
    // PeerServer may report an expired offer without a connectionId. Never
    // tear down a live channel or cancel a newer offer on a late notification.
    if(!host&&type==='EXPIRE'&&p?.pc&&!p.open&&!p.answered&&(!nonce||nonce===p.nonce)){
      p.expired=true;
      status('房主未回应 · 请核对房间码和联机模式，正在重试');
      return;
    }
    if(!validPeer(nonce)||payload.type!=='data')return;
    const sdp=payload.sdp;
    if(type==='OFFER'&&host&&sdp?.type==='offer'&&payload.label==='tank'){
      if(p?.open||p?.nonce===nonce||!p&&peers.size>=12)return;
      if(p)end(p);
      connect(key,nonce,sdp);
    }else if(p?.pc&&p.nonce===nonce){
      if(type==='ANSWER'&&!host&&sdp?.type==='answer'&&!p.answered){
        p.answered=true;
        status('房主已回应 · 正在建立直连…');
        remote(p,sdp).catch(()=>end(p));
      }else if(type==='CANDIDATE'&&payload.candidate){
        if(p.pending){
          if(p.pending.length<64)p.pending.push(payload.candidate);
        }else p.pc.addIceCandidate(payload.candidate).catch(noop);
      }
    }
  }
  function lost(socket){
    if(done||socket!==ws)return;
    ws=null;online=relay=false;retry=Date.now()+3500;
    // Restart unanswered offers on the next socket. Established RTC channels
    // no longer depend on signaling and must survive a signaling outage.
    for(const p of peers.values())if(p.relay||!host&&p.pc&&!p.answered&&!p.open)end(p);
    socket?.close();
    if(host||!peers.get('host')?.open)unavailable();
  }
  function discover(){
    started=Date.now();
    try{
      const url=new URL(signaling);
      url.search=new URLSearchParams({key:'peerjs',id:prefix+me,token,version:'1.5.5'});
      const socket=ws=new WebSocket(url.href);
      socket.onerror=socket.onclose=()=>lost(socket);
      socket.onmessage=({data})=>{
        if(done||ws!==socket||typeof data!=='string'||data.length>32000)return;
        let msg;
        try{msg=JSON.parse(data);}catch{return;}
        if(msg?.type==='OPEN'){
          online=true;started=ping=Date.now();
          relay=canRelay&&msg.lan===true;
          if(host)status('房间已就绪');
          else if(!peers.get('host')?.open)status('正在连接房主…');
        }else if(msg?.type==='ID-TAKEN'||msg?.type==='ERROR'){
          lost(socket);
          if(msg.type==='ID-TAKEN')status(host?'房间码被占用 · 请重新建房':'正在等待旧连接释放');
        }else if(online&&relay){
          if(msg?.type==='LAN'&&typeof msg.src==='string'&&msg.src.startsWith(prefix))
            nearby({data:{src:msg.src.slice(prefix.length),dst:me,nonce:msg.payload?.nonce,body:msg.payload?.body}},true);
        }else if(online&&msg)negotiate(msg);
      };
    }catch{lost(ws);}
  }
  function update(){
    if(done)return;
    const now=Date.now();
    for(const p of peers.values()){
      if(now-p.received>(p.open?12000:16000)){end(p);continue;}
      if(p.open&&now-p.sent>2200){
        try{output(p,'.');}catch{end(p);}
      }
    }
    const server=peers.get('host');
    if(!host&&!server?.open&&now>=dial)broadcast('host',token,'hello');
    if(sameOnly)return;
    if(ws&&!online&&now-started>12000)lost(ws);
    if(online&&ws.readyState===1){
      if(now-ping>=4800){ping=now;ws.send('{"type":"HEARTBEAT"}');}
      if(!host&&!server&&now>=dial){
        if(relay){
          forward('host',token,'hello');
          if(now-started>6000)status('房主未回应 · 请核对房间码和局域网地址，正在重试');
        }
        else connect('host',random());
      }
    }else if(!ws&&now>=retry&&(host||!server?.open))discover();
  }
  if(!host)broadcast('host',token,'hello');
  const timer=setInterval(update,500);
  queueMicrotask(()=>{
    if(done)return;
    if(sameOnly)
      status(local?'请用同一浏览器打开另一个标签页':'当前环境不支持联机');
    else if(host)update();
  });
  return {send,canSnapshot,drop:key=>end(peers.get(key),true),close(){
    if(done)return;
    done=true;clearInterval(timer);
    for(const p of peers.values())end(p,true);
    ws?.close();local?.close();
  }};
}
