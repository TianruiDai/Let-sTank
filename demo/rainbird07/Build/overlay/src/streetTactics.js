// Only fresh first-hand sightings can be relayed. Store value snapshots,
// never a reference to a moving player or another unit's memory.
export function observePost(o,q,t){
  const a=o.ai,p=q.pos,last=a.memory;
  a.lead=null;
  if(o.kind==='tank'&&a.seen&&last){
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
  a.until=t+(o.kind==='tank'?1.5:o.role==='sniper'?13:o.role==='gunner'?7:4.5);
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
    if(d<14*14&&score<cost){cost=score;best=b;}
  }
  return best;
}

// Damage is edge-triggered. A fallen ally cannot keep suppressing the squad.
// The nearby response requires sight of the casualty, not of the attacker.
export function reactToHits(r,t,trace){
  for(const i of r.opposition.posts){
    const b=r.objects[i],a=b.ai;
    if(!a||b.hp===a.health)continue;
    a.health=b.hp;
    if(r.ceasefire)continue;
    for(const j of r.opposition.posts){
      const o=r.objects[j],m=o.ai;
      if(!m||!o.hp||o.kind!=='soldier'||t<m.recover)continue;
      if(o!==b&&(b.hp||(o.x-b.x)**2+(o.z-b.z)**2>7*7||
          trace(r,{x:o.x,y:1.15,z:o.z},{x:b.x,y:1.15,z:b.z},o,true)))continue;
      m.recover=t+1.7;
      m.delay=Math.max(m.delay,o===b?1.55:1.25);
      m.burst=m.aim=m.scan=o.aim=o.glint=0;
      m.shift=null;m.rethink=0;
      if(m.cover?.phase==='out')m.cover.phase='back';
    }
  }
}
