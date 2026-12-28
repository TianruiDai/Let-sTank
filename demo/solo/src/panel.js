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
const names={drive:'驾驶台',forward:'油门踏板',brake:'制动踏板',left:'左转向杆',right:'右转向杆',ignition:'点火开关',mg:'车首机枪',trigger:'扳机',belt:'弹带箱',scope:'主炮瞄具',gun:'炮塔控制台',fire:'击发钮',traverse:'回转手轮',elevate:'俯仰手轮',observe:'车长观察镜',radio:'车载电台',channel:'调频旋钮',mic:'话筒',power:'电台电源',rack:'备用弹架',breech:'炮尾',wrench:'扳手',lamp:'舱灯',hatch:'舱盖',tools:'维修工具箱'};
const namesByMode=['步行','驾驶台','车首机枪','主炮瞄具','车长观察镜'];
export function actionText(id,s,near){
  const slot=id.startsWith('slot')?s.slots[+id[4]]:undefined;
  const name=slot!==undefined?(slot?ammoName(slot):'空弹位'):names[id]||itemName(s.loose.find(x=>x.id===id)?.type);
  if(!near)return '走近 · '+name;
  if(s.holding){
    if(isRound(s.holding)&&id.startsWith('slot'))return slot?'这里已有炮弹':'左键 · 放回弹架';
    if(isRound(s.holding)&&id==='breech')return s.loaded?'炮膛已满':'按住左键 · 推入炮膛';
    if(s.holding==='wrench'&&id==='tools')return s.fault?'左键 · 修复履带':'左键 · 挂回扳手';
    return '';
  }
  if(id.startsWith('loose')||id==='wrench')return '左键 · 拿起'+name;
  if(id.startsWith('slot'))return slot?'左键 · 拿起'+name:'空弹位 · 点底座补给';
  const options={drive:s.seat===1?'移动鼠标环视':'接手驾驶',ignition:s.engine?'关闭发动机':'启动发动机',
    left:'按住左转',right:'按住右转',forward:'按住前进',brake:'按住制动',mg:s.seat===2?'单击试射':'操作机枪',belt:'更换弹带',trigger:'按住连射',
    scope:'使用瞄具',gun:'操作主炮',fire:'试射',traverse:'横向拖动',elevate:'上下拖动',
    radio:'操作电台',channel:'点击或滚轮调频',mic:'试音',power:s.radio?'关闭':'开启',observe:'环视',
    breech:s.loaded?'取回'+ammoName(s.round):'空膛，向左下方找炮弹',tools:s.fault?'先拿扳手':'模拟断履带',hatch:s.hatch?'爬出  /  F 关盖':'打开',
    lamp:s.lights?'关闭':'点亮',rack:'补满弹架'};
  return name+' · '+options[id];
}
export function panel(s,walk,audio){
  let last='',until=0,started=false;
  const shortcuts=[
    [['WASD','走动'],[crouchKey,'蹲起'],['Shift','跑步'],['空格','跳跃'],['左键','操作']],
    [['W S','前进 / 倒车'],['A D','转向'],['空格','制动'],['E','启停']],
    [['鼠标','瞄准'],['空格','连射'],['R','换带'],['Z','放大']],
    [['鼠标','瞄准'],['单击','试射'],['Z','变倍'],['C','回正']],
    [['鼠标','环视'],['F','对准炮塔'],['空格','试音'],['Q R','调频']],
    [['WASD','走动'],[crouchKey,'蹲起'],['Shift','跑步'],['空格','跳跃'],['E','车侧上车']]
  ];
  function toast(msg,duration=2.25){
    until=msg?s.time+duration:0;el('toast').textContent=msg;el('toast').hidden=!msg;
  }
  function set(id,val){const t=el(id);if(t.textContent!==val)t.textContent=val;}
  function paint(look){
    const key=[s.seat,s.external,s.holding,s.work,s.hatch,!!s.climb,audio.muted,look].join('|');
    if(last!==key){
      last=key;
      el('outside').innerHTML=icon('inside')+(s.external?'登车提示':'找舱盖')+'<kbd>V</kbd>';
      el('optic').hidden=s.seat<3;el('optic').className=s.seat===3?'gun':'commander';
      el('keys').hidden=!!s.climb;
      el('outside').hidden=!!s.seat||!!s.climb;
      el('sound').innerHTML=icon(audio.muted?'mute':'sound');el('reset').innerHTML=icon('reset');
      el('instruments').hidden=!s.seat;
      el('leave').hidden=s.external;
      const locked=look==='locked'||look==='free';
      el('game').dataset.look=look;
      el('dot').hidden=s.external||!!s.climb||(s.seat!==0&&(!locked||s.seat===2||s.seat===3));
      el('leave').querySelector('kbd').textContent=locked?'右键':'Esc';
      started||=locked||s.external||s.seat||!!s.holding||s.loaded;
      el('capture').hidden=look!=='ready'||!!s.climb;
      if(started)set('capture','点击恢复鼠标环视');
      let hints=shortcuts[s.external?5:s.seat];
      if(s.holding)hints=[[itemName(s.holding),''],['滚轮','伸缩'],['右键','放下'],
        isRound(s.holding)?['按住左键','向前推弹']:['左键','使用']];
      if(s.work==='load')hints=[['鼠标前推','加快装填'],['松开左键','收回炮弹']];
      hints=hints.map(hint=>[...hint]);
      if(locked&&(!s.seat||look==='free'))hints=[...hints,['Esc','释放鼠标']];
      if(locked&&!s.external&&s.seat===2)hints[1]=['左键','连射'];
      el('keys').innerHTML=hints.map(([cap,desc])=>'<span><kbd>'+cap+'</kbd>'+desc+'</span>').join('');
      set('mode',namesByMode[s.seat]);
    }
    if(s.time>=until)el('toast').hidden=true;
    const posture=s.seat||s.climb?'':walk.body.status();
    el('stance').hidden=!posture;
    if(posture)set('stance',posture);
    const relative=s.external?s.outdoor.yaw:s.seat===2?s.lookX:s.seat===3?s.turret:s.seat===4?s.lookX+s.turret:walk.view.yaw;
    const dir=['车首','右舷','车尾','左舷'][((Math.round(relative/(Math.PI/2))%4)+4)%4];
    set('sector',s.external?'车外':dir);set('degrees',heading(s.yaw+relative)+'°');
    const status=[ '', (s.fault?'履带损坏':s.engine?'发动机运转':'已熄火')+'　'+Math.round(s.speed*3.6)+' km/h',
      s.mgReload?'更换弹带中':s.belt+' / 100 发',
      ammoName(s.round)+'　'+heading(s.turret)+'°　'+(s.pitch/rad).toFixed(1)+'°',
      'CH 0'+s.channel+'　'+(!s.radio?'关机':s.transmit?'发送中':s.echo?'收到回声':'待机') ];
    set('gauge',status[s.seat]);
    const busy=s.work||s.mgReload||(!s.seat&&s.echo);
    el('work').hidden=!busy;
    if(busy){
      set('worktitle',s.work?workNames[s.work]:s.mgReload?'正在换带':s.transmit?'电台发出试音':'收到本机回声');
      el('work').lastElementChild.style.width=100*(s.work?s.progress:s.mgReload?1-s.mgReload/1.4:1-s.echo/1.55)+'%';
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
