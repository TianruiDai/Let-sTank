import {hullScale} from './scale.js';

// Both the exterior camera and the damaged bogie use hull-local coordinates.
// Reach is measured on the ground, so standing and crouching both work.
export const shoeX=1.53*hullScale, shoeY=.72*hullScale, reach=1.16;
export const trackName=s=>s.faultSide===1?'右履带':'左履带';
export function trackHit(s){
  if(!s.external||s.climb||!s.fault)return null;
  const p=s.outdoor,side=s.faultSide;
  const x=p.x*side-shoeX, distance=Math.hypot(x,p.z);
  // Intersect the reticle ray with the outboard face. Never work through
  // the hull, through the fender, or from the other side of the tank.
  const toward=-side*Math.sin(p.yaw);
  const t=toward>.001?x/toward:Infinity;
  const z=p.z-t*Math.cos(p.yaw),y=p.y+t*Math.tan(p.pitch);
  const aimed=x>0&&toward>.001&&Math.abs(z)<.48*hullScale&&y>=.2*hullScale&&y<=1.12*hullScale;
  return {aimed,distance,near:x>0&&distance<=reach};
}

export function wrenchHint(s){
  const slot=s.kit.slots.indexOf('wrench');
  if(slot!==-1)return '按 '+(slot+1)+' 取出扳手';
  if(s.holding==='wrench')return '扳手在手';
  if(s.loose.some(o=>o.type==='wrench'))return '扳手在车内地板上';
  return s.external?'回舱拿扳手':'K 前往工具箱';
}
export function repairActions(s,notify,sound){
  function valid(hit){
    return hit?.near&&hit.aimed&&!s.outdoor.airborne&&!s.seat&&!s.motion&&
      Math.abs(s.speed)<.01&&s.holding==='wrench';
  }
  function begin(){
    if(s.work||s.seat||s.climb||!s.external||!s.fault)return false;
    const hit=trackHit(s);
    if(!valid(hit)){
      const tip=s.holding!=='wrench'?wrenchHint(s):!hit.near?'走近受损的'+trackName(s)+'中段':
        s.outdoor.airborne?'落地后再维修':'对准发光的履带接头';
      notify(tip,1.5);return false;
    }
    s.work='repair';s.progress=0;s.period=3;
    notify('');sound('clunk');return true;
  }
  function cancel(){
    if(s.work!=='repair')return;
    s.work='';s.period=s.progress=0;
  }
  function step(dt){
    if(s.work!=='repair')return;
    if(!valid(trackHit(s)))return cancel();
    const previous=s.progress;
    s.progress=Math.min(1,previous+dt/s.period);
    if(s.progress>=1-1e-9){
      s.fault=false;cancel();sound('latch');
      notify(trackName(s)+'已修好 · 数字键收好扳手，再按 E 回车',3);
    }else if(Math.floor((previous+.05)*4)!==Math.floor((s.progress+.05)*4))sound('ratchet');
  }
  return {begin,cancel,step};
}
