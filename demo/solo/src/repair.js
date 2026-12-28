import {hullScale} from './scale.js';

// Ground coordinates are local to the vehicle, in metres. +Z is the rear.
// The same points drive the repair meshes, the HUD and reticle intersection.
export const shoeX=1.53*hullScale, shoeY=.72*hullScale, reach=1.16;
function point(id,name,location,nx,nz,length,height){
  return Object.freeze({id,name,location,nx,nz,
    x:nx*length*hullScale,y:height*hullScale,z:nz*length*hullScale});
}
export const parts=Object.freeze({
  left:point('left','左履带','左侧中段',-1,0,1.53,.72),
  right:point('right','右履带','右侧中段',1,0,1.53,.72),
  engine:point('engine','发动机','车尾中央',0,1,2.85,1.19),
  armor:point('armor','前装甲','车头中央',0,-1,2.96,.87)
});
const stations=Object.values(parts);
export function createDamage(){
  return {damage:{left:false,right:false,engine:false,armor:false},hullHP:100,
    fault:false,faultSide:-1,repairId:null};
}
export const targets=s=>stations.filter(t=>s.damage[t.id]);
export const immobile=s=>s.damage.left||s.damage.right||s.damage.engine;
function syncDamage(s){
  const count=targets(s).length;
  s.fault=count>0;
  s.hullHP=100-count*25;
}
export function damagePart(s,id){
  if(!Object.hasOwn(parts,id)||s.damage[id])return false;
  s.damage[id]=true;
  if(parts[id].nx)s.faultSide=parts[id].nx;
  if(id==='engine')s.engine=false;
  if(immobile(s)){s.speed=0;s.brake=true;}
  syncDamage(s);
  return true;
}

const outward=(p,t)=>(p.x-t.x)*t.nx+(p.z-t.z)*t.nz;
export const visibleTarget=(s,t)=>s.external&&!s.climb&&outward(s.outdoor,t)>0;

export function trackHit(s){
  if(!s.external||s.climb||!s.fault)return null;
  const p=s.outdoor,dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw);
  let best=null;
  for(const t of targets(s)){
    const distance=Math.hypot(p.x-t.x,p.z-t.z);
    // Intersect the ray with the damaged component's outboard plane.
    // This rejects attempts through the hull or from the opposite side.
    const depth=outward(p,t),toward=-dx*t.nx-dz*t.nz;
    const visible=depth>0,near=visible&&distance<=reach;
    let aimed=false;
    if(visible&&toward>.001){
      const ray=depth/toward;
      const across=t.nx?p.z+ray*dz:p.x+ray*dx;
      const y=p.y+ray*Math.tan(p.pitch);
      aimed=Math.abs(across)<.48*hullScale&&(t.nx
        ?y>=.2*hullScale&&y<=1.12*hullScale
        :Math.abs(y-t.y)<=.34*hullScale);
    }
    if(!best||aimed&&!best.aimed||aimed===best.aimed&&distance<best.distance)
      best={...t,visible,near,aimed,distance};
  }
  return best;
}
export const trackName=s=>(parts[s.repairId]||trackHit(s)||targets(s)[0])?.name||'';

export function wrenchHint(s){
  const slot=s.kit.slots.indexOf('wrench');
  if(slot!==-1)return '按 '+(slot+1)+' 取出扳手';
  if(s.holding==='wrench')return '扳手在手';
  if(s.loose.some(o=>o.type==='wrench'))return '扳手在车内地板上';
  return s.external?'回舱拿扳手':'K 前往工具箱';
}

export function repairActions(s,notify,sound){
  function valid(hit){
    return hit?.near&&hit.aimed&&s.hp!==0&&!s.bandage&&!s.outdoor.airborne&&!s.seat&&!s.motion&&
      Math.abs(s.speed)<.01&&s.holding==='wrench';
  }
  function begin(){
    if(s.work||s.seat||s.climb||!s.external||!s.fault||s.hp===0||s.bandage)return false;
    const hit=trackHit(s);
    if(!valid(hit)){
      const tip=s.holding!=='wrench'?wrenchHint(s):!hit.near?'走到'+hit.location+'检修'+hit.name:
        s.outdoor.airborne?'落地后再维修':'对准发光的检修点';
      notify(tip,1.5);return false;
    }
    s.repairId=hit.id;s.work='repair';s.progress=0;s.period=3;
    notify('');sound('clunk');return true;
  }
  function cancel(){
    if(s.work!=='repair')return;
    s.repairId=null;s.work='';s.period=s.progress=0;
  }
  function step(dt){
    if(s.work!=='repair')return;
    const hit=trackHit(s);
    if(hit?.id!==s.repairId||!valid(hit))return cancel();
    const previous=s.progress;
    s.progress=Math.min(1,previous+dt/s.period);
    if(s.progress>=1-1e-9){
      s.damage[hit.id]=false;syncDamage(s);
      cancel();sound('latch');
      const next=trackHit(s);
      notify(hit.name+'已修好 · '+(next?'前往'+next.location+'检修'+next.name:'收好扳手，到车身侧面按 E 回车'),3);
    }else if(Math.floor((previous+.05)*4)!==Math.floor((s.progress+.05)*4))sound('ratchet');
  }
  return {begin,cancel,step};
}
