import {cutting,wireHit,cutStep,startCut} from './wire.js';
import {hullScale} from './scale.js';

// Ground coordinates are local to the vehicle, in metres. +Z is the rear.
// The same points drive the repair meshes, the HUD and reticle intersection.
export const shoeX=1.53*hullScale, shoeY=.72*hullScale, reach=1.16;
export {parts,createDamage,immobile,damagePart} from './modules.js';
import {parts,mounts,needsRepair,restorePart} from './modules.js';
export const targets=s=>mounts.filter(t=>needsRepair(s,t.id));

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
      const across=t.nx?p.z+ray*dz-t.z:p.x+ray*dx-t.x;
      const y=p.y+ray*Math.tan(p.pitch);
      aimed=Math.abs(across)<(t.frame==='hull'?.48:.26)*hullScale&&(t.nx
        ?y>=.2*hullScale&&y<=1.12*hullScale
        :Math.abs(y-t.y)<=(t.frame==='hull'?.34:.24)*hullScale);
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
  return s.external?'回舱拿扳手':'到工具箱拿扳手';
}

export function repairActions(s,notify,sound){
  function valid(hit){
    return hit?.near&&hit.aimed&&s.hp!==0&&!s.bandage&&!s.outdoor.airborne&&!s.seat&&!s.motion&&
      Math.abs(s.speed)<.01&&s.holding==='wrench';
  }
  function begin(){
    if(s.melee||s.work||s.seat||s.climb||!s.external||s.hp===0||s.bandage)return false;
    const barrier=wireHit(s);
    if(barrier){
      if(s.holding!=='wrench'){notify(wrenchHint(s),1.2);return false;}
      return startCut(s,barrier,sound,notify);
    }
    if(!s.fault)return false;
    const hit=trackHit(s);
    if(!valid(hit)){
      const tip=s.holding!=='wrench'?wrenchHint(s):!hit.near?'走到'+hit.location+'检修'+hit.name:
        s.outdoor.airborne?'落地后再维修':'对准发光的检修点';
      notify(tip,1.5);return false;
    }
    if(s.range?.run){
      if(!s.range.run.parts){notify('零件用尽 · 从坦克残骸搬取补给箱');return false;}
      if(s.range.run.fire&&hit.id==='engine'){notify('发动机仍在燃烧 · 先回舱按 H 灭火');return false;}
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
    if(cutting(s))return cutStep(s,dt,sound,notify,cancel);
    const hit=trackHit(s);
    if(hit?.id!==s.repairId||!valid(hit))return cancel();
    const previous=s.progress;
    s.progress=Math.min(1,previous+dt/s.period);
    if(s.progress>=1-1e-9){
      const m=s.range?.run;
      if(m){
        if(!m.parts||m.fire&&hit.id==='engine')return cancel();
        m.parts--;
      }
      restorePart(s,hit.id);
      cancel();sound('latch');
      const next=trackHit(s);
      notify(hit.name+'已修好 · '+(next?'前往'+next.location+'检修'+next.name:'收好扳手，到车身侧面按 E 回车'),3);
    }else if(Math.floor((previous+.05)*4)!==Math.floor((s.progress+.05)*4))sound('ratchet');
  }
  return {begin,cancel,step};
}
