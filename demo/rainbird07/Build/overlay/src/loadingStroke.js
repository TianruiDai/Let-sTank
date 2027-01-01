// The same frame drives the view model, other crew and the recoiling carriage.
// The shell pivot is its primer. +Y along the cartridge becomes turret -Z.
import {mouth} from './cargo.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
export const seatDepth=.009;
export const strokeTravel=recoil=>.115*(recoil||0);

export function strokeState(s){
  if(s.work==='load')return {progress:clamp(s.progress||0),opening:1};
  const m=s.motion;
  if(!m?.anchor?.bore)return null;
  const t=clamp(m.elapsed/m.duration);
  // A cancelled push already has the slide down. For an actual extraction
  // the round has to remain seated until the block clears its rim.
  if(m.anchor.withdraw!=null)return {progress:m.anchor.withdraw*(1-t),opening:1};
  return {progress:1-clamp((t-.26)/.74),opening:ease(t/.25)};
}

export function roundPose(progress,turret,recoil,base,dir){
  const blend=ease(progress/.32),push=ease((progress-.38)/.58);
  const z=mouth.z+strokeTravel(recoil)+.635*(1-push)-seatDepth*push;
  const c=Math.cos(turret||0),s=Math.sin(turret||0);
  base.set(-s*z,mouth.y,c*z);
  dir.set(s,0,-c);
  return {blend,push};
}
