import {seatHistory} from './response.js';
import {member} from './cast.js';
// Shared browser/desktop client. Even the owner sends ordered inputs through
// the host boundary. Camera and walking are local, the tank is simulated once.
import {crewStats} from './crewStats.js';
import {getCharacter,hasModel} from './models.js';
import {createCrewHost,crewCharacter,hullFields,label,mapNames,protocol,seatNames,rebase} from './crewHost.js';
import {createCrewLink} from './crewLink.js';
import {applyRange} from './crewRange.js';
import {refresh,parts} from './modules.js';
import {createKit,interruptReload,reserve,triggerWindow} from './kit.js';
import {wrap} from './sim.js';
import {settleKick} from './weapons.js';

const el=id=>document.getElementById(id);
const query=()=>new URLSearchParams(location.hash.slice(1));
const digits='abcdefghjkmnpqrstuvwxyz23456789';
const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>digits[b%digits.length]).join('');
const local=location.protocol==='http:'&&location.port==='8765';
const network=local?'局域网':'公网直连';
const normal=x=>x.trim().toLowerCase().split('crew=').at(-1).split('&')[0].replace(/[\s-]/g,'');
const colors=['#f5c869','#62dad1','#99beff','#ff937e'];
const vehicles=['x','z','yaw','turret','pitch','bowPitch','bowYaw'];
const fmt=code=>code.toUpperCase().replace(/^(.{4})(.+)$/,'$1 $2');
function read(key,def){try{return sessionStorage.getItem(key)||def;}catch{return def;}}
function store(key,val){try{sessionStorage.setItem(key,val);}catch{}}


export function crewSession({sim,walk,world,ui,audio,look,begin,release,closeMenus,home=()=>begin(false,false)}){
  const s=sim.s,panel=el('crewPanel'),message=el('crewStatus'),name=el('nickname');
  let owner=null,link=null,ready=false,id='',code='',mode='',hosting=false,active=false;
  const turns=seatHistory();
  let roster=[],ops=[],seq=0,dx=0,dy=0,seatPending=0,reloadPending=0,connected=false,first=true;
  let last=0,sent=0,broadcast=0,received=0,goal=null,stamp='';
  let status='',feedback='',feedbackTimer=0,timer=0;
  const remote=new Set(),stats=crewStats(),meters=el('crewStats');
  function frame(now){
    if(!ready||!connected||document.hidden)return;
    const sample=stats.frame(now);
    if(!sample)return;
    const {fps,hz,ack}=sample;
    const who=hosting?'本机房主':'输入确认 '+(ack==null?'…':ack+' ms');
    meters.textContent=fps+' FPS   ·   同步 '+hz+' Hz   ·   '+who;
  }
  const initial=normal(query().get('crew')||'');
  name.value=read('lt-name','');
  el('roomKey').value=initial.slice(0,12);
  function paintStatus(){
    const full=hosting&&roster.filter(p=>p.online).length===4;
    message.textContent=status+(full?' · 车组已满':'')+(feedback?'　'+feedback:'');
  }
  function banner(text,via=network){
    status=via+' · '+text;paintStatus();
  }
  function copied(text=''){
    clearTimeout(feedbackTimer);
    feedback=text;paintStatus();
    if(text)feedbackTimer=setTimeout(()=>copied(),3500);
  }

  function paint(){
    const online=roster.filter(p=>p.online);
    const key=JSON.stringify([ready,hosting,connected,active,first,mode,code,id,online.map(p=>[p.id,p.color,p.name,p.character,p.seat,p.external]),s.seat,s.external,!!s.climb,!!s.holding,!!s.range?.ceasefire]);
    if(key===stamp)return;
    stamp=key;
    const count=online.length+' / 4';
    el('roomSetup').hidden=active;
    el('roomLive').hidden=!active;
    el('crewBack').textContent=active?hosting?'解散房间':'离开房间':'返回';
    el('crewGo').hidden=!ready;
    el('crewGo').textContent=first?'上车 · 自由走动':'继续游戏';
    el('crewStrip').hidden=!ready;
    meters.hidden=!ready||!connected;
    el('game').classList.toggle('inCrew',active);
    el('crewBadge').textContent=connected?'车组  '+count+'　'+'Esc 菜单':'正在重连…';
    if(!active)return;
    el('roomNumber').textContent=fmt(code);
    el('roomCount').textContent=count;
    paintStatus();
    el('crewName').textContent=(hosting?'房主':'队员')+'  /  '+(mapNames[mode]||'等待同步');
    el('roomList').replaceChildren();
    for(let i=0;i<4;i++){
      const p=roster.find(q=>q.color===i),line=document.createElement('div');
      const who=document.createElement('strong'),role=document.createElement('span');
      who.textContent=p?(p.name+(p.id===id?' · 你':'')+(p.id==='host'?' ★':'')):'等待加入';
      line.style.setProperty('--c',p?colors[i]:'#65736b');
      const avatar=p&&p.character!=='crew'&&hasModel(p.character)?(p.character==='tide'?'小刻·潮汐':member(p.character)?.label||''):'';
      const place=p?!p.online?'重连中':p.external?'车外':seatNames[p.seat]:'—';
      role.textContent=avatar?avatar+' · '+place:place;
      if(p)line.title=who.textContent+'　'+role.textContent;
      line.append(who,role);el('roomList').append(line);
    }
    el('roomSeats').hidden=!ready||!first;
    el('crewToggle').hidden=!ready||!hosting||!s.range?.combat;
    el('crewToggle').textContent=s.range?.ceasefire?'恢复交战':'敌军停火';
    for(const b of el('roomSeats').querySelectorAll('button')){
      const occupied=online.some(p=>p.seat===+b.value);
      b.disabled=occupied;
      b.textContent=seatNames[+b.value]+(occupied?' · 有人':'');
    }
    el('roomHint').textContent=!ready?'等待连接。请房主保持游戏窗口开启。':first?
      '选择岗位或自由走动。换岗时，右键离座，再走近并点击设备。':
      ui.format('右键离座，按住 Tab 查看设备。按 Esc 可返回车组房间，联机时游戏继续。');
  }
  function open(){
    closeMenus();look.exit();release();panel.hidden=false;paint();
    if(!active)banner(local?'队友需打开同一台电脑提供的页面':'请使用相同版本，房主需保持在线');
  }
  function play(n=0){
    if(!ready||!connected)return;
    if(first&&n)sim.seat(n);
    first=false;panel.hidden=true;audio.wake();look.request();paint();
  }
  function quit(reason=''){
    active=ready=connected=false;
    if(owner){for(const key of remote)link?.send(key,{kind:'end'});}
    else link?.send('host',{kind:'bye'});
    link?.close();link=null;remote.clear();owner=null;
    clearInterval(timer);ops=[];roster=[];goal=null;turns.clear();dx=dy=0;
    copied();
    delete s.mates;delete s.multiplayer;delete s.claimed;
    look.exit();stamp='';paint();panel.hidden=true;
    home();
    if(reason)ui.toast(reason,3);
  }
  function command(...op){
    if(!ready||!connected)return;
    const prev=ops.at(-1);
    if(op[0]==='shove'&&prev?.[0]==='shove'&&op[1]*prev[1]>=0){
      prev[1]=Math.max(-160,Math.min(160,prev[1]+op[1]));return;
    }
    // Flush before the input limit. Leave room for releases on a busy link.
    if(ops.length>=28&&!send()){
      if(!['clear','up','cancelLoad','cancelFuel','interrupt'].includes(op[0]))return;
      if(ops.length>=32){ops[31]=['clear'];return;}
    }
    ops.push(op);
    if(op[0]==='seat'){seatPending=seq+1;turns.clear();dx=dy=0;}
    if(op[0]==='interrupt')reloadPending=seq+1;
  }
  function send(){
    if(!ready||!connected)return;
    const p={kind:'input',seq:++seq,ops,v:walk.view,o:s.outdoor,h:[s.x,s.z,s.yaw],
      c:!!s.climb,e:s.external,auto:!!s.automatic,scope:s.kit.aiming,face:s.emote,faceLeft:s.emoteTime,dx,dy};
    if(owner)owner.input(id,p);
    else if(!link.send('host',p)){seq--;return;}
    turns.sent(seq,s.seat,dx,dy);
    sent=performance.now();
    if(!owner)stats.sent(seq,sent);
    ops=[];dx=dy=0;
    return true;
  }
  function apply(packet){
    if(!packet||packet.kind!=='state')return;
    const expected=mode||el('crewMap').value;
    if(packet.version!==protocol||!Object.hasOwn(mapNames,packet.map)||expected&&packet.map!==expected)
      return quit('请使用同一版国王大道试玩包');
    const {me:a,roster:people,world:w}=packet;
    if(!Array.isArray(people)||people.length>4||people.some(p=>!p||typeof p!=='object')||!people.some(p=>p.id===id)||!a?.kit||!w?.modules||
      !seatNames[a.seat]||!Object.keys(parts).every(k=>Object.hasOwn(parts[k].kits,w.modules[k]?.variant)))return;
    if(!ready){
      mode=packet.map;
      if(mode==='street')begin(true,false,true,false,true,0,true);
      else begin(mode!=='empty',false,mode==='battle',false,true);
      s.multiplayer=true;ready=true;first=true;
      const pos=[[-.41,.74],[.49,.47],[.03,.49],[-.49,.02]][people.find(p=>p.id===id).color];
      if(pos){
        Object.assign(walk.p,{x:pos[0],z:pos[1]});
        Object.assign(walk.view,walk.p);
      }
      el('crewPanel').hidden=false;
      goal=null;
    }
    // The owner can release a seat or expire an offline avatar during a
    // reconnect. Restore our authoritative location before resuming inputs.
    if(!connected){
      const me=people.find(p=>p.id===id);
      goal=null;turns.clear();dx=dy=0;s.climb=null;s.external=!!me.external;
      if(s.external)Object.assign(s.outdoor,me.outdoor);
      if(!first)ui.toast('已重新接入车组',1.4);
    }
    received=performance.now();
    if(!connected){stats.reset(received);meters.textContent='正在测量…';}
    stats.received(packet.ack,received);
    connected=true;
    const prev=roster;
    roster=people;
    // A guest may connect to an older owner that doesn't echo the field.
    for(const p of roster)p.character=crewCharacter(p.character===undefined&&p.id===id?getCharacter():p.character);
    s.mates=roster.filter(p=>p.id!==id&&p.online);
    if(!first&&prev.length){
      const newcomer=s.mates.find(p=>!prev.some(q=>q.id===p.id&&q.online));
      if(newcomer)ui.toast(label(newcomer.name)+' 已加入车组',1.5);
    }
    for(const k of hullFields)if(!goal||!vehicles.includes(k))s[k]=w[k];
    goal=w;refresh(s);
    s.claimed=packet.claimed;
    s.field.effects=packet.fx;
    if(!applyRange(s,packet.range))return quit('街区数据不同，请使用同一版试玩包');
    if(packet.ack>=seatPending){
      if(s.seat!==a.seat){
        if(s.seat){walk.reset();walk.cancel();}
        s.seat=a.seat;
      }
      seatPending=0;
    }
    const aiming=s.kit.aiming;
    const kit=createKit();
    for(const key of Object.keys(kit))if(!['ammo','delay','aiming'].includes(key))kit[key]=a.kit[key];
    // Preserve the local start or interruption while older frames are in
    // flight. Only the host transfers rounds or changes the cooldown.
    if(packet.ack>=reloadPending)reloadPending=0;
    else if(!s.kit.reload||kit.active===s.kit.active)kit.reload=s.kit.reload;
    // The button can stay down while the optic is lowered during a reload.
    kit.aiming=aiming&&!!a.hp&&!a.bandage&&!a.melee&&!s.climb;
    s.kit=kit;
    for(const k of ['hp','hurt','bandage','holding','motion','extension','loadingTime','slot','work','period','progress','repairId','melee','lookX','lookY','zoom','drill','kick'])s[k]=a[k];
    if(!seatPending&&s.seat===a.seat)turns.replay(packet.ack,s,dx,dy);
    for(const e of [...packet.audio,...packet.ear]){
      if(typeof e==='string')audio.play(e);
      else if(Array.isArray(e)&&['mg','main'].includes(e[0]))world.shoot(s,e[0],e[1]);
    }
    if(packet.notice)ui.toast(packet.notice,1.6);
    paint();
  }
  function update(){
    if(!active)return;
    const now=performance.now(),dt=Math.min(.25,(now-last)/1000);last=now;
    if(now-sent>=30||ops.length)send();
    if(!owner){
      if(connected&&now-received>5000){
        connected=false;release();link.drop('host');paint();
      }
      return;
    }
    for(let t=dt;t>0;t-=1/60)owner.tick(Math.min(t,1/60));
    if(now-broadcast<46)return;
    broadcast=now;
    const get=owner.snapshot();
    // Never serialize an obsolete state behind a slow peer's pending frames.
    for(const key of remote)if(owner.members.get(key)?.online&&link.canSnapshot(key))link.send(key,get(key));
    // Keep the local renderer from mutating simulation objects.
    apply(structuredClone(get('host')));
  }
  function connect(host){
    if(active)return;
    hosting=host;mode=host?el('crewMap').value:'';
    code=host?random(8):normal(el('roomKey').value);
    if(!/^[a-z0-9]{8,12}$/.test(code))return banner('请输入正确的房间码');
    const nickname=label(name.value)||('坦克兵'+Math.floor(100+Math.random()*900));
    store('lt-name',nickname);
    // Keep a stable identity through retries. Changes are made in the
    // title screen before creating or joining the next room.
    const character=crewCharacter(getCharacter());
    id=host?'host':random(18);
    active=true;first=true;last=performance.now();seq=seatPending=reloadPending=0;
    if(el('inviteText'))el('inviteText').hidden=true;
    if(host){owner=createCrewHost(mode);owner.join(id,nickname,character);}
    paint();banner(host?'正在建房…':'正在连接房主…');
    const options=local?{signaling:'ws://'+location.host+'/peerjs'}:{};
    const wire=createCrewLink({host,code,id,...options,
      onStatus:(text,via)=>{if(active)banner(text,via);},
      onOpen:key=>{
        if(!active)return;
        if(!host)link.send(key,{kind:'hello',name:nickname,character,version:protocol,map:'street'});
      },
      onData:(key,m)=>{
        if(!active||wire!==link||!m)return;
        if(host){
          if(m.kind==='hello'){
            const mismatch=m.version!==protocol||m.map!==mode;
            if(mismatch||!owner.join(key,m.name,m.character)){
              link.send(key,{kind:'denied',reason:mismatch?'请使用同一版国王大道试玩包':'车组已满，最多 4 人'});
              link.drop(key);return;
            }
            remote.add(key);link.send(key,owner.snapshot()(key));
          }else if(remote.has(key)){
            if(m.kind==='bye'){remote.delete(key);owner.disconnect(key,true);link.drop(key);}
            if(m.kind==='input')owner.input(key,m);
          }
        }else if(m.kind==='denied'||m.kind==='end')quit(m.kind==='end'?'房主已解散房间':m.reason);
        else if(m.kind==='state')apply(m);
      },
      onClose:key=>{
        if(!active||wire!==link)return;
        if(host){if(remote.delete(key))owner.disconnect(key);}
        else{
          connected=false;ops=[];seatPending=reloadPending=0;dx=dy=0;release();paint();
          ui.toast('暂时断线，正在重连…',3);
        }
      }
    });
    link=wire;
    if(owner)apply(structuredClone(owner.snapshot()('host')));
    timer=setInterval(update,16);
  }
  function advance(dt){
    if(!ready||!connected||!goal)return;
    const prev={x:s.x,z:s.z,yaw:s.yaw};
    const f=1-Math.exp(-dt*31);
    for(const k of vehicles){
      const n=goal[k]-s[k];
      s[k]+=f*(k==='yaw'||k==='turret'?wrap(n):n);
    }
    if(s.external&&!s.climb)rebase(s.outdoor,prev,s);
    settleKick(s.kick,dt);
    s.time+=dt;
    if(s.emoteTime>0&&(s.emoteTime-=dt)<=0){s.emote='idle';s.emoteTime=0;}
  }
  // Keep existing click and key handlers. Only project short local animations
  // immediately. The owner's next state decides contested items and seats.
  let previewing=false;
  function route(object,method,action,preview=false){
    const original=object[method];
    object[method]=(...args)=>{
      if(!ready||previewing)return original(...args);
      if(!connected)return;
      action(...args);
      if(preview===true||typeof preview==='function'&&preview(...args)){
        previewing=true;
        const reloading=s.kit.reload;
        try{return original(...args);}finally{
          if(reloading!==s.kit.reload)reloadPending=seq+1;
          previewing=false;
        }
      }
    };
  }
  const op=key=>(a,b)=>command(key,a,b);
  route(sim,'seat',op('seat'),true);
  route(sim,'clear',()=>command('clear'),true);
  route(sim,'aim',(x,y)=>{dx+=x;dy+=y;},true);
  route(sim,'press',op('down'));
  route(sim,'release',op('up'));
  route(sim,'use',(key,d)=>command('use',key,d),key=>key!=='fire');
  route(sim,'maintenance',op('maintenance'));
  route(sim,'fit',op('fit'),true);
  route(sim,'hit',op('practiceHit'),true);
  route(sim.hands,'cancel',op('cancelLoad'),true);
  route(sim.hands,'shove',op('shove'),true);
  route(sim.hands,'drop',op('drop'),true);
  route(sim.fuel,'cancel',op('cancelFuel'),true);
  route(sim.repair,'begin',()=>command('repair',true));
  route(sim.repair,'cancel',()=>command('repair',false),true);
  route(sim.health,'start',()=>command('bandage',true));
  route(sim.health,'stop',()=>command('bandage',false));
  route(sim.kit,'take',v=>command('use',v),true);
  route(sim.kit,'replenish',()=>command('use','ammo'),true);
  route(sim.kit,'putAway',()=>command('return',s.kit.active),true);
  route(sim.kit,'select',op('select'),true);
  route(sim.kit,'cancel',op('cancelKit'),true);
  route(sim.kit,'reload',op('reload'),true);
  route(sim.kit,'interrupt',()=>command('interrupt'),true);
  route(sim.kit,'trigger',()=>{
    const k=s.kit;
    if(k.ammo?k.delay>triggerWindow(k):k.reload>0)return;
    command('trigger');
    // Predict only the interruption, never a second shot. The host applies
    // fire and cancellation together against the current magazine.
    if(interruptReload(s,false))reloadPending=seq+1;
  },()=>!s.kit.ammo&&!s.kit.reload&&reserve(s.kit)>0);
  el('crewBadge').onclick=open;
  el('makeCrew').onclick=()=>connect(true);
  el('joinCrew').onclick=()=>connect(false);
  el('crewToggle').onclick=()=>command('cease');
  el('crewBack').onclick=()=>quit();
  el('crewGo').onclick=()=>play();
  el('roomSeats').onclick=e=>{if(e.target.tagName==='BUTTON'&&!e.target.disabled)play(+e.target.value);};
  async function copy(value,notice){
    const current=link;
    try{await navigator.clipboard.writeText(value);}
    catch{
      if(!active||current!==link)return;
      const box=el('inviteText');if(!box)return copied('请手动复制房间码');
      box.hidden=false;box.value=value;box.select();
      let ok=false;
      try{ok=document.execCommand('copy');}catch{}
      if(!ok)return copied('按 Ctrl + C 复制选中的内容');
    }
    if(active&&current===link)copied(notice);
  }
  el('copyCode').onclick=()=>copy(code.toUpperCase(),'房间码已复制');
  function key(e){
    if(!panel.hidden){
      if(e.code==='Escape'&&!e.repeat){if(ready)play();else quit();}
      if(e.code==='Enter'&&!active&&!e.isComposing)connect(!!(!el('roomKey').value));
      return true;
    }
    return ready&&!connected&&e.code!=='Escape';
  }
  addEventListener('pagehide',()=>{if(active)quit();});
  return {key,open,command,advance,frame,refreshKeys(){stamp='';paint();},get ready(){return ready;},get hosting(){return hosting&&connected;},get opened(){return !panel.hidden;},
    start:()=>{if(initial||new URLSearchParams(location.search).get('map')==='coop')open();}};
}
