import {FOG_SIGHT} from './northWeather.js';
// Only fresh first-hand sightings can be relayed. Store value snapshots,
// never a reference to a moving player or another unit's memory.
export function observePost(o,q,t){
  const a=o.ai,p=q.pos,last=a.memory;
  a.lead=null;
  if(a.expedition){
    // Sample only direct, consecutive observations of the same contact.
    // A second-hand position or a teleport is never a velocity measurement.
    const dt=t-a.sighted;
    a.velocity=null;
    if(a.seen&&last&&dt>0&&dt<.35){
      const x=(p.x-last.x)/dt,z=(p.z-last.z)/dt;
      if(x*x+z*z<=14**2)a.velocity={x,z};
    }
  }else if(o.kind==='tank'&&a.seen&&last){
    const dt=t-a.sighted,dx=p.x-last.x,dz=p.z-last.z;
    const d=Math.hypot(dx,dz);
    if(dt>0&&dt<.35&&d>.015&&d<=12*dt){
      // Keep lead inside half a hull width. A turn or a hard stop can
      // still throw off the gunner, even with several posts in crossfire.
      const k=Math.min(1.2/d,.68*Math.hypot(p.x-o.x,p.z-o.z)/(48*dt));
      a.lead={x:dx*k,z:dz*k};
    }
  }
  a.seen=true;a.sighted=t;a.memory={...p};
  a.until=t+(o.kind==='tank'?(a.expedition?7:1.5):o.role==='sniper'?13:o.role==='gunner'?7:a.expedition?6.5:4.5);
  if(a.expedition)a.alertUntil=t+6;
}

// Choose one supporting post in the same block. A gun crew takes precedence
// over an equally close rifleman. A second-hand report cannot fan out again.
export function supportPost(r,o,t,focus){
  let best=null,cost=Infinity;
  for(const i of r.opposition.posts){
    const b=r.objects[i],a=b.ai;
    if(b===o||!b.hp||!a?.seen||t-a.sighted>.28||focus!=null&&a.focus!==focus)continue;
    const d=(o.x-b.x)**2+(o.z-b.z)**2;
    const score=d+(b.role==='rifle'?90:0);
    if(r.run&&(!a.memory||Math.hypot(a.memory.x-o.x,a.memory.z-o.z)>FOG_SIGHT))continue;
    const radius=!r.run?14:o.squad&&o.squad===b.squad?40:28;
    if(d<radius*radius&&score<cost){cost=score;best=b;}
  }
  return best;
}

// Loud impacts wake a post, not its fire control. Merely passing close to a
// round never gives the crew the shooter's position, direction or velocity.
function wake(o,t){
  const a=o.ai;
  if(!(a.alertUntil>t))a.observe=0;
  a.alertUntil=t+5;
}
export function listen(o,contact,d,t){
  const a=o.ai,q=contact.player;
  if(a.alertUntil>t)return true;
  if(d<=(q.external?15:19))return true;
  if(q.external)return q.kit?.kick>.28||q.outdoor.moveSpeed>1.4&&d<21;
  return q.flash>0||q.recoil>.2||d<(Math.abs(q.speed)>1.5?39:q.engine?32:19);
}

// Damage is edge-triggered. A fallen ally cannot keep suppressing the squad.
// The nearby response requires sight of the casualty, not of the attacker.
export function reactToHits(r,t,trace){
  for(const i of r.opposition.posts){
    const b=r.objects[i],a=b.ai;
    if(!a)continue;
    if(r.run&&b.hp&&!r.ceasefire){
      const limit=b.kind==='tank'?7:4;
      for(const {p} of r.bullets){
        if(Math.abs(p.x-b.x)>limit||Math.abs(p.z-b.z)>limit||Math.abs(p.y-b.y-1.2)>4)continue;
        wake(b,t);break;
      }
    }
    if(b.hp===a.health)continue;
    const was=a.health;
    a.health=b.hp;
    if(r.run&&(was===undefined||b.hp>=was))continue;
    if(r.ceasefire)continue;
    if(r.run&&b.hp&&b.kind==='tank'&&!a.screen&&t>=(a.retreatAfter||0)){
      a.withdraw=true;a.retreatAfter=t+4;
    }
    for(const j of r.opposition.posts){
      const o=r.objects[j],m=o.ai;
      if(!m||!o.hp)continue;
      if(r.run&&(o.x-b.x)**2+(o.z-b.z)**2<20*20)wake(o,t);
      if(o.kind!=='soldier'||t<m.recover)continue;
      if(o!==b&&(b.hp||(o.x-b.x)**2+(o.z-b.z)**2>7*7||
          trace(r,{x:o.x,y:o.y+1.15,z:o.z},{x:b.x,y:b.y+1.15,z:b.z},o,true)))continue;
      m.recover=t+1.7;
      m.delay=Math.max(m.delay,o===b?1.55:1.25);
      m.burst=m.aim=m.scan=o.aim=o.glint=0;
      m.shift=null;m.rethink=0;
      if(m.cover?.phase==='out')m.cover.phase='back';
    }
  }
}
