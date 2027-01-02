import {heightAt} from './escapeMap.js';
// The knife is always carried. No inventory transfer happens during the swing.
import {footPosition,strike,traceRange} from './range.js';
import {traceVehicle} from './impacts.js';
import {interruptReload} from './kit.js';

const contactTime=.20, duration=.56, reach=1.35, halfArc=32*Math.PI/180;
const ready=s=>s.external&&!s.climb&&!s.seat&&s.hp>0&&!s.bandage&&!s.motion&&
  !s.work&&(!s.holding||s.holding==='wrench');

export function slash(s,sound,notify){
  if(s.melee)return false;
  if(!ready(s)){
    if(s.external&&!s.climb&&s.hp>0&&!s.bandage&&!s.work)
      notify('先收好手中的物品',.85);
    return false;
  }
  interruptReload(s);
  s.automatic=false;s.kit.aiming=false;s.kit.aim=0;
  s.melee={elapsed:0,duration};
  sound('slash');
  return true;
}

// Sample a blade-height fan at contact time, using the current eye height,
// heading and pitch. All segments have the same length, so the smallest
// entry fraction wins across the entire arc, including steel and cover.
function sweep(s){
  const eye=s.outdoor,yaw=s.yaw+eye.yaw;
  const a={...footPosition(s),y:eye.y-.40};
  if(s.range?.run)a.y+=heightAt(a.x,a.z);
  let best=null;
  for(const tilt of [0,-.17,.17]){
    const pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,eye.pitch+tilt));
    const d=reach*Math.cos(pitch),dy=reach*Math.sin(pitch);
    for(let i=-6;i<=6;i++){
      const angle=yaw+halfArc*i/6,dx=Math.sin(angle)*d,dz=-Math.cos(angle)*d;
      const b={x:a.x+dx,y:a.y+dy,z:a.z+dz};
      const object=traceRange(s.range,a,b),hull=traceVehicle(s,a,b);
      const contact=hull&&(!object||hull.t<=object.t)?hull:object;
      if(!contact||best&&contact.t>=best.contact.t)continue;
      const t=contact.t;
      best={contact,p:{x:a.x+t*dx,y:a.y+t*dy,z:a.z+t*dz}};
    }
  }
  return best;
}

function resolve(s,sound,notify){
  const hit=sweep(s);
  if(hit){
    sound('knifeHit');
    if(hit.contact.object?.hp){
      strike(s.range,hit.contact,hit.p,'knife',sound);
      return;
    }
    // The crew's tank and burnt-out wrecks stop the blade. No self-damage,
    // even when the separate firearm maintenance drill is enabled.
    const fx=s.field.effects;
    if(fx.length>=8)fx.shift();
    fx.push({a:hit.p,b:hit.p,impact:'metal',age:0});
  }
  const text=hit?'刀刃被挡住':'挥空';
  if(s.range){s.range.feedback=text;s.range.timeout=.43;}
  else notify(text,.43);
}

export function stepMelee(s,dt,sound,notify){
  const swing=s.melee;
  if(!swing)return;
  if(!ready(s)){s.melee=null;return;}
  const before=swing.elapsed;
  swing.elapsed+=dt;
  if(before<contactTime-1e-9&&swing.elapsed>=contactTime-1e-9)resolve(s,sound,notify);
  if(swing.elapsed>=duration-1e-9)s.melee=null;
}
