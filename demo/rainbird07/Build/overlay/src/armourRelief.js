// Reinforcement armour approaches a reported sector. It is not allowed to
// track a moving player until the normal gunner acquires a visible contact.
import {heightAt,passable} from './escapeMap.js';
import {touches,traceRange} from './range.js';
import {FOG_FAR} from './northWeather.js';

const hidden=FOG_FAR+6;
const offsets=[0,2.4,-2.4,6,-6,9,-9,14,-14,22,-22,29,-29,35,-35];
const sq=(p,q)=>(p.x-q.x)**2+(p.z-q.z)**2;
const pose=(o,p,yaw)=>{
  o.x=p.x;o.z=p.z;o.y=heightAt(p.x,p.z);
  o.yaw=yaw;o.c=Math.cos(yaw);o.sn=Math.sin(yaw);
};

export function sendArmour(s,tanks,origin,heading,crew,wave,occupied=[]){
  if(!tanks.length)return [];
  const r=s.range,placed=[],lanes=[];
  const local=r.objects.filter(b=>Math.abs(origin.x-b.x)<117&&Math.abs(origin.z-b.z)<117);
  const target={x:origin.x,z:origin.z,y:origin.y??heightAt(origin.x,origin.z)+1.16};
  // A 1.84 m swept radius at 1 m intervals encloses the three chassis
  // discs and track corners, with the ends extended by three metres.
  function open(p){
    if(!passable(p.x,p.z,1.84))return false;
    for(const b of local)
      if(Math.abs(b.x-p.x)<8&&Math.abs(b.z-p.z)<8&&touches(b,p,1.84))return false;
    for(const b of occupied)if(sq(p,b)<6.25)return false;
    // Check the full approach swept by earlier tanks in this column.
    // Advancing at different speeds must not force a crossing.
    for(const {x,z,dx,dz,len} of lanes){
      const u=p.x-x,v=p.z-z,t=Math.max(0,Math.min(len,u*dx+v*dz));
      if((u-t*dx)**2+(v-t*dz)**2<4.2**2)return false;
    }
    for(const b of crew)if(sq(p,b)<6**2)return false;
    return true;
  }
  function clearSight(p){
    return !traceRange(r,{x:p.x,z:p.z,y:heightAt(p.x,p.z)+2.08},target,null,true);
  }
  // First try the convoy bearing, then fan out to other streets. The
  // lateral offsets also let the second vehicle enter on a parallel lane.
  for(let i=0;i<72*offsets.length&&placed.length<tanks.length;i++){
    const k=i%72,angle=heading+(k%2?-1:1)*Math.ceil(k/2)*Math.PI/36;
    const dx=Math.sin(angle),dz=-Math.cos(angle),offset=offsets[Math.floor(i/72)];
    const at=d=>({x:origin.x+dx*d-dz*offset,z:origin.z+dz*d+dx*offset});
    const start=at(hidden+4);
    if(crew.some(q=>sq(start,q)<hidden**2))continue;
    // Reject a blocked approach quickly before sweeping the rest.
    if(!open(at(37))||!open(at(70)))continue;
    let end;
    for(let d=hidden+7;d>=14;d--){
      if(!open(at(d)))break;
      if(d%3===0&&(d+3)**2+offset**2<=40**2&&clearSight(at(d+3))){end=at(d+3);break;}
    }
    if(!end)continue;
    const o=tanks[placed.length];
    pose(o,start,Math.atan2(-dx,-dz));
    Object.assign(o.ai,{homeX:o.x,homeZ:o.z,wave,march:end});
    lanes.push({x:end.x,z:end.z,dx,dz,len:Math.sqrt(sq(start,end))});
    placed.push(o);
  }
  return placed;
}

export function driveRelief(s,o,dt,h){
  const a=o.ai,m=o.modules;
  const mobility=Math.min(m.left.hp/m.left.max,m.right.hp/m.right.max,m.engine.hp/m.engine.max);
  if(s.range.ceasefire||!mobility){o.speed=0;return;}
  const d=h.dist(o,a.march);
  if(d<.12){o.speed=0;a.march=null;return;}
  // Road speed is higher than shooting from cover. The shared drivetrain
  // still accelerates, steers and tests all seven points each tick.
  const speed=Math.min((a.profile.pace+1.8)*mobility,Math.sqrt(3*d));
  h.move(s,o,dt,h.heading(o,a.march),speed,true);
  // Wait for crossing infantry instead of swerving into an untested lane.
  a.turn=0;a.homeX=o.x;a.homeZ=o.z;
}
