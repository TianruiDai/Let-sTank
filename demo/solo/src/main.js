import {drawCrew} from './crew.js';
import {drawHands} from './hands.js';
import {createWorld} from './world.js';
import {createFallback} from './fallback.js';
import {drawCabin} from './cabin.js';
import {drawLoader,hitLoader} from './loader.js';
import {createAudio} from './audio.js';
import {createPanel,showDialog} from './panel.js';
import {createSim,clamp,wrap} from './sim.js';

const el=id=>document.getElementById(id);
const game=el('game'),glass=el('cabin'),ctx=glass.getContext('2d'),dim=el('dim');
const audio=createAudio();
let surface=el('world'),world,gl=true;
function useSoftware(){
  gl=false;
  const fresh=surface.cloneNode();
  surface.replaceWith(fresh);surface=fresh;
  world=createFallback(surface);
}
try{
  if(!window.WebGL2RenderingContext)throw new Error('WebGL 2');
  world=createWorld(surface);
}catch(err){console.warn('3D initialization:',err.message,err.stack);useSoftware();}
let animateUntil=0,needsFrame=true;
const sim=createSim((...a)=>panel.toast(...a),audio.play,(s,kind)=>{animateUntil=s.time+3.5;world.shoot(s,kind);});
const {s}=sim;
let panel=createPanel(s,audio,gl),scale=1,rotated=false,paused=false;
function resize(){
  needsFrame=true;rotated=innerWidth<innerHeight;
  const w=rotated?innerHeight:innerWidth,h=rotated?innerWidth:innerHeight;
  scale=Math.min(w/1536,h/864);
  game.style.transform='translate(-50%, -50%) rotate('+(rotated?90:0)+'deg) scale('+scale+')';
  const density=clamp(scale*devicePixelRatio,.55,1.15);
  world.resize(1536,864,density);
}
function toSoftware(){
  if(!gl)return;
  useSoftware();
  s.external=false;el('seats').replaceChildren();panel=createPanel(s,audio,false);resize();
  panel.toast('已切换到兼容画面 · 车内操作可用');
}
surface.addEventListener('webglcontextlost',toSoftware);
addEventListener('resize',resize);
resize();
const held=new Map();
let drag=null,modal='';
function clear(){
  held.clear();drag=null;sim.clear();
}
function cancel(){
  clear();paused=false;modal='';dim.hidden=true;document.activeElement?.blur();
}
function action(name){
  if(name==='close')return cancel();
  if(name==='confirm'){
    sim.reset();world.reset();needsFrame=true;animateUntil=0;cancel();panel.toast('车辆已复位',1.3);return;
  }
  if(name==='reset'||name==='help'){
    if(paused&&modal===name)return cancel();
    clear();paused=true;modal=name;showDialog(name,gl);return;
  }
  if(name==='outside')return input('KeyV');
  if(name==='sound')audio.toggle();
}
function input(code){
  if(paused)return;
  if(code==='KeyV'&&!gl){panel.toast('车外视角需要 WebGL 2');return;}
  const seat=s.seat;
  sim.press(code);
  if(s.seat!==seat){panel.toast('');drag=null;}
}
function pressFor(ev,code){
  held.set(ev.pointerId,code);input(code);
}
function point(ev){
  const x=(ev.clientX-innerWidth/2)/scale,y=(ev.clientY-innerHeight/2)/scale;
  return [768+(rotated?y:x),432+(rotated?-x:y)];
}
function hotSpot(x,y){
  if(s.external)return null;
  const near=(a,b,r)=>Math.hypot(x-a,y-b)<r;
  if(s.seat===1){
    if(near(540,541,30))return 'KeyE';
    if(near(608,541,30))return 'Space';
    if(y>475&&y<743){
      if(x>55&&x<168)return 'KeyA';
      if(x>1369&&x<1481)return 'KeyD';
    }
  }
  if(s.seat===2&&near(1366,614,73))return 'Space';
  if(s.seat===2&&x>126&&x<467&&y>520&&y<679)return 'KeyR';
  if(s.seat===3){
    if(near(268,634,96))return 'elevate';
    if(near(1268,634,96))return 'traverse';
  }
  if(s.seat===4){
    if(near(383,621,47))return 'mute';
    if(near(1198,662,54))return x<1198?'KeyQ':'KeyR';
    if(near(1333,578,32))return 'KeyE';
    if(near(1360,684,49))return 'Space';
  }
  if(s.seat===5)return hitLoader(x,y);
  return null;
}
game.addEventListener('pointerdown',ev=>{
  if(ev.button!==0)return;
  audio.wake();
  const btn=ev.target.closest('button');
  if(btn?.dataset.action||btn?.dataset.seat||paused)return;
  game.setPointerCapture(ev.pointerId);
  if(btn?.dataset.key){
    ev.preventDefault();pressFor(ev,btn.dataset.key);return;
  }
  if(ev.target!==glass)return;
  const [x,y]=point(ev),hot=hotSpot(x,y);
  if(typeof hot==='number')return sim.select(hot);
  if(hot==='mute')return action('sound');
  if(hot==='breech')return sim.breech();
  if(hot==='repair')return sim.maintenance();
  if(hot&&hot!=='elevate'&&hot!=='traverse'){pressFor(ev,hot);return;}
  if(!drag)drag={id:ev.pointerId,x,y,hot};
});
game.addEventListener('pointermove',ev=>{
  const [x,y]=point(ev);
  if(!drag){
    if(ev.target===glass)glass.style.cursor=hotSpot(x,y)!==null?'pointer':s.seat===5&&!s.external?'default':'grab';
    return;
  }
  if(ev.pointerId!==drag.id||paused)return;
  const dx=x-drag.x,dy=y-drag.y;
  if(s.external){
    s.orbit=wrap(s.orbit-dx*.006);
    s.elevation=clamp(s.elevation+dy*.004,-.07,1.44);
  }else if(drag.hot==='elevate')sim.aim(0,-dy*.0025);
  else if(drag.hot==='traverse')sim.aim(dx*.005,0);
  else{
    const rate=(s.seat===3?.00155:s.seat===2?.00125:.003)*(s.zoom?.38:1);
    sim.aim(dx*rate,-dy*rate);
  }
  drag.x=x;drag.y=y;
});
const releasePointer=ev=>{
  if(drag?.id===ev.pointerId)drag=null;
  const code=held.get(ev.pointerId);
  if(code){held.delete(ev.pointerId);sim.release(code);}
};
for(const event of ['pointerup','pointercancel','lostpointercapture'])game.addEventListener(event,releasePointer);
game.addEventListener('click',ev=>{
  const btn=ev.target.closest('button');
  if(!btn){if(ev.target===dim)cancel();return;}
  audio.wake();btn.blur();
  if(btn.dataset.action)action(btn.dataset.action);
  if(btn.dataset.seat&&!paused){clear();sim.seat(+btn.dataset.seat);panel.toast('');}
  if(btn.dataset.key&&!ev.detail){input(btn.dataset.key);sim.release(btn.dataset.key);}
});
game.addEventListener('wheel',ev=>{
  ev.preventDefault();
  if(paused)return;
  if(s.external)s.distance=clamp(s.distance+ev.deltaY*.009,6.9,18);
  else if(s.seat!==5)s.zoom=ev.deltaY<0;
},{passive:false});
game.addEventListener('contextmenu',ev=>ev.preventDefault());
addEventListener('keydown',ev=>{
  if(ev.altKey||ev.ctrlKey||ev.metaKey)return;
  if(ev.code==='Escape'||ev.code==='KeyH'){
    ev.preventDefault();if(!ev.repeat)paused?cancel():action('help');return;
  }
  if(paused)return;
  const code=ev.code.replace(/^Numpad([1-5])$/,'Digit$1');
  if(!/^(Key[WASDEQRFXCZVM]|Space|Arrow(Up|Down|Left|Right)|Digit[1-5])$/.test(code))return;
  ev.preventDefault();if(ev.repeat)return;
  document.activeElement?.blur();audio.wake();
  if(code==='KeyM')action('sound');else input(code);
});
addEventListener('keyup',ev=>sim.release(ev.code));
addEventListener('blur',()=>{clear();audio.update(s,true);});
document.addEventListener('visibilitychange',()=>{clear();audio.update(s,document.hidden);});
let prev=0,prevPose='',prevCabin='';
function frame(now){
  let dt=prev?clamp((now-prev)*.001,0,.32):.016;prev=now;
  if(paused||document.hidden){audio.update(s,true);requestAnimationFrame(frame);return;}
  for(let left=dt;left>0;left-=1/60)sim.tick(Math.min(left,1/60));
  audio.update(s,!document.hasFocus());
  if(s.speed)animateUntil=Math.max(animateUntil,s.time+1.65);
  // Leave the world entirely alone behind the loader and cache the resting view.
  const pose=[s.seat,s.external,s.x,s.z,s.yaw,s.turret,s.pitch,s.lookX,s.lookY,s.zoom,s.orbit,s.elevation,s.distance].join(',');
  if(s.seat===5&&!s.external){
    if(s.time<animateUntil)world.stepHidden?.(s,dt);
  }else if(pose!==prevPose||needsFrame||s.time<animateUntil||s.external){
    needsFrame=false;
    try{world.render(s,dt);}catch(e){if(!gl)throw e;console.warn('3D renderer:',e.message,e.stack);toSoftware();}
  }
  prevPose=pose;
  const cabin=[s.seat,s.external,s.speed,s.brake,s.throttle,s.steer,s.engine,s.rpm,s.belt,s.flash,
    s.mgReload,s.turret,s.pitch,s.zoom,s.transmit,s.radio,s.channel,s.echo,s.work,s.progress,s.fault,
    s.loaded,s.slot,s.round,...s.slots].join(',');
  if((!s.external&&s.seat<=4)||cabin!==prevCabin||(!s.external&&((s.seat===1&&s.engine)||(s.seat===5&&s.fault)))){
    ctx.clearRect(0,0,1536,864);
    if(!s.external){
      if(s.seat===5)drawLoader(ctx,s);else {drawCabin(ctx,s);drawHands(ctx,s);}
    }
    prevCabin=cabin;
  }
  drawCrew(el("crew"),s);
  panel.render(sim.keys);
  if(!el('boot').hidden)el('boot').hidden=true;
  requestAnimationFrame(frame);
}
if(!gl)panel.toast('兼容画面 · 车内操作可用',3);
requestAnimationFrame(frame);
