// Infantry view and shot origin use the same shoulder displacement. Input
// changes a target, never the camera angle or the stored mouse position.
import {traceRange,footPosition} from './range.js';
import {traceVehicle} from './impacts.js';
import {heightAt} from './escapeMap.js';
import {armed} from './kit.js';

export const leanReach=.355;
export function eyeShift(s){
  const p=s.outdoor,d=(p.lean||0)*leanReach;
  return {x:Math.cos(p.yaw||0)*d,z:Math.sin(p.yaw||0)*d};
}
export function constrainLean(s,value){
  if(!value||!armed(s)||s.climb||s.melee||s.bandage||!s.hp||s.outdoor.airborne||s.outdoor.slide>.15)return 0;
  const q=Math.min(1,Math.max(-1,value)),r=s.range;
  if(!r)return q;
  const a=footPosition(s),yaw=s.yaw+s.outdoor.yaw;
  a.y=s.outdoor.y+(r.run?heightAt(a.x,a.z):0);
  const reach=Math.abs(q)*leanReach+.095;
  let free=reach;
  for(const rise of [0,-.17]){
    const start={...a,y:a.y+rise};
    const end={x:a.x+Math.sign(q)*Math.cos(yaw)*reach,y:start.y,z:a.z+Math.sign(q)*Math.sin(yaw)*reach};
    free=Math.min(free,reach*(traceRange(r,start,end)?.t??1),reach*(traceVehicle(s,start,end)?.t??1));
  }
  return Math.sign(q)*Math.max(0,free-.095)/leanReach;
}
export function leanStep(s,dt,direction){
  const p=s.outdoor;
  if(!s.external||!p)return;
  const before=p.lean||0;
  if(!direction&&!before)return;
  const next=direction+(before-direction)*Math.exp(-dt*(direction?16:21));
  p.lean=Math.abs(next)<.003?0:constrainLean(s,next);
}
// Negative projectile velocity points back towards the muzzle. Store it
// in world space so turning never makes the indicator follow the reticle.
export function receiveHit(s,v,shell=false,hull=false){
  if(!(v.x||v.z))return;
  s.fireCue={angle:Math.atan2(-v.x,v.z),time:s.time||0,shell,hull};
}
export function cameraYaw(s,head){
  if(s.external)return s.yaw+s.outdoor.yaw+(s.kick?.hand?.yaw||0);
  return s.yaw+(!s.seat?(head?.yaw||0):(s.seat>=3?s.turret:0)+(s.seat===3?0:s.lookX||0));
}
export function cueState(s,head){
  const q=s.fireCue;
  if(!q||q.hull&&s.external||s.atTitle)return null;
  const age=Math.max(0,s.time-q.time);
  if(age>.86)return null;
  return {turn:q.angle-cameraYaw(s,head),opacity:Math.min(1,(.86-age)/.56),age,heavy:q.shell};
}
export function mixPosition(s,source,head){
  if(!s||!source||!Number.isFinite(source.x)||!Number.isFinite(source.z))return {pan:0,volume:1,distance:0};
  const p=s.external?footPosition(s):s;
  const dx=source.x-p.x,dz=source.z-p.z,distance=Math.hypot(dx,dz);
  const theta=Math.atan2(dx,-dz)-cameraYaw(s,head);
  return {pan:Math.sin(theta)*Math.min(.93,distance/3),
    volume:(.86+.14*Math.cos(theta))/(1+distance/38),distance};
}
export function concussion(s){
  const hit=s.fireCue;
  const elapsed=hit?s.time-hit.time:1;
  const shock=elapsed>=0&&elapsed<.38?Math.exp(-elapsed*10)*(hit.shell?1:.17):0;
  const gun=!s.external?(s.recoil||0):0;
  return Math.min(1,shock+gun*.69);
}
export function paintCombat(s,view,hide){
  const cue=hide?null:cueState(s,view),arc=document.getElementById('fireArc');
  arc.hidden=!cue;
  if(cue){
    arc.style.transform='translate(-50%,-50%) rotate('+cue.turn+'rad)';
    arc.style.opacity=String(cue.opacity);
  }
  document.getElementById('concussion').style.opacity=hide?'0':String(concussion(s)*.76);
}
