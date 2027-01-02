import {atlas} from './escapeMap.js';
import {streetFoot} from './streetMission.js';
import {provision,initCrew,suppliesHint,survivalTick} from './escapeSupply.js';

const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export const position=s=>s.external?streetFoot(s,s):s;
export function signalAt(s){
 const p=position(s);
 return atlas.signals.findIndex(t=>distance(t,p)<=15);
}
export function beginRun(s){
 s.range.run={known:[],trail:[[s.x,s.z]],report:-1,call:0,operator:-1,until:0,failed:false,clock:0,staff:1};
 provision(s);initCrew(s);
}
export const messages=['总部通报','发现敌军，注意隐蔽','发现补给，请派人接应','需要包扎，请靠近','返回坦克，准备撤离'];
export function lastReport(m){
 if(m.report<0)return '';
 const name=atlas.signals[m.report].name;
 return (m.operator>=0?'车组 '+(m.operator+1)+'  /  ':'')+name+'  ·  '+(m.call?messages[m.call]:atlas.signals[m.report].intel);
}
export function transmit(s,notify=()=>{},sound=()=>{},call=0,operator=-1){
 const r=s.range,m=r?.run;
 if(!m||!s.hp||s.climb||r.goalReached||m.failed)return;
 const i=signalAt(s);
 if(i<0)return notify('无信号  ·  靠近挂黄旗的天线，15 米内按 B',2.6);
 if(!Number.isInteger(call)||call<0||call>=messages.length)return;
 if(m.until-s.time>5.3&&m.operator===operator&&m.call===call)return;
 if(!m.known.includes(i))m.known.push(i);
 m.report=i;m.call=call;m.operator=operator;m.until=s.time+6;
 s.radio=true;s.transmit=false;s.echo=.8;
 sound('radio');if(call)return notify('电文已发出  ·  '+messages[call],2);
 notify('总部已接通  ·  全车组收到 '+atlas.signals[i].name+' 区域图',2.7);
}
export const runEnded=s=>!!(s.range?.run&&(s.range.goalReached||s.range.run.failed));
function finish(s,won){
 const r=s.range;
 r.goalReached=won;r.run.failed=!won;
 r.ceasefire=true;r.warning='';r.warningTime=0;
 r.incoming.length=0;r.bullets.length=0;
 s.engine=false;s.speed=0;s.rpm=0;s.brake=true;
 s.throttle=0;s.steer=0;
}
export function tickRun(s,actors,dt){
 const r=s.range,m=r.run;
 if(!m||r.goalReached||m.failed||!actors.length)return;
 m.staff=actors.length;
 survivalTick(s,actors,dt);
 m.clock+=dt;
 if(!actors.some(p=>p.hp>0)){
   return finish(s,false);
 }
 const end=m.trail.at(-1);
 if(Math.hypot(end[0]-s.x,end[1]-s.z)>=24){
   if(m.trail.length>=240)m.trail.splice(1,1);
   m.trail.push([Math.round(s.x),Math.round(s.z)]);
 }
 if(!actors.some(p=>p.hp>0&&p.seat===1&&!p.external&&!p.climb)||
    distance(s,atlas.goal)>atlas.goal.radius||!s.hullHP||!s.engine||
    s.damage.left||s.damage.right||s.damage.engine)return;
 if(actors.some(p=>p.external||p.climb||!p.hp))return;
 finish(s,true);
}
export function routeHint(s){
 const r=s.range,m=r.run;
 if(m.failed)return '全员倒地  ·  撤离失败  /  Esc 返回主菜单';
 if(r.goalReached)return '北岸撤离成功  ·  '+m.staff+' 人生还   /   '+Math.floor(m.clock/60)+' 分 '+Math.floor(m.clock%60)+' 秒   /   Esc 菜单';
 if(!s.hp)return '已倒地  ·  等待队友靠近后按住 Y 包扎';
 if(s.seat===1&&!s.external&&!s.fault&&r.wires?.some(o=>{
   if(!o.hp||distance(o,s)>19)return false;
   const dx=o.x-s.x,dz=o.z-s.z;
   return dx*Math.sin(s.yaw)-dz*Math.cos(s.yaw)>0&&Math.abs(dx*Math.cos(s.yaw)+dz*Math.sin(s.yaw))<2.5;
 }))return '前方铁丝网  ·  停车，带扳手出舱';
 const hint=suppliesHint(s);
 if(hint)return hint;
 if(m.until>s.time&&m.report>=0)return lastReport(m);
 const i=signalAt(s);
 if(i>=0&&!m.known.includes(i))return atlas.signals[i].name+'  ·  B 收报';
 const d=distance(s,atlas.goal);
 if(d<=atlas.goal.radius)return '北岸  ·  全员回舱，司机启动坦克';
 if(s.fault||s.work||s.bandage||s.climb)return '';
 if(s.external){
   const home=Math.round(distance(position(s),s));
   return home>10?'坦克  '+home+' m':'';
 }
 return s.seat===1?'北岸  '+Math.ceil(d)+' m':'';
}
