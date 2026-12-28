import {compass} from './compass.js';
import {trackName,wrenchHint,trackHit} from './repair.js';
import {armed,kitNames,reserve} from './kit.js';
import {signal,stations,channelName} from './intel.js';
import {rotate,maxReach} from './walk.js';
import {crouchKey} from './movement.js';
import {itemName,isRound} from './cargo.js';
import {ammoName,rad,heading,workNames} from './sim.js';
const el=id=>document.getElementById(id);
const paths={
  inside:'M4 11V5h6m12 0h6v6m0 10v6h-6m-12 0H4v-6M9 16h14m-7-5v10',
  outside:'M2 16Q16-3 30 16 16 35 2 16ZM21 16a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  sound:'M4 12h6l7-6v20l-7-6H4zM21 11q5 5 0 10M25 7q9 9 0 18',
  mute:'M4 12h6l7-6v20l-7-6H4zM22 13l7 7m0-7-7 7',
  reset:'M5 5v9h9M5 14a11 11 0 1 1 2 9',
};
function icon(which){return '<svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[which]+'"/></svg>';}
const names={chart:'战地态势图',armory:'随身枪架',pistol:'M1911 手枪',mag:'备用弹匣',ammo:'弹药补给盒',drive:'驾驶台',forward:'油门踏板',brake:'制动踏板',left:'左转向杆',right:'右转向杆',ignition:'点火开关',mg:'车首机枪',trigger:'扳机',belt:'弹带箱',scope:'主炮瞄具',gun:'炮塔控制台',fire:'击发钮',traverse:'回转手轮',elevate:'俯仰手轮',observe:'车长观察镜',radio:'车载电台',channel:'调频旋钮',mic:'话筒',power:'电台电源',rack:'备用弹架',breech:'炮尾',wrench:'扳手',lamp:'舱灯',hatch:'舱盖',tools:'维修工具箱'};
const namesByMode=['步行','驾驶台','车首机枪','主炮瞄具','车长观察镜'];
export function actionText(id,s,near){
  const slot=id.startsWith('slot')?s.slots[+id[4]]:undefined;
  const name=slot!==undefined?(slot?ammoName(slot):'空弹位'):names[id]||itemName(s.loose.find(x=>x.id===id)?.type);
  if(!near)return '走近 · '+name;
  if(s.holding){
    if(isRound(s.holding)&&id.startsWith('slot'))return slot?'这里已有炮弹':'左键 · 放回弹架';
    if(isRound(s.holding)&&id==='breech')return s.loaded?'炮膛已满':'按住左键 · 推入炮膛';
    if(s.holding==='wrench'&&id==='tools')return '左键 · 挂回扳手';
    return '';
  }
  if(id.startsWith('loose')||id==='wrench')return '左键 · 拿起'+name;
  if(id.startsWith('slot'))return slot?'左键 · 拿起'+name:'空弹位 · 点底座补给';
  const options={drive:s.seat===1?'移动鼠标环视':'接手驾驶',ignition:s.engine?'关闭发动机':'启动发动机',
    left:'按住左转',right:'按住右转',forward:'按住前进',brake:'按住制动',mg:s.seat===2?'单击试射':'操作机枪',belt:'更换弹带',trigger:'按住连射',
    scope:'使用瞄具',gun:'操作主炮',fire:'试射',traverse:'横向拖动',elevate:'上下拖动',
    chart:'展开地图 M',armory:'点选物品',pistol:s.kit.slots.includes('pistol')?'已入套':'拿取',
    mag:'拿取 7 发',ammo:'补满弹药',radio:s.radio?'关闭电台':'开启电台',channel:'点击或滚轮调频',mic:s.intel.known.includes(s.channel)?'呼叫增援':'请求通报',power:s.radio?'关闭':'开启',observe:'环视',
    breech:s.loaded?'取回'+ammoName(s.round):'空膛，向左下方找炮弹',tools:s.fault?wrenchHint(s):'模拟断履带',hatch:s.hatch?'爬出  /  F 关盖':'打开',
    lamp:s.lights?'关闭':'点亮',rack:'补满弹架'};
  return name+' · '+options[id];
}
export function atDesk(walk,s){
  if(s.seat||s.external||s.climb||s.holding||s.motion||s.work||Math.abs(walk.p.pitch)>1.05)return '';
  const q=rotate(walk.p,-s.turret),yaw=walk.p.yaw-s.turret;
  function faces(x,z){
    const dx=x-q.x,dz=z-q.z,len=Math.hypot(dx,dz);
    return len<maxReach&&(dx*Math.sin(yaw)-dz*Math.cos(yaw))>len*.68;
  }
  if(faces(-.78,.56)&&walk.p.pitch<-.17)return 'tools';
  if(faces(0,1.11))return 'radio';
  if(faces(1.075,.18))return 'armory';
  return '';
}
const shellIcon=color=>'<g transform="rotate(32 25 20)"><path d="M20 13Q20 6 25 2Q30 6 30 13Z" fill="'+color+'"/><path d="M20 13h10l2 20H18Z" fill="#e9ad46"/><path d="M17 31h16v4H17Z" fill="#f7d17a"/><path d="M22 15v14" stroke="#ffe4a4"/></g>';
const itemArt={
  AP:shellIcon('#ef6b47'),HE:shellIcon('#94b66b'),
  wrench:'<path fill="#cfdbd2" d="M39 6l-6 6-4-1-1-4 6-6Q21 0 22 13L11 24Q2 25 6 33Q12 40 18 30L29 19Q41 19 39 6Z"/><circle cx="12" cy="30" r="2" fill="#253634"/><path stroke="#6a827a" d="M16 26l10-10"/>',
  pistol:'<path fill="#627479" d="M6 11h34l4 5-2 4H17v4H8V19H4z"/><path fill="#c58248" d="M29 19h10l6 15H33z"/><path d="M21 20q0 9 10 6" fill="none"/><path d="M8 10h5v-2H8zM33 10h6v-2h-6z" fill="#d2d9d2"/><path d="M7 14h32" stroke="#ced5c6"/>',
  mag:'<g transform="rotate(17 24 19)"><path fill="#526366" d="M17 8h13v24H17z"/><path fill="#9cad9f" d="M15 30h17v4H15z"/><path fill="#ffbe52" d="M17 7l2-3h10v4H17z"/><path d="M20 13h6m-6 5h6m-6 5h6" stroke="#ffd167" stroke-width="2"/></g>'
};
export function panel(s,walk,audio){
  const updateTape=compass(el('tape'));
  let beltKey='';
  const pockets=Array.from({length:4},(_,i)=>{
    const cell=document.createElement('div');
    cell.innerHTML='<em>'+(i+1)+'</em><svg viewBox="0 0 50 39" aria-hidden="true"></svg><small></small>';
    el('belt').append(cell);return cell;
  });
  function paintKit(){
    const k=s.kit,key=[...k.slots,...k.rounds,k.active,k.ammo,!!k.reload,!!s.climb,s.seat,s.external].join('|');
    if(beltKey===key)return;
    beltKey=key;
    el('belt').hidden=!!s.seat||!!s.climb;
    pockets.forEach((c,j)=>{
      const item=k.slots[j],qty=item==='pistol'?k.ammo:item==='mag'?k.rounds[j]:null;
      c.className=(item?'packed':'')+(j===k.active?' selected':'');
      c.children[1].innerHTML=itemArt[item]||'';
      c.children[2].textContent=qty??'';
      c.setAttribute('aria-label',(j+1)+' '+(kitNames[item]||'空格')+(qty!==null?' '+qty+' 发':''));
    });
  }
  function paintRadio(near){
    const i=s.intel,u=i.support,box=el('transceiver');
    box.hidden=!near;
    if(near){
      const linked=i.known.includes(s.channel);
      const caption=s.radio&&linked?signal(s):channelName(s.channel)+' · '+(!s.radio?'电源关闭':s.transmit?'正在呼叫':'接收中');
      if(box.querySelector('b').textContent!==caption){
        box.querySelector('b').textContent=caption;
        box.querySelector('span').textContent=s.radio?'Q / R 调频　B '+(linked?'呼叫增援':'请求通报'):'点击电台开机';
      }
      box.querySelector('i').style.width=(s.radio?100*(1-i.listen/1.15):0)+'%';
    }
    el('dispatch').hidden=!u||s.seat>1||!!s.climb;
    if(u)set('dispatch',stations[u.id].name+'班  ·  '+(u.arrived?'已抵达':'增援 '+Math.ceil(u.eta)+' s'));
  }
  let last='',until=0,started=false;
  const shortcuts=[
    [['WASD','走动'],['T','电台'],['G','枪架'],['K','工具箱'],['J','机枪'],['M','地图']],
    [['W S','前进 / 倒车'],['A D','转向'],['空格','制动'],['E','启停']],
    [['鼠标','转向'],['空格','连射'],['R','换带'],['Z','变倍'],['C','回正']],
    [['鼠标','瞄准'],['单击','试射'],['Z','变倍'],['C','回正']],
    [['鼠标','环视'],['F','对准炮塔'],['空格','呼叫'],['Q R','调频']],
    [['WASD','走动'],[crouchKey,'蹲起'],['Shift','跑步'],['空格','跳跃'],['E','车侧上车']]
  ];
  function toast(msg,duration=2.25){
    until=msg?s.time+duration:0;el('toast').textContent=msg;el('toast').hidden=!msg;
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
      if(s.work==='repair')line='正在接合履带';
      else if(s.holding&&s.holding!=='wrench')line='先收好手中炮弹';
      else if(slot>=0||s.holding==='wrench'){
        const hit=trackHit(s);
        if(s.outdoor.x*s.faultSide<=0)line='绕到车身另一侧';
        else if(!hit?.near)line='靠近履带中段';
        else if(slot>=0)line=hint;
        else line=hit.aimed?'接头已对准':'对准亮起的接头';
      }
    }else if(s.seat)line='离开驾驶位检修';
    else if(isRound(s.holding))line='收好手中炮弹';
    else if(slot>=0)line='V 找舱盖 · 出舱检修';
    else if(s.holding==='wrench'&&!s.kit.slots.includes(null))line='物品栏已满 · 先腾出一格';
    const update=(e,text)=>{if(e.textContent!==text)e.textContent=text;};
    update(fault.querySelector('b'),trackName(s)+'损坏');
    update(fault.querySelector('span'),line);
  }
  function paint(look){
    showFault();
    const desk=atDesk(walk,s);
    paintKit();paintRadio(desk==='radio');
    const sidearm=armed(s);
    const key=[desk,sidearm,s.fault,...s.kit.slots,s.seat,s.external,s.holding,s.work,s.hatch,!!s.climb,audio.muted,look].join('|');
    if(last!==key){
      last=key;
      el('outside').innerHTML=icon('inside')+'<span>'+(s.external?'登车':'舱盖')+'</span><kbd>V</kbd>';
      el('outside').title=s.external?'登车提示 V':'寻找舱盖 V';
      el('optic').hidden=s.seat<3;el('optic').className=s.seat===3?'gun':'commander';
      el('keys').hidden=!!s.climb;
      el('outside').hidden=!!s.seat||!!s.climb;
      el('sound').innerHTML=icon(audio.muted?'mute':'sound');el('reset').innerHTML=icon('reset');
      el('instruments').hidden=!s.seat;
      el('game').dataset.station=s.seat;
      el('traverse').hidden=el('beltmeter').hidden=s.seat!==2;
      el('leave').hidden=s.external;
      const locked=look==='locked'||look==='free';
      el('game').dataset.look=look;
      el('dot').hidden=(s.external&&(!locked||(!sidearm&&!s.fault&&!s.holding)))||!!s.climb||(s.seat!==0&&(!locked||s.seat===2||s.seat===3));
      el('leave').querySelector('kbd').textContent=locked?'右键':'Esc';
      started||=locked||s.external||s.seat||!!s.holding||s.loaded;
      el('capture').hidden=look!=='ready'||!!s.climb;
      if(started)set('capture','点击恢复鼠标环视');
      let hints=shortcuts[s.external?5:s.seat];
      if(desk==='tools'){
        const kept=s.kit.slots.indexOf('wrench');
        hints=[kept<0?['左键','拿扳手']:[kept+1,'取扳手'],['1–4','收纳'],['V','舱盖']];
        if(!s.fault)hints.unshift(['F','模拟断带']);
      }
      if(desk==='armory')hints=[['左键','拿取'],['1–4','选格'],['X','归还'],['V','舱盖']];
      if(desk==='radio')hints=[['左键','操作'],['Q / R','调频'],['B','呼叫'],['M','展开地图']];
      if(s.external&&s.fault&&s.kit.slots.includes('wrench'))hints=[['WASD','走动'],[s.kit.slots.indexOf('wrench')+1,'取扳手'],['E','登车']];
      if(sidearm)hints=[['左键','试射'],['右键','瞄准'],['R','换弹'],[s.kit.active+1,'收枪'],['E','登车']];
      if(s.holding){
        hints=[[itemName(s.holding),''],['1–4','收纳']];
        if(!s.external)hints.push(['滚轮','伸缩'],['右键','放下'],isRound(s.holding)?['按住左键','推弹']:['左键','挂回']);
        else if(s.holding==='wrench'&&s.fault)hints.push(['按住左键','维修']);
        else hints.push(['收好后 E','登车']);
      }
      if(s.work==='repair')hints=[['按住左键','维修'],['松开','中断']];
      if(s.work==='load')hints=[['鼠标前推','加快装填'],['松开左键','收回炮弹']];
      hints=hints.map(hint=>[...hint]);
      if(locked&&(!s.seat||look==='free'))hints=[...hints,['Esc','释放鼠标']];
      if(locked&&!s.external&&s.seat===2)hints[1]=['左键','连射'];
      el('keys').innerHTML=hints.map(([cap,desc])=>'<span><kbd>'+cap+'</kbd>'+desc+'</span>').join('');
      set('mode',namesByMode[s.seat]);
    }
    if(sidearm){
      el('dot').style.opacity=1-s.kit.aim;
      el('belt').dataset.rounds=s.kit.ammo+' / '+reserve(s.kit);
    }else{el('dot').style.opacity=1;delete el('belt').dataset.rounds;}
    if(s.time>=until)el('toast').hidden=true;
    const posture=s.seat||s.climb?'':walk.body.status();
    el('stance').hidden=!posture;
    if(posture)set('stance',posture);
    const relative=s.external?s.outdoor.yaw:s.seat===2?s.lookX:s.seat===3?s.turret:s.seat===4?s.lookX+s.turret:walk.view.yaw;
    updateTape(s.yaw+relative);
    const dir=['车首','右舷','车尾','左舷'][((Math.round(relative/(Math.PI/2))%4)+4)%4];
    set('sector',s.external?'车外':dir);set('degrees',heading(s.yaw+relative)+'°');
    const status=[ '', (s.fault?'履带损坏':s.engine?'发动机运转':'已熄火')+'　'+Math.round(s.speed*3.6)+' km/h',
      s.mgReload?'更换弹带中':s.belt+' / 100 发',
      ammoName(s.round)+'　'+heading(s.turret)+'°　'+(s.pitch/rad).toFixed(1)+'°',
      'CH 0'+s.channel+'　'+(!s.radio?'关机':s.transmit?'发送中':s.intel.listen?'收听中':s.intel.known.includes(s.channel)?stations[s.channel].name+'班':'待机') ];
    set('gauge',status[s.seat]);
    if(s.seat===2){
      const az=Math.round(s.lookX/rad),elv=Math.round(s.lookY/rad);
      set('traverse',(az===0?'正前':(az>0?'右 ':'左 ')+Math.abs(az)+'°')+'  /  '+(elv>0?'+':'')+elv+'°');
      el('beltmeter').style.setProperty('--remaining',s.belt+'%');
      el('beltmeter').classList.toggle('low',s.belt<20);
    }
    const busy=s.work||s.mgReload||s.kit.reload;
    el('work').hidden=!busy;
    if(busy){
      set('worktitle',s.work==='repair'?'修复'+trackName(s)+'　'+Math.floor(s.progress*100)+'%':s.work?workNames[s.work]:s.mgReload?'正在换带':'手枪换弹');
      el('work').lastElementChild.style.width=100*(s.work?s.progress:s.mgReload?1-s.mgReload/1.4:1-s.kit.reload/1.25)+'%';
    }
  }
  function hint(msg,x,y){
    const h=el('hint');
    h.hidden=!msg;if(!msg)return;
    set('hint',msg);
    h.style.left=Math.max(6,Math.min(innerWidth-h.offsetWidth-8,x+15))+'px';
    h.style.top=Math.max(4,Math.min(innerHeight-h.offsetHeight-10,y+21))+'px';
  }
  return {paint,toast,hint};
}
