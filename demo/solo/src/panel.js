import {ammoName,rad,heading,workNames} from './sim.js';
const el=id=>document.getElementById(id);
const paths={
  1:'M4 28h24 M10 27V17L6 8 M22 27V17l4-9 M6 9a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM26 9a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM14 21h4',
  2:'M3 12h16v8H3z M19 14h10v3H19 M8 20l-3 7h5l3-7 M17 20l6 7 M16 20l-3 7 M6 12V8h9v4 M23 13v5',
  3:'M16 2v9m0 10v9M2 16h9m10 0h9 M27 16a11 11 0 1 1-22 0 11 11 0 1 1 22 0M16 16h.01',
  4:'M3 10h26v18H3zM7 10V3M11 10V7h6v3M7 15h8m-8 4h8m-8 4h8M26 19a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0M22 19l2-2',
  5:'M6 25V12q0-5 4-10 4 5 4 10v13zM5 29h10M6 14h8M19 25V12q0-5 4-10 4 5 4 10v13zM18 29h10M19 14h8',
  inside:'M4 11V5h6m12 0h6v6m0 10v6h-6m-12 0H4v-6M9 16h14m-7-5v10',
  outside:'M2 16Q16-3 30 16 16 35 2 16ZM21 16a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  sound:'M4 12h6l7-6v20l-7-6H4zM21 11q5 5 0 10M25 7q9 9 0 18',
  mute:'M4 12h6l7-6v20l-7-6H4zM22 13l7 7m0-7-7 7',
  reset:'M5 5v9h9M5 14a11 11 0 1 1 2 9',
};
function icon(which){return '<svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[which]+'"/></svg>';}
const seats=['','驾驶员','机枪手','炮手','车长','装填手'];
const label=(node,str)=>{if(node.textContent!==str)node.textContent=str;};
const pad=x=>String(Math.round(x)).padStart(2,'0');
function key(code,title='',primary=false){
  const letter=code==='Space'?'空格':code.slice(3);
  return '<button data-key="'+code+'" class="'+(primary?'primary':title?'':'key')+'">'+(title?'<kbd>'+letter+'</kbd>'+title:letter)+'</button>';
}
let lastDegree=-1;
function compass(s){
  const cv=el('compass'),ctx=cv.getContext('2d');
  const dir=s.yaw+(s.external?s.orbit:(s.seat>=3?s.turret:0)+(s.seat===3?0:s.lookX));
  const a=Math.round(dir/rad*4)*.25;
  if(lastDegree===a)return;lastDegree=a;
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,550,72);
  ctx.textAlign='center';ctx.shadowColor='#000a';ctx.shadowBlur=4;
  const card=['北','东北','东','东南','南','西南','西','西北'];
  for(let k=Math.floor(a/5)-11;k<Math.floor(a/5)+12;k++){
    const deg=k*5,n=((deg%360)+360)%360, x=275+(deg-a)*5.45;
    if(Math.abs(x-275)<42)continue;
    ctx.globalAlpha=Math.min(1,Math.max(0,(268-Math.abs(x-275))/75));
    ctx.fillStyle=n%45?'#cfcebd':'#f1e7d3';
    ctx.fillRect(x,43,1.5,n%15?5:11);
    if(n%15===0&&Math.abs(x-275)>52){
      ctx.font=n%45?'bold 16px monospace':'bold 18px sans-serif';
      ctx.fillText(n%45?String(n):card[n/45],x,35);
    }
  }
  ctx.globalAlpha=1;ctx.fillStyle='#efc37a';ctx.font='bold 26px monospace';
  ctx.fillText(heading(dir)+'°',277,38);
  ctx.beginPath();ctx.moveTo(269,47);ctx.lineTo(281,47);ctx.lineTo(275,55);ctx.fill();
}
export function createPanel(s,audio,gl){
  let last='',toastEnd=0;
  const nav=el('seats'),plate=el('plate'),actions=el('actions');
  for(let i=1;i<=5;i++){
    nav.insertAdjacentHTML('beforeend','<button data-seat="'+i+'"><kbd>'+i+'</kbd>'+icon(i)+seats[i]+'</button>');
  }
  el('reset').innerHTML=icon('reset');
  function toast(message,seconds=2.15){
    label(el('toast'),message);toastEnd=message?s.time+seconds:0;
    el('toast').classList.toggle('on',!!message);
  }
  function render(keys){
    if(s.time>=toastEnd&&toastEnd){toast('');}
    compass(s);
    const id=[s.seat,s.engine,s.radio,s.external,s.loaded,s.zoom,s.fault,audio.muted,s.work].join('-');
    if(id!==last){
      last=id;
      for(const btn of nav.children){
        const active=+btn.dataset.seat===s.seat;
        btn.classList.toggle('active',active);btn.setAttribute('aria-pressed',active);
      }
      el('camera').innerHTML=icon(s.external?'inside':'outside')+(s.external?'车内':'车外')+'<kbd>V</kbd>';
      el('camera').hidden=!gl;
      el('sound').innerHTML=icon(audio.muted?'mute':'sound');
      el('sound').setAttribute('aria-pressed',!audio.muted);
      const zoom=key('KeyZ',s.zoom?'还原':'放大'),fire=key('Space',s.seat===2?'连射':'开炮',true);
      const cam=s.external?key('KeyC','正位'):zoom;
      actions.innerHTML=[
        '',
        key('KeyE',s.engine?'熄火':'启动',!s.engine)+['A','W','S','D'].map(x=>key('Key'+x)).join('')+key('Space','制动'),
        fire+key('KeyR','换弹带')+cam,
        (['load','unload'].includes(s.work)?'<button disabled>请稍候</button>':s.loaded?fire:key('KeyR','去装填',true))+cam+(s.external?key('KeyV','车内'):key('KeyC','归中')),
        key('KeyE',s.radio?'关机':'开机')+key('KeyQ','−')+key('KeyR','＋')+key('Space','试音',true)+key('KeyF','对准'),
        key('KeyE','选弹')+key('KeyR',s.loaded?'退弹':'装填',true)+key('KeyF','补满')+key('KeyX',s.fault?'修复':'断履带')
      ][s.seat];
      plate.classList.toggle('external',s.external);
      plate.hidden=s.external&&s.seat===5;
    }
    for(const button of actions.children)button.classList.toggle('down',keys.has(button.dataset.key));
    let status='',right='',tip='',tone='',p=0;
    switch(s.seat){
      case 1:
        status=s.fault?'履带故障':!s.engine?'发动机未启动':s.brake?'制动中':s.speed<-.05?'倒车':s.speed>.05?'行驶中':s.steer?'原地转向':'发动机怠速';
        tone=s.fault?'error':s.engine?'':'warn';
        right=Math.round(Math.abs(s.speed)*3.6)+' km/h　'+Math.round(s.rpm/10)*10+' rpm';
        tip=s.fault?'切到 5 号位，按 X 修复履带':'W 前进　S 倒车　A / D 转向　·　拖动观察';
        break;
      case 2:
        status=s.mgReload?'正在换带':s.belt?'车首机枪':'弹带已空';tone=s.mgReload||!s.belt?'warn':'';
        right=s.belt+' / 100 发';p=s.mgReload?1-s.mgReload/1.4:0;
        tip='拖动或 WASD 瞄准　·　按住空格连射';
        break;
      case 3:
        status=s.work==='load'||s.work==='unload'?workNames[s.work]+'中':s.loaded?ammoName(s.round)+' · 就绪':'空膛';
        right='炮塔 '+heading(s.turret)+'°　俯仰 '+(s.pitch/rad).toFixed(1)+'°';
        tone=s.loaded?'':'warn';
        tip=s.loaded?'拖动或 WASD 瞄准　·　向下瞄准可见落点':'5 装填手　→　R 装填　→　3 回到炮手位';
        break;
      case 4:
        status=!s.radio?'电台关闭':s.transmit?'本机发送':s.echo?'收到回声':'电台待机';
        right='CH '+pad(s.channel)+'　炮塔 '+heading(s.turret)+'°';tone=s.radio?'':'warn';
        tip='拖动环视　·　F 对准炮塔　·　Q / R 调频';p=s.echo/1.55;
        break;
      case 5:
        status=s.work?workNames[s.work]+'中  '+Math.round(100*s.progress)+'%':'炮膛 · '+ammoName(s.round);
        right='弹架 '+s.slots.filter(Boolean).length+' / 4　'+(s.fault?'履带损坏':'履带正常');
        tone=s.fault?'error':!s.loaded?'warn':'';
        tip=s.fault?'点击工具箱或按 X 修复':s.loaded?'点炮闩退弹　·　3 切到炮手位　·　X 模拟故障':'点左侧炮弹，再点炮闩装填　·　3 回到炮手位';
        if(!s.loaded&&!s.slots.some(Boolean))tip='弹架已空　·　按 F 补满';
        if(s.work)tip='换座后操作会继续';
        p=s.progress;
    }
    if(s.seat===3&&['load','unload'].includes(s.work)){p=s.progress;tip='炮闩开启　·　等待'+workNames[s.work]+'完成';}
    if(s.external)tip='拖动环绕　·　滚轮调距离　·　V 回到车内';
    if(el('info').className!==tone)el('info').className=tone;
    label(el('status'),status);label(el('readout'),right);label(el('tip'),tip);
    el('line').style.width=(100*p)+'%';
  }
  return {render,toast};
}
export function showDialog(mode,gl){
  const help=mode==='help';
  el('dim').hidden=false;
  label(el('title'),help?'雨燕号  /  车组操作':'让雨燕号回到起点？');
  el('details').innerHTML=help?
    '<p>按数字或点击下方换座。离开驾驶位自动停车，其他设备保留状态。</p>'+
    '<div><strong>1　驾驶员</strong>W / S 前进和倒车，A / D 转向，空格制动，E 启停。</div>'+
    '<div><strong>2　机枪手</strong>拖动瞄准或用 WASD 微调，按住空格连射，R 换带。</div>'+
    '<div><strong>3　炮手</strong>拖动或 WASD 转动主炮，Z 放大，空格试射，C 归中。</div>'+
    '<div><strong>4　车长</strong>拖动环视，F 让炮塔跟随。E 开电台，Q / R 调频，空格试音。</div>'+
    '<div><strong>5　装填手</strong>点选炮弹再点炮闩，或按 E 选弹、R 装退弹。F 补满弹架。按一次 X 模拟断履带，再按一次修复。</div>'+
    '<p>'+(gl?'V 切换车内外，车外拖动环绕，滚轮缩放。':'当前浏览器未启用 WebGL 2，仅开放车内操作。')+'M 切换音效。Esc 暂停或返回。</p>':
    '<p>车身和炮塔回正，弹药补满，发动机熄火，回到驾驶位。当前操作会被清除。</p>';
  el('responses').innerHTML=help?'<button data-action="close" class="primary">继续操作</button>':'<button data-action="close">取消</button><button data-action="confirm" class="primary">确认复位</button>';
  el('responses').firstElementChild.focus({preventScroll:true});
}
