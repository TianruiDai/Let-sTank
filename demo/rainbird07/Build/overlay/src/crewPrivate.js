// A private invitation never visits the public signaling service. All
// sockets belong to the desktop shell, and only while this room is open.
const sid=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('');
const post=m=>window.chrome.webview.postMessage('cabin:crew-'+JSON.stringify(m));
export const nativeAvailable=()=>typeof window!=='undefined'&&!!(window.swiftCrewAvailable&&window.chrome?.webview?.postMessage);
export const isPrivateInvite=s=>/^LT5-[A-Za-z0-9_-]{83}$/.test(s);
export function localInterfaces(){
  return new Promise(resolve=>{
    const id=sid();
    const stop=addresses=>{
      clearTimeout(limit);window.removeEventListener('swiftcrew',listen);resolve(addresses);
    };
    const listen=({detail:m})=>{
      if(m?.sid===id&&m.event==='list')stop(m.addresses||[]);
    };
    const limit=setTimeout(()=>stop([]),3500);
    window.addEventListener('swiftcrew',listen);
    try{post({sid:id,op:'list'});}catch{stop([]);}
  });
}
export function createPrivateLink({host,id,ip,invite,onStatus,onOpen,onClose,onData,onReady}){
  const via='局域网',pending=new Map();
  let current='',done=false,timer,tries=0;
  const tell=(op,extra)=>post({op,sid:current,...extra});
  function attempt(){
    if(done)return;
    current=sid();
    if(host)tell('host',{ip});
    else tell('join',{invite,id});
  }
  function forget(key){
    if(pending.delete(key))onClose(key);
  }
  function lost(reason){
    if(done||!current)return;
    tell('stop');current='';
    for(const key of [...pending.keys()])forget(key);
    if(done)return;
    if(host)return onStatus(reason||'建房失败，请重新选择网卡',via);
    const delay=Math.min(4500,850*++tries);
    onStatus((reason||'连接中断')+' · 正在重试',via);
    timer=setTimeout(attempt,delay);
  }
  function listen({detail:m}){
    if(done||!current||m?.sid!==current)return;
    const key=m.key;
    if(m.event==='error')return lost(m.message);
    if(m.event==='ready'&&host){
      onReady(m.invite);
      return onStatus('已就绪 · 将邀请发给队友',via);
    }
    if(!(host?/^[a-z0-9]{18}$/.test(key):key==='host'))return;
    if(m.event==='open'){
      tries=0;pending.set(key,0);
      if(!host)onStatus('已连接房主',via);
      onOpen(key);return;
    }
    if(m.event==='close')return host?forget(key):lost(m.message);
    if(!pending.has(key))return;
    if(m.event==='drain')pending.set(key,Math.max(0,pending.get(key)-1));
    if(m.event==='data'){
      let body;
      if(typeof m.body!=='string'||m.body.length>65536)return drop(key);
      try{body=JSON.parse(m.body);}catch{return drop(key);}
      if(body&&typeof body==='object')onData(key,body);
    }
  }
  function drop(key){
    if(!pending.has(key))return;
    if(!host)return lost('正在恢复同步');
    tell('drop',{key});forget(key);
  }
  window.addEventListener('swiftcrew',listen);
  queueMicrotask(attempt);
  return {
    canSnapshot:key=>pending.get(key)<2,
    send(key,data){
      if(!pending.has(key)||pending.get(key)>=24)return false;
      const body=JSON.stringify(data);
      if(!body||body.length>65536)return false;
      pending.set(key,pending.get(key)+1);
      tell('send',{key,body});return true;
    },
    drop,
    close(){
      if(done)return;
      done=true;clearTimeout(timer);window.removeEventListener('swiftcrew',listen);
      if(current)tell('stop');
      pending.clear();current='';
    }
  };
}
