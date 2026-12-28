import {isRound,itemName} from './cargo.js';
export const kitNames={pistol:'手枪',mag:'备用弹匣',wrench:'扳手',AP:'穿甲弹',HE:'榴弹'};
const cargo=t=>t==='wrench'||isRound(t);
export const capacity=7;
export function createKit(){
  return {slots:[null,null,null,null],rounds:[0,0,0,0],active:-1,ammo:capacity,
    kick:0,delay:0,reload:0,aim:0,aiming:false};
}
export const armed=s=>s.external&&!s.climb&&!s.holding&&!s.work&&s.kit.slots[s.kit.active]==='pistol';
export const reserve=k=>k.rounds.reduce((sum,n)=>sum+n,0);

export function kitActions(s,notify,sound,fire){
  function cancel(){
    const k=s.kit;
    k.aiming=false;k.aim=0;k.reload=0;
  }
  function take(type){
    if(s.external||s.climb||s.seat||s.holding||s.work||s.motion||!['pistol','mag'].includes(type))return;
    const k=s.kit;
    if(type==='pistol'&&k.slots.includes('pistol')){
      k.active=k.slots.indexOf('pistol');return notify('手枪已在身上 · 按 X 放回枪架');
    }
    const index=k.slots.indexOf(null);
    if(index===-1)return notify('四格已满 · 选中一格，靠近枪架按 X 归还');
    k.slots[index]=type;k.rounds[index]=type==='mag'?capacity:0;
    if(type==='pistol'||k.active<0)k.active=index;
    sound('latch');
    notify(type==='pistol'?'手枪已入套 · 再点弹匣补给，V 找舱盖':kitNames[type]+'已放入第 '+(index+1)+' 格');
  }
  function putAway(){
    const k=s.kit,index=k.active,item=k.slots[index];
    if(!item||cargo(item)||s.external||s.climb||s.seat||s.holding||s.motion||s.work)return;
    k.slots[index]=null;k.rounds[index]=0;k.active=k.slots.indexOf('pistol');
    cancel();sound('latch');notify('已归还'+kitNames[item]);
  }
  function select(index){
    const k=s.kit;
    if(s.seat||s.climb||s.work||index<0||index>=4||!Number.isInteger(index))return;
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
      const guide=held==='wrench'?(s.external?' · 车侧按 E 回舱':' · V 找舱盖'):'';
      return notify(itemName(held)+'已收进第 '+(index+1)+' 格'+guide);
    }
    if(cargo(item)){
      cancel();k.active=-1;k.slots[index]=null;k.rounds[index]=0;
      s.holding=item;s.extension=0;sound('clunk');
      if(s.external&&item==='wrench'&&s.fault)return notify('对准损坏的履带接头，按住左键维修',1.7);
      return notify('拿出'+itemName(item)+' · 再按 '+(index+1)+' 收回',1.3);
    }
    if(armed(s)&&item==='pistol'){
      cancel();k.active=-1;sound('latch');return notify('手枪已入套',1);
    }
    if(!item){notify(s.external?'空物品格 · 回车补给':'空物品格 · G 走到枪架',1);return;}
    if(s.external&&item==='mag'){
      if(!k.slots.includes('pistol'))return notify('还没有手枪');
      k.active=k.slots.indexOf('pistol');reload(index);return;
    }
    cancel();k.active=index;
    if(!s.external)notify(kitNames[item]+' · 出舱后使用',1.15);
  }
  function replenish(){
    if(s.seat||s.external||s.holding||s.motion||s.work||s.climb)return;
    const k=s.kit;
    k.ammo=capacity;
    for(let i=0;i<4;i++)if(k.slots[i]==='mag')k.rounds[i]=capacity;
    sound('latch');notify('已补满手枪与随身弹匣');
  }
  function reload(index=0){
    const k=s.kit;
    if(!armed(s)||k.reload||k.ammo>=capacity)return;
    if(!reserve(k))return notify('没有备用弹匣 · 回到车内的枪架补给');
    k.aiming=false;k.first=index;k.reload=1.25;sound('clunk');
  }
  function trigger(){
    const k=s.kit;
    if(!armed(s)||k.delay>0||k.reload)return;
    if(!k.ammo){sound('switch');return notify(reserve(k)?'弹匣已空 · R 换弹':'弹药用尽 · 回车补给',1.3);}
    k.ammo--;k.delay=.22;k.kick=1;sound('pistol');fire();
  }
  function step(dt){
    const k=s.kit;
    k.kick=Math.max(0,k.kick-dt*5.5);k.delay=Math.max(0,k.delay-dt);
    if(!armed(s)){cancel();return;}
    k.aim+=((k.aiming&&!k.reload?1:0)-k.aim)*(1-Math.exp(-dt*18));
    if(!k.reload)return;
    k.reload=Math.max(0,k.reload-dt);
    if(!k.reload){
      for(let i=0;i<4&&k.ammo<capacity;i++){
        const j=(k.first+i)%4;
        if(k.slots[j]!=='mag')continue;
        const used=Math.min(k.rounds[j],capacity-k.ammo);
        k.ammo+=used;k.rounds[j]-=used;
        if(!k.rounds[j])k.slots[j]=null;
      }
      sound('latch');
    }
  }
  return {select,replenish,take,putAway,trigger,reload,step,cancel};
}
