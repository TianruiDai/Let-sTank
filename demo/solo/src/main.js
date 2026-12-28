import * as T from 'three';
import {createWorld} from './world.js';
import {interior} from './interior.js';
import {createSim,clamp,wrap} from './sim.js';
import {createAudio} from './audio.js';
import {traveler,rigOf,maxReach} from './walk.js';
import {panel,actionText} from './panel.js';
import {mouseLook} from './mouselook.js';
import {drawCrew} from './crew.js';

const el=id=>document.getElementById(id);
function startGame(){
  const canvas=el('world'),audio=createAudio(),world=createWorld(canvas),room=interior();
  const sim=createSim((...m)=>ui.toast(...m),audio.play,world.shoot),s=sim.s;
  const walk=traveler(sim,audio.play),ui=panel(s,walk,audio);
  const mouse={x:0,y:0,in:false};
  const tags=[
    ['drive','驾驶台',-.88,1.25,-2.94],['mg','车首机枪',.88,1.50,-2.64],
    ['breech','炮闩',-1.40,1.64,-.73],['rack','弹架',-1.49,1.86,.62],
    ['tools','工具箱',-1.56,1.66,1.62],['scope','主炮瞄具',1.49,1.92,-.4],
    ['radio','电台',0,1.37,2.76],['hatch','舱盖',0,2.38,0]
  ].map(([id,title,x,y,z])=>{
    const tag=document.createElement('div');tag.textContent=title;tag.className='tag';el('tags').append(tag);
    const point=new T.Vector3(x,y,z);
    tag.addEventListener('click',()=>{
      if(paused||s.seat||s.external)return;
      audio.wake();walk.go(id,point);
    });
    return {tag,id,point};
  });
  const project=new T.Vector3();
  let tagTarget=null;
  function labelPositions(){
    tagTarget=null;
    const active=!s.seat&&!s.external&&!paused;
    el('tags').hidden=!active;
    if(!active)return;
    const boxes=[];
    for(const {id,tag,point} of tags){
      const d=point.distanceTo(room.camera.position);
      project.copy(point).project(room.camera);
      let x=innerWidth*(.5+.5*project.x),y=innerHeight*(.5-.5*project.y);
      const show=d>maxReach-.03&&project.z<1&&project.z>0&&x>60&&x<innerWidth-60&&y>116&&y<innerHeight-103&&
         !boxes.some(box=>Math.abs(box.x-x)<106&&Math.abs(box.y-y)<43);
      tag.hidden=!show;
      if(!show)continue;
      tag.style.left=Math.round(x)+'px';tag.style.top=Math.round(y)+'px';boxes.push({x,y});
      if(look.locked()&&Math.abs(x-innerWidth/2)<68&&Math.abs(y-innerHeight/2)<74){
        const rect=tag.getBoundingClientRect();
        if(rect.left<=innerWidth/2&&rect.right>=innerWidth/2&&rect.top<=innerHeight/2&&rect.bottom>=innerHeight/2)
          tagTarget={id,point,near:false};
      }
    }
  }
  let paused=false,drag=null,prev=0,quality=1,slow=0;
  const look=mouseLook(canvas,{
    reset:releaseAll,notice:ui.toast,
    move:(dx,dy)=>{
      if(paused)return;
      if(drag?.wheel)rotateWheel(dx,dy);
      else if(!drag?.hold)aim(dx,dy);
    },
    press:lockedPress,
    release:button=>{
      if(button!==0||!drag)return;
      if(drag.hold)sim.release(drag.hold);
      if(drag.wheel&&drag.dist<4)use(drag.hit);
      drag=null;
    }
  });
  el('capture').onclick=()=>{audio.wake();look.request();};
  function resize(){
    walk.view.aspect=innerWidth/innerHeight;
    const density=Math.min(devicePixelRatio,1.45,Math.sqrt(2073600/(innerWidth*innerHeight)))*quality;
    world.resize(innerWidth,innerHeight,density);
  }
  resize();addEventListener('resize',resize);
  function releaseAll(){
    sim.clear();walk.cancel();drag=null;room.highlight(null);ui.hint('');mouse.in=false;
  }
  function modal(mode){
    if(mode)look.exit();
    releaseAll();paused=!!mode;el('overlay').hidden=!mode;
    if(!mode){document.activeElement?.blur();return;}
    el('manual').hidden=mode!=='help';el('confirm').hidden=el('confirmText').hidden=mode!=='reset';
    el('title').textContent=mode==='help'?'雨燕号 · 操作指南':'让雨燕号回到起点？';
    el('close').textContent=mode==='help'?'继续':'取消';
    el('close').focus({preventScroll:true});
  }
  function leave(){
    releaseAll();walk.leave();ui.toast('自由走动',.85);
  }
  function outside(){
    releaseAll();sim.press('KeyV');ui.toast('');
  }
  el('outside').onclick=outside;
  el('sound').onclick=()=>audio.toggle();
  el('reset').onclick=()=>modal('reset');
  el('confirm').onclick=()=>{sim.reset();world.reset();walk.reset();modal(null);ui.toast('雨燕号已复位');};
  el('help').onclick=()=>modal('help');
  el('close').onclick=()=>modal(null);
  el('overlay').onclick=e=>{if(e.target===el('overlay'))modal(null);};
  el('leave').onclick=leave;
  const unmount=()=>paused?modal(null):s.external?outside():s.seat?leave():modal('help');
  const inputCodes=/^(Key[WASDEQRFZC]|Space|Arrow(Up|Down|Left|Right)|ShiftLeft)$/;
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
    const code=e.code;
    if(code==='Escape'){if(!look.consumeEscape())unmount();return;}
    if(code==='KeyH'){modal(paused?null:'help');return;}
    if(paused)return;
    if(code==='KeyV'){outside();return;}
    if(code==='KeyM'){audio.toggle();return;}
    if(!inputCodes.test(code))return;
    e.preventDefault();audio.wake();document.activeElement?.blur();
    if(s.seat||s.external)sim.press(code);
    else if(code==='KeyE')use(centerHit());
    else walk.keys.add(code);
  });
  addEventListener('keyup',e=>{sim.release(e.code);walk.keys.delete(e.code);});
  addEventListener('blur',()=>{look.exit();releaseAll();audio.update(s,true);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)look.exit();releaseAll();prev=0;audio.update(s,true);});
  function pick(x,y){
    if(s.external||s.seat===3||s.seat===4)return null;
    const hit=room.pick(x/innerWidth*2-1,1-y/innerHeight*2);
    if(s.seat&&hit&&rigOf(hit.id)!==s.seat)return null;
    return hit;
  }
  function centerHit(){
    if(!s.seat&&!s.external&&tagTarget)return tagTarget;
    return pick(innerWidth*.5,innerHeight*.5);
  }
  const held={left:'KeyA',right:'KeyD',forward:'KeyW',brake:'Space',trigger:'Space'};
  function use(hit){
    if(!hit)return;
    const {id,near,point}=hit;
    if(id==='floor'||!near){if(!s.seat)walk.go(id,point);return;}
    if(held[id]||['drive','mg','gun','scope','observe'].includes(id)){
      if(!s.seat){walk.enter(rigOf(id));ui.toast(look.locked()?'右键退出操作':'右键或 Esc 退出操作',1.65);}
      if(held[id]){
        sim.press(held[id]);
        if(drag)drag.hold=held[id];else sim.release(held[id]);
      }
    }else{
      if(id==='radio'){sim.use('power');ui.toast(s.radio?'电台已开启':'电台已关闭');}
      else{
        sim.use(id);
        if(id.startsWith('slot')&&!s.work){
          const slot=s.slots[+id[4]];
          ui.toast(!slot?'这是空弹位':s.loaded?'先点击炮闩退弹':(slot==='HE'?'榴弹':'穿甲弹')+'已选中 · 点击炮闩装填',1.35);
        }
        if(id==='channel')ui.toast('电台频道　0'+s.channel,1);
      }
    }
  }
  function aim(dx,dy){
    if(s.external){
      s.orbit=wrap(s.orbit-dx*.006);s.elevation=clamp(s.elevation+dy*.004,-.06,1.38);
    }else if(s.seat){
      const rate=(s.seat===3?.00175:s.seat===2?.0014:.003)*(s.zoom?.39:1);
      sim.aim(dx*rate,-dy*rate);
    }else if(look.locked())walk.look(dx*.003,-dy*.003);
    else walk.turn(dx*3.85/innerWidth,-dy*2.3/innerHeight);
  }
  function lockedPress(button){
    if(paused)return;
    if(button===2){
      if(s.seat||s.external)unmount();
      else {releaseAll();ui.toast('');}
      return;
    }
    if(button!==0||s.external||drag)return;
    const hit=centerHit();
    if(s.seat===3){sim.use('fire');return;}
    if(s.seat===4){sim.use('align');return;}
    if(s.seat===2){
      if(!sim.keys.has('Space')){sim.press('Space');drag={hold:'Space'};}
      return;
    }
    if(hit?.near&&(hit.id==='elevate'||hit.id==='traverse')){
      drag={wheel:true,hit,dist:0};return;
    }
    if(hit?.near&&held[hit.id]){
      if(sim.keys.has(held[hit.id]))return;
      drag={hit};
    }
    use(hit);
  }
  function rotateWheel(dx,dy){
    const id=drag.hit.id;
    drag.dist+=Math.hypot(dx,dy);
    drag.turn=(drag.turn||0)+(id==='elevate'?-dy:dx);
    while(Math.abs(drag.turn)>6){
      const dir=Math.sign(drag.turn);sim.use(id,dir*.43);drag.turn-=dir*6;
    }
  }
  function remember(e){mouse.in=true;mouse.x=e.clientX;mouse.y=e.clientY;}
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{
    if(paused||drag||e.button>2)return;
    audio.wake();
    if(e.pointerType==='mouse'&&look.state!=='fallback')return;
    if(e.pointerType!=='mouse')e.preventDefault();
    remember(e);canvas.setPointerCapture(e.pointerId);
    const hit=pick(mouse.x,mouse.y);
    drag={id:e.pointerId,x:mouse.x,y:mouse.y,dist:0,button:e.button,hit};
    if(!s.seat&&!s.external)walk.cancel();
    if(e.button===0&&hit?.near&&held[hit.id]){use(hit);drag.used=true;}
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'&&look.state!=='fallback')return;
    remember(e);
    if(!drag||e.pointerId!==drag.id||paused)return;
    const dx=mouse.x-drag.x,dy=mouse.y-drag.y;
    drag.x=mouse.x;drag.y=mouse.y;
    if(drag.used)return;
    const id=drag.hit?.id;
    if(drag.button===0&&drag.hit?.near&&(id==='elevate'||id==='traverse')){
      rotateWheel(dx,dy);
    }else {
      drag.dist+=Math.hypot(dx,dy);
      if(drag.dist>=4)aim(dx,dy);
    }
  });
  canvas.addEventListener('pointerleave',()=>{mouse.in=false;});
  function end(e){
    if(!drag||e.pointerId!==drag.id)return;
    const point=drag;
    if(point.hold)sim.release(point.hold);
    drag=null;
    if(e.type!=='pointerup'||point.dist>=4||point.used||paused)return;
    if(point.button===2){
      if(s.external||s.seat)unmount();else walk.cancel();
    }else if(!s.external){
      if(s.seat===3)sim.use('fire');
      else if(s.seat===2&&(!point.hit||point.hit.id==='mg')){sim.press('Space');sim.release('Space');}
      else if(s.seat===4)sim.use('align');
      else use(point.hit);
    }
  }
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,end);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();if(paused)return;
    if(s.external)s.distance=clamp(s.distance+e.deltaY*.009,6.6,18);
    else if(s.seat>1)s.zoom=e.deltaY<0;
    else if(!s.seat){
      const id=look.locked()?centerHit():pick(e.clientX,e.clientY);
      if(id?.near&&['elevate','traverse','channel'].includes(id.id))sim.use(id.id,e.deltaY<0?1:-1);
      else walk.turn(0,-e.deltaY*.0017);
    }
  },{passive:false});
  function hover(){
    const locked=look.locked();
    if(!locked&&look.state!=='fallback'){canvas.style.cursor='pointer';return;}
    const hit=drag?null:locked?centerHit():mouse.in?pick(mouse.x,mouse.y):null;
    const device=hit&&hit.id!=='floor'&&!(locked&&s.seat&&(hit.id==='drive'||hit.id==='mg'));
    room.highlight(device&&hit.near?hit.obj:null);
    canvas.style.cursor=drag?'grabbing':device?'pointer':(s.seat===2||s.seat===3)?'crosshair':'grab';
    ui.hint(device?actionText(hit.id,s,hit.near):'',locked?innerWidth/2:mouse.x,locked?innerHeight/2:mouse.y);
  }
  // Limit the pixel workload on slower integrated GPUs without changing world units.
  function frame(now){
    const dt=prev?clamp((now-prev)/1000,0,.25):.016;prev=now;
    if(paused||document.hidden){audio.update(s,true);requestAnimationFrame(frame);return;}
    if(dt>.066)slow++;else slow=Math.max(0,slow-1);
    if(slow>9&&quality>.6){quality*=.82;slow=0;resize();}
    for(let left=dt;left>0;left-=1/60){
      const d=Math.min(left,1/60);sim.tick(d);walk.step(d);
    }
    audio.update(s,!document.hasFocus());
    world.render(s,dt,walk.view);
    if(!s.external)room.render(world.renderer,s,dt,walk.view);
    labelPositions();hover();ui.paint(look.state);drawCrew(el('crew'),s);
    el('boot').hidden=true;
    requestAnimationFrame(frame);
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();el('boot').hidden=false;el('boot').lastElementChild.textContent='图形设备已暂停，请刷新页面重试。';
  });
  ui.toast('');requestAnimationFrame(frame);
}
try{startGame();}catch(err){
  console.error(err);
  el('boot').lastElementChild.textContent='无法启动 3D 车舱。请在已启用 WebGL 2 和硬件加速的桌面浏览器中打开。';
}
