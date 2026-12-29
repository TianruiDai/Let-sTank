import {preset} from './layout.js';
export const goal=1800;
export const start=(layout=preset())=>({layout,done:false,elapsed:0,odometer:0,found:[false,false]});
export function stepJourney(s,dt){
  const j=s.journey;
  if(!j)return;
  if(!j.done){
    j.elapsed+=dt;
    j.odometer+=Math.abs(s.speed)*dt;
  }
  if(Math.abs(s.x)>600||s.z>100||s.z< -1900){
    s.x=Math.max(-600,Math.min(600,s.x));
    s.z=Math.max(-1900,Math.min(100,s.z));
    s.speed=0;
  }
  if(!s.external&&!s.climb&&Math.hypot(s.x,s.z+goal)<=18&&Math.abs(s.speed)<.3)j.done=true;
}
function position(s){
  if(!s.external)return [s.x,-s.z];
  const {x,z}=s.outdoor,c=Math.cos(s.yaw),a=Math.sin(s.yaw);
  return [s.x+c*x-a*z,-s.z-a*x-c*z];
}
const names=['车队记录','秘密档案'];
export function nearby(s){
  const j=s.journey;
  if(!j||j.done||!s.external||s.climb||!s.hp)return -1;
  const [x,y]=position(s);
  return j.layout.sites.findIndex(([u,v],i)=>!j.found[i]&&Math.hypot(x-u,y-v)<=5);
}
export function collect(s){
  const i=nearby(s);
  if(i<0)return '';
  s.journey.found[i]=true;
  return i?'档案入册 · 货运目的地为第十三工业区':'记录入册 · 另一辆车将密封箱送往东侧哨塔';
}
export function guidance(s){
  const j=s.journey,[log,file]=j.found;
  if(j.done)return '已抵达绿洲镇　·　'+(log?'合同完成':'未交记录')+(file?' ＋ 秘密档案':'')+'　·　'+(300+600*log+200*file)+' 点　·　'+Math.round(j.odometer)+' m / '+Math.floor(j.elapsed/60)+' 分 '+Math.floor(j.elapsed%60)+' 秒';
  const [x,y]=position(s);
  function nav([u,v]){
    const d=Math.hypot(x-u,y-v),a=Math.atan2(u-x,v-y)-s.yaw-(s.external?s.outdoor.yaw:0);
    const angle=Math.round(Math.atan2(Math.sin(a),Math.cos(a))*180/Math.PI);
    return Math.ceil(d)+' m '+(Math.abs(angle)<3?'↑':(angle<0?'左':'右')+Math.abs(angle)+'°');
  }
  if(Math.abs(s.x)>595||s.z>95||s.z< -1895)return '地图边界　·　请调头';
  const i=nearby(s);
  if(i>=0)return '按 E 取回'+names[i];
  if(s.external&&!s.climb&&log&&file)return '返回坦克　'+nav([s.x,-s.z])+'　·　靠近车侧按 E';
  if(Math.hypot(x,y-goal)<=18&&!s.external)return '绿洲镇　·　刹停结束旅程';
  let line='绿洲镇 '+nav([0,goal]);
  const k=log?1:0;
  if(!j.found[k]){
    const p=j.layout.sites[k],close=Math.hypot(p[0]-x,p[1]-y)<32;
    line+='　│　选做 · '+names[k]+' '+nav(p);
    if(close&&!s.external)line+='　停车下车查找黄旗';
  }
  if(s.external)line+='　│　车 '+nav([s.x,-s.z]);
  return line;
}
