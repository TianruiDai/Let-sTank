import {resetShooter,stepShooter} from './drill.js';
import {createHandling,clearHandling,aimTurret,alignTurret,centerTurret,steerHull,stepTurret} from './handling.js';
import {createKick,settleKick,settleHand,kick,shotDirection} from './weapons.js';
import {slash,stepMelee} from './melee.js';
import {createFuel,fuelActions,isCan} from './fuel.js';
import {healthActions,createHealth} from './health.js';
import {repairActions,trackName} from './repair.js';
import {createDamage,damagePart,fitPart,immobile,parts,mobilityFault} from './modules.js';
import {bindCrew} from './blast.js';
import {stepOpposition} from './opposition.js';
import {createRange,advanceRange,launch,moveRange} from './range.js';
import {traceVehicle} from './impacts.js';
import {createIntel,radioNet} from './intel.js';
import {createField,shootField,stepField} from './field.js';
import {createKit,kitActions,isGun} from './kit.js';
import {cargo,inventory,readyRack,finished,isRound} from './cargo.js';
// Shared vehicle state. Times and limits are tuned for an input sandbox, not a simulator.
export const rad=Math.PI/180, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
export const heading=x=>String((Math.round(x/rad)%360+360)%360).padStart(3,'0');
export const ammoName=x=>x==='AP'?'穿甲弹':x==='HE'?'榴弹':'空膛';
const approach=(x,y,d)=>x+clamp(y-x,-d,d);
const countdown=(remaining,dt)=>finished(dt,remaining)?0:remaining-dt;

export const workNames={refuel:'正在加油',load:'推入炮膛',repair:'修复履带',refill:'补充弹架'};
export function createSim(notify=()=>{},sound=()=>{},shot=()=>{}){
  const s={}, keys=new Set(), views=Array.from({length:6},()=>[0,0,false]);
  // The countdown is shared by the hull, but only the gunner who started
  // a change at the sight can interrupt it. A belt fitted at the box is
  // independent of anyone entering or leaving a station.
  let gunnerReload=false;
  function cancelBelt(){
    if(gunnerReload)s.mgReload=0;
    gunnerReload=false;
  }
  function reset(africa=false,combat=false,drill=false){
    gunnerReload=false;
    keys.clear();views.forEach(v=>v.fill(0));
    Object.assign(s,{
      combatLive:false,automatic:false,downed:false,range:drill?createRange(true,true):africa?createRange(combat):null,x:0,z:0,yaw:0,speed:0,rpm:0,steer:0,throttle:0,brake:false,engine:false,...createDamage(),...createFuel(),...createHealth(),emote:'idle',emoteTime:0,
      bowYaw:0,bowPitch:0,turret:0,pitch:-2*rad,seat:0,lights:true,hatch:false,lookX:0,lookY:0,zoom:false,external:false,
      climb:null,hatchTime:0,blink:0,outdoor:{x:0,y:1.59,z:0,yaw:0,pitch:0,stride:0},
      time:0,melee:null,...createHandling(),kick:createKick(),recoil:0,flash:0,gunDelay:0,
      ...inventory(),intel:createIntel(),kit:createKit(),field:createField(),work:'',progress:0,period:0,
      belt:100,mgDelay:0,mgReload:0,radio:false,channel:3,transmit:false,echo:0
    });
    if(drill)resetShooter(s);
    if(s.range)bindCrew(s.range,s,hit,health,notify);
  }
  const hands=cargo(s,sound,notify);
  const net=radioNet(s,notify,sound);
  const kit=kitActions(s,notify,sound,type=>{
    shootField(s,type,(id,n)=>{
      if(hit(id,n))notify(parts[id].name+(s.damage[id]?'已损坏':'受损'),1.1);
    },sound);
    kick(s,type);
  });
  const repair=repairActions(s,notify,sound);
  const health=healthActions(s,notify,sound);
  const fuel=fuelActions(s,keys,sound,notify);
  reset();
  function clear(){if(!s.crewMember)clearHandling(s);s.melee=null;fuel.cancel();health.stop();s.kit.aiming=false;repair.cancel();hands.cancel();keys.clear();if(!s.crewMember||s.seat===1){s.throttle=s.steer=0;s.brake=true;}}
  function seat(n){
    if(s.external||s.climb||(n&&(s.holding||s.motion))||n===s.seat||!Number.isInteger(n)||n<0||n>4)return;
    if(s.seat===2)cancelBelt();
    clear();
    views[s.seat]=[s.lookX,s.lookY,s.zoom];
    if(s.seat===1){s.speed=0;}
    s.seat=n;
    [s.lookX,s.lookY,s.zoom]=views[n];

    sound('clunk');
  }
  function start(){
    if(s.damage.engine)return notify('发动机损坏 · 带扳手到车尾检修');
    if(!s.engine&&!s.fuel){
      sound('switch');
      if(!s.seat)notify('点火失败 · 在驾驶位检查仪表');
      return;
    }
    s.engine=!s.engine;
    if(!s.engine){s.brake=true;keys.clear();}
    sound(s.engine?'start':'clunk');
    if(s.engine&&immobile(s))notify(mobilityFault(s).name+'损坏 · 携带扳手出舱检修');
  }
  function aim(dx,dy){
    if(s.seat===3){
      aimTurret(s,dx,dy);
    }else if(s.seat===2){
      // Bow mount traverse is relative to the hull, independent of the turret.
      // The sight and the barrel always stop together at the travel limits.
      s.lookX=clamp(s.lookX+dx,-65*rad,65*rad);
      s.lookY=clamp(s.lookY+dy,-28*rad,36*rad);
      s.bowYaw=s.lookX;s.bowPitch=s.lookY;
    }else if(s.seat!==0){
      const mx=63*rad, my=24*rad;
      s.lookX=s.seat===4?wrap(s.lookX+dx):clamp(s.lookX+dx,-mx,mx);
      s.lookY=clamp(s.lookY+dy,s.seat===1?-58*rad:-my,my);
    }
  }
  function operate(work,period){
    if(s.work)return;
    s.work=work;s.period=period;s.progress=0;sound('clunk');
  }
  const {slot:select,breech}=hands;
  function fit(id,variant){
    if(!fitPart(s,id,variant))return false;
    sound('latch');return true;
  }
  function hit(id,amount,quiet=false){
    if(!Number.isFinite(amount)||!damagePart(s,id,amount))return false;
    if(id===s.repairId)repair.cancel();
    if(id==='armor'&&s.damage.armor){
      const n=parts.armor.kits[s.modules.armor.variant].crewLoss;
      if(s.woundCrew)s.woundCrew(n);
      else if(!s.external&&!s.climb)health.hurt(n);
    }
    else if(!quiet)sound('jam');
    return true;
  }
  function impact(a,b,amount){
    const id=traceVehicle(s,a,b)?.id;
    return id&&hit(id,amount)?id:null;
  }
  function maintenance(id){
    if(s.work||s.external||s.climb||s.motion||s.seat||s.bandage||!s.hp)return;
    if(s.holding==='wrench')return hands.pick('tools');
    if(s.holding)return;
    // The toolbox starts a quick track drill. The workshop can select several distinct failures.
    if(!id&&!s.fault)id=s.faultSide===1?'left':'right';
    if(id&&!hit(id,s.modules[id]?.hp))return;
    const name=parts[id]?.name||trackName(s);
    notify(name+'待修 · '+(s.kit.slots.includes('wrench')?'扳手已收好，V 找舱盖':
      s.loose.some(o=>o.type==='wrench')?'从地板捡起扳手':'点箱上扳手，再按 1–4 收纳'),3);
  }
  function workDone(){
    const {work}=s;
    if(work==='refill'){s.slots=s.slots.map((round,i)=>round??readyRack()[i]);notify('弹架已补满');}
    s.work='';s.progress=0;sound('latch');
  }
  // A range shortcut only transfers an existing round. No duplication or
  // invented ammo if the player stowed, dropped or unloaded it by hand.
  function trialLoad(type){
    if(!s.range||s.seat!==3||s.holding||s.motion||s.work||s.loaded||s.damage.barrel)return;
    const slot=s.slots.indexOf(type);
    if(slot<0)return notify(ammoName(type)+'已用完 · 离座检查弹架');
    s.slots[slot]=null;s.loaded=true;s.round=type;
    s.gunDelay=Math.max(s.gunDelay,.56);sound('latch');
  }
  function fire(){
    if(!s.hullHP)return notify('车体瘫痪 · 出舱检修');
    if(s.damage.barrel)return notify('炮管损坏 · 到车头左上检修');
    if(s.work==='load'||s.motion||s.holding)return notify('炮闩开启 · 等待操作完成');
    if(!s.loaded)return notify(s.range&&s.seat===3?'空膛 · R 穿甲弹 / F 榴弹，或离座手动装填':'空膛 · 到左侧拿弹，在炮尾按住左键');
    if(s.gunDelay>0)return;
    discharge('main',s.round);
    s.recoil=1;s.gunDelay=.6;
    s.round=null;s.loaded=false;
  }
  function discharge(kind,type){
    const line=shotDirection(s,kind);
    shot(s,kind,line);
    launch(s,kind,sound,line);
    kick(s,type);sound(kind);
  }
  function machineGun(carry=0){
    if(!s.hp||!s.hullHP||s.damage.mg)return;
    if(s.mgReload>0)return;
    if(s.belt<=0)return use('belt');
    if(s.mgDelay>0)return;
    s.belt--;s.flash=1;s.mgDelay=s.weapons.interval-Math.min(carry,s.weapons.interval*.5);discharge('mg','mg');
    if(!s.belt)use('belt');
  }
  function recenter(){
    if(s.seat===3)centerTurret(s);
    else{s.lookX=s.lookY=0;if(s.seat===2)s.bowYaw=s.bowPitch=0;}
  }
  function press(code){
    if(keys.has(code))return;
    if(code.startsWith('Digit')||code.startsWith('Numpad'))return;
    if(s.external&&code==='KeyF'){
      keys.add(code);return slash(s,sound,notify);
    }
    if(s.external||s.climb||code==='KeyV')return;
    if(code==='KeyC'){recenter();return;}
    if(code==='KeyZ'&&s.seat>1&&!s.external){s.zoom=!s.zoom;sound('switch');return;}
    if(s.seat===1){
      if(code==='KeyE'){start();return;}
      if(['KeyW','KeyA','KeyS','KeyD'].includes(code)){
        if(immobile(s))return notify(mobilityFault(s).name+'损坏 · 携带扳手出舱检修');
        if(!s.engine)start();
        if(!s.engine)return;
        s.brake=false;
      }
    }
    keys.add(code);
    if(s.seat===2){
      if(code==='Space'){
        if(s.damage.mg)return notify('机枪损坏 · 到车头右上检修');
        // Only a new trigger press interrupts a partial belt change.
        if(s.belt)cancelBelt();
        machineGun();
      }
      if(code==='KeyR')use('belt');
    }
    if(s.seat===3){
      if(code==='Space')fire();
      if(code==='KeyR'||code==='KeyF')trialLoad(code==='KeyR'?'AP':'HE');

    }
    if(s.seat===4){
      if(code==='KeyE')use('power');
      if(code==='KeyQ'||code==='KeyR')use('channel',code==='KeyQ'?-1:1);
      if(code==='Space')use('mic');
      if(code==='KeyF')use('align');
    }
  }
  // Only callers that have resolved a nearby mesh may start these actions.
  function use(id,direction=1){
    if(s.external||s.climb)return;
    if(s.work==='refuel')return;
    if(id==='filler')return fuel.begin();
    if(id==='resupply')return fuel.resupply();
    if(id.startsWith('loose')||id==='wrench'||isCan(id)||id==='canRack')return hands.pick(id);
    if(s.holding&&!(id==='breech'||id.startsWith('slot')||(s.holding==='wrench'&&id==='tools')))
      return notify('双手正忙 · 右键将物品放在脚边');
    if(s.motion)return;
    if(id==='ignition')start();
    if(id==='power'){
      s.radio=!s.radio;net.tune();sound('switch');
      notify(s.radio?'电台通电 · 正在收听 CH 0'+s.channel:'电台已关闭，已收情报保留',1.1);
    }
    if(id==='channel'){
      s.channel=(s.channel+(direction<0?9:1))%10;net.tune();sound('switch');
    }
    if(id==='mic')net.call();
    if(isGun(id)||id==='mag')kit.take(id);
    if(id==='ammo')kit.replenish();
    if(id==='align'){
      alignTurret(s);
      sound('clunk');notify('炮塔正在转向观察方向');
    }
    if(id==='lamp'){s.lights=!s.lights;sound('switch');}
    if(id==='hatch'&&!s.seat){s.hatch=!s.hatch;sound('clunk');}
    if(id==='fire')fire();
    if(id==='traverse'){aimTurret(s,.10*direction,0);sound('switch');}
    if(id==='elevate'){aimTurret(s,0,.025*direction);sound('switch');}
    if(id==='belt'&&!s.mgReload){
      if(!s.hp)return;
      if(s.damage.mg)return notify('先检修车首机枪');
      if(s.belt===100)return notify('弹带已满');
      gunnerReload=s.seat===2;
      s.mgReload=1.4;sound('clunk');
    }
    if(/^slot[0-3]$/.test(id))select(Number(id[4]));
    if(id==='breech')breech();
    if(id==='rack'&&!s.work){
      if(s.kit.slots.some(isRound))notify('请先取出随身炮弹，装填或放回弹架');
      else if(s.loose.some(o=>isRound(o.type)))notify('请先收好地上的炮弹');
      else if(s.slots.every(Boolean))notify('弹架已满');
      else operate('refill',1.2);
    }
    if(id==='tools')maintenance();
  }
  function sightKeys(dt){
    const k=code=>+keys.has(code),axis=(l,r)=>k(r)-k(l);
    const turn=axis('KeyA','KeyD'),power=axis('KeyS','KeyW');
    if(s.seat!==0){
      const rate=(s.zoom && !s.external ? .25 : 1)*(s.seat===4?1.35:s.seat===2?1.1:.75);
      const dx=clamp(axis('ArrowLeft','ArrowRight')+(s.seat===1?0:turn),-1,1);
      const dy=clamp(axis('ArrowDown','ArrowUp')+(s.seat===1?0:power),-1,1);
      aim(dx*dt*rate,dy*dt*rate*.57);
    }
  }
  function stepBody(dt){
    health.step(dt);
    if(gunnerReload&&(!s.hp||!s.mgReload))cancelBelt();
    if(s.emoteTime>0){
      s.emoteTime=countdown(s.emoteTime,dt);
      if(!s.emoteTime)s.emote='idle';
    }
  }
  function workStep(dt){
    hands.tick(dt);
    repair.step(dt);fuel.step(dt);
    if(s.work==='refill'){
      s.progress+=dt/s.period;
      if(finished(s.progress))workDone();
    }
  }
  // A crew member owns hands, health and an inventory. Advance them without
  // stepping the shared hull, range, radio or projectile clock a second time.
  function crewStep(dt){
    stepBody(dt);
    if(s.hp&&!s.bandage){
      sightKeys(dt);

    }
    settleHand(s.kick,dt);
    kit.step(dt);stepMelee(s,dt,sound,notify);workStep(dt);
  }
  function repeatMG(carry){
    if(s.seat===2&&s.hp&&keys.has('Space'))machineGun(carry);
  }
  function tick(dt,crew=null){
    const prev=(s.range||crew)&&{x:s.x,z:s.z,yaw:s.yaw};
    s.time+=dt;
    stepBody(dt);
    const k=code=>+keys.has(code), axis=(l,r)=>k(r)-k(l);
    const turn=axis('KeyA','KeyD'),power=axis('KeyS','KeyW');
    s.steer=s.seat===1?turn:0;s.throttle=s.seat===1?power:0;
    fuel.consume(dt);
    s.brake=s.seat!==1||!s.engine||immobile(s)||!!k('Space');
    if(s.brake)s.speed=approach(s.speed,0,dt*14);
    else{
      const target=power>0?s.drive.forward:power<0?-s.drive.reverse:0;
      s.speed=approach(s.speed,target,dt*(!power?2.4:s.speed*power<0?7:s.drive.accel));
    }
    steerHull(s,turn,dt);
    s.rpm=approach(s.rpm,s.engine?650+Math.abs(s.speed)*145+(s.throttle?230:0)+(s.steer?120:0):0,dt*2450);
    s.x+=Math.sin(s.yaw)*dt*s.speed;s.z-=Math.cos(s.yaw)*dt*s.speed;
    if(prev&&s.range)moveRange(s,prev,sound);
    if(crew)crew.stations(dt,prev);else sightKeys(dt);
    stepTurret(s,dt);
    settleKick(s.kick,dt);
    s.recoil=Math.max(0,s.recoil-dt*2.6);
    s.flash=Math.max(0,s.flash-dt*12);
    s.gunDelay=countdown(s.gunDelay,dt);
    // Carry only the fractional tick past a shot deadline. An idle trigger,
    // an empty belt or a reload cannot bank past shots.
    const carry=s.mgDelay>0&&!s.mgReload?Math.max(0,dt-s.mgDelay):0;
    s.mgDelay=countdown(s.mgDelay,dt);
    if(s.mgReload>0){
      s.mgReload=countdown(s.mgReload,dt);
      if(!s.mgReload){s.belt=100;sound('latch');}
    }
    if(crew)crew.repeatMG(carry);else repeatMG(carry);
    advanceRange(s.range,dt,sound);
    if(s.range?.combat&&s.combatLive){
      if(crew)crew.opposition(dt);else stepOpposition(s,dt,{hit,hurt:health.hurt,sound});
      if(s.range.drill)stepShooter(s,dt);
    }
    net.step(dt);
    kit.step(dt);
    stepMelee(s,dt,sound,notify);
    stepField(s,dt,notify,sound);
    workStep(dt);
  }
  return {s,keys,hands,slash:()=>slash(s,sound,notify),kit,repair,health,fuel,press,release(code){keys.delete(code);},clear,seat,use,select,breech,fit,hit,impact,maintenance,aim,tick,reset,crewStep,repeatMG};
}
