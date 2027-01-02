import {cutting} from './wire.js';
import {signalAt} from './escapeMission.js';
import {gunStatus} from './vehicleFeel.js';
import {instruments} from './instruments.js';
import {isCan,tankCapacity,visibleFuel} from './fuel.js';
import {compass} from './compass.js';
import {targets,trackName,wrenchHint,trackHit} from './repair.js';
import {visibleHull} from './health.js';
import {paintOptic} from './optic.js';
import {nearBench} from './drill.js';
import {armed,sightLabel,hasOptics,kitNames,reserve,isGun,isAutomatic,gunOnRack,ammoFor,magSize,reloadPeriod,slotCount} from './kit.js';
import {signal,stations,channelName} from './intel.js';
import {rotate,maxReach} from './walk.js';
import {crouchKey} from './movement.js';
import {itemName,isRound} from './cargo.js';
import {ammoName,rad,heading,workNames} from './sim.js';
const el=id=>document.getElementById(id);
const paths={
  driver:'M16 28a12 12 0 1 1 0-24 12 12 0 1 1 0 24Zm0-9a3 3 0 1 1 0-6 3 3 0 1 1 0 6Zm-3-4-9-2m15 2 9-2M16 19v9',
  machine:'M5 25h4V12L7 6 5 12Zm9 0h4V12l-2-6-2 6Zm9 0h4V12l-2-6-2 6ZM5 21h4m5 0h4m5 0h4',
  cannon:'M16 26a10 10 0 1 1 0-20 10 10 0 1 1 0 20Zm0-24v9m0 10v9M2 16h9m10 0h9',
  inside:'M4 11V5h6m12 0h6v6m0 10v6h-6m-12 0H4v-6M9 16h14m-7-5v10',
  outside:'M2 16Q16-3 30 16 16 35 2 16ZM21 16a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  sound:'M4 12h6l7-6v20l-7-6H4zM21 11q5 5 0 10M25 7q9 9 0 18',
  mute:'M4 12h6l7-6v20l-7-6H4zM22 13l7 7m0-7-7 7',
  reset:'M5 5v9h9M5 14a11 11 0 1 1 2 9',
};
function icon(which){return '<svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[which]+'"/></svg>';}
const names={canA:itemName('canA'),canB:itemName('canB'),canRack:'油桶架',filler:'加油口',chart:'战地态势图',armory:'车载枪架',mag:'手枪弹匣',ammo:'弹药补给盒',drive:'驾驶台',forward:'油门踏板',brake:'制动踏板',left:'左转向杆',right:'右转向杆',ignition:'点火开关',mg:'车首机枪',trigger:'扳机',belt:'弹带箱',scope:'主炮瞄具',gun:'炮塔控制台',fire:'击发钮',traverse:'回转手轮',elevate:'俯仰手轮',observe:'车长观察镜',radio:'车载电台',channel:'调频旋钮',mic:'话筒',power:'电台电源',rack:'备用弹架',breech:'炮尾',wrench:'扳手',lamp:'舱灯',hatch:'舱盖',tools:'维修工具箱'};
const stationsArt=['','driver','machine','cannon','outside'];
const namesByMode=['步行','驾驶台','车首机枪','主炮瞄具','车长观察镜'];
export function actionText(id,s,near){
  const slot=id.startsWith('slot')?s.slots[+id[4]]:undefined;
  const name=slot!==undefined?(slot?ammoName(slot):'空弹位'):kitNames[id]||names[id]||itemName(s.loose.find(x=>x.id===id)?.type);
  if(!near||id==='armory'||s.range?.run&&(id==='mag'||id==='ammo'))return '';
  if(s.range?.run&&!s.holding){
    if(['mic','channel','radio','power'].includes(id))return '';
    const msg={rack:'左键 · 从回收箱补充弹架',
      tools:'左键 · 取扳手'};
    if(msg[id])return msg[id];
  }
  if(s.holding){
    if(isCan(s.holding)){
      if(id==='canRack'||isCan(id))return '左键 · 放回'+itemName(s.holding);
      if(id==='filler')return s.cans[s.holding]>0?'按住左键 · 加油':s.range?.run?'空桶 · 搜索废弃坦克':'空桶 · 放回架上后按 F 补满';
      return '';
    }
    if(isRound(s.holding)&&id.startsWith('slot'))return slot?'弹位已占用':'左键 · 放回弹架';
    if(isRound(s.holding)&&id==='breech')return s.loaded?'炮膛已满':'按住左键 · 推弹入膛';
    if(s.holding==='wrench'&&id==='tools')return '左键 · 挂回扳手';
    return '';
  }
  if(isCan(id))return '左键 · 拿起'+name+'　'+canLabel(s.cans[id]);
  if(id==='canRack')return s.range?.run?'':'F · 补满油桶';
  if(id==='filler')return '先从油桶架取油桶';
  if(isGun(id))return gunOnRack(s,id)?'左键 · '+kitNames[id]:'';
  if(id.startsWith('loose')||id==='wrench')return '左键 · 拿起'+name;
  if(id.startsWith('slot'))return slot?'左键 · 拿起'+name:'空弹位';
  if(id==='hatch')return 'E · 出舱';
  if(id==='chart')return 'M · 地图';
  if(id==='breech'&&!s.loaded)return '空膛 · 到左侧弹架取弹';
  if(id==='tools'&&s.fault)return wrenchHint(s);
  const verb={drive:'驾驶',ignition:s.engine?'熄火':'启动引擎',left:'向左转',right:'向右转',
    forward:'前进',brake:'制动',mg:'接手机枪',belt:'换弹带',trigger:'连射',
    scope:'主炮瞄准',gun:'接管主炮',fire:'开火',traverse:'旋转炮塔',elevate:'调节俯仰',
    mag:'拿弹匣',ammo:'补满弹药',radio:s.radio?'关闭电台':'开启电台',channel:'调频',
    mic:s.intel.known.includes(s.channel)?'呼叫增援':'请求通报',power:s.radio?'关闭电台':'开启电台',observe:'使用观察镜',
    breech:'取回'+ammoName(s.round),tools:'模拟履带故障',
    lamp:s.lights?'关灯':'开灯',rack:'补满弹架'}[id];
  if(!verb)return name||'';
  const button=['left','right','forward','brake','trigger'].includes(id)?'按住左键':
    ['traverse','elevate'].includes(id)?'拖动':'左键';
  return button+' · '+verb;
}
export function atDesk(walk,s){
  if(s.seat||s.external||s.climb||s.holding||s.motion||s.work||Math.abs(walk.p.pitch)>1.05)return '';
  const q=rotate(walk.p,-s.turret),yaw=walk.p.yaw-s.turret;
  function faces(x,z){
    const dx=x-q.x,dz=z-q.z,len=Math.hypot(dx,dz);
    return len<maxReach&&(dx*Math.sin(yaw)-dz*Math.cos(yaw))>len*.68;
  }
  if(faces(-.78,.56)&&walk.p.pitch<-.17)return 'tools';
  if(faces(.03,1.04)&&walk.p.pitch<(walk.body?.crouched?-.025:-.35))return 'fuel';
  if(faces(0,1.11))return 'radio';
  if(faces(1.075,.18))return 'armory';
  return '';
}
const canLabel=n=>n>0?Math.max(.1,Math.round(n*10)/10)+' L':'空桶';
const jerryArt='<path fill="#b8b85f" d="M17 11V5h14v6h4l4 4v19H12V12z"/><path fill="#233932" d="M20 7h8v4h-8z"/><path d="M12 10l4-3 3 4-4 3z" fill="#ec8436"/><path d="M14 16h23M16 19l18 12M34 19 16 31" fill="none" stroke="#506139"/><path d="M25 18q-9 11 0 11t0-11" fill="#ffbd41"/>';
const shellIcon=color=>'<g transform="rotate(32 25 20)"><path d="M20 13Q20 6 25 2Q30 6 30 13Z" fill="'+color+'"/><path d="M20 13h10l2 20H18Z" fill="#e9ad46"/><path d="M17 31h16v4H17Z" fill="#f7d17a"/><path d="M22 15v14" stroke="#ffe4a4"/></g>';
const itemArt={canA:jerryArt,canB:jerryArt,
  AP:shellIcon('#ef6b47'),HE:shellIcon('#94b66b'),
  wrench:'<path fill="#cfdbd2" d="M39 6l-6 6-4-1-1-4 6-6Q21 0 22 13L11 24Q2 25 6 33Q12 40 18 30L29 19Q41 19 39 6Z"/><circle cx="12" cy="30" r="2" fill="#253634"/><path stroke="#6a827a" d="M16 26l10-10"/>',
  // Small, high-contrast side profiles for the belt. Keep the long guns
  // horizontal so the slot number and reserve count remain clear.
  pistol:'<path fill="#c0d2c9" d="M14 10h2V8h3v2h21V8h2v2h2v7H28l-3 4h-4l-2 9H9l4-12-2-3z"/><path d="M15 19h6l-3 10h-6z" fill="#dc9252"/><path d="M22 23h5l2-6M17 11l-1 4m4-4-1 4m3-4-1 4" fill="none"/>',
  pistol2:'<path fill="#fff1ce" d="M9 10h3V8h4v2h23V8h3v3l5 2v5H31v3h-6l-3 10H8l5-12-5-2z"/><path d="M13 20h10l-3 9H10z" fill="#605649"/><path d="M10 15h36M15 11l-2 4m5-4-2 4m5-4-2 4m13-4v4M24 24q5 4 7-3" fill="none"/>',
  smg:'<path fill="#e5a260" d="M2 19l12-3h7v6h-5l-3 2-11 4zM17 21h5l-2 7h-5zM33 17h8v5h-8z"/><path fill="#c0d2c9" d="M16 14h2v-2h3v2h12v2h13v-2h2v5H32v2h-1v9h-5v-9H16z"/><path d="M22 24h4M16 18h16" fill="none"/>',
  rifle:'<path fill="#c0d2c9" d="M6 18h40v-2h2v5H6zm10-5v-2h4v1h7v-1h5v5h-5v-1h-7v1h-4zM20 15h2v3h-2zm6 0h2v3h-2z"/><path fill="#e5a260" d="M2 19h38v3H25l-2 2h-5l-4-2-12 5z"/><path d="M16 23q1 4 4 1" fill="none"/>',
  r99:'<path fill="#c0d2c9" d="M9 15h3v-3h10v3h18v7h-5l-2 5h-6l2-5h-8l-2 8h-6l2-9H9z"/><path fill="#e5a260" d="M12 19h6l-2 14h-6z"/><path fill="#526366" d="M32 13h10v7H32z"/><path d="M19 19h12M7 22h7" fill="none"/>',
  ak47:'<path fill="#e5a260" d="M2 20h10l4-3h8v6h-6l-2 2-5 1-9 4zm35 0h13v5H37zM18 25h6l-3 11h-6z"/><path fill="#c0d2c9" d="M12 15h26v3H21v2h21v-2h2v5H26l-3 4h-5v-7H12zm28-3v2h2v-2z"/><path d="M29 18q5 14 12 8M38 15h4" fill="none"/>',
  pulse:'<path fill="#cca6ff" d="M2 14H12L19 11H30V14H42V17H49V21H37L32 25H24L21 33H15L17 23H12L2 27Z"/><path d="M7 18H17L22 15H31L27 18H37M27 24L33 31" stroke="#cbff76" stroke-width="3" fill="none"/>',
  forge:'<path fill="#ffa357" d="M1 16H19V13H31V16H46V25H23L20 33H13L16 23H9L1 27Z"/><path d="M29 18V23M33 18V23M37 18V23" stroke="#542923" stroke-width="2.5"/><circle cx="26" cy="26" r="5" fill="#f17241"/>',
  halo:'<path fill="#b5e9ff" d="M1 17H38V19H49V22H27L25 30H20V23H15L13 29H9L10 24L1 27ZM14 11H28V9H33V16H27V14H14Z"/><path fill="#ffc876" d="M9 18H25L20 21H6Z"/>',
  mag:'<g transform="rotate(17 24 19)"><path fill="#526366" d="M17 8h13v24H17z"/><path fill="#9cad9f" d="M15 30h17v4H15z"/><path fill="#ffbe52" d="M17 7l2-3h10v4H17z"/><path d="M20 13h6m-6 5h6m-6 5h6" stroke="#ffd167" stroke-width="2"/></g>'
};
export function panel(s,walk,audio){
  const dashboard=instruments(s);
  const updateTape=compass(el('tape'));
  const belt=el('belt'),magazine=document.createElement('div');
  magazine.id='magazine';
  magazine.hidden=true;
  magazine.innerHTML='<div><span id="gunLabel"></span><span id="selector"></span><i></i></div><strong id="loadedAmmo"></strong><span id="reserveAmmo"></span>';
  belt.after(magazine);
  let beltKey='';
  const pockets=Array.from({length:slotCount},(_,i)=>{
    const cell=document.createElement('div');
    cell.innerHTML='<em>'+(i+1)+'</em><svg viewBox="0 0 50 39" aria-hidden="true"></svg><small></small>';
    belt.append(cell);return cell;
  });
  function paintKit(sidearm,drill){
    const k=s.kit,key=[...k.slots,...k.rounds,...Object.values(k.loaded),k.active,sightLabel(k),k.ammo,reserve(k),s.cans.canA,s.cans.canB,!!k.reload,!!s.climb,s.seat,s.external,!!sidearm,!!drill].join('|');
    if(beltKey===key)return;
    beltKey=key;
    belt.hidden=!!s.seat||!!s.climb;
    magazine.hidden=!sidearm;
    if(sidearm){
      const gun=k.slots[k.active],spare=drill?'∞':reserve(k),capacity=magSize(gun);
      belt.dataset.rounds=drill?'∞':k.ammo+' / '+spare;
      const sight=sightLabel(k);
      set('gunLabel',kitNames[gun]+(sight?' · '+sight:''));
      set('selector',gun==='pulse'?'三连发':gun==='forge'?'霰弹':k.reload?'换弹中':isAutomatic(gun)?'全自动':gun==='rifle'?'栓动':'半自动');
      magazine.style.setProperty('--round',100/capacity+'%');
      set('loadedAmmo',drill?'∞':String(k.ammo));
      set('reserveAmmo',drill?'':'/ '+spare);
      magazine.classList.toggle('low',k.ammo<=Math.max(1,Math.floor(capacity*.2)));
      magazine.style.setProperty('--ammo',k.ammo/capacity*100+'%');
    }else delete belt.dataset.rounds;
    pockets.forEach((c,j)=>{
      const item=k.slots[j],qty=isCan(item)?(s.cans[item]===0?'空':Math.ceil(s.cans[item])+'L'):isGun(item)?drill?'∞':ammoFor(k,item):item==='mag'?k.rounds[j]:null;
      c.className=(item?'packed':'')+(j===k.active?' selected':'');
      if(c.dataset.item!==(item||'')){
        c.dataset.item=item||'';
        c.children[1].innerHTML=itemArt[item]||'';
      }
      c.children[2].textContent=qty??'';
      c.setAttribute('aria-label',(j+1)+' '+(kitNames[item]||'空格')+(qty!==null?' '+qty+(isCan(item)?'':' 发'):''));
    });
  }
  function paintRadio(near){
    const i=s.intel,u=i.support,box=el('transceiver');
    box.hidden=!near;
    if(s.range?.run){
      el('dispatch').hidden=true;box.hidden=true;
      return;
    }
    if(near){
      const linked=i.known.includes(s.channel);
      const caption=s.radio&&linked?signal(s):channelName(s.channel)+' · '+(!s.radio?'已关机':s.transmit?'正在呼叫':'接收中');
      if(box.querySelector('b').textContent!==caption){
        box.querySelector('b').textContent=caption;
        box.querySelector('span').textContent=s.radio?format('B '+(linked?'呼叫增援':'请求通报')):'';
      }
      box.querySelector('i').style.width=(s.radio?100*(1-i.listen/1.15):0)+'%';
    }
    el('dispatch').hidden=!u||s.seat>1||!!s.climb;
    if(u)set('dispatch',stations[u.id].name+'班  ·  '+(u.arrived?'已抵达':'增援 '+Math.ceil(u.eta)+' s'));
  }
  let last='',until=0;
  let format=String;
  function bindings(input){
    format=input.hint;last='';
    pockets.forEach((cell,i)=>cell.firstElementChild.textContent=input.cap('Digit'+(i+1)));
    for(const key of document.querySelectorAll('#moodKey,#guideKey kbd,#mapKey kbd,#locker .lockerFoot kbd')){
      key.dataset.default??=key.textContent;key.textContent=format(key.dataset.default);
    }
    el('moodKey').title=format('按住 Q 选动作');
  }
  const shortcuts=[
    [['WASD','走动'],[crouchKey,'蹲起'],['左键','操作设备'],['M','地图']],
    [['W S','前进 / 倒车'],['A D','转向'],['空格','制动'],['R','发动机启停']],
    [['鼠标','转向'],['空格','连射'],['R','换带'],['Z','变倍'],['C','回正']],
    [['鼠标','瞄准'],['左键','开火'],['Z','变倍'],['C','回正']],
    [['鼠标','环视'],['F','炮塔对准视线'],['空格','呼叫'],['Q / R','调频']],
    [['WASD','走动'],[crouchKey,'蹲起'],['Shift','跑步'],['空格','跳跃'],['E','车侧进舱']]
  ];
  function toast(msg,duration=2.25){
    until=msg?s.time+duration:0;el('toast').textContent=format(msg);el('toast').hidden=!msg;
  }
  function set(id,val){const t=el(id);if(t.textContent!==val)t.textContent=val;}
  function showFault(){
    const fault=el('fault');
    fault.hidden=!s.fault||!!s.climb||s.seat>1;
    if(fault.hidden)return;
    const slot=s.kit.slots.indexOf('wrench');
    const hint=s.holding==='wrench'?'按 1–4 收好扳手':wrenchHint(s);
    let line=hint;
    if(s.external){
      if(s.work==='repair')line=cutting(s)?'拆网中':'正在检修';
      else if(s.holding&&s.holding!=='wrench')line='先按 1–4 收起物品';
      else if(slot>=0||s.holding==='wrench'){
        const hit=trackHit(s);
        if(!hit?.near)line='前往'+hit.location;
        else if(slot>=0)line=hint;
        else line=hit.aimed?'按住左键维修':'对准发亮的检修点';
      }
    }else if(s.seat)line='右键离座后检修';
    else if(atDesk(walk,s)==='tools'&&slot<0&&!s.loose.some(o=>o.type==='wrench'))line='左键拿扳手 · 1–4 收好';
    else if(isRound(s.holding))line='收好手中炮弹';
    else if(slot>=0)line='按 E 出舱检修';
    else if(s.holding==='wrench'&&!s.kit.slots.includes(null))line='物品栏已满 · 腾出一格';
    const update=(e,text)=>{if(e.textContent!==text)e.textContent=text;};
    const waiting=targets(s),target=trackHit(s)||waiting[0];
    update(fault.querySelector('b'),!s.external&&waiting.length>1?'待修模块 × '+waiting.length:target.name+(s.damage[target.id]?'损坏':'受损'));
    update(fault.querySelector('span'),format(line));
  }
  function gauge(id,value){
    const root=el(id);
    if(value===null){
      if(!root.hidden){
        root.hidden=true;root.querySelector('b').textContent='';
        root.querySelector('span').style.width='';
      }
      return;
    }
    const label=root.querySelector('b');
    if(!root.hidden&&root.classList.contains('full')===(value===100)&&label.textContent===String(value))return;
    root.hidden=false;label.textContent=value;
    root.querySelector('span').style.width=value+'%';
    root.classList.toggle('low',value<=25);root.classList.toggle('full',value===100);
  }
  function fuelGauge(){
    const level=visibleFuel(s),meter=el('fuelMeter');
    // No cached value, low light, or needle angle survives leaving the controls.
    if(level===null){
      if(!meter.hidden){
        meter.hidden=true;meter.className='';
        set('litres','');set('fuelLabel','');el('pointer').removeAttribute('transform');
      }
      return;
    }
    meter.hidden=false;
    meter.className=level<=0?'dry':level<=15?'reserve':'';
    set('fuelLabel',level<=0?'燃油耗尽':level<=15?'油量低':'燃油');
    set('litres',(level>0?Math.max(.1,level).toFixed(1):'0.0')+' L');
    el('pointer').setAttribute('transform','rotate('+(-61+122*level/tankCapacity)+' 48 44)');
  }
  function paint(look){
    dashboard.update();fuelGauge();
    gauge('life',s.hp);gauge('hull',visibleHull(s));
    const drill=s.range?.drill;
    el('game').classList.toggle('practice',!!drill);
    el('drillScore').hidden=!drill;
    el('drillLife').hidden=!drill||!!s.hp;
    const confirm=drill||s.kit;
    el('drillMark').hidden=!confirm.marker||!s.hp||!s.external;
    el('drillMark').classList.toggle('lethal',!!confirm.lethal);
    if(drill){
      set('drillHits',drill.hits+' / '+drill.shots);
      set('drillPercent',drill.shots?Math.round(100*drill.hits/drill.shots)+'%':'—');
      set('drillKills',String(drill.kills));

      if(!s.hp)set('drillClock',Math.ceil(drill.revive||2.4)+' 秒后回到射击线');
    }
    el('med').hidden=!!drill||!!s.hp||!!s.bandage;
    if(s.range?.run&&!s.hp){
      el('med').querySelector('strong').textContent=s.range.run.failed?'全员倒地 · 撤离失败':'需要队友急救';
      el('med').querySelector('span').textContent=s.range.run.failed?'Esc 返回主菜单':format('队友靠近后按住 Y 包扎');
    }
    el('hurt').style.opacity=Math.max(s.hurt,s.external?0:(s.range?.hitFlash||0)*.52,s.hp===0?.85:s.hp<=25?.36:0);
    paintOptic(el('fieldOptic'),s);
    el('moodKey').hidden=!!s.seat||!!s.climb||atDesk(walk,s)==='radio';
    showFault();
    const desk=walk.exiting?'':atDesk(walk,s);
    const sidearm=armed(s);
    paintKit(sidearm,drill);paintRadio(desk==='radio');
    const benchReady=nearBench(s)&&s.kit.aim<.12&&!s.inspection;
    const key=[desk,benchReady,sidearm,!!s.melee,!!s.range,!!s.range?.combat,!!s.range?.ceasefire,!!drill,s.seat===1&&s.fuel===0,isCan(s.holding)&&s.cans[s.holding]===0,s.kit.active,s.hp,!!s.bandage,s.fault,...s.kit.slots,s.seat,s.external,s.holding,s.work,s.hatch,!!s.climb,audio.muted,look].join('|');
    if(last!==key){
      last=key;
      el('optic').hidden=s.seat<3;el('optic').className=s.seat===3?'gun':'commander';
      el('keys').hidden=!!s.climb;
      el('guideKey').hidden=!!s.climb||!s.hp||!!s.bandage;
      set('guideLabel',desk==='tools'?'工坊':'操作');
      el('sound').innerHTML=icon(audio.muted?'mute':'sound');el('reset').innerHTML=icon('reset');
      el('instruments').hidden=!s.seat;
      el('game').dataset.station=s.seat;
      el('traverse').hidden=el('beltmeter').hidden=s.seat!==2;
      el('leave').hidden=s.external;
      const locked=look==='locked'||look==='free';
      el('game').dataset.look=look;
      el('dot').hidden=(s.external&&(!locked||(!sidearm&&!s.fault&&!s.holding)))||!!s.climb||(s.seat!==0&&(!locked||s.seat===2||s.seat===3));
      el('leave').querySelector('kbd').textContent='右键';
      el('capture').hidden=look!=='ready'||!!s.climb;
      set('capture',drill?'开始训练':s.range&&s.seat===3?'接管主炮':'点击环视');
      let hints=shortcuts[s.external?5:s.seat];
      if(s.seat===1&&s.fuel===0)hints=[['右键','离座'],['按住 Tab','找油桶架']];
      if(s.range&&s.seat===3)hints=[['左键','开火'],['R','穿甲弹'],['F','榴弹'],['Z','变倍'],['C','回正']];
      if(desk==='fuel')hints=[['左键','取油桶'],['F','补满油桶']];
      if(desk==='tools'){
        const kept=s.kit.slots.indexOf('wrench');
        hints=[kept<0?['左键','拿扳手']:[kept+1,'取扳手'],['1–4','收纳']];
        hints.unshift(['Tab','模块工坊']);
      }
      if(desk==='armory')hints=[['左键','取枪'],['1–4','选格'],['X','归还'],['E','出舱']];
      if(desk==='radio')hints=[['左键','开关电台'],['Q / R','调频'],['B','呼叫'],['M','地图']];
      if(s.external&&s.fault&&s.kit.slots.includes('wrench'))hints=[['WASD','走动'],[s.kit.slots.indexOf('wrench')+1,'取扳手'],['E','进舱']];
      if(sidearm)hints=[['左键',isAutomatic(s.kit.slots[s.kit.active])?'连射':'开火'],['右键','瞄准'],...(hasOptics(s.kit.slots[s.kit.active])?[['Z',s.kit.slots[s.kit.active]==='r99'?'切镜':'变倍']]:[]),['R','换弹'],['I','检视'],[s.kit.active+1,'收枪'],['E','进舱']];
      if(s.holding){
        hints=[[itemName(s.holding),''],['1–4','收纳']];
        if(!s.external&&isCan(s.holding)){
          if(s.cans[s.holding]>0)hints.push(['按住 Tab','找加油口'],['按住左键','加油']);
          else hints.push(['按住 Tab','找油桶架'],['左键','放回']);
          hints.push(['右键','放下']);
        }
        else if(!s.external)hints.push(['滚轮','调节距离'],['右键','放下'],isRound(s.holding)?['按住左键','推弹入膛']:['左键','挂回']);
        else if(s.holding==='wrench'&&s.fault)hints.push(['按住左键','维修']);
        else hints.push(['E','空手进舱']);
      }
      if(s.work==='refuel')hints=[['按住左键','持续加油'],['松开','停止']];
      if(s.work==='repair')hints=[['按住左键',cutting(s)?'拆网':'维修'],['松开','中断']];
      if(s.work==='load')hints=[['鼠标前推','加快装填'],['松开左键','收回炮弹']];
      if(!s.range?.run&&s.hp<100&&!s.climb&&!s.work&&!s.seat&&!s.holding)hints=s.hp?[['按住 Y','包扎'],...hints]:[['按住 Y','自救']];
      if(s.range?.run){
        hints=hints.filter(h=>!h[1].includes('补满')&&!h[1].includes('呼叫')&&!h[1].includes('调频'));
        if(desk==='radio')hints=[['B','联络总部'],['M','地图']];
        if(!s.seat&&!s.work&&s.hp&&desk!=='armory')hints.push(s.external?['G','搜刮 / 卸货']:['H','灭火 / 修灯'],['按住 Y','包扎队友']);
      }
      if(s.bandage)hints=[['松开 Y','中断包扎']];
      if(drill)hints=[...s.kit.slots.map((id,i)=>[String(i+1),kitNames[id]]),['G','选枪桌'],['滚轮','换枪'],['右键','瞄准'],...(hasOptics(s.kit.slots[s.kit.active])?[['Z','切镜']]:[]),['I','检视'],[crouchKey,'蹲下'],['按住 Y','包扎']];
      hints=hints.map(hint=>[...hint]);
      if(!drill&&!s.external&&!s.holding&&!s.work&&!s.bandage&&s.hp)hints.push(['E','出舱']);
      if(locked&&(!s.seat||look==='free'))hints=[...hints,['Esc','菜单']];
      if(s.seat===1)hints.push(['C','回正']);
      if(s.seat&&!hints.some(x=>x[1]==='离座'))hints.push(['右键','离座']);
      if(locked&&!s.external&&s.seat===2)hints[1]=['左键','连射'];
      if(!s.seat&&desk!=='radio'&&desk!=='armory'&&!s.work&&s.hp&&!s.bandage)hints.push(['按住 Q','动作']);
      const canSlash=s.external&&!s.work&&!s.bandage&&s.hp&&(!s.holding||s.holding==='wrench');
      if(canSlash)hints.push(['F','近战']);
      const shortcutsHTML=rows=>rows.map(([cap,desc])=>'<span><kbd>'+format(cap)+'</kbd>'+desc+'</span>').join('');
      el('keys').innerHTML=shortcutsHTML(hints.filter(([k,v],i)=>i===hints.findIndex(q=>q[0]===k&&q[1]===v)));
      // Keep only a next step visible. The full command list is momentary.
      let cue=[];
      if(s.seat===1&&!s.fuel)cue=[['右键','离座'],['按住 Tab','找油桶架']];
      else if(!s.seat&&!s.climb&&s.hp&&!s.work&&!s.bandage){
        if(isCan(s.holding)&&!s.external)cue=[['按住 Tab',s.cans[s.holding]?'找加油口':'找油桶架'],['1–4','收纳']];
        else if(s.holding&&!s.external)cue=[['1–4','收纳'],['右键','放下']];
        else if(desk==='fuel')cue=[['F','补满油桶']];
        else if(s.hp<100&&!s.holding)cue=[['按住 Y','包扎']];
        else if(sidearm)cue=[['R','换弹'],[s.kit.active+1,'收枪']];
      }
      if(desk==='armory')cue=[];
      if(drill&&s.hp&&!s.bandage&&!s.melee)cue=s.hp<100?[['按住 Y','包扎']]:sidearm?[]:[['1–4','装备']];
      if(sidearm&&s.hp===100)cue=[];
      if(benchReady)cue=[['G','选枪桌'],...cue];
      if(s.range?.run)cue=cue.filter(h=>!['包扎','补满油桶','归还装备'].includes(h[1]));
      el('cue').hidden=!cue.length;
      el('cue').innerHTML=shortcutsHTML(cue);
      el('mode').innerHTML=s.seat?icon(stationsArt[s.seat])+namesByMode[s.seat]:'';
    }
    el('game').classList.toggle('aiming',!!(sidearm&&s.kit.aim>.6));
    el('game').classList.toggle('outside',s.external);
    const dot=el('dot');
    const weapon=s.kit.slots[s.kit.active];
    // The laser shares the hip centre. Let each optic take over without
    // stacking a second white dot or aiming lines on its glass.
    const blend=['r99','ak47','pulse','halo','forge'].includes(weapon)?Math.max(0,1-2.6*s.kit.aim):1-s.kit.aim;
    dot.style.opacity=s.inspection?0:sidearm?blend*(s.kit.reload?.24:1):1;
    dot.classList.toggle('laserHip',!!sidearm&&weapon==='ak47'&&!s.kit.reload);
    dot.classList.toggle('sight',sidearm);
    if(sidearm){
      const k=s.kit,v=s.outdoor;
      const base={smg:6,rifle:4,pistol:5,pistol2:6,r99:4.5,ak47:7.5,pulse:5,forge:12,halo:4}[k.slots[k.active]];
      const move=v?.airborne?7:Math.min(5,(v?.moveSpeed||0)*1.12);
      const gap=(base+move+9*k.kick+3*(s.kick?.burst||0))*(1-.58*k.aim);
      dot.style.setProperty('--gap',Math.round(gap*2)*.5+'px');
    }
    if(s.time>=until||s.range?.goalReached||s.range?.run?.failed)el('toast').hidden=true;
    // While driving, the dashboard carries only gauges. Show one exit
    // action after braking. The complete command list belongs to Tab.
    el('exitSeat').hidden=!s.seat||!s.hp||!!s.climb||!!s.work||Math.abs(s.speed)>.01||
      !!s.range?.goalReached||s.zoom||!!s.fault||!!s.range?.run?.fire;
    const alert=el('battleAlert'),r=s.range;
    const statusLine=r?.goalReached?'':s.external&&r?.run?.fire?'舱内起火':r?.ceasefire?'停火':r?.warning;
    alert.hidden=!r?.combat||!statusLine||!s.hp||!s.combatLive;
    if(!alert.hidden){
      set('battleAlert',statusLine);
      alert.classList.toggle('hold',!!r.ceasefire);
    }
    const breech=el('gunState');
    breech.hidden=s.seat!==3||s.external||!!s.climb||!s.hp;
    if(!breech.hidden){
      set('gunState',gunStatus(s));
      breech.classList.toggle('ready',!!s.loaded&&!s.damage.barrel&&s.gunDelay<=0);
    }
    const contact=el('contact');
    contact.hidden=!s.range||!!s.climb||(!s.range.timeout&&!(s.seat===3&&!s.loaded&&!s.damage.barrel));
    if(!contact.hidden){
      set('contact',s.range.timeout?s.range.feedback:s.slots.some(Boolean)?format('R 穿甲弹　F 榴弹'):'弹架已空 · 右键离座补给');
      contact.classList.toggle('next',!s.range.timeout);
    }
    const posture=s.seat||s.climb?'':walk.body.status();
    el('stance').classList.toggle('blocked',!!walk.body.waiting);
    el('stance').hidden=!posture;
    if(posture)set('stance',format(posture));
    const relative=s.external?s.outdoor.yaw:s.seat===2?s.lookX:s.seat===3?s.turret:s.seat===4?s.lookX+s.turret:walk.view.yaw;
    updateTape(s.yaw+relative);
    const dir=['车首','右舷','车尾','左舷'][((Math.round(relative/(Math.PI/2))%4)+4)%4];
    set('sector',s.external?'车外':dir);set('degrees',heading(s.yaw+relative)+'°');
    const status=[ '', (s.engine?'发动机运转':'已熄火')+'　'+Math.round(s.speed*3.6)+' km/h',
      s.damage.mg?'机枪损坏':s.mgReload?'换带中':s.belt+' / 100 发',
      s.damage.barrel?'炮管损坏':ammoName(s.round)+'　'+heading(s.turret)+'°　'+(s.pitch/rad).toFixed(1)+'°',
      'CH 0'+s.channel+'　'+(!s.radio?'关机':s.transmit?'发送中':s.intel.listen?'收听中':s.intel.known.includes(s.channel)?stations[s.channel].name+'班':'待机') ];
    if(r?.run)status[4]=signalAt(s)>=0?'信号稳定 · B 联络总部':'无信号 · 寻找黄旗天线';
    set('gauge',status[s.seat]);
    if(s.seat===2){
      const az=Math.round(s.lookX/rad),elv=Math.round(s.lookY/rad);
      set('traverse',(az===0?'正前':(az>0?'右 ':'左 ')+Math.abs(az)+'°')+'  /  '+(elv>0?'+':'')+elv+'°');
      el('beltmeter').style.setProperty('--remaining',s.belt+'%');
      el('beltmeter').classList.toggle('low',s.belt<20);
    }
    const busy=s.work||s.mgReload||s.kit.reload||s.bandage;
    el('work').hidden=!busy;
    if(busy){
      set('worktitle',s.work==='refuel'?'正在加油　'+itemName(s.holding)+' 剩 '+canLabel(s.cans[s.holding]):s.bandage?format(s.range?.run?'包扎队友 · 按住 Y':s.hp?'包扎中 · 按住 Y':'自救中 · 按住 Y'):s.work==='repair'?(cutting(s)?'拆除铁丝网':'修复'+trackName(s))+'　'+Math.floor(s.progress*100)+'%':s.work?workNames[s.work]:s.mgReload?'正在换带':kitNames[s.kit.slots[s.kit.active]]+' · 换弹中');
      el('work').lastElementChild.style.width=100*(s.bandage?s.bandage/2:s.work?s.progress:s.mgReload?1-s.mgReload/1.4:1-s.kit.reload/reloadPeriod(s.kit))+'%';
    }
  }
  function hint(msg,x,y){
    const h=el('hint');
    h.hidden=!msg;if(!msg)return;
    const formatted=format(msg);
    if(h.dataset.message!==formatted){
      h.dataset.message=formatted;
      const m=/^(按住左键|左键|右键|拖动|[A-Z0-9]|Tab|Shift|空格) · (.+)$/.exec(formatted);
      if(m){
        const key=document.createElement('kbd');key.textContent=m[1];h.replaceChildren(key,m[2]);
      }else h.textContent=formatted;
    }
    if(['free','locked'].includes(el('game').dataset.look))return;
    h.style.left=Math.max(6,Math.min(innerWidth-h.offsetWidth-8,x+15))+'px';
    h.style.top=Math.max(4,Math.min(innerHeight-h.offsetHeight-10,y+21))+'px';
  }
  return {paint,toast,hint,bindings,format:text=>format(text)};
}
