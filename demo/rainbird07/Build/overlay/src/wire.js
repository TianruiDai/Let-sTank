import {footPosition,traceRange} from './range.js';
import {traceVehicle} from './impacts.js';
import {heightAt} from './escapeMap.js';

export const cutting=s=>s.work==='repair'&&s.repairId?.startsWith('wire');
// The camera and hull share a relative yaw. A single world-space ray checks
// the near side, hand height and anything between the wrench and the wire.
export function wireHit(s){
  if(!s.external||s.climb||!s.range?.run||!s.hp||s.seat||s.bandage||s.outdoor.airborne)return null;
  const p=footPosition(s),q=s.outdoor;
  if(!s.range.wires?.some(o=>o.hp&&Math.abs(p.x-o.x)<4.4&&Math.abs(p.z-o.z)<4.4))return null;
  p.y=heightAt(p.x,p.z)+q.y;
  const h=q.yaw+s.yaw,d=2.52*Math.cos(q.pitch);
  const end={x:p.x+d*Math.sin(h),y:p.y+2.52*Math.sin(q.pitch),z:p.z-d*Math.cos(h)};
  const hit=traceRange(s.range,p,end,null,false,true);
  if(hit?.object?.role!=='tangle'||hit.t>1)return null;
  const tank=traceVehicle(s,p,end);
  return tank&&tank.t<hit.t?null:hit.object;
}
export function startCut(s,o,sound,notify){
  s.repairId='wire'+o.index;s.work='repair';s.progress=0;s.period=4;
  notify('');sound('clunk');

  return true;
}

export function cutStep(s,dt,sound,notify,cancel){
  const o=wireHit(s);
  if(!o||s.holding!=='wrench'||s.melee||s.motion||s.repairId!=='wire'+o.index)return cancel();
  const before=s.progress;
  s.progress=Math.min(1,s.progress+dt/s.period);
  if(s.progress>=1-1e-9){
    // The three connected sections share the same tension cable.
    for(const v of s.range.wires)if(v.fence===o.fence){v.hp=0;v.fall=0;v.hit=0;}
    cancel();sound('latch');notify('铁丝网已拆除',1.4);
  }else if(Math.floor(before*6)!==Math.floor(s.progress*6))sound('ratchet');
}
