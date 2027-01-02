import {isCan} from './fuel.js';
import {isRound,itemName} from './cargo.js';

// Every gun retains its own magazine and cooldown, even when stowed or
// returned to its hook. Pistol magazines can feed either of the two pistols.
export const capacity=7,slotCount=4;
// Runtime inventory and physical rack are both bounded. The wider catalogue
// belongs to the drill bench. A future unlock system can change this roster.
export const rackGuns=Object.freeze(['pistol','r99','ak47','rifle']);
const pistol={size:capacity,reload:1.25,delay:.22,sight:61};
const guns={
  pistol,
  smg:{size:30,reload:1.75,delay:.10,sight:61,auto:true},
  rifle:{size:5,reload:2.2,delay:1.10},
  pistol2:{size:capacity,reload:1.5,delay:.43,sight:54},
  // The R-99 runs a fast, flat 9 mm cycle. The AK-47 trades that cadence
  // for a heavier 7.62 mm impulse and a slower, shoulder-led recovery.
  r99:{size:30,reload:1.60,delay:.064,sight:61,auto:true},
  ak47:{size:30,reload:2.10,delay:.096,auto:true},
  pulse:{size:27,reload:1.80,delay:.068,sight:61},
  forge:{size:8,reload:2.50,delay:.62,sight:65},
  halo:{size:12,reload:2.00,delay:.245}
};
export const gunTypes=Object.keys(guns);
// Save files and crew messages use the stable gun IDs. Only the captions
// combine model and callsign, so changing the paint never renames a weapon.
export const gunModels=Object.freeze({
  pistol:'M1911',pistol2:'沙漠之鹰',smg:'汤普森',rifle:'M1903A4',r99:'R-99',ak47:'AK-47',
  pulse:'L-27',forge:'K-8',halo:'H-6'
});
export const gunTitles=Object.freeze({
  pistol:'墨锋',pistol2:'惊雷',smg:'回声',rifle:'霜隼',r99:'掠影',ak47:'烬牙',
  pulse:'岚脉',forge:'熔炉',halo:'霁光'
});
export const kitNames={
  ...Object.fromEntries(gunTypes.map(id=>[id,gunModels[id]+' '+gunTitles[id]])),
  canA:itemName('canA'),canB:itemName('canB'),mag:'手枪弹匣',wrench:'扳手',AP:'穿甲弹',HE:'榴弹'
};
const cargo=t=>t==='wrench'||isCan(t)||isRound(t);
export const isGun=type=>gunTypes.includes(type);
export const gunOnRack=(s,id)=>!s.range?.drill&&rackGuns.includes(id)&&!s.kit.slots.includes(id)&&!s.claimed?.includes(id);
const active=k=>k.slots[k.active];
const isPistol=type=>type==='pistol'||type==='pistol2';
export const isLongGun=type=>isGun(type)&&!isPistol(type);
export const isAutomatic=type=>guns[type]?.auto===true;
export const isRedDot=type=>type==='smg'||type==='r99';
export const isLaser=type=>type==='ak47';
export const magSize=type=>guns[type]?.size??0;
export const forgeSpread=k=>.054-.022*k.aim;
const filled=()=>Object.fromEntries(gunTypes.map(type=>[type,magSize(type)]));
const spares=()=>({smg:90,rifle:20,r99:90,ak47:60});
export const ammoFor=(k,type)=>k.loaded[type]??0;
export const reloadPeriod=k=>guns[active(k)]?.reload??pistol.reload;
export const kickRecovery=type=>type==='r99'?15:type==='ak47'?10.8:type==='smg'?10:type==='pulse'?15:type==='forge'?6.2:type==='halo'?8:5.5;
// Retain one mouse edge just before the sear resets. Automatic fire has
// its own held-trigger clock. Never enqueue across a reload or kit transfer.
export const triggerWindow=k=>isAutomatic(active(k))||k.reload?0:.072;
// Magnification is the ratio of projected sizes, not the ratio of angles.
// Keep aim input and camera projection on the same continuously varying axis.
const hip=Math.tan(76*Math.PI/360),ease=t=>t*t*(3-2*t);
// Each weapon keeps its own selector. Only the active lens interpolates.
// The R-99 has two unmagnified sights: the standard 61° shoulder framing
// and the open red-dot view which keeps the full peripheral field.
const selectors={smg:'smgZoom',rifle:'rifleZoom',r99:'r99Dot',ak47:'akZoom',pulse:'pulseZoom',forge:'forgeDot',halo:'haloZoom'};
export const hasOptics=type=>Object.hasOwn(selectors,type);
const selected=k=>!!k[selectors[active(k)]];
export function opticPower(k){
  switch(active(k)){
    case 'rifle':return k.rifleZoom?16:8;
    case 'smg':return k.smgZoom?2:1;
    case 'pulse':return k.pulseZoom?2:1;
    case 'halo':return k.haloZoom?6:3;
    case 'ak47':return k.akZoom?3:2;
    default:return 1;
  }
}
export function sightLabel(k){
  const t=active(k);
  if(t==='forge')return k.forgeDot?'红点':'1× 散布环';
  if(t==='pulse'&&!k.pulseZoom)return '1× 全息';
  if(t==='r99')return k.r99Dot?'红点':'1× 全息';
  const power=opticPower(k);
  return hasOptics(t)?(power===1?'红点':power+'×'):'';
}
export function toggleOptic(s){
  const k=s.kit,t=active(k);
  if(!armed(s)||!hasOptics(t)||k.reload||s.inspection)return false;
  k[selectors[t]]=!selected(k);
  if(!k.aim)k.opticBlend=+selected(k);
  return true;
}
export function weaponFov(k){
  const t=active(k);
  if(!k.aim||!isGun(t))return 76;
  const low=t==='rifle'?8:t==='ak47'?2:t==='halo'?3:hip/Math.tan(guns[t].sight*Math.PI/360);
  const high=t==='rifle'?16:t==='ak47'?3:t==='halo'?6:t==='r99'||t==='forge'?1:2;
  const power=hasOptics(t)?low*(high/low)**ease(k.opticBlend||0):low;
  return Math.atan(hip/power**ease(k.aim))*360/Math.PI;
}
// Run the same sight on every render step, independent of the network clock.
export function stepSight(k,dt){
  const type=active(k);
  // Lower the optic to work the bolt. Keeping the aim button held brings
  // the scope back up as soon as the action locks.
  const cycling=type==='rifle'&&k.delay>.15&&k.delay<1.02;
  const raise=k.aiming&&!k.reload&&!cycling;
  const lift=type==='rifle'?(k.delay>0?.17:.272):type==='smg'?.214:type==='r99'?.156:type==='ak47'?.214:type==='pulse'?.183:type==='forge'?.165:type==='halo'?.232:type==='pistol2'?.196:.169;
  const zoom=+(hasOptics(type)&&selected(k));
  const flip=type==='r99'?.118:type==='ak47'?.152:.165;
  const lower=type==='r99'?.110:type==='ak47'?.132:.142;
  k.opticBlend=k.aim?Math.max(0,Math.min(1,k.opticBlend+(zoom?1:-1)*dt/flip)):zoom;
  k.aim=raise?Math.min(1,k.aim+dt/lift):Math.max(0,k.aim-dt/lower);
}
export function createKit(){
  return {slots:Array(slotCount).fill(null),rounds:Array(slotCount).fill(0),active:-1,loaded:filled(),spares:spares(),
    smgZoom:false,rifleZoom:false,r99Dot:false,akZoom:false,pulseZoom:false,forgeDot:false,haloZoom:false,burstLeft:0,opticBlend:0,
    cooldown:Object.fromEntries(gunTypes.map(type=>[type,0])),marker:0,lethal:false,kick:0,reload:0,first:0,aim:0,aiming:false,
    get ammo(){return this.loaded[active(this)]??this.loaded.pistol;},
    get delay(){return this.cooldown[active(this)]??0;}};
}
const incapacitated=s=>s.hp===0||!!s.bandage;
export const armed=s=>s.pack==null&&!s.melee&&!s.emoteTime&&!incapacitated(s)&&s.external&&!s.climb&&!s.holding&&!s.work&&isGun(active(s.kit));
export const reserve=(k,type=active(k))=>!isLongGun(type)?
  k.spares.pistol??k.rounds.reduce((sum,n)=>sum+n,0):k.spares[type]??0;
const supplied=s=>!s.range?.drill&&reserve(s.kit)>0;

// The reserve is charged only when the animation finishes. A cancellation
// must never refund rounds or clear the cooldown of the previous shot.
export function interruptReload(s,stopTrigger=true){
  const k=s.kit;
  if(!k.reload)return false;
  k.reload=0;k.first=0;
  if(stopTrigger)s.automatic=false;
  return true;
}

export function kitActions(s,notify,sound,fire){
  let pending=null;
  function clearPending(){pending=null;s.kit.burstLeft=0;}
  function cancel(){
    clearPending();
    const k=s.kit;
    interruptReload(s);
    k.aiming=false;k.aim=0;k.kick=0;
  }
  function take(type){
    if(isGun(type)&&(!rackGuns.includes(type)||s.claimed?.includes(type)||s.range?.drill))return;
    if(s.range?.run&&type==='mag')return notify('手枪备弹须从阵亡敌兵身上搜取');
    if(incapacitated(s)||s.external||s.climb||s.seat||s.holding||s.work||s.motion||!(isGun(type)||type==='mag'))return;
    const k=s.kit;
    if(isGun(type)&&k.slots.includes(type)){
      k.active=k.slots.indexOf(type);return notify(kitNames[type]+'已在身上 · 按 X 放回枪架');
    }
    const index=k.slots.indexOf(null);
    if(index===-1)return notify('四格已满 · 选中一格，靠近枪架按 X 归还');
    k.slots[index]=type;k.rounds[index]=type==='mag'?capacity:0;
    if(isGun(type)||k.active<0)k.active=index;
    sound('latch');
    notify(kitNames[type]+'  ·  '+(index+1),.85);
  }
  function putAway(){
    const k=s.kit,index=k.active,item=k.slots[index];
    if(incapacitated(s)||!item||cargo(item)||s.external||s.climb||s.seat||s.holding||s.motion||s.work)return;
    k.slots[index]=null;k.rounds[index]=0;k.active=k.slots.findIndex(isGun);
    cancel();sound('latch');notify('已归还'+kitNames[item]);
  }
  function select(index){
    if(s.pack!=null)return notify('双手搬运中 · 回到坦克旁按 G 卸货');
    const k=s.kit;
    if(s.melee||incapacitated(s)||s.seat||s.climb||s.work||index<0||index>=slotCount||!Number.isInteger(index))return;
    // A grab already owns the object. A quick keystroke may finish the
    // transfer, but a return animation can never create a second copy.
    if(s.motion&&(s.motion.reverse||!s.holding))return;
    const item=k.slots[index];
    if(s.holding){
      if(item)return notify(k.slots.includes(null)?'第 '+(index+1)+' 格已有'+kitNames[item]+' · 请选择空格':'四格已满 · 请先放下手中物品，腾出一格',1.7);
      if(!cargo(s.holding))return;
      cancel();
      const held=s.holding;
      k.slots[index]=held;k.rounds[index]=0;k.active=-1;
      s.holding=s.motion=null;s.extension=0;
      sound('latch');
      const guide=held==='wrench'?(s.external?' · 车侧按 E 回舱':' · 按 E 出舱'):'';
      return notify(itemName(held)+'已收进第 '+(index+1)+' 格'+guide);
    }
    if(cargo(item)){
      cancel();k.active=-1;k.slots[index]=null;k.rounds[index]=0;
      s.holding=item;s.extension=0;sound('clunk');
      if(s.external&&item==='wrench'&&s.fault)return notify('对准发光的故障部位，按住左键维修',1.7);
      return notify('拿出'+itemName(item)+' · 再按 '+(index+1)+' 收回',1.3);
    }
    if(armed(s)&&index===k.active){
      cancel();k.active=-1;sound('latch');return notify('已收好'+kitNames[item],1);
    }
    if(!item){notify(s.external?'空物品格 · 回车补给':'空物品格 · 去右侧枪架取枪',1);return;}
    if(s.external&&item==='mag'){
      const sidearm=isPistol(active(k))?k.active:k.slots.findIndex(isPistol);
      if(sidearm===-1)return notify('弹匣仅适用于手枪');
      if(k.active!==sidearm){cancel();k.active=sidearm;}
      reload(index);return;
    }
    cancel();k.active=index;
    if(!s.external)notify(kitNames[item]+' · 出舱后使用',1.15);
    else if(!k.ammo&&supplied(s))reload();
    else sound('latch');
  }
  function replenish(){
    if(s.range?.run)return notify('弹药有限 · 下车靠近阵亡敌兵，按 G 搜取');
    if(incapacitated(s)||s.seat||s.external||s.holding||s.motion||s.work||s.climb)return;
    const k=s.kit;
    k.loaded=filled();k.spares=spares();
    for(let i=0;i<slotCount;i++)if(k.slots[i]==='mag')k.rounds[i]=capacity;
    sound('latch');notify('已补满全部枪械与随身弹匣');
  }
  function reload(index=0){
    const k=s.kit;
    if(s.range?.drill||!armed(s)||k.reload||k.ammo>=magSize(active(k)))return;
    if(!supplied(s))return notify(s.range?.run?'没有备弹 · 在阵亡敌兵旁按 G 搜取':'没有备弹 · 回到车内的枪架补给');
    // Keep the physical aim button state. step() lowers the sights until
    // the magazine seats, and only raises them if the button is still held.
    clearPending();k.first=index;k.reload=reloadPeriod(k);sound('clunk');
  }
  function discharge(k,type){
    if(!s.range?.drill)k.loaded[type]--;
    k.cooldown[type]=type==='pulse'&&!k.burstLeft?.26:guns[type].delay;
    k.kick=1;sound(type);fire(type);
    if(!k.ammo&&supplied(s))reload();
  }
  function trigger(){
    const k=s.kit,type=active(k);
    if(!armed(s)||k.burstLeft)return;
    if(s.range?.drill)k.loaded[type]=magSize(type);
    if(!k.ammo){
      if(k.reload)return;
      if(supplied(s))return reload();
      if(k.delay>0)return;
      // Debounce the click while an empty automatic is held down.
      k.cooldown[type]=.36;sound('switch');
      return notify(s.range?.run?'弹药用尽 · 在阵亡敌兵旁按 G 搜取':'弹药用尽 · 回车补给',1.3);
    }
    if(k.delay>0){
      if(k.delay<=triggerWindow(k))pending={kit:k,type};
      return;
    }
    clearPending();
    interruptReload(s,false);
    if(type==='pulse')k.burstLeft=Math.min(2,k.ammo-1);
    discharge(k,type);
  }
  function step(dt){
    const k=s.kit,type=active(k);
    k.marker=Math.max(0,(k.marker||0)-dt);
    const bolt=k.cooldown.rifle,cooldown=k.cooldown[type],auto=isAutomatic(type);
    for(const id of gunTypes){
      const left=k.cooldown[id]-dt;
      k.cooldown[id]=left>1e-8?left:0;
    }
    k.kick=Math.max(0,k.kick-dt*kickRecovery(type));
    if(!armed(s)){cancel();return;}
    if(k.burstLeft){
      if(type!=='pulse'||k.reload||!k.ammo)k.burstLeft=0;
      else if(!k.delay){
        k.burstLeft--;
        discharge(k,type);
        k.cooldown[type]-=Math.min(.05,Math.max(0,dt-cooldown));
      }
    }
    if(pending){
      if(pending.kit!==k||pending.type!==type||!k.ammo||k.reload)clearPending();
      else if(!k.delay)trigger();
    }
    const reloading=k.reload>0;
    if(s.automatic&&auto&&!reloading&&!k.delay&&k.ammo){
      trigger();
      if(cooldown>0)k.cooldown[type]-=Math.min(.05,Math.max(0,dt-cooldown));
    }
    if(type==='rifle'&&!k.reload){
      if(bolt>.82&&k.delay<=.82)sound('bolt');
      if(bolt>.40&&k.delay<=.40)sound('lock');
    }
    stepSight(k,dt);
    if(!reloading)return;
    const seat=reloadPeriod(k)*.245;
    if(k.reload>seat&&k.reload-dt<=seat)sound('magSeat');
    k.reload=Math.max(0,k.reload-dt);
    if(k.reload<1e-8){
      k.reload=0;
      if(s.range?.drill)k.loaded[type]=magSize(type);
      else if(isPistol(type)&&s.range?.run){
        const used=Math.min(k.spares.pistol,capacity-k.ammo);
        k.spares.pistol-=used;k.loaded[type]+=used;
      }else if(isPistol(type)){
        for(let i=0;i<slotCount&&k.ammo<capacity;i++){
          const j=(k.first+i)%slotCount;
          if(k.slots[j]!=='mag')continue;
          const used=Math.min(k.rounds[j],capacity-k.ammo);
          k.loaded[type]+=used;k.rounds[j]-=used;
          if(!k.rounds[j])k.slots[j]=null;
        }
      }else{
        const used=Math.min(k.spares[type],magSize(type)-k.ammo);
        k.spares[type]-=used;k.loaded[type]+=used;
      }
      k.first=0;sound('latch');
    }
  }
  return {clearPending,select,replenish,take,putAway,trigger,reload,step,cancel,interrupt:()=>interruptReload(s)};
}
