// Northbank only. Plan a short drive behind a hard silhouette during reload.
// A firing position must be able to reach the hide AND reverse along that
// same track. The chassis turns, then drives along its axis, never strafes.
import {heightAt} from './escapeMap.js';
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const solid=b=>b.kind==='tank'?!b.hp:b.hp&&['house','wall','truck','tower','tent','flak'].includes(b.kind);
const offsets=[-1.44,0,1.44],sides=[-.99,.99],ends=[-2.43,2.43];
export function hullBlocked(s,o,p,yaw,h){
  for(const d of offsets)if(h.blocked(s,o,h.at(p,0,yaw,d),true))return true;
  // End discs leave the extreme track corners outside their swept hull.
  for(const d of ends)for(const x of sides)if(h.blocked(s,o,h.at(p,0,yaw,d,x),true,.72))return true;
  return false;
}
function canDrive(s,o,p,yaw,h){
  const diff=angle(yaw-o.yaw),turns=Math.ceil(Math.abs(diff)/.18);
  for(let i=1;i<=turns;i++)if(hullBlocked(s,o,o,o.yaw+diff*i/turns,h))return false;
  const count=Math.ceil(h.dist(o,p)/.58);
  for(let i=1;i<=count;i++){
    const point={x:o.x+(p.x-o.x)*i/count,z:o.z+(p.z-o.z)*i/count};
    if(hullBlocked(s,o,point,yaw,h))return false;
  }
  return true;
}
function screened(s,o,p,target,h,obstacle){
  const hit=h.traceRange(s.range,{x:p.x,y:heightAt(p.x,p.z)+1.12,z:p.z},target,o,true);
  return hit?.object===obstacle;
}
function seek(s,o,target,h){
  const a=o.ai,profile=a.profile;
  const search=Math.min(12,profile.patrol*1.46);
  let best=null,lowest=Infinity;
  for(const b of s.range.objects){
    if(b===o||!solid(b)||h.dist(o,b)>search+11)continue;
    const yaw=h.heading(target,b);
    const radius=.5*(Math.abs(Math.cos(yaw-b.yaw))*b.d+Math.abs(Math.sin(yaw-b.yaw))*b.w);
    // The near and far rows allow for long hulls alongside angled buildings.
    for(const depth of [radius+3.45,radius+6.2]){
      for(const side of [0,-1.6,1.6]){
        const p=h.at(b,0,yaw,depth,side),d=h.dist(o,p);
        if(d<1.2||d>search||Math.hypot(p.x-a.homeX,p.z-a.homeZ)>profile.patrol||
           h.dist(p,target)>profile.reach||!screened(s,o,p,target,h,b))continue;
        const direction=h.heading(o,p);
        // Favour reversing into cover while retaining a forward firing sector.
        const reverse=Math.cos(direction-h.heading(p,target))<0;
        const travel=angle(direction+(reverse?Math.PI:0));
        const cost=d/profile.pace+Math.abs(angle(travel-o.yaw))/profile.turn+
          (b.h<2 ? .9 : 0)+Math.abs(side)*.18;
        if(cost>=lowest||!canDrive(s,o,p,travel,h))continue;
        lowest=cost;
        best={id:b.index,hide:p,peek:{x:o.x,z:o.z},yaw:travel,phase:'back',wait:.6,check:.25,
          until:s.range.opposition.time+Math.min(20,2*cost+profile.reload+4)};
      }
    }
  }
  return best;
}
// A field with no usable hide still offers a second firing angle. During
// reload use a diagonal bound on the tracks, picking reverse if that keeps
// the gun facing the target. Recheck the sight AND barrel beyond the hull.
function displace(s,o,target,h,mobility){
  const a=o.ai,{pace,turn,reach,patrol}=a.profile;
  const direction=h.heading(o,target),distance=h.dist(o,target);
  const step=Math.min(patrol*.54,pace*mobility*1.95);
  if(step<1.4)return null;
  const side=a.nextSide||(o.index%2?1:-1);
  const away=distance<Math.min(28,reach*.63)?-1:1;
  // A heavy keeps its reinforced glacis towards incoming fire. Scouts
  // can use a wider angle to reach a side street within the same reload.
  const arcs=o.role==='heavy'?[.49,.32,.18]:o.role==='medium'?[.8,.56,.3]:[1.04,.66,.36];
  for(const forward of [away,-away]){
    for(const arc of arcs){
      for(const flank of [side,-side]){
        const p=h.at(o,0,direction,step*Math.cos(arc)*forward,step*Math.sin(arc)*flank);
        const range=h.dist(p,target);
        if(range<12||range>reach-.45||Math.hypot(p.x-a.homeX,p.z-a.homeZ)>patrol-.98)continue;
        let yaw=h.heading(o,p);
        if(Math.cos(yaw-o.yaw)<0)yaw=angle(yaw+Math.PI);
        // Allow for turning, acceleration and braking before the next shell.
        const eta=Math.abs(angle(yaw-o.yaw))/turn+step/(pace*mobility)+pace*mobility/2.5;
        if(eta>a.delay+.45)continue;
        p.y=heightAt(p.x,p.z)+2.08;
        const muzzle=h.at(p,p.y,h.heading(p,target),4.76);
        if(h.traceRange(s.range,p,target,o)||h.traceRange(s.range,p,muzzle,o)||
           h.traceRange(s.range,muzzle,target,o)||!canDrive(s,o,p,yaw,h))continue;
        a.nextSide=-flank;
        return {phase:'bound',yaw,peek:p};
      }
    }
  }
  return null;
}
// Search only the last reported position. A short hull turn and a straight
// drive (or reverse) should expose both the sight and the muzzle. Stop this
// search on visual contact, a blocked route, or expiry of the report.
function firingLane(s,o,last,h){
  const a=o.ai,bearing=h.heading(o,last),sign=o.index%2?-1:1;
  const view={x:o.x,y:o.y+2.08,z:o.z};
  const blind=h.traceRange(s.range,view,last,o);
  for(const [advance,side] of blind?[[2,3],[2,5],[3,7],[1,9],[-2,5]]:[[4,1.4],[3,3.4],[0,4]]){
    for(const offset of [sign,-sign]){
      const p=h.at(o,0,bearing,advance,side*offset);
      const d=h.dist(p,last);
      if(d<8||d>a.profile.reach||Math.hypot(p.x-a.homeX,p.z-a.homeZ)>a.profile.patrol)continue;
      p.y=heightAt(p.x,p.z)+2.08;
      const muzzle=h.at(p,p.y,h.heading(p,last),4.76);
      if(h.traceRange(s.range,p,last,o)||h.traceRange(s.range,p,muzzle,o)||h.traceRange(s.range,muzzle,last,o))continue;
      let yaw=h.heading(o,p);
      if(Math.cos(yaw-o.yaw)<0)yaw=angle(yaw+Math.PI);
      if(canDrive(s,o,p,yaw,h))return {yaw,peek:p};
    }
  }
  return null;
}

export function armourMove(s,o,target,dt,mobility,h){
  const a=o.ai,t=s.range.opposition.time;
  if(a.withdraw){
    a.withdraw=false;
    if(!a.screen&&a.seen&&h.dist(o,target)>10){
      a.screen=seek(s,o,target,h)||(a.delay>2&&displace(s,o,target,h,mobility));
      if(a.screen){a.turn=0;a.aim=0;o.speed=0;}
    }
  }
  if(a.seen||a.screen)a.search=null;
  if(a.screen?.phase==='bound'){
    if(a.seen)return follow(s,o,a.screen,dt,mobility,h);
    a.screen=null;o.speed=0;
  }
  if(!a.screen){
    if(a.seen&&a.settle>t&&a.delay>0){o.speed=0;return true;}
    if(a.seen||a.march||!a.memory||t>=a.until||h.dist(o,target)<9)return false;
    if(!a.search&&t>=(a.lookAgain||0)){
      a.search=firingLane(s,o,target,h);a.lookAgain=t+1.2+o.index%5*.12;
    }
    if(!a.search)return false;
    return follow(s,o,a.search,dt,mobility,h);
  }
  const c=a.screen,b=s.range.objects[c.id];
  c.check-=dt;
  if(!b||!solid(b)||t>c.until||c.check<=0&&!screened(s,o,c.hide,target,h,b)){
    a.screen=null;o.speed=0;return false;
  }
  if(c.check<=0)c.check=.25;
  const distance=h.dist(c.peek,c.hide);
  if(c.phase==='hold'){
    o.speed=0;
    c.wait-=dt;
    if(c.wait<=0&&a.delay<=distance/(a.profile.pace*mobility)+1.15)c.phase='out';
    return true;
  }
  return follow(s,o,c,dt,mobility,h);
}

function follow(s,o,c,dt,mobility,h){
  const a=o.ai;
  const delta=angle(c.yaw-o.yaw);
  if(Math.abs(delta)>1e-5){
    const yaw=o.yaw+Math.sign(delta)*Math.min(Math.abs(delta),a.profile.turn*dt);
    if(hullBlocked(s,o,o,yaw,h)){a.screen=a.search=null;o.speed=0;return false;}
    // Maintain turret bearing while the chassis turns underneath.
    if(o.modules.turret.hp>0)o.turret=angle(o.turret+o.yaw-yaw);
    h.face(o,yaw);o.speed=0;
    return true;
  }
  const dest=c.phase==='back'?c.hide:c.peek,d=h.dist(o,dest);
  const pace=Math.min(a.profile.pace*mobility,o.speed+2.5*dt,Math.sqrt(5*d));
  const travel=Math.min(d,pace*dt);
  if(travel>0){
    const p={x:o.x+(dest.x-o.x)*travel/d,z:o.z+(dest.z-o.z)*travel/d};
    if(hullBlocked(s,o,p,o.yaw,h)){a.screen=a.search=null;o.speed=0;return false;}
    o.x=p.x;o.z=p.z;o.y=heightAt(p.x,p.z);o.speed=pace;o.stride+=travel;
  }
  if(d-travel<.015){
    o.speed=0;
    if(c.phase==='back')c.phase='hold';
    else{
      if(c.phase==='bound')a.settle=s.range.opposition.time+Math.max(0,a.delay);
      a.screen=a.search=null;
    }
  }
  return true;
}
