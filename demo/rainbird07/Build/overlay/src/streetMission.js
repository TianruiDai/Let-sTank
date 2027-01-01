// Ship and crew are sampled only by the owner of the simulation. Remote
// players send their regular controls, never a switch id or a progress value.
export const switches=[
  {key:'a',name:'钟楼巷',x:-10.6,z:-13,seconds:4},
  {key:'b',name:'锅炉房',x:29.5,z:-23.5,seconds:6}
];
export const newMission=()=>({a:0,b:0,need:0,zone:0,count:1});
export const unlocked=r=>r?.mission?.a===1&&r?.mission?.b===1;
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const operating=p=>p.hp>0&&!p.climb;
export function streetFoot(ship,p){
  const {x,z}=p.outdoor,c=Math.cos(ship.yaw),s=Math.sin(ship.yaw);
  return {x:ship.x+c*x-s*z,z:ship.z+s*x+c*z};
}
const messages=['正在送电','坦克靠近至 22 m 内','司机停车','驾驶席缺人','主炮位缺人','车首机枪缺人','步兵进入灯圈'];
function requirement(ship,crew,point){
  if(distance(ship,point)>22)return 1;
  if(Math.abs(ship.speed)>=.5)return 2;
  const seated=n=>crew.some(p=>operating(p)&&!p.external&&p.seat===n);
  if(crew.length>=2&&!seated(1))return 3;
  if(crew.length>=3&&!seated(3))return 4;
  if(crew.length>=4&&!seated(2))return 5;
  return crew.some(p=>operating(p)&&p.external&&p.outdoor&&distance(streetFoot(ship,p),point)<=2.6)?0:6;
}
export function tickStreetMission(ship,actors,dt){
  const r=ship.range;if(!r?.street)return;
  const m=r.mission??=newMission();
  if(r.goalReached||unlocked(r))return;
  m.count=Math.max(1,actors.length);m.zone=0;m.need=0;
  let nearest=Infinity;
  for(const [i,point] of switches.entries()){
    const k=point.key;if(m[k]===1)continue;
    const need=requirement(ship,actors,point);
    const d=distance(ship,point);
    if(d<=22&&d<nearest||!need){
      m.zone=i+1;m.need=need;nearest=need?d:0;
    }
    if(need)m[k]=Math.max(0,m[k]-.12*dt);
    else{
      m[k]+=dt/point.seconds;
      if(m[k]>=1-1e-8){m[k]=1;m.zone=0;}
    }
  }
}
export function missionHint(s){
  const r=s.range,m=r.mission;
  if(r.goalReached)return '海关已抵达   ·   双闸任务完成';
  if(unlocked(r))return '两站已通电   ·   驶入海关终点圈';
  const q=switches[m.zone-1];
  if(q&&m[q.key]<1){
    const tip=m.need===6&&!s.external?(s.seat&&m.count===1?'右键离座 · V 找舱盖':'步兵下车进灯圈'):messages[m.need];
    return q.key.toUpperCase()+'  '+q.name+'   ·   '+tip+'   '+Math.floor(m[q.key]*100)+'%';
  }
  const p=s.external&&s.outdoor?streetFoot(s,s):s;
  return switches.map(t=>t.key.toUpperCase()+' '+t.name+' '+(m[t.key]===1?'✓':Math.ceil(distance(p,t))+' m')).join('    /    ');
}
