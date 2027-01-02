import {canSockets,isCan,onRack} from './fuel.js';
// One owner per item: a rack slot, a deck position, a pocket, the chamber, or the hands.
// Grabbing transfers ownership immediately. Insertion commits at the end of the stroke.
// A sum of frame deltas can land just below the exact end of an action.
export const finished=(value,limit=1)=>value>=limit-1e-9;
export const isRound=t=>t==='HE'||t==='AP';
export const itemName=t=>isCan(t)?(t==='canA'?'油桶 A':'油桶 B'):t==='wrench'?'扳手':t==='AP'?'穿甲弹':t==='HE'?'榴弹':'空手';
export const socket=i=>({x:-1,y:.23,z:.34-i*.20});
export const mouth={x:0,y:1.24,z:.09};
export const hook={x:-.78,y:.45,z:.56};
export const readyRack=()=>['AP','HE','AP','HE'];
export function inventory(){
  return {slots:readyRack(),loaded:false,round:null,holding:null,motion:null,loose:[],itemSeq:0,
    extension:0,loadingTime:0,loadBoost:0,slot:0};
}
export function cargo(s,sound,notify){
  function motion(type,anchor,reverse=false,duration=.36){
    s.motion={type,anchor,reverse,duration,elapsed:0};
  }
  function take(type,anchor){
    s.holding=type;s.extension=0;
    motion(type,anchor);sound('clunk');
    if(isCan(type))return notify(s.cans[type]?'对准红盖加油口 · 按住左键加油':'空桶 · 放回架上后按 F 补给',2);
    notify(itemName(type)+(type==='wrench'?' · 按 1–6 收进空格，按 E 出舱':' · 对准中央炮尾，按住左键推入'),2.0);
  }
  function put(anchor){
    motion(s.holding,anchor,true);s.holding=null;s.extension=0;sound('latch');
  }
  function drop(anchor){
    if(!s.holding||s.motion||s.work||!anchor||s.seat||s.climb||s.external)return;
    const x={...anchor,type:s.holding,id:'loose'+(++s.itemSeq)};
    s.loose.push(x);put(x);
  }
  function slot(i){
    if(s.motion||s.work||s.seat||s.climb||s.external||!Number.isInteger(i)||i<0||i>=4)return;
    const t=s.slots[i];
    if(s.holding){
      if(!isRound(s.holding))return notify('这里是炮弹架');
      if(t)return notify('该弹位已有炮弹 · 请选择空槽');
      s.slots[i]=s.holding;put(socket(i));return;
    }
    if(!t)return notify('空弹位 · 可放回手中炮弹');
    s.slot=i;s.slots[i]=null;take(t,socket(i));
  }
  function breech(){
    // Only firing is on cooldown. Taking a fresh shell and starting the
    // stroke already outlast the brief recoil before it reaches the bore.
    if(s.seat||s.climb||s.external||s.motion||s.work)return;
    if(s.loaded){
      if(s.holding)return notify('膛内有弹 · 先放下手中物品');
      take(s.round,{...mouth,bore:true});s.round=null;s.loaded=false;
      notify('退弹完成 · 对准空弹位放回');return;
    }
    if(!isRound(s.holding))return notify('炮膛空着 · 先从左侧拿一枚炮弹');
    s.work='load';s.progress=0;s.loadingTime=s.loadBoost=0;sound('switch');
  }
  function endStroke(){
    s.work='';s.progress=s.loadingTime=s.loadBoost=0;
  }
  function cancel(){
    if(s.work!=='load')return;
    motion(s.holding,{...mouth,bore:true,withdraw:s.progress},false,.30);
    endStroke();sound('clunk');
  }
  function tick(dt){
    if(s.motion){
      s.motion.elapsed+=dt;
      if(finished(s.motion.elapsed,s.motion.duration))s.motion=null;
    }
    if(s.work!=='load')return;
    s.loadingTime+=dt;
    // Forward mouse travel shortens the push. A steady hold is also sufficient.
    const time=s.loadingTime;
    s.progress=Math.min(1,time/1.12+s.loadBoost,time/.48);
    if(finished(s.progress)){
      s.round=s.holding;s.holding=null;s.loaded=true;s.extension=0;
      endStroke();sound('latch');notify(itemName(s.round)+'已入膛 · 右前方可试射');
    }
  }
  function shove(dy){
    if(s.work==='load')s.loadBoost=Math.min(.7,Math.max(0,s.loadBoost-dy*.0065));
  }
  function pick(id){
    if(s.work||s.motion||s.seat||s.climb||s.external)return;
    if(isCan(id)||id==='canRack'){
      if(!s.hp||s.bandage)return;
      if(isCan(s.holding)){
        const type=s.holding;
        put(canSockets[type]);notify(s.cans[type]?'已放回油桶':'空桶已归位 · F 补给架上油桶');
      }else if(!s.holding&&onRack(s,id))take(id,canSockets[id]);
      else if(!s.holding)notify('点油桶拿取 · F 补给架上油桶');
      return;
    }
    if(id==='wrench'&&!s.holding&&!s.kit.slots.includes('wrench')&&!s.loose.some(a=>a.type==='wrench'))return take('wrench',hook);
    if(id==='tools'&&s.holding==='wrench'){put(hook);notify('已挂回扳手');return;}
    if(s.holding)return;
    const i=s.loose.findIndex(a=>a.id===id);
    if(i>=0){const [a]=s.loose.splice(i,1);take(a.type,a);}
  }
  return {breech,slot,tick,shove,cancel,pick,drop};
}
