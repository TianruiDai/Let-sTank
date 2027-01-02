import {createBenchMenu} from './benchMenu.js';
import {nearBench,restoreSights,equipDrill} from './drill.js';
import {leanStep,paintCombat} from './combatFeel.js';
import {toggleOptic,isAutomatic} from './kit.js';
import {exitFlow} from './exitFlow.js';
import {angularScale,weaponWheel} from './response.js';
import {createRide} from './vehicleFeel.js';
import {createFrameBudget} from './frameBudget.js';
import {inspectWeapon,updateInspection} from './forgeMotion.js';
import {pauseMenu} from './pause.js';
import {characterPicker} from './playerBadges.js';
import {loadModels,hasModel,selectCharacter} from './models.js';
import {crewSession} from './crewSession.js';
import * as T from 'three';
import {createWorld} from './world.js';
import {interior} from './interior.js';
import {createSim,clamp} from './sim.js';
import {createAudio} from './audio.js';
import {hatchRoute,bySide,turnOutside} from './hatch.js';
import {gameKey,acceptsKey} from './movement.js';
import {traveler,mountViews,rigOf,maxReach,rotate,clearPath,cabinTarget} from './walk.js';
import {panel,actionText,atDesk} from './panel.js';
import {mouseLook} from './mouselook.js';
import {settings,readPreferences} from './settings.js';
import {wardrobe} from './wardrobe.js';
import {createWheel,expressions} from './expressions.js';
import {createLocker} from './locker.js';
import {isCan} from './fuel.js';
import {armed} from './kit.js';
import {createChart} from './chart.js';
import {briefChart} from './escapeChart.js';
import {tickRun,routeHint,transmit,runEnded} from './escapeMission.js';
import {salvage,crisis} from './escapeSupply.js';
import {mounts} from './modules.js';
import {wireHit} from './wire.js';
import {trackHit,trackName,wrenchHint,targets,visibleTarget} from './repair.js';
import {restoreScene,enterEscape} from './range.js';
import {drawCrew} from './crew.js';

const el=id=>document.getElementById(id);
// Lifecycle reports are separate from the settings and fullscreen messages.
function report(status){
  if(__WINDOWS_APP__)window.chrome?.webview?.postMessage('cabin:'+status);
}
function rendered(canvas){
  const probe=document.createElement('canvas');
  probe.width=24;probe.height=14;
  const ctx=probe.getContext('2d');
  ctx.drawImage(canvas,0,0,24,14);
  const data=ctx.getImageData(0,0,24,14).data;
  const colors=new Set();
  for(let i=0;i<data.length;i+=4)
    colors.add((data[i]<<16)|(data[i+1]<<8)|data[i+2]);
  return colors.size>16;
}
function startGame(){
  const canvas=el('world'),audio=createAudio(),world=createWorld(canvas),room=interior();
  const sim=createSim((...m)=>ui.toast(...m),audio.play,world.shoot),s=sim.s;
  const walk=traveler(sim,audio.play),ui=panel(s,walk,audio);
  const wheel=createWheel(s,audio),locker=createLocker(sim,audio);
  const actor=null;
  const hatch=hatchRoute(sim,walk,ui.toast,audio.play);
  const up=new T.Vector3(0,1,0);
  const mouse={x:0,y:0,in:false};
  // Keyboard and mouse may hold the same pedal or trigger simultaneously.
  const physical=new Set();
  const tags=[
    ['drive','驾驶台',-.625,.99,-2.34],['mg','车首机枪',.625,1.035,-2.12],
    ['breech','炮尾',0,1.44,.09],['rack','待用弹架',-.96,.90,.05],
    ['tools','工具箱',-.78,.86,.56],['scope','主炮瞄具',.56,1.55,-.74],
    ['canRack','油桶架',.025,.78,1.006],['filler','加油口',.433,.735,.984],
    ['radio','电台',0,1.49,1.10],['armory','枪架',1.115,1.432,.118],['hatch','舱盖',.46,1.94,.43]
  ].map(([id,title,x,y,z])=>{
    const tag=document.createElement('div');tag.textContent=title;tag.className='tag';el('tags').append(tag);
    const point=new T.Vector3(x,y,z);
    tag.style.pointerEvents='none';
    return {tag,id,title,point,local:point.clone()};
  });
  const project=new T.Vector3();
  let guiding=false;
  function guide(active){
    guiding=active;el('game').classList.toggle('guiding',active);
  }
  const markers=[el('coupling'),...Array.from({length:mounts.length-1},()=>{
    const m=el('coupling').cloneNode(false);m.removeAttribute('id');el('game').append(m);return m;
  })];
  function showRepairPoint(){
    markers.forEach(m=>m.hidden=true);
    if(!s.fault||!s.external||s.climb||s.work||armed(s))return;
    const hit=trackHit(s);
    let index=0;
    for(const t of targets(s)){
      if(!visibleTarget(s,t))continue;
      project.set(t.x,t.y,t.z).applyAxisAngle(up,-s.yaw);
      project.x+=s.x;project.z+=s.z;project.project(world.camera);
      if(Math.abs(project.z)>1||Math.abs(project.x)>.95||Math.abs(project.y)>.88)continue;
      const marker=markers[index++];
      marker.hidden=false;
      marker.style.left=(50+50*project.x)+'%';marker.style.top=(50-50*project.y)+'%';
      marker.classList.toggle('reachable',hit?.id===t.id&&hit.near);
    }
  }
  function labelPositions(){
    showRepairPoint();
    const active=guiding&&!s.seat&&!s.external&&!s.climb&&!s.work&&!paused;
    el('tags').hidden=!active;
    if(!active)return;
    const boxes=[];
    // Bow markers behind the breech must not cover the chamber or steal clicks.
    const eye=rotate(room.eye,-s.turret);
    for(const {id,tag,point,local} of tags){
      if(id!=='drive'&&id!=='mg')point.copy(local).applyAxisAngle(up,-s.turret);
      if((id==='drive'||id==='mg')&&eye.z>.12){
        const end=rotate(point,-s.turret);
        const t=(eye.z-.09)/(eye.z-end.z);
        if(t>0&&t<1&&Math.abs(eye.x+t*(end.x-eye.x))<.32){tag.hidden=true;continue;}
      }
      const fuel=isCan(s.holding);
      if((id==='filler'&&!fuel)||(s.holding&&(fuel?id!=='canRack'&&id!=='filler':
        s.holding==='wrench'?id!=='tools':id!=='rack'&&id!=='breech'))){tag.hidden=true;continue;}
      const d=point.distanceTo(room.eye);
      project.copy(point).project(room.camera);
      let x=innerWidth*(.5+.5*project.x),y=innerHeight*(.5-.5*project.y);
      const show=project.z<1&&project.z>0&&x>60&&x<innerWidth-60&&y>116&&y<innerHeight-103&&
         !boxes.some(box=>Math.abs(box.x-x)<106&&Math.abs(box.y-y)<43);
      tag.hidden=!show;
      if(!show)continue;
      tag.classList.toggle('close',d<=maxReach);tag.style.left=Math.round(x)+'px';tag.style.top=Math.round(y)+'px';boxes.push({x,y});
    }
  }
  let paused=false,mapped=false,drag=null,prev=0,quality=1,aimHeld=false;
  const budget=createFrameBudget(),roll=weaponWheel(),ride=createRide();
  const chart=createChart(()=>showChart(false));
  function showChart(open){
    if(paused||s.range?.drill||s.climb||open===mapped)return;
    if(open&&s.external)sim.kit.interrupt();
    releaseAll();mapped=open;
    if(open)chart.open(s);else chart.close();
    audio.play('switch');
  }
  const bench=createBenchMenu(sim,audio,(ok,pause)=>{
    releaseAll();prev=0;
    if(pause){modal('pause');return;}
    if(ok){
      s.range.opposition.grace=Math.max(s.range.opposition.grace,1.6);
      ui.toast('已装备 · 1–4 切换武器',1.3);
    }
    look.request();
  });
  const inGame=()=>!bench.active&&!paused&&!prefs.visible&&!s.atTitle&&!crew.opened&&!briefing.open;
  const look=mouseLook(canvas,{
    reset:releaseAll,notice:ui.toast,raw:()=>prefs.raw,requireLock:true,canCapture:inGame,
    stateChanged(state){
      // Pending is part of the capture. WebView2 can process a cursor update
      // before its raw-input handshake completes, even without a frame.
      el('game').dataset.look=state;
      document.documentElement.toggleAttribute('data-relative-look',state!=='ready');
    },
    unlocked(reason){
      if(!inGame())return;
      modal('pause');
      if(reason==='failed')el('lockError').hidden=false;
    },
    move:(dx,dy)=>{
      if(wheel.active){if(look.state==='locked')wheel.move(dx,dy);return;}
      if(locker.active){if(look.state==='locked')locker.move(dx,dy);return;}
      if(paused||mapped||prefs.visible||crew.opened||s.climb||!s.hp||s.bandage||s.emoteTime||s.atTitle)return;
      if(s.work==='load')sim.hands.shove(dy);
      else if(drag?.wheel)rotateWheel(dx,dy);
      else if(!drag?.hold||s.seat===2)aim(dx,dy);
    },
    press:centerPress,
    release:button=>{
      if(button===2)aimHeld=s.kit.aiming=false;
      if(button===0){sim.repair.cancel();s.automatic=false;}
      if(button!==0||!drag||drag.source==='key')return;
      if(drag.load)sim.hands.cancel();
      if(drag.pour)sim.fuel.cancel();
      if(drag.hold&&!physical.has(drag.hold))sim.release(drag.hold);
      if(drag.wheel&&drag.dist<4)use(drag.hit);
      drag=null;
    }
  });
  function title(show){
    s.atTitle=show;
    el('hangar').hidden=!show;el('game').classList.toggle('atTitle',show);
    el('game').classList.remove('performing','browsing');
    el('actionLabel').hidden=true;
    refreshWorld=true;
  }
  el('capture').onclick=()=>{if(inGame()){audio.wake();look.request();}};



  let refreshWorld=true;
  function resize(){
    refreshWorld=true;
    if(paused&&!crew.ready)return;
    walk.view.aspect=innerWidth/innerHeight;
    const density=Math.min(devicePixelRatio,1.45,Math.sqrt(2073600/(innerWidth*innerHeight)))*quality;
    world.resize(innerWidth,innerHeight,density);
  }
  resize();addEventListener('resize',resize);
  function stopAction(){s.emoteTime=0;s.emote='idle';}
  function releaseAll(){
    aimHeld=false;s.inspection=null;
    stopAction();
    guide(false);s.automatic=false;
    wheel.close(false);locker.releasePointer();
    physical.clear();sim.clear();walk.cancel();drag=null;room.highlight(null);ui.hint('');mouse.in=false;
  }
  function cabinet(mode){
    releaseAll();ui.toast('');locker.open(mode,look.state==='locked');
  }
  addEventListener('mousemove',e=>{
    if(wheel.active&&look.state!=='locked')wheel.move(e.clientX,e.clientY,true);
  });
  function modal(mode){
    el('lockError').hidden=true;
    locker.close();
    if(mapped)showChart(false);
    const wasPaused=paused;
    paused=!!mode;
    if(paused)look.exit();
    releaseAll();menu.open(mode);prev=0;
    if(wasPaused&&!paused&&refreshWorld)resize();
  }
  function resume(){
    modal(null);audio.wake();look.request();
  }
  function leave(){
    releaseAll();walk.leave();ui.toast('');
  }
  const crew=crewSession({sim,walk,world,ui,audio,look,begin,home,saveBird:()=>studio.commit(),release:releaseAll,closeMenus:()=>modal(null)});
  exitFlow(crew);
  function boardingFocus(){
    return !s.range?.drill&&!s.holding&&s.pack==null&&bySide(s.outdoor)&&
      (!armed(s)||!aimHeld&&!s.kit.aiming&&Math.sign(s.outdoor.x)*Math.sin(s.outdoor.yaw)<-.75);
  }
  function boardOrExit(){
    if(!hatch.request())return;
    aimHeld=false;s.inspection=null;s.automatic=false;drag=null;physical.clear();
    guide(false);room.highlight(null);ui.hint('');
  }
  el('mapKey').onclick=()=>showChart(true);
  el('sound').onclick=()=>audio.toggle();
  el('reset').onclick=()=>crew.ready?crew.open():modal('reset');
  function begin(africa,capture=true,combat=false,drill=false,shared=false,station=3,sharedStreet=false){
    title(false);modal(null);sim.reset(africa,combat,drill);
    const city=africa&&combat&&!drill&&(!shared||sharedStreet);
    if(city){enterEscape(s);station=1;}
    el('streetGuide').hidden=!city;
    world.reset();walk.reset();
    if(africa&&!drill&&!shared){
      if(station===1||station===2){
        // Start the street run with the normal driving controls and seat exit.
        Object.assign(walk.p,mountViews[station]);walk.enter(station);
        Object.assign(walk.view,mountViews[station]);
        refreshWorld=true;
        if(capture){audio.wake();look.request();}
        ui.toast('');return;
      }
      walk.enter(3);
      // The parked tank starts sighted on the first target. Take one round
      // from the existing rack so manual unloading keeps its normal semantics.
      s.round=s.slots[0];s.slots[0]=null;s.loaded=true;
    }
    refreshWorld=true;
    if(shared){ui.toast('');return;}
    ui.toast(drill?'G 选枪桌   ·   1–4 换枪   ·   Z 切镜':combat?'国王大道   /   北岸撤离':africa?'射击场':prefs.vehicleName+'已复位',drill?2.5:1.4);
    if(capture){audio.wake();look.request();}
  }
  // Training actions originate in an unlocked menu. Resume from the same
  // trusted click so the browser can recapture the mouse without firing.
  function train(id){
    if(!paused)return;
    if(crew.ready){
      if(!crew.hosting||!['restore','cease'].includes(id))return;
      crew.command(id);
    }else if(/^testSeat[123]$/.test(id)){
      // Only the revalidated, stationary, solo training menu can call this.
      const n=Number(id.slice(-1));
      if(s.seat)walk.leave();
      Object.assign(walk.p,mountViews[n]);
      if(!walk.enter(n)){ui.toast('先放下物品并站稳');return;}
      Object.assign(walk.view,mountViews[n]);
      resume();
      ui.toast('');
      return;
    }else if(id==='restart'){
      const weapon=s.kit.active>=0?s.kit.active:s.range.drill.weapon,hold=s.range.ceasefire;
      const previous=s.kit;
      begin(true,true,true,true);restoreSights(s.kit,previous);equipDrill(sim,previous.slots,weapon);
      s.range.ceasefire=hold;ui.toast('射击场已重置',1);return;
    }else if(id==='restore'){
      ui.toast(restoreScene(s)?'场景已复原 · 车况与物品保留':'复原位置被占用 · 先移开人物或坦克');
    }else if(id==='cease'){
      const r=s.range;
      r.ceasefire=!r.ceasefire;r.incoming.length=0;r.warning='';r.warningTime=0;
      ui.toast(r.ceasefire?'敌军停火 · 仍会移动':'恢复交战',1.2);
    }else if(id==='hurt'){
      sim.kit.cancel();s.kit.active=-1;sim.health.hurt(25);
    }else if(id==='fuel'&&sim.fuel.drill())ui.toast('缺油演练 · 仅剩 1 升燃油');
    resume();
  }
  const menu=pauseMenu({s,audio,online:()=>crew.ready,hosting:()=>crew.hosting,airborne:()=>walk.body.airborne,
    train,resume,room:crew.open,begin,
    home
  });
  el('practice').onclick=()=>begin(true,true,true,true);
  function home(){look.exit();begin(false,false);ui.toast('');title(true);}
  const briefing=el('locksBrief');
  el('combat').onclick=()=>{
    briefChart(el('locksPlan'));
    briefing.showModal();el('locksCrew').focus();
  };
  el('locksBack').onclick=()=>briefing.close();
  el('locksSolo').onclick=()=>{briefing.close();begin(true,true,true);};
  el('locksCrew').onclick=()=>{briefing.close();title(false);crew.open();};

  el('help').onclick=()=>modal('pause');
  el('leave').onclick=leave;
  let recapture=false;
  const guideText=[];
  const nodes=document.createTreeWalker(el('manual'),NodeFilter.SHOW_TEXT);
  while(nodes.nextNode())guideText.push([nodes.currentNode,nodes.currentNode.nodeValue]);
  const prefs=settings({
    enter(){recapture=look.active();releaseAll();look.exit();},
    leave(){if(recapture&&!crew.opened&&!paused&&!s.atTitle)look.request();prev=0;},
    refresh(input){
      walk.body.setModes(input);
      menu.shortcuts(input);
      ui.bindings(input);
      for(const [node,original] of guideText)node.nodeValue=input.hint(original);
      el('exitSeat').querySelector('kbd').textContent=input.cap('KeyE');
      for(const label of briefing.querySelectorAll('.post i,.post b,.post span,.post strong,.briefTip')){
        label.dataset.hint??=label.textContent;
        label.textContent=input.hint(label.dataset.hint);
      }
      for(const tag of tags)tag.tag.textContent=input.hint(tag.title);
      el('moodWheel').querySelector('kbd').textContent=input.cap('KeyQ');
      crew.refreshKeys();
      el('mapKey').title=input.hint('战地态势图 M');
      el('help').title='游戏菜单 Esc';
    }
  });
  canvas.addEventListener('mousedown',e=>{if(e.button===1)e.preventDefault();});
  const studio=wardrobe(()=>prefs.saveCharacter());
  characterPicker(()=>{
    refreshWorld=true;
    prefs.saveCharacter();
    audio.play('switch');
  });
  // Bindings treat either Shift as the same assignable action. Keep its side
  // while walking so releasing one of two held Shift keys cannot end a run.
  const footCode=(code,physical)=>code==='ShiftLeft'&&physical==='ShiftRight'?'ShiftRight':code;
  addEventListener('keydown',e=>{
    if(bench.active){bench.key(e,prefs.input.resolve(e.code));return;}
    if(briefing.open||studio.editing)return;
    if(prefs.handle(e))return;
    if(crew.opened){crew.key(e);return;}
    if(!acceptsKey(e))return;
    if(s.atTitle)return;
    if(e.code==='Escape'&&look.lateEscape()){e.preventDefault();return;}
    if(paused){menu.key(e);return;}
    // Escape always releases in one press, even over the map, locker or wheel.
    if(e.code==='Escape'){e.preventDefault();if(!e.repeat)modal('pause');return;}
    const code=prefs.input.resolve(e.code);
    if(!code)return;
    if(e.code==='Tab'||code==='Tab')e.preventDefault();
    if(crew.key({code,repeat:e.repeat}))return;
    if(s.emoteTime&&!e.repeat)stopAction();
    if(mapped){
      if(s.range?.run&&!e.repeat&&crew.ready&&/^Digit[1-4]$/.test(code)){
        e.preventDefault();crew.command('report',Number(code.at(-1)));return;
      }
      if(code==='KeyM'&&!e.repeat)showChart(false);
      if(code==='Space')e.preventDefault();
      return;
    }
    if(s.range?.drill&&code==='KeyG'&&!wheel.active&&!locker.active){
      e.preventDefault();if(e.repeat)return;
      if(!nearBench(s)){ui.toast('请靠近射击线左侧的选枪桌',1.3);return;}
      releaseAll();sim.kit.cancel();ui.toast('');look.exit();bench.open();return;
    }
    if(s.external&&armed(s)&&!s.climb&&!wheel.active&&!locker.active&&['KeyQ','KeyE','KeyZ'].includes(code)&&
       !(code==='KeyE'&&boardingFocus())){
      e.preventDefault();
      if(e.repeat)return;
      if(code==='KeyZ'){
        if(crew.ready)crew.command('optic');else if(toggleOptic(s))audio.play('switch');
      }else physical.add(code);
      return;
    }
    // Consume the hatch action before a desk, sight or weapon can use it.
    // An open locker is dismissed without selecting the hovered item.
    if(code==='KeyE'){
      e.preventDefault();
      if(e.repeat||wheel.active||s.range?.drill||s.climb||runEnded(s)||!s.hp)return;
      if(locker.active)locker.close();
      audio.wake();document.activeElement?.blur();
      boardOrExit();return;
    }
    if(wheel.active||locker.active){
      if(code==='Tab'||code==='Space')e.preventDefault();
      if(!e.repeat&&code==='Tab'){
        wheel.close(false);locker.close();
      }
      return;
    }
    if(s.climb||runEnded(s))return;
    if(s.range?.run&&['KeyG','KeyH','KeyB'].includes(code)){
      e.preventDefault();
      if(e.repeat||!s.hp||s.work||s.motion||s.bandage||s.melee)return;
      const op=code==='KeyG'?'salvage':code==='KeyH'?'crisis':'report';
      if(crew.ready)crew.command(op);
      else ({salvage,crisis,report:transmit})[op](s,ui.toast,audio.play);
      return;
    }
    if(s.range?.drill&&(code==='KeyM'||!s.hp&&code==='KeyY'))return;
    if(code==='KeyI'&&s.external){
      e.preventDefault();
      if(!e.repeat&&armed(s)){
        if(inspectWeapon(s))audio.play('cloth');
      }
      return;
    }
    if(s.external&&code==='KeyF'){
      e.preventDefault();
      if(!e.repeat){
        audio.wake();
        s.automatic=false;sim.press(code);
      }
      return;
    }
    if(s.melee&&!/^(Key[WASDC]|Shift|Control|Arrow|Space)/.test(code))return;
    if(code==='KeyY'&&!s.seat){
      if(!s.range?.run&&s.hp===100){if(!e.repeat)ui.toast('身体状况良好',1);return;}
      if(!e.repeat&&!walk.body.airborne&&!s.work&&!s.motion&&(!s.holding||!s.hp)){
        releaseAll();sim.kit.cancel();sim.health.start();
      }else if(!e.repeat)ui.toast('落地并腾出双手后才能包扎');
      return;
    }
    if(!s.hp||s.bandage)return;
    if(code==='KeyQ'&&!s.seat&&atDesk(walk,s)!=='radio'){
      if(!e.repeat&&!s.work&&!s.motion&&!walk.body.airborne){
        if(s.external)sim.kit.interrupt();
        releaseAll();ui.toast('');wheel.open();
      }
      return;
    }
    if(code==='Tab'){
      e.preventDefault();
      const desk=atDesk(walk,s);
      if(!e.repeat){
        if(!walk.body.airborne&&desk==='tools')cabinet(desk);
        else guide(true);
      }
      return;
    }
    if(code==='KeyM'){if(!e.repeat)showChart(true);return;}
    if(!s.seat&&!e.repeat){
      const slot=/^(Digit|Numpad)([1-4])$/.exec(code);
      if(slot){selectSlot(+slot[2]-1);return;}
      if(!s.external&&!s.holding&&!s.motion&&!s.work&&!walk.body.airborne){
        const desk=atDesk(walk,s);
        if(desk==='fuel'&&code==='KeyF'){sim.use('resupply');return;}
        if(desk==='armory'&&code==='KeyX'){sim.kit.putAway();return;}
        if(desk==='radio'){
          if(code==='KeyQ'||code==='KeyR'){sim.use('channel',code==='KeyQ'?-1:1);return;}
          if(code==='KeyB'){sim.use('mic');return;}
        }
      }
      if(s.external&&code==='KeyR'){
        if(s.range?.drill)return;
        if(!s.kit.reload){s.automatic=false;sim.kit.reload();}
        return;
      }
    }
    if(!gameKey(code))return;
    e.preventDefault();
    if(e.repeat)return;
    audio.wake();document.activeElement?.blur();
    if(s.seat){
      if(!/^(Control|Shift)/.test(code)){physical.add(code);sim.press(code);}
      return;
    }
    if(code==='Space'&&drag)return;
    if(!s.external&&code==='KeyF'&&hatch.under()&&s.hatch)hatch.interact(true);
    else walk.press(footCode(code,e.code),e.timeStamp);
  });
  addEventListener('keyup',e=>{
    if(crew.opened||prefs.visible||s.atTitle||paused)return;
    const code=prefs.input.resolve(e.code);
    if(!code)return;
    if(code==='KeyE'){physical.delete(code);return;}
    if(code==='Tab')guide(false);
    if(code==='KeyQ')wheel.close(true);
    if(code==='KeyY')sim.health.stop();
    physical.delete(code);
    if(drag?.hold!==code)sim.release(code);
    walk.release(footCode(code,e.code),e.timeStamp);
  });
  function loseFocus(){
    // Never recapture on window focus: wait for deliberate resume.
    if(inGame())modal('pause');
    else{look.exit();releaseAll();}
    prev=0;audio.update(s,true);
  }
  addEventListener('blur',loseFocus);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus();else prev=0;});
  function pick(x,y){
    if(s.external||s.climb||s.seat===3||s.seat===4)return null;
    const hit=room.pick(x/innerWidth*2-1,1-y/innerHeight*2);
    if(!cabinTarget(s,walk.p,hit))return null;
    if(hit.id==='hatch'&&!hatch.under())return null;
    return hit;
  }
  function centerHit(){return pick(innerWidth*.5,innerHeight*.5);}
  const held={left:'KeyA',right:'KeyD',forward:'KeyW',brake:'Space',trigger:'Space'};
  function drop(point){
    const {p}=walk;
    // Keep a dropped item reachable, including from the low front seats.
    const fixed=Math.hypot(p.x,p.z)>1.05;
    const origin=fixed?p:rotate(p,-s.turret),yaw=p.yaw-(fixed?0:s.turret);
    const target=point?(fixed?point:rotate(point,-s.turret)):null;
    const prefer=target&&Math.hypot(target.x-origin.x,target.z-origin.z)<.9;
    for(const r of [...(prefer?[0]:[]),.43,.26,.57,.12,.73]){
      for(const a of [0,.52,-.52,1,-1,1.6,-1.6,2.4,-2.4,Math.PI]){
        const x=r?origin.x+r*Math.sin(yaw+a):target.x,z=r?origin.z-r*Math.cos(yaw+a):target.z;
        if(fixed?(z> -1.12||z< -1.86||Math.abs(x)>.85||Math.abs(x)<.24):
          (Math.hypot(x,z)>.88||!clearPath({x,z})||Math.hypot(x-.625,z+.197)<.29||Math.hypot(x-.74,z-.552)<.29||Math.hypot(x+.71,z-.505)<.23))continue;
        if(s.loose.some(i=>!!i.fixed===fixed&&Math.hypot(i.x-x,i.z-z)<((isCan(i.type)||isCan(s.holding)) ? .275 : .17)))continue;
        const seat=fixed&&Math.abs(Math.abs(x)-.625)<.21&&Math.abs(z+1.57)<.16;
        sim.hands.drop({x,z,y:seat?.402:fixed?.008:.052,fixed});
        ui.toast('已放下',.8);return;
      }
    }
    ui.toast('脚边没有空位 · 换个位置试试');
  }
  function use(hit,source='mouse'){
    if(!hit||s.motion||s.work||s.climb||s.external||walk.body.airborne)return;
    if(!cabinTarget(s,walk.p,hit))return;
    const {id,point}=hit;
    if(id==='hatch')return hatch.interact(true);
    if(id==='chart')return showChart(true);
    if(id==='floor')return drop(point);
    const rig=rigOf(id);
    if(id==='filler'||id==='canRack'||isCan(id)){
      if(s.holding&&!isCan(s.holding)){ui.toast('先腾出双手');return;}
      walk.stopRoute();
      sim.use(id);
      if(s.work==='refuel'){
        if(!drag)drag={};
        drag.pour=true;drag.source=source;
      }
      return;
    }
    if(s.holding&&id!=='breech'&&!id.startsWith('slot')&&id!=='tools'){
      ui.toast('双手正忙 · 右键放下物品',1);return;
    }
    if(held[id]||['drive','mg','gun','scope','observe'].includes(id)){
      if(!s.seat){if(!walk.enter(rig))return;ui.toast('');}
      if(held[id]){
        sim.press(held[id]);
        if(drag)drag.hold=held[id];else sim.release(held[id]);
      }
    }else{
      if(id==='radio')sim.use('power');
      else{
        sim.use(id);
        if(s.work==='load'){
          ui.toast('');
          if(!drag)drag={};
          drag.load=true;drag.source=source;
        }
        if(id==='channel')ui.toast('电台频道　0'+s.channel,1);
      }
    }
  }
  function selectSlot(index){
    s.automatic=false;s.inspection=null;
    sim.kit.select(index);
    if(aimHeld&&armed(s))s.kit.aiming=true;
  }
  function aim(dx,dy,touch=false){
    const rate=angularScale(s,prefs.input,touch?innerWidth:0);
    dx*=rate;dy*=-rate;
    if(s.external)turnOutside(s.outdoor,dx,dy);
    else if(s.seat)sim.aim(dx,dy);
    else if(!touch)walk.look(dx,dy);
    else walk.turn(dx,dy);
  }
  function centerPress(button){
    if(runEnded(s))return;
    if(button===1)return;
    if(s.emoteTime){stopAction();return;}
    if(wheel.active){if(button===2)wheel.close(false);return;}
    if(locker.active){locker.press(button);return;}
    if(!s.hp||s.bandage||s.melee)return;
    if(mapped){showChart(false);return;}
    if(paused||crew.opened||s.climb)return;
    if(s.external&&!armed(s)&&!walk.body.airborne&&button===0){
      if(s.holding==='wrench'||trackHit(s)?.aimed){sim.repair.begin();return;}
      if(s.holding){ui.toast('按 1–4 收纳手中物品');return;}
    }
    if(armed(s)){
      s.inspection=null;
      if(button===2){
        if(s.kit.ammo&&s.kit.reload)sim.kit.interrupt();
        aimHeld=s.kit.aiming=true;
      }
      if(button===0){
        sim.kit.trigger();
        s.automatic=isAutomatic(s.kit.slots[s.kit.active]);
      }
      return;
    }
    if(button===2){
      if(s.seat)leave();
      else if(s.work==='load'){sim.hands.cancel();drag=null;}
      else if(s.work==='refuel'){sim.fuel.cancel();drag=null;}
      else if(s.holding&&!s.motion&&!s.work&&!s.external)drop();
      else {releaseAll();ui.toast('');}
      return;
    }
    if(button!==0||drag||s.motion||s.work||walk.body.airborne)return;
    if(s.external)return;
    const hit=centerHit();
    if(s.seat===3){sim.use('fire');return;}
    if(s.seat===4){sim.use('align');return;}
    if(s.seat===2){
      sim.press('Space');drag={hold:'Space'};
      return;
    }
    if(s.holding){use(hit);return;}
    if(hit?.near&&(hit.id==='elevate'||hit.id==='traverse')){
      drag={wheel:true,hit,dist:0};return;
    }
    if(hit?.near&&held[hit.id]){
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
    if(s.atTitle||mapped||paused||wheel.active||locker.active||!s.hp||s.bandage||s.melee||s.climb||drag||e.button>2)return;
    audio.wake();
    if(e.pointerType==='mouse')return;
    if(s.emoteTime){stopAction();return;}
    if(e.pointerType!=='mouse')e.preventDefault();
    remember(e);canvas.setPointerCapture(e.pointerId);
    const hit=pick(mouse.x,mouse.y);
    drag={id:e.pointerId,x:mouse.x,y:mouse.y,dist:0,button:e.button,hit};
    if(!s.seat&&!s.external)walk.cancel();
    if(s.external&&e.button===0&&!armed(s)&&!walk.body.airborne&&(s.holding==='wrench'||trackHit(s)?.aimed)){
      sim.repair.begin();drag.used=true;return;
    }
    if(e.button===0&&hit?.near&&(held[hit.id]||(hit.id==='breech'||hit.id==='filler')&&s.holding)){use(hit,'touch');drag.used=true;}
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse')return;
    remember(e);
    if(!drag||e.pointerId!==drag.id||paused)return;
    const dx=mouse.x-drag.x,dy=mouse.y-drag.y;
    drag.x=mouse.x;drag.y=mouse.y;
    if(drag.load){sim.hands.shove(dy);return;}
    if(drag.used)return;
    const id=drag.hit?.id;
    if(drag.button===0&&drag.hit?.near&&(id==='elevate'||id==='traverse')){
      rotateWheel(dx,dy);
    }else {
      drag.dist+=Math.hypot(dx,dy);
      if(drag.dist>=4)aim(dx,dy,true);
    }
  });
  canvas.addEventListener('pointerleave',()=>{mouse.in=false;});
  function end(e){
    if(!drag||e.pointerId!==drag.id)return;
    const point=drag;
    if(point.load)sim.hands.cancel();
    if(point.pour)sim.fuel.cancel();
    sim.repair.cancel();
    if(point.hold&&!physical.has(point.hold))sim.release(point.hold);
    drag=null;
    if(e.type!=='pointerup'||point.dist>=4||point.used||paused)return;
    if(point.button===2){
      if(s.seat)leave();else walk.cancel();
    }else if(s.external){if(armed(s))sim.kit.trigger();}else{
      if(s.seat===3)sim.use('fire');
      else if(s.seat===2&&(!point.hit||point.hit.id==='mg')){sim.press('Space');sim.release('Space');}
      else if(s.seat===4)sim.use('align');
      else use(point.hit);
    }
  }
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,end);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();if(mapped||paused||wheel.active||locker.active||!s.hp||s.bandage)return;
    if(!look.active()||s.atTitle||crew.opened||prefs.visible||s.climb||s.work||s.motion||!e.deltaY)return;
    if(s.external){
      const slot=roll(s,e.deltaY,e.deltaMode,e.timeStamp);
      if(slot>=0)selectSlot(slot);
      return;
    }
    if(walk.body.airborne)return;
    if(s.holding)s.extension=clamp(s.extension-e.deltaY*.00055,-.085,.135);
    else if(s.seat>1)s.zoom=e.deltaY<0;
    else if(!s.seat){
      const id=look.active()?centerHit():pick(e.clientX,e.clientY);
      if(id?.near&&['elevate','traverse','channel'].includes(id.id))sim.use(id.id,e.deltaY<0?1:-1);
      // A stray wheel tick must never tilt the view.
    }
  },{passive:false});
  function hover(){
    const locked=look.active();
    if(walk.exiting||mapped||wheel.active||locker.active||!s.hp||s.bandage||s.melee){room.highlight(null);ui.hint('');return;}
    if(s.external||s.climb||s.motion||s.work||walk.body.airborne||walk.body.waiting){
      room.highlight(null);
      let hint='';
      if(s.external&&!s.climb&&!s.work&&!walk.body.airborne){
        const hit=trackHit(s);
        if(!armed(s)&&wireHit(s)){
          hint=s.holding==='wrench'?'按住左键 · 拆网':wrenchHint(s);
        }else if(hit?.aimed&&!armed(s)){
          hint=!hit.near?'':s.holding==='wrench'?'按住左键 · 修复'+trackName(s):wrenchHint(s);
        }else if(boardingFocus()){
          hint='E · 进舱';
        }
      }
      ui.hint(hint,innerWidth/2,innerHeight/2);
      return;
    }
    if(!locked&&!mouse.in){ui.hint('');room.highlight(null);return;}
    const hit=drag?null:locked?centerHit():mouse.in?pick(mouse.x,mouse.y):null;
    const device=hit?.near&&hit.id!=='floor'&&!(locked&&s.seat&&(hit.id==='drive'||hit.id==='mg'));
    const prompt=device&&!guiding?actionText(hit.id,s,true):'';
    room.highlight(prompt?hit.obj:null);
    ui.hint(prompt,locked?innerWidth/2:mouse.x,locked?innerHeight/2:mouse.y);
  }
  // Limit the pixel workload on slower integrated GPUs without changing world units.
  let probes=0;
  function frame(now){
    const dt=prev?clamp((now-prev)/1000,0,.25):.016;prev=now;
    if(bench.active){audio.update(s,true);requestAnimationFrame(frame);return;}
    const interactive=!paused&&!prefs.visible&&!document.hidden&&!s.atTitle&&!mapped&&!crew.opened&&
      !wheel.active&&!locker.active&&look.active()&&document.hasFocus();
    const scale=budget.sample(dt,interactive);
    if(scale!==quality){quality=scale;resize();}
    if(crew.opened)crew.frame(now);
    if(el('boot').hidden&&(crew.opened||el('leaveCheck').open)||(paused||prefs.visible)&&!crew.ready||document.hidden||s.atTitle&&!refreshWorld){audio.update(s,true);requestAnimationFrame(frame);return;}
    if(s.work==='refuel'&&['KeyW','KeyS','KeyA','KeyD'].some(k=>walk.keys.has(k)))sim.fuel.cancel();
    // Keep the opening shot fair even when the game is still waiting for
    // pointer lock, or the player has switched tabs to read the manual.
    s.combatLive=interactive&&!!s.range?.combat;
    let life=s.range?.drill?.lives;
    for(let left=s.atTitle?0:dt;left>0;left-=1/60){
      const d=Math.min(left,1/60);if(crew.ready)crew.advance(d);else sim.tick(d);
      if(!s.hp&&!s.downed){
        s.downed=true;
        releaseAll();walk.leave();sim.kit.cancel();locker.close();wheel.close(false);
        if(mapped)showChart(false);
      }else if(s.hp)s.downed=false;
      if(life!==s.range?.drill?.lives){
        life=s.range.drill.lives;walk.reset();sim.keys.clear();s.automatic=false;
      }
      if(!s.range?.drill||s.hp)hatch.step(d);
      leanStep(s,d,interactive?(+physical.has('KeyE')-physical.has('KeyQ')):0);
      if(s.range?.run&&!crew.ready)tickRun(s,[s],d);
      if(s.automatic&&(!armed(s)||!isAutomatic(s.kit.slots[s.kit.active])||(!s.kit.ammo&&!s.kit.reload)))s.automatic=false;
    }
    if(s.emoteTime&&(s.hurt>.82||!s.hp||s.climb||s.seat||s.work||s.motion||s.bandage||s.melee||walk.body.airborne))stopAction();
    audio.update(s,!document.hasFocus(),walk.view);
    paintCombat(s,walk.view,mapped||paused||s.atTitle||!s.hp);
    if(mapped){chart.paint(s);requestAnimationFrame(frame);return;}
    el('game').classList.toggle('browsing',locker.active||wheel.active);
    // A glass menu needs only the existing world image. Repaint if resized.
    if(!refreshWorld&&(wheel.active||locker.active)){
      wheel.paint();requestAnimationFrame(frame);return;
    }
    refreshWorld=false;
    const showing=!!s.emoteTime;
    el('game').classList.toggle('performing',showing);
    const action=el('actionLabel');action.hidden=!showing;
    if(showing){
      const name=expressions.find(([k])=>k===s.emote)?.[1]||'';
      if(action.firstElementChild.textContent!==name)action.firstElementChild.textContent=name;
      action.lastElementChild.style.transform='scaleX('+(s.emoteTime/3)+')';
    }
    s.thirdPerson=false;
    updateInspection(s,dt);
    const v=walk.view;
    v.crouched=walk.body.crouched;v.airborne=walk.body.airborne;v.running=walk.body.running;
    ride(s,dt,v);
    world.render(s,dt,v,actor);
    room.render(world.renderer,s,dt,walk.view,walk.stride,actor,world.following);
    if(s.work==='refuel'&&drag?.source!=='touch'){
      const port=room.pick(0,0);
      if(!port?.near||port.id!=='filler')sim.fuel.cancel();
    }
    el('blink').style.opacity=s.blink;
    if(!s.atTitle){
      if(!showing){labelPositions();hover();}
      ui.paint(look.state);
      if(s.range?.street){
        const guide=el('streetGuide');
        const hint=prefs.input.hint(routeHint(s));
        guide.hidden=!hint||mapped||showing||!s.hp||s.zoom||crew.opened||s.atTitle||!!s.climb;
        guide.classList.toggle('distance',/^(北岸|坦克)\s+\d+ m$/.test(hint));
        guide.classList.toggle('secure',s.range.goalReached);
        if(guide.textContent!==hint)guide.textContent=hint;
      }
      const following=s.external?world.following:room.following;
      el('game').dataset.pov='first';
      const dot=el('dot'),aimPoint=world.aimPoint;
      dot.style.left=s.external&&following?50*(1+aimPoint.x)+'%':'';
      dot.style.top=s.external&&following?50*(1-aimPoint.y)+'%':'';
      const mark=el('drillMark');
      mark.style.left=dot.style.left;mark.style.top=dot.style.top;
      if(!s.range?.drill)drawCrew(el('crew'),s);
      wheel.paint();
      if(crew.ready)crew.frame(now);
    }
    if(__WINDOWS_APP__&&!el('boot').hidden){
      // Read the backing buffer before the browser composites and clears it.
      if(!rendered(canvas)){
        if(++probes<6){requestAnimationFrame(frame);return;}
        el('boot').lastElementChild.textContent='车舱首帧没有显示，请检查显卡驱动并重新打开游戏。';
        report('blank');return;
      }
      report('frame');
    }
    el('boot').hidden=true;
    if(previewPause){
      previewPause=false;
      if(!crew.opened&&!crew.ready&&!s.atTitle&&!look.active()&&!paused)modal('pause');
    }
    requestAnimationFrame(frame);
  }
  canvas.addEventListener('webglcontextlost',e=>{
    loseFocus();e.preventDefault();el('boot').hidden=false;el('boot').lastElementChild.textContent=__WINDOWS_APP__?'图形设备已暂停，请重新打开游戏。':'图形设备已暂停，请刷新页面重试。';
  });
  const query=new URLSearchParams(location.search),map=query.get('map');
  let previewPause=query.get('pause')==='1';
  if(map==='practice')begin(true,!previewPause&&!!window.swiftRelativeAvailable,true,true);
  else if(map==='bellfoundry')begin(true,!previewPause&&!!window.swiftRelativeAvailable,true);
  else title(true);
  crew.start();
  ui.toast('');requestAnimationFrame(frame);
}
async function boot(){
  try{
    await loadModels();
    const missing=['crew','hands','cabin','guns','items','oasis','opposition','sherman','street'].filter(id=>!hasModel(id));
    if(missing.length)throw Error('Missing models '+missing.join(','));
    selectCharacter(readPreferences()?.character);
    startGame();
  }catch(err){
    report('webgl');
    console.error(err);
    el('boot').lastElementChild.textContent=__WINDOWS_APP__?'无法启动 3D 车舱。请检查显卡驱动和 WebView2 运行时是否支持 WebGL 2。':'无法启动 3D 车舱。请在已启用 WebGL 2 和硬件加速的桌面浏览器中打开。';
  }
}
if(__WINDOWS_APP__){
  report('page');
  window.addEventListener('error',()=>{if(!el('boot').hidden)report('script')});
  requestAnimationFrame(()=>requestAnimationFrame(boot));
}else boot();
