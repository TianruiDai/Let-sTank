import {heightAt} from './escapeMap.js';
const grade=(s,p)=>s.range.run?heightAt(p.x,p.z):0;
// Infantry choose a protected position and a separate firing position. Sliding
// between them moves the soldier's actual hit boxes, including during retreat.
const roles={
  rifle: {reach:31,search:8.5,windup:1.05,speed:3.05,step:1.55,muzzle:1.13},
  gunner:{reach:44,search:7,windup:1.2,speed:2.35,step:1.06,muzzle:1.31},
  sniper:{reach:85,search:6,windup:2.35,speed:2.05,step:.72,muzzle:1.51}
};
const expedition={
  rifle: {...roles.rifle,reach:43,search:10,windup:.68,speed:3.23},
  gunner:{...roles.gunner,reach:59,search:8,windup:.82,speed:2.48},
  sniper:{...roles.sniper,reach:96,windup:1.64}
};
export const infantryRole=(r,o)=>(r.run?expedition:roles)[o.role]||roles.rifle;
const solid=new Set(['wall','house','truck','crate','sandbags','tent']);
const patrol={moved:false,canAim:true},moving={moved:true,canAim:false},ready={moved:true,canAim:true};
const clamp=(x,m)=>Math.max(-m,Math.min(m,x));
const gap=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

// Swept shoulders. Also used for the short routes around a corner, so a
// nearer point on the opposite side of a wall is never reached through it.
function clear(s,o,a,b,h){
  const n=Math.max(1,Math.ceil(h.dist(a,b)/.26));
  for(let i=1;i<=n;i++){
    const p={x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n};
    if(h.blocked(s,o,p,false))return false;
  }
  return true;
}
function screened(s,o,p,target,h){
  // A low sandbag protects the torso but leaves the head exposed.
  return h.traceRange(s.range,{...p,y:grade(s,p)+.82},target,o,true)?.object;
}
function sight(s,o,p,target,h,role){
  const y=grade(s,p);
  const muzzle=h.at(p,y+1.08,h.heading(p,target),role.muzzle,-.23);
  return h.dist(p,target)<role.reach&&h.visible(s,o,{...p,y:y+1.15},target)&&
    !h.traceRange(s.range,{...p,y:y+1.08},muzzle,o)&&h.visible(s,o,muzzle,target);
}

function seek(s,o,target,h,role){
  let best=null,cost=role.search+1.8;
  const occupied=s.range.objects.filter(b=>b!==o&&b.hp&&b.ai?.cover);
  for(const b of s.range.objects){
    const wreck=s.range.run&&b.kind==='tank'&&!b.hp;
    if(!wreck&&(!b.hp||!solid.has(b.kind))||h.dist(b,o)>role.search+b.radius)continue;
    // Work in the obstacle's own frame. Consider its back and flank if the
    // shot is oblique. Each corner can be used by only one soldier at a time.
    const bearing=h.heading(b,target);
    for(const flank of [false,true]){
      const half=(flank?b.d:b.w)*.5,depth=(flank?b.w:b.d)*.5+.55;
      let yaw=b.yaw+(flank?Math.PI*.5:0);
      const dot=Math.cos(yaw-bearing);
      if(half<.5||Math.abs(dot)<.29)continue;
      if(dot>0)yaw+=Math.PI;
      for(const side of [-1,1]){
        const hide=h.at(b,0,yaw,depth,side*(half-.54));
        // Leave enough room for the barrel to swing across the corner.
        const room=s.range.run?role.muzzle:.61;
        const peek=h.at(b,0,yaw,depth,side*(half+room));
        let score=h.dist(o,hide);
        if(score>role.search||score>=cost||screened(s,o,hide,target,h)!==b)continue;
        if(occupied.some(m=>h.dist(m.ai.cover.hide,hide)<1||h.dist(m.ai.cover.peek,peek)<1))continue;
        if(!sight(s,o,peek,target,h,role)||!clear(s,o,peek,hide,h)||h.blocked(s,o,peek,false))continue;
        const route=[];
        if(!clear(s,o,o,hide,h)){
          if(!clear(s,o,o,peek,h)){
            const corner=h.at(b,0,yaw,-depth,side*(half+room));
            if(!clear(s,o,o,corner,h)||!clear(s,o,corner,peek,h))continue;
            route.push(corner);
          }
          route.push(peek);
          score=h.dist(o,route[0])+h.dist(peek,hide)+(route.length===2?h.dist(route[0],peek):0);
        }
        // Prefer full-height masonry over a crate or a nearby fuel dump.
        if(b.h<1.4)score+=.98;
        if(s.range.objects.some(q=>q.hp&&(q.kind==='drum'||q.kind==='cache')&&h.dist(q,hide)<3))score+=1.65;
        if(score>=cost)continue;
        cost=score;
        best={id:b.index,hide,peek,route,phase:'back',shots:o.ai.shots,check:.27};
      }
    }
  }
  return best;
}

function step(s,o,p,target,dt,speed,h){
  const d=h.dist(o,p);
  const pace=s.range.run?Math.min(speed,Math.sqrt(26*d)):speed;
  const travel=Math.min(d,dt*Math.min(o.speed+dt*12,pace));
  if(travel>0){
    const q={x:o.x+(p.x-o.x)*travel/d,z:o.z+(p.z-o.z)*travel/d};
    if(!clear(s,o,o,q,h)){o.speed=0;return false;}
    o.x=q.x;o.z=q.z;o.stride+=travel;
    if(s.range.run)o.y=heightAt(o.x,o.z);
  }
  o.speed=dt>0&&travel<d?travel/dt:0;
  // A short combat bound is a side-step, not a pair of abrupt quarter turns.
  const direction=d>(s.range.run?5.25:1.7)?h.heading(o,p):h.heading(o,target);
  h.face(o,o.yaw+clamp(gap(direction,o.yaw),dt*5));
  return true;
}

// Short alternating lateral steps, with a small closing component for rifles.
// A gunner plants both feet during a burst and a sniper holds for the glint.
function sidestep(s,o,target,dt,h,role){
  const a=o.ai,d=h.dist(o,target);
  if(a.aim||a.burst||a.delay<role.windup){
    a.dodge=null;
    return patrol;
  }
  if(!h.visible(s,o,{x:o.x,y:o.y+1.15,z:o.z},target)){a.dodge=null;return patrol;}
  if(!a.dodge||h.dist(o,a.dodge)<.055){
    a.dodge=null;
    a.side=-(a.side||(o.index%2?-1:1));
    const bias=o.role==='rifle'&&d>12?.94:0;
    const width=role.step*(1+.2*Math.sin(o.index*3.4+s.range.opposition.time*2.2));
    for(const side of [a.side,-a.side]){
      const point=h.at(o,0,h.heading(o,target),bias,side*width);
      if(clear(s,o,o,point,h)){a.dodge=point;a.side=side;break;}
    }
    if(!a.dodge)return patrol;
  }
  if(!step(s,o,a.dodge,target,dt,role.speed*.8,h))a.dodge=null;
  return ready;
}

// In open streets, hold a gun line and let riflemen cross to a different
// angle under support. Reuse the same collision and muzzle probes as cover.
function streetMove(s,o,target,dt,h,role){
  const a=o.ai,r=s.range,t=r.opposition.time;
  const nearHull=h.dist(s,o)<4.5;
  if(!a.shift&&(nearHull||!a.burst&&!a.aim)&&t>=(a.rethink||0)){
    const ally=r.objects[a.support],urgent=t<a.recover||nearHull;
    const blind=!a.seen||!sight(s,o,o,target,h,role);
    const flank=o.role==='rifle'&&ally?.hp&&ally.role!=='rifle'&&h.dist(o,target)>7&&a.delay>1;
    // A shot gives away an uncovered marksman. Use the reload window
    // for a single displacement instead of swaying constantly left/right.
    const exposed=o.role!=='gunner'&&a.delay>1&&a.shots>0&&a.shots!==a.relocated;
    a.rethink=t+.7+.12*(o.index%5);
    if(blind||flank||urgent||exposed){
      const bearing=h.heading(o,nearHull?s:target);
      const separation=ally?(o.x-ally.x)*Math.cos(bearing)-(o.z-ally.z)*Math.sin(bearing):0;
      const preferred=Math.sign(separation)||(o.index%2?-1:1);
      const advance=nearHull?-2.65:urgent||h.dist(o,target)<7?-1.3:flank?2.2:.65;
      // Short, finite bounds. If we cannot find a safe endpoint, keep
      // watching rather than running against a blocked corner every frame.
      for(const width of flank&&!urgent?[5,3.6,2.3]:[2.6,4,1.7]){
        for(const side of [preferred,-preferred]){
          const q=h.at(o,0,bearing,advance,side*width);
          if(h.blocked(s,o,q,false)||!clear(s,o,o,q,h))continue;
          if(!urgent&&!sight(s,o,q,target,h,role))continue;
          if(r.objects.some(b=>b!==o&&b.hp&&b.ai?.shift&&h.dist(b.ai.shift,q)<1.3))continue;
          a.shift=q;a.turn=0;a.relocated=a.shots;break;
        }
        if(a.shift)break;
      }
    }
  }
  if(a.shift){
    const ok=step(s,o,a.shift,target,dt,role.speed,h);
    if(!ok||h.dist(o,a.shift)<.025){
      a.shift=null;a.rethink=t+(ok?3+o.index%3:.6);
    }
    return moving;
  }
  // A planted gun (or a rifleman waiting on a report) scans that sector.
  o.speed=0;
  h.face(o,o.yaw+clamp(gap(h.heading(o,target),o.yaw),dt*3.4));
  return ready;
}

// Check a complete, straight landing lane before leaving the ground. Only
// cross the short face of an authored sandbag wall, never wire or masonry.
function planVault(s,o,target,h){
  const a=o.ai,t=s.range.opposition.time;
  if(o.role!=='rifle'||!a.shots||!a.seen||a.attempt===a.shots||a.nextVault>t||
    h.dist(o,target)<10||a.delay<1.5)return;
  a.attempt=a.shots;
  for(const b of s.range.objects){
    if(b.kind!=='sandbags'||!b.hp||b.h>1||h.dist(b,o)>5)continue;
    const sign=(o.x-b.x)*b.sn+(o.z-b.z)*b.c<0?1:-1;
    const yaw=b.yaw+(sign<0?Math.PI:0);
    if(Math.cos(yaw-h.heading(o,target))<.74)continue;
    const offset=sign*((o.x-b.x)*b.c-(o.z-b.z)*b.sn);
    if(Math.abs(offset)>b.w*.5+1.21)continue;
    const side=clamp(offset,b.w*.5-.53);
    const start=h.at(b,0,yaw,-1.76,side),end=h.at(b,0,yaw,1.76,side);
    if(!clear(s,o,o,start,h)||!sight(s,o,end,target,h,expedition.rifle))continue;
    start.y=grade(s,start);end.y=grade(s,end);
    if(Math.max(Math.abs(start.y-b.y),Math.abs(end.y-b.y))>.13)continue;
    let clearArc=true;
    for(let i=0;i<=18;i++){
      const p=h.at(b,0,yaw,3.52*(i/18-.5),side);
      if(h.blocked(s,o,p,false,.44,b)||Math.abs(grade(s,p)-b.y)>.17){clearArc=false;break;}
    }
    if(clearArc)return {id:b.index,start,end,yaw,time:0};
  }
}

// A one-second ballistic crossing (g = 9.8), with take-off and landing on
// the actual grade. Finish an airborne crossing even when sight is lost.
export function vaultStep(o,dt){
  const a=o.ai,v=a.flight,t=v.time=Math.min(1,v.time+dt),{start,end}=v;
  const x=start.x+(end.x-start.x)*t,z=start.z+(end.z-start.z)*t;
  o.stride+=Math.hypot(x-o.x,z-o.z);o.x=x;o.z=z;
  o.vault=4*t*(1-t);
  o.y=start.y+(end.y-start.y)*t+1.225*o.vault;
  o.duck=.44*Math.max(0,1-6*Math.min(t,1-t));
  o.aim=o.glint=0;o.speed=3.52;
  if(t===1){
    a.flight=null;o.y=end.y;a.delay=Math.max(a.delay,.32);
    o.speed=0;a.rethink=0;a.scan=0;
  }
}
function vaultApproach(s,o,target,dt,h){
  const a=o.ai;
  if(!a.runUp)a.runUp=planVault(s,o,target,h);
  const v=a.runUp;
  if(!v)return false;
  if(!s.range.objects[v.id]?.hp||h.blocked(s,o,v.end,false,.44)||
     !step(s,o,v.start,target,dt,expedition.rifle.speed,h)){a.runUp=null;return false;}
  a.cover=a.shift=null;
  if(h.dist(o,v.start)<.025){
    v.start={x:o.x,y:o.y,z:o.z};
    a.flight=v;a.runUp=null;a.nextVault=s.range.opposition.time+11;
  }
  return true;
}

export function coverMove(s,o,target,dt,h){
  const a=o.ai,r=s.range,role=infantryRole(r,o);
  if(r.drill||r.ceasefire||s.climb||!s.hp||h.dist(o,target)>=role.reach){
    a.cover=a.dodge=a.shift=a.runUp=null;
    return patrol;
  }
  if(r.street&&h.dist(s,o)<4.5){
    a.cover=null;
    return streetMove(s,o,target,dt,h,role);
  }
  if(r.run&&vaultApproach(s,o,target,dt,h))return moving;
  let c=a.cover;
  if(c){
    const b=r.objects[c.id];
    c.check-=dt;
    if(!b||!b.hp&&!(r.run&&b.kind==='tank')||c.check<=0&&(screened(s,o,c.hide,target,h)!==b||
        !sight(s,o,c.peek,target,h,role)||!clear(s,o,c.hide,c.peek,h))){
      a.cover=c=null;a.scan=0;
    }else if(c.check<=0)c.check=.28;
  }
  a.scan=(a.scan||0)-dt;
  if(!c&&!a.shift&&!a.aim&&!a.burst&&a.scan<=0){
    // Stagger failed searches across frames. Do not interrupt a sight picture.
    a.scan=.84+(o.index%7)*.09;
    c=a.cover=seek(s,o,target,h,role);
    if(c){a.turn=0;a.dodge=null;}
  }
  if(!c)return r.street?streetMove(s,o,target,dt,h,role):sidestep(s,o,target,dt,h,role);
  if(c.phase==='out'&&((a.shots!==c.shots&&!a.burst)||o.hit>.12)){
    c.phase='back';c.shots=a.shots;
  }
  if(c.phase==='hold'){
    c.wait-=dt;
    if(c.wait<=0&&a.delay<role.windup+(s.range.run?.54+role.muzzle:1.15)/role.speed+.09)c.phase='out';
  }
  const p=c.route[0]||(c.phase==='out'?c.peek:c.hide);
  if(!step(s,o,p,target,dt,role.speed,h)){
    a.cover=null;a.scan=.22;return moving;
  }
  if(h.dist(o,p)>.025)return moving;
  if(c.route.length)c.route.shift();
  else if(c.phase==='back'){
    c.phase='hold';c.wait=.36+(o.index%4)*.09;
  }else if(c.phase==='out')return ready;
  return moving;
}
