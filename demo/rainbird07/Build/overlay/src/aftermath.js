// Gameplay clears a destroyed obstacle immediately. The visual settling clock
// is driven by simulation time, so pause, host snapshots and low FPS agree.
const durations={soldier:1.1,crate:1.48,drum:1.82,truck:1.94,tower:2.36,sandbags:1.45};
export const settleTime=kind=>durations[kind]||0;
const impulse={knife:.12,pistol:.23,pistol2:.46,rifle:.46,smg:.24,r99:.20,ak47:.39,pulse:.31,forge:.54,halo:.43,mg:.43,AP:.83,HE:1,blast:.85};
const offsets=[0,1,-1,2,-2,3,-3,4,-4,5,-5,6];
const probes=[.42,.77,1.11,1.42,-.38];

function clearance(r,o,dir,touches){
  // Do this once per casualty. Prefer the incident direction, then try
  // glancing falls along the wall and only finally the opposite side.
  const near=r.objects.filter(q=>q!==o&&q.kind!=='soldier'&&
    Math.abs(q.x-o.x)<q.radius+1.8&&Math.abs(q.z-o.z)<q.radius+1.8);
  if(!near.length)return;
  const {dx,dz}=dir;
  const point={};
  let best=Infinity;
  for(const step of offsets){
    const a=step*Math.PI/6,c=Math.cos(a),s=Math.sin(a);
    const x=c*dx-s*dz,z=s*dx+c*dz;
    let penalty=0;
    for(const distance of probes){
      point.x=o.x+x*distance;point.z=o.z+z*distance;
      if(near.some(q=>touches(q,point,.26)))penalty+=distance<0?1:3;
    }
    if(penalty<best){best=penalty;dir.dx=x;dir.dz=z;}
    if(!best)break;
  }
}

export function recordImpact(r,o,p,type,velocity,touches){
  if(!settleTime(o.kind))return;
  let x=velocity?.x??o.x-(p?.x??o.x),z=velocity?.z??o.z-(p?.z??o.z);
  let d=Math.hypot(x,z);
  if(d<1e-5){x=-Math.sin(o.yaw);z=-Math.cos(o.yaw);d=1;}
  const key=Math.sin(o.index*181.21+o.x*4.84+o.z*1.3+(p?.y??0)*2.5)*32783.5;
  // Seed the random stream at the same precision used on the wire.
  const seed=Math.floor((key-Math.floor(key))*10000)/10000;
  const dir=o.death={dx:x/d,dz:z/d,seed,force:impulse[type]??.58};
  if(o.kind==='soldier'){
    o.flash=o.glint=0;
    clearance(r,o,dir,touches);
  }
}
