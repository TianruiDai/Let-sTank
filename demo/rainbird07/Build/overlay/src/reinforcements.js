// Relief columns belong to the authoritative simulation. Their site IDs and
// weapons never change, so snapshots, scavenging and late joins agree even
// when a squad is wiped out. Idle slots are beyond all playable camera ranges.
import {FOG_FAR} from './northWeather.js';
import {heightAt,passable} from './escapeMap.js';
import {touches,footPosition} from './range.js';

// Separate pools keep the unit type and gunner rig stable on every client.
// No initial garrison is removed to make room for the first assaults.
const pool=(kind,roles)=>roles.map(role=>({kind,role,mobile:true,reserve:true}));
export const reserves=[
  ...pool('soldier',Array.from({length:80},(_,i)=>i%8===7?'sniper':i%8===6||i%4===3?'gunner':'rifle')),
  ...pool('tank',['light','medium','heavy','light','medium','heavy','light','medium','medium']),
  ...pool('plane',['','','',''])
].map((site,i)=>({...site,x:2500+i*8,z:0,angle:0}));
import {sendArmour,driveRelief} from './armourRelief.js';
import {sendAir} from './airRelief.js';
import {enemyModules} from './enemyArmor.js';
const period=50,hidden=FOG_FAR+6;
const away=(p,crew)=>crew.every(q=>(q.x-p.x)**2+(q.z-p.z)**2>=hidden**2);
const formations=[
  [8,[],0],
  [10,['light'],0],
  [12,['medium'],0],
  [14,['medium'],1],
  [16,['medium','light'],1],
  [18,['heavy','medium'],2]
];
export function wavePlan(wave){
  const [infantry,tanks,planes]=formations[Math.min(formations.length,wave)-1];
  return {infantry,tanks:[...tanks],planes};
}

// Find several traversable approaches before assigning the column tails.
// A narrow opening may admit a long single file. Never put a new soldier
// behind a blocker merely because there was room for the lead scout.
function approaches(r,origin,heading,crew,count){
  const nearby=r.objects.filter(o=>Math.abs(o.x-origin.x)<139&&Math.abs(o.z-origin.z)<139);
  function clear(p){
    if(!passable(p.x,p.z,.49))return false;
    for(const b of nearby){
      if(Math.abs(b.x-p.x)<7&&Math.abs(b.z-p.z)<7&&touches(b,p,.49))return false;
    }
    return true;
  }
  const paths=[];
  for(let i=0;i<144&&paths.length<Math.max(2,Math.ceil(count/4));i++){
    const sweep=i%48,turn=Math.floor(i/48);
    const angle=heading+((i%2?1:-1)*Math.ceil(sweep/2)+turn/3)*Math.PI/24;
    const dx=Math.sin(angle),dz=-Math.cos(angle),side=(i%2?1:-1)*(1.5+turn*4);
    const p=d=>({x:origin.x+d*dx-side*dz,z:origin.z+d*dz+side*dx});
    const start=p(hidden+2);
    if(!away(start,crew)||!clear(start)||paths.some(a=>Math.hypot(a.start.x-start.x,a.start.z-start.z)<4))continue;
    let d=hidden+2;
    for(;d>17;d-=.5)if(!clear(p(d)))break;
    if(d>33)continue;
    paths.push({start,end:p(d+1),p});
  }
  const positions=[];
  for(let row=0;row<count&&paths.length;row++){
    for(const path of paths){
      if(path.blocked)continue;
      const offset=hidden+2+row*2.5;
      for(let d=offset-2;row&&d<=offset;d+=.5){
        if(!clear(path.p(d))){path.blocked=true;break;}
      }
      if(path.blocked)continue;
      const p=path.p(offset);
      if(!away(p,crew)||positions.some(a=>Math.hypot(a.p.x-p.x,a.p.z-p.z)<1.45))continue;
      positions.push({p,end:path.end});
      if(positions.length>=count)return positions;
    }
  }
  return positions;
}

function activate(r,o,wave,march){
  const tank=o.kind==='tank';
  Object.assign(o,{hp:o.max,hit:0,part:'',fall:0,stride:0,speed:0,flash:0,mgFlash:0,
    aim:0,glint:0,pitch:0,roll:0,turret:0,elevation:0});
  delete o.death;
  if(r.run.looted)delete r.run.looted[o.index];
  o.ai={expedition:true,homeX:o.x,homeZ:o.z,health:o.max,aim:0,delay:tank?2:1,
    shots:0,turn:0,burst:0,wave,march,profile:o.ai.profile};
  if(tank){o.ai.secondary=1.3;o.modules=enemyModules();}
}

function order(s,m,contacts){
  const wave=++m.wave;
  const mark=contacts[(wave-1)%contacts.length];
  // Freeze the last reported location. Do not follow a hidden moving player.
  const heading=s.yaw+(s.speed<0?Math.PI:0)+(wave%3===1?0:wave%3===2?-Math.PI/4:Math.PI/4);
  return {wave,...wavePlan(wave),origin:{...mark.pos},heading,retry:0};
}

export function reinforce(s,dt,contacts){
  const r=s.range,m=r.opposition.relief;
  if(!m?.pool.length||r.ceasefire||r.goalReached||r.run.failed)return;
  m.elapsed+=dt;
  if(!contacts.length)return;
  if(m.elapsed+1e-7>=period){
    m.elapsed=Math.max(0,m.elapsed-period);
    m.pending=order(s,m,contacts);
  }
  const plan=m.pending;
  if(!plan||(plan.retry-=dt)>0)return;
  const {origin,heading,wave}=plan;
  const crew=[s];
  for(const {s:a} of s.crewActors||[{s}])if(a.external)crew.push(footPosition(a));
  // Keep disabled hulls, salvage in transit and near corpses. No clearing
  // a road at the last moment for the spawn of a new detachment.
  const available=m.pool.filter(o=>{
    if(!away(o,crew)||r.run.looted?.[o.index]==='carried')return false;
    if(o.reserve&&!o.ai.wave)return true;
    if(o.ai.wave===wave)return false;
    if(o.kind==='plane')return o.ai.sortieDone||o.ai.landed&&r.opposition.time-o.ai.fallenAt>=period;
    if(o.ai.wave&&wave-o.ai.wave<2)return false;
    if(!o.hp)return o.fall===1&&r.opposition.time-o.ai.fallenAt>=period;
    return !o.ai.engaged&&!o.ai.march&&(!o.modules||Object.values(o.modules).every(q=>q.hp===q.max));
  });
  const rank=o=>o.reserve&&!o.ai.wave?-1:o.ai.wave??wave;
  available.sort((a,b)=>rank(a)-rank(b));
  // Armour chooses broad lanes first. Infantry see the new hulls when
  // finding their own approaches. Air cover is independent of road capacity.
  if(plan.tanks.length){
    const slots=plan.tanks.map(role=>available.find(o=>o.kind==='tank'&&o.role===role)).filter(Boolean);
    for(const o of sendArmour(s,slots,origin,heading,crew,wave)){
      activate(r,o,wave,o.ai.march);plan.tanks.splice(plan.tanks.indexOf(o.role),1);
    }
  }
  if(plan.planes){
    const slots=available.filter(o=>o.kind==='plane').slice(0,plan.planes);
    plan.planes-=sendAir(s,slots,origin,heading,crew,wave).length;
  }
  if(plan.infantry){
    const troops=available.filter(o=>o.kind==='soldier');
    const paths=approaches(r,origin,heading,crew,plan.infantry);
    // Only dispatch a complete, mixed group. An obstructed alley can
    // delay a squad, never strand a lone gunner in place of a wave.
    while(plan.infantry){
      const n=plan.infantry>=14?plan.infantry/2:plan.infantry;
      if(paths.length<n||troops.length<n)break;
      const group=[];
      for(const role of ['rifle','gunner','sniper']){
        const i=troops.findIndex(o=>o.role===role);
        if(i>=0)group.push(...troops.splice(i,1));
      }
      if(group.length<3)break;
      while(group.length<n){
        const role=group.length%5===0?'gunner':'rifle';
        const i=troops.findIndex(o=>o.role===role);
        group.push(...troops.splice(i>=0?i:0,1));
      }
      for(const o of group){
        const {p,end}=paths.shift();
        const yaw=Math.atan2(end.x-p.x,end.z-p.z);
        Object.assign(o,{...p,y:heightAt(p.x,p.z),yaw,c:Math.cos(yaw),sn:Math.sin(yaw),
          squad:'wave'+wave+'-'+plan.infantry});
        activate(r,o,wave,end);
      }
      plan.infantry-=n;
    }
  }
  // Retry only the missing part, with a different approach. A late arrival
  // never resets the next wave's clock or accumulates an unbounded backlog.
  if(plan.infantry+plan.tanks.length+plan.planes===0||m.elapsed>=18)m.pending=null;
  else{plan.heading+=1.94;plan.retry=3;}
}

export function advanceRelief(s,o,dt,h){
  if(o.kind==='tank')return driveRelief(s,o,dt,h);
  const a=o.ai;
  if(s.range.ceasefire){o.speed=0;return;}
  if(h.dist(o,a.march)<.45||o.stride>134){a.march=null;o.speed=0;return;}
  h.move(s,o,dt,h.heading(o,a.march),3.8,false);
  a.homeX=o.x;a.homeZ=o.z;
}
