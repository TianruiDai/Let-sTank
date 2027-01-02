import {getBird,getBirdName,setBird,normalizeBird,birdColors} from './profile.js';
import {createPrivateLink,localInterfaces,nativeAvailable,isPrivateInvite} from './crewPrivate.js';
import {createDelta} from './crewDelta.js';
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
import {createKit,rackGuns,slotCount,interruptReload,reserve,triggerWindow,armed,stepSight,kickRecovery} from './kit.js';
import {wrap} from './sim.js';
import {kick,settleKick} from './weapons.js';

// Reject stale or malformed inventories before adopting any part of the
// snapshot. Reserve ammunition counters are separate from held equipment.
const crewItems=new Set([null,'mag','AP','HE','canA','canB','wrench',...rackGuns]);
function validInventory(k){
  if(!Array.isArray(k?.slots)||k.slots.length!==slotCount||
     !Array.isArray(k.rounds)||k.rounds.length!==slotCount||
     !Number.isInteger(k.active)||k.active< -1||k.active>=slotCount)return false;
  return k.slots.every((id,i)=>crewItems.has(id)&&
    (id===null||id==='mag'||id==='AP'||id==='HE'||k.slots.indexOf(id)===i));
}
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


export function crewSession({sim,walk,world,ui,audio,look,begin,release,closeMenus,saveBird=()=>{},home=()=>begin(false,false)}){
  const s=sim.s,panel=el('crewPanel'),message=el('crewStatus'),name=el('nickname');
  let owner=null,link=null,ready=false,id='',code='',mode='',hosting=false,active=false;
  const turns=seatHistory(),codecs=new Map();
  let useLAN=false,privateRoom=false,round=0,token='',onlineCode=false;
  let decoder=createDelta(),recovering=false,lists=0;
  const rawCode=()=>el('roomKey').value.replace(/\s/g,'');
  const resetWire=()=>{decoder=createDelta();recovering=false;};
  const via=()=>privateRoom?'局域网':network;
  function choose(lan){
    useLAN=lan;
    el('publicMode').setAttribute?.('aria-pressed',!lan);
    el('lanMode').setAttribute?.('aria-pressed',lan);
    el('adapterBox').hidden=!lan;
    el('routeNote').textContent=lan?'使用同一局域网或虚拟组网。':'发送 8 位房间码。';
    el('makeCrew').disabled=lan&&!el('adapter').value;
    if(!lan)return;
    const ticket=++lists;
    localInterfaces().then(addresses=>{
      if(ticket!==lists||!useLAN||active)return;
      const select=el('adapter');
      select.replaceChildren(...addresses.map(({ip,name})=>new Option(name+' · '+ip,ip)));
      el('makeCrew').disabled=!select.value;
      if(!select.value)banner('未找到局域网地址','局域网');
    });
  }
  el('lanMode').hidden=!nativeAvailable();
  el('publicMode').onclick=()=>choose(false);
  el('lanMode').onclick=()=>choose(true);
  choose(false);
  let roster=[],ops=[],seq=0,dx=0,dy=0,seatPending=0,reloadPending=0,hatchPending=0,connected=false,first=true;
  let last=0,sent=0,broadcast=0,received=0,goal=null,stamp='';
  let status='',feedback='',feedbackTimer=0,timer=0;
  const remote=new Set(),stats=crewStats(),meters=el('crewStats');
  function frame(now){
    if(!ready||!connected||document.hidden)return;
    const sample=stats.frame(now);
    if(!sample)return;
    const {fps,hz,ack}=sample;
    const who=hosting?'本机房主':'输入确认 '+(ack==null?'…':ack+' ms');
    meters.textContent='同步 '+hz+' Hz   ·   '+who;
  }
  const initial=normal(query().get('crew')||'');
  name.value=getBirdName();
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

  const rEnd=()=>!!(s.range?.goalReached||s.range?.run?.failed);
  function paint(){
    const online=roster.filter(p=>p.online);
    const key=JSON.stringify([ready,hosting,connected,active,first,mode,code,id,online.map(p=>[p.id,p.color,p.name,p.character,p.seat,p.external]),s.seat,s.external,!!s.climb,!!s.holding,!!s.range?.ceasefire,onlineCode,!!token,rEnd()]);
    if(key===stamp)return;
    stamp=key;
    const count=online.length+' / 4';
    el('roomSetup').hidden=active;
    el('roomLive').hidden=!active;
    el('crewBack').textContent=active?ready?hosting?'解散房间':'离开房间':'取消连接':'返回';
    el('crewGo').hidden=!ready;
    el('crewGo').textContent=first?'上车 · 自由走动':'继续游戏';
    el('crewStrip').hidden=!ready;
    meters.hidden=!ready||!connected;
    el('game').classList.toggle('inCrew',active);
    el('crewBadge').textContent=connected?'车组  '+count+'　'+'Esc 菜单':'正在重连…';
    if(!active)return;
    el('roomNumber').textContent=privateRoom?(token?'专用邀请':'连接中…'):fmt(code);
    el('copyCode').hidden=privateRoom&&!hosting;
    el('copyCode').disabled=privateRoom?!token:!onlineCode;
    el('copyCode').textContent=privateRoom?'复制邀请':'复制房间码';
    el('crewGo').disabled=!connected;
    el('regroup').hidden=!hosting||!ready||!(rEnd()||!first);
    el('roomMark').textContent=rEnd()?'任务结束':s.range?.ceasefire?'停火集结':ready?'交战中':'正在连接';
    el('crewBadge').textContent=connected?'车组  '+count:'重新连接…';
    el('roomCount').textContent=count;
    paintStatus();
    el('crewName').textContent=(hosting?'房主':'队员')+'  /  '+(mapNames[mode]||'等待同步');
    el('roomList').replaceChildren();
    for(let i=0;i<4;i++){
      const p=roster.find(q=>q.color===i),line=document.createElement('div');
      const who=document.createElement('strong'),role=document.createElement('span');
      who.textContent=p?(p.name+(p.id===id?' · 你':'')+(p.id==='host'?' ★':'')):'等待加入';
      line.style.setProperty('--c',p?.bird?'#'+birdColors[p.bird.color].toString(16).padStart(6,'0'):p?colors[i]:'#65736b');
      const avatar=p&&p.character!=='crew'&&hasModel(p.character)?(p.character==='tide'?'小刻·潮汐':member(p.character)?.label||''):'';
      const place=p?!p.online?'重连中':p.external?'车外':seatNames[p.seat]:'—';
      role.textContent=avatar?avatar+' · '+place:place;
      if(p)line.title=who.textContent+'　'+role.textContent;
      line.append(who,role);el('roomList').append(line);
    }
    el('roomSeats').hidden=!ready||!first;
    el('crewToggle').hidden=!ready||!hosting||!s.range?.combat||rEnd();
    el('crewToggle').textContent=s.range?.ceasefire?'开始交战':'敌军停火';
    for(const b of el('roomSeats').querySelectorAll('button')){
      const occupied=online.some(p=>p.seat===+b.value);
      b.disabled=occupied||!connected;
      b.textContent=seatNames[+b.value]+(occupied?' · 有人':'');
    }
    el('roomHint').textContent=!ready?'':rEnd()?(hosting?'重新集结可保留房间。':'等待房主重新集结。'):
      s.range?.ceasefire?(hosting?'人齐后点击「开始交战」。':'等待房主开始交战。'):'';
    el('roomHint').hidden=!el('roomHint').textContent;
  }
  function open(){
    closeMenus();look.exit();release();panel.hidden=false;paint();
    if(!active){name.value=getBirdName();status='';paintStatus();name.focus();}
  }
  function play(n=0){
    if(!ready||!connected)return;
    if(first&&n)sim.seat(n);
    first=false;panel.hidden=true;audio.wake();look.request();paint();
  }
  // One predicted trigger edge at most. Keep ammo, hits, burst and the
  // cooldown authoritative. The local report is consumed by its own echo.
  let previewShot=null;
  function suppress(name,ack){
    if(!previewShot||previewShot.type!==name||ack<previewShot.seq)return false;
    previewShot=null;
    return true;
  }
  function quit(reason=''){
    previewShot=null;active=ready=connected=false;
    if(owner){for(const key of remote)link?.send(key,{kind:'end'});}
    else link?.send('host',{kind:'bye'});
    const old=link;link=null;old?.close();remote.clear();codecs.clear();owner=null;round=0;token='';onlineCode=false;resetWire();
    clearInterval(timer);ops=[];roster=[];goal=null;turns.clear();dx=dy=0;
    copied();
    delete s.mates;delete s.multiplayer;delete s.claimed;
    look.exit();stamp='';paint();panel.hidden=true;
    if(reason){
      first=true;begin(false,false);panel.hidden=false;paint();banner(reason,via());
      el('roomKey').focus();el('roomKey').select();
    }else home();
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
    if(op[0]==='use'&&op[1]==='openHatch')hatchPending=seq+1;
  }
  function send(){
    if(!ready||!connected)return;
    const p={kind:'input',round,seq:++seq,ops,v:walk.view,o:s.outdoor,h:[s.x,s.z,s.yaw],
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
    if(!Array.isArray(people)||people.length>4||people.some(p=>!p||typeof p!=='object')||!people.some(p=>p.id===id)||!validInventory(a?.kit)||!w?.modules||
      !seatNames[a.seat]||!Object.keys(parts).every(k=>Object.hasOwn(parts[k].kits,w.modules[k]?.variant)))return;
    if(packet.round!=null&&packet.round!==round){
      round=packet.round;ops=[];seatPending=reloadPending=hatchPending=0;
      connected=ready=false;dx=dy=0;turns.clear();first=true;
      release();look.exit();closeMenus();
    }
    if(!ready){
      mode=packet.map;
      if(mode==='escape')begin(true,false,true,false,true,0,true);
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
      previewShot=null;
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
    for(const p of roster){
      p.character=crewCharacter(p.character===undefined&&p.id===id?getCharacter():p.character);
      if(p.bird)p.bird=normalizeBird(p.bird);
    }
    s.mates=roster.filter(p=>p.id!==id&&p.online);
    if(!first&&prev.length){
      const newcomer=s.mates.find(p=>!prev.some(q=>q.id===p.id&&q.online));
      if(newcomer)ui.toast(label(newcomer.name)+' 已加入车组',1.5);
    }
    // Do not let snapshots sent before the guest's E close the lid during
    // the initial opening animation. The acknowledged pose is authoritative.
    if(packet.ack>=hatchPending)hatchPending=0;
    for(const k of hullFields){
      if(hatchPending&&(k==='hatch'||k==='hatchTime'))continue;
      if(!goal||!vehicles.includes(k))s[k]=w[k];
    }
    if(s.climb&&!hatchPending&&packet.ack&&(!w.hatch||Math.abs(w.speed)>.05)){
      const me=people.find(p=>p.id===id);
      if(!me.climb){
        s.climb=null;s.blink=0;s.external=!!me.external;
        if(s.external)Object.assign(s.outdoor,me.outdoor);
        ui.toast('坦克未停稳或舱盖已关闭 · 停稳后按 E 重试',1.6);
      }
    }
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
    const previousKit=s.kit,aiming=previousKit.aiming,hand=s.kick.hand;
    const kit=createKit();
    for(const key of Object.keys(kit))if(!['ammo','delay','aiming'].includes(key))kit[key]=a.kit[key];
    // Preserve the local start or interruption while older frames are in
    // flight. Only the host transfers rounds or changes the cooldown.
    if(packet.ack>=reloadPending)reloadPending=0;
    else if(!s.kit.reload||kit.active===s.kit.active)kit.reload=s.kit.reload;
    // The button can stay down while the optic is lowered during a reload.
    kit.aiming=aiming&&!!a.hp&&!a.bandage&&!a.melee&&!s.climb;
    const sameGun=s.external&&!!a.hp&&!a.melee&&!a.bandage&&!s.climb&&
      kit.active>=0&&kit.slots[kit.active]===previousKit.slots[previousKit.active];
    if(sameGun){
      kit.aim=previousKit.aim;
      kit.opticBlend=previousKit.opticBlend;
    }
    if(previewShot&&received>previewShot.deadline)previewShot=null;
    const waiting=previewShot&&packet.ack<previewShot.seq;
    const confirmed=previewShot&&a.kick.hand.count===previewShot.count;
    const retain=sameGun&&previewShot?.type===kit.slots[kit.active]&&(waiting||confirmed);
    if(retain)kit.kick=previousKit.kick;
    s.kit=kit;
    for(const k of ['pack','hp','hurt','fireCue','bandage','holding','motion','extension','loadingTime','slot','work','period','progress','repairId','melee','lookX','lookY','zoom','drill','kick'])s[k]=a[k];
    if(retain)s.kick.hand=hand;
    if(!seatPending&&s.seat===a.seat)turns.replay(packet.ack,s,dx,dy);
    for(const e of [...packet.audio,...packet.ear]){
      if(typeof e==='string')audio.play(e);
      else if(Array.isArray(e)&&e[0]==='spatial'){
        if(e[4]===id&&suppress(e[1],packet.ack))continue;
        audio.play(e[1],e[4]===id?undefined:{x:e[2],z:e[3]});
      }
      else if(Array.isArray(e)&&['mg','main'].includes(e[0]))world.shoot(s,e[0],e[1]);
    }
    if(!waiting)previewShot=null;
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
    const get=snapshot();
    // Never serialize an obsolete state behind a slow peer's pending frames.
    for(const key of remote)if(owner.members.get(key)?.online&&link.canSnapshot(key))codecs.get(key)?.send(key,get(key),link);
    // Keep the local renderer from mutating simulation objects.
    apply(structuredClone(get('host')));
  }
  function snapshot(){
    const get=owner.snapshot();
    return key=>({...get(key),round});
  }
  function regroup(){
    if(!owner||!hosting||!ready)return;
    const next=createCrewHost(mode);
    for(const p of owner.members.values())if(p.online)next.join(p.id,p.name,p.character,p.bird);
    owner=next;round++;ready=connected=false;first=true;
    ops=[];seatPending=reloadPending=hatchPending=0;turns.clear();dx=dy=0;
    release();look.exit();last=performance.now();
    for(const key of remote)codecs.set(key,createDelta());
    apply(structuredClone(snapshot()('host')));
  }
  function connect(host){
    if(active)return;
    const raw=rawCode();
    privateRoom=host?useLAN:/^LT5-/i.test(raw);
    if(privateRoom&&!nativeAvailable())return banner('请使用 Windows 06.4 版','局域网');
    if(privateRoom&&!host&&!isPrivateInvite(raw))return banner('请完整粘贴邀请，保留大小写','局域网');
    hosting=host;mode=host?el('crewMap').value:'';
    code=host?random(8):normal(el('roomKey').value);
    if(!privateRoom&&!/^[a-z0-9]{8}$/.test(code))return banner('请输入 8 位房间码或完整邀请');
    if(host&&privateRoom&&!el('adapter').value)return banner('请选择网卡','局域网');
    token=privateRoom&&!host?raw:'';
    onlineCode=!host;
    const nickname=label(name.value)||getBirdName();
    setBird(getBird(),nickname);saveBird();
    const character=crewCharacter(getCharacter());
    id=host?'host':random(18);round=host?1:0;
    resetWire();active=true;first=true;last=performance.now();seq=seatPending=reloadPending=hatchPending=0;
    el('inviteText').hidden=true;
    if(host){owner=createCrewHost(mode);owner.join(id,nickname,character,getBird());}
    paint();banner(host?'正在建房…':'正在连接房主…',via());
    const options=local?{signaling:'ws://'+location.host+'/peerjs'}:{};
    const make=privateRoom?createPrivateLink:createCrewLink;
    const wire=make({host,code,id,...options,ip:el('adapter').value,invite:token,
      onReady:value=>{if(active&&wire===link){token=value;paint();}},
      onStatus:(text,channel)=>{
        if(!active||wire!==link)return;
        if(host&&!privateRoom){
          if(text==='房间已就绪')onlineCode=true;
          else if(text.includes('信令')||text.includes('占用'))onlineCode=false;
          paint();
        }
        if(text.includes('直连失败')||text.includes('信令暂不可用'))text=host?'公网暂不可用，重试中。可改用局域网。':'正在重试，可让房主改用局域网。';
        banner(text,channel);
      },
      onOpen:key=>{
        if(!active||wire!==link)return;
        if(!host){
          resetWire();link.send(key,{kind:'hello',name:nickname,character,bird:getBird(),version:protocol,map:'escape'});
        }
      },
      onData:(key,m)=>{
        if(!active||wire!==link||!m)return;
        if(host){
          if(m.kind==='hello'&&!remote.has(key)){
            const mismatch=m.version!==protocol||m.map!==mode;
            if(mismatch||!owner.join(key,m.name,m.character,m.bird)){
              link.send(key,{kind:'denied',reason:mismatch?'请全员使用北岸撤离 06.4':'车组已满或正在保留掉线席位'});
              link.drop(key);return;
            }
            remote.add(key);codecs.set(key,createDelta());
            codecs.get(key).send(key,snapshot()(key),link);
          }else if(remote.has(key)){
            if(m.kind==='bye'){remote.delete(key);codecs.delete(key);owner.disconnect(key,true);link.drop(key);}
            if(m.kind==='resync')codecs.set(key,createDelta());
            if(m.kind==='input'&&m.round===round)owner.input(key,m);
          }
        }else if(m.kind==='denied'||m.kind==='end')quit(m.kind==='end'?'房主已解散房间':m.reason);
        else if(m.kind==='state'||m.kind==='delta'){
          const frame=decoder.read(m);
          if(frame){recovering=false;apply(frame);}
          else if(!recovering)recovering=link.send('host',{kind:'resync'});
        }
      },
      onClose:key=>{
        if(!active||wire!==link)return;
        if(host){codecs.delete(key);if(remote.delete(key))owner.disconnect(key);}
        else{
          connected=false;ops=[];seatPending=reloadPending=hatchPending=0;dx=dy=0;release();paint();
          if(ready)ui.toast('连接中断，正在重连',2);
        }
      }
    });
    link=wire;
    if(owner)apply(structuredClone(snapshot()('host')));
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
    const k=s.kit;
    if(armed(s)){
      stepSight(k,dt);
      k.kick=Math.max(0,k.kick-dt*kickRecovery(k.slots[k.active]));
    }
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
    if(k.ammo&&!k.delay&&armed(s)&&!previewShot){
      const type=k.slots[k.active];
      kick(s,type);k.kick=1;
      previewShot={type,seq:seq+1,deadline:performance.now()+550,count:s.kick.hand.count};
      audio.play(type);
    }
    if(interruptReload(s,false))reloadPending=seq+1;
  },()=>!s.kit.ammo&&!s.kit.reload&&reserve(s.kit)>0);
  el('crewBadge').onclick=open;
  el('makeCrew').onclick=()=>connect(true);
  el('joinCrew').onclick=()=>connect(false);
  el('crewToggle').onclick=()=>command('cease');
  el('roomKey').oninput=()=>{el('joinCrew').disabled=!rawCode();};
  el('roomKey').oninput();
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
  el('copyCode').onclick=()=>privateRoom?copy(token,'邀请已复制'):copy(code.toUpperCase(),'房间码已复制');
  function key(e){
    if(!panel.hidden){
      if(e.code==='Escape'&&!e.repeat){e.preventDefault();if(ready&&connected)play();else if(ready)el('crewBack').click();else quit();}
      if(e.code==='Enter'&&!active&&!e.isComposing&&e.target?.tagName==='INPUT'){e.preventDefault();if(e.target===el('roomKey'))connect(false);else el('roomKey').focus();}
      return true;
    }
    return ready&&!connected&&e.code!=='Escape';
  }
  addEventListener('pagehide',()=>{if(active)quit();});
  return {key,open,command,advance,frame,quit,regroup,get ownsRoom(){return !!owner;},get active(){return active;},refreshKeys(){stamp='';paint();},get ready(){return ready;},get hosting(){return hosting&&connected;},get opened(){return !panel.hidden;},
    start:()=>{if(initial||new URLSearchParams(location.search).get('map')==='coop')open();}};
}
