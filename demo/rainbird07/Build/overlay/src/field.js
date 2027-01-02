import {eyeShift} from './combatFeel.js';
import {heightAt} from './escapeMap.js';
// Map reports and reinforcements use world coordinates. The camera on foot
// uses coordinates relative to the tank, including after a turn.
import {handAxis} from './weapons.js';
import {scoreShot} from './drill.js';
import {hullScale} from './scale.js';
import {traceRange,strike} from './range.js';
import {traceVehicle} from './impacts.js';
import {drillDamage} from './modules.js';
import {isGun} from './kit.js';
export const createField=()=>({escort:[],posts:{},effects:[],call:null});

function world(s,x,z){
  const c=Math.cos(s.yaw),d=Math.sin(s.yaw);
  return {x:s.x+c*x-d*z,z:s.z+d*x+c*z};
}
function local(s,p){
  const c=Math.cos(s.yaw),d=Math.sin(s.yaw),x=p.x-s.x,z=p.z-s.z;
  return {x:c*x+d*z,z:c*z-d*x};
}

// An over-the-shoulder lens sees a different ray from the shooter's eye.
// Project this actual contact to the HUD without moving the ray to the camera.
export function sightLine(s,kind){
  const p=s.outdoor,shift=eyeShift(s),a={...world(s,p.x+shift.x,p.z+shift.z),y:p.y};
  if(s.range?.run)a.y+=heightAt(a.x,a.z);
  const lift=handAxis(s);
  const yaw=s.yaw+p.yaw+(lift?.yaw||0),x=Math.sin(yaw),z=-Math.cos(yaw);
  const slope=Math.tan(Math.min(1.54,p.pitch+(lift?.pitch||0)));
  const end=d=>({x:a.x+x*d,y:a.y+slope*d,z:a.z+z*d});
  const reach={rifle:220,smg:85,r99:115,ak47:170};
  const range=Math.min(reach[kind]??65,!s.range?.run&&slope<0?-a.y/slope:Infinity);
  const own=traceVehicle(s,a,end(range)),scenery=traceRange(s.range,a,end(range));
  const collision=scenery&&(!own||scenery.t<own.t)?scenery:own,stop=collision?.t??1;
  return {x,z,end,range,own,collision,stop,contact:end(range*stop)};
}

// The same contact stops the tracer and, in a deliberate drill, hits a part.
export function shootField(s,kind,onHit,sound){
  if(!s.field||s.climb||!s.external||!isGun(kind))return false;
  const {x,z,end,range,own,collision,stop,contact}=sightLine(s,kind);
  const target=collision?.object,before=target?.hp,alive=before>0;
  if(collision?.object)strike(s.range,collision,contact,kind,sound,{x,z});
  if(s.range?.drill)scoreShot(s.range,collision?.object,alive);
  // Only the shooter gets confirmation, and only after real damage.
  if(alive&&target.kind==='soldier'&&target.hp<before&&s.kit){
    s.kit.lethal=target.hp<=0;s.kit.marker=s.kit.lethal?.24:.155;
    sound?.(s.kit.lethal?'killConfirm':'hitConfirm');
  }
  if(s.testFire&&collision===own&&own?.id)onHit?.(collision.id,drillDamage);
  const start={rifle:.93,smg:.74,r99:.64,ak47:.88};
  const muzzle=end(Math.min(start[kind]??.46,range*stop));
  const offset=1-(s.kit?.aim||0);
  muzzle.y-=.14*offset;muzzle.x-=z*.11*offset;muzzle.z+=x*.11*offset;
  const effects=s.field.effects;
  if(effects.length>=8)effects.shift();
  const soft=target&&['soldier','house','tower','wall','crate','sandbags','tent','palm'].includes(target.kind);
  const impact=stop<1?(soft?'dust':'metal'):contact.y<.02?'dust':'';
  effects.push({a:muzzle,b:contact,impact,age:0});
  return !!impact;
}

function formation(s,team,side){
  const x=team.tx-team.x,z=team.tz-team.z;
  const dist=Math.hypot(x,z);
  // Preserve the final approach direction once the team reaches the rally point.
  const yaw=dist>.01?Math.atan2(x,-z):s.field.call.yaw;
  const spread=side*(team.arrived?1.36*hullScale:.86);
  const pos={x:team.x+spread*Math.cos(yaw),z:team.z+spread*Math.sin(yaw)};
  const p=local(s,pos);
  const width=1.9*hullScale,length=3.3*hullScale;
  if(Math.abs(p.x)<width&&Math.abs(p.z)<length){
    if(width-Math.abs(p.x)<length-Math.abs(p.z))p.x=width*Math.sign(p.x||side);
    else p.z=length*Math.sign(p.z||side);
    Object.assign(pos,world(s,p.x,p.z));
  }
  return {pos,yaw};
}
export function stepField(s,dt){
  const f=s.field;
  for(let i=f.effects.length-1;i>=0;i--){
    if((f.effects[i].age+=dt)>.43)f.effects.splice(i,1);
  }
  for(const e of [...f.escort,...Object.values(f.posts)]){
    if(e.hit)e.hit=Math.max(0,e.hit-dt);
    if(!e.hp)e.fall=Math.min(1,(e.fall||0)+dt*2);
  }
  const team=s.intel?.support;
  if(!team){f.call=null;f.escort.length=0;return;}
  if(!f.call||f.call.team!==team){
    f.call={team,yaw:Math.atan2(s.x-team.x,team.z-s.z)};
    f.escort=[-1,1].map(side=>{
      const {pos,yaw}=formation(s,team,side);
      return {...pos,yaw,stride:0,moving:false,side,hp:100};
    });
  }
  for(const e of f.escort){
    if(e.hp===0)continue;
    const {pos,yaw}=formation(s,team,e.side);
    f.call.yaw=yaw;
    const x=pos.x-e.x,z=pos.z-e.z,d=Math.hypot(x,z);
    e.moving=d>.003;
    if(e.moving){
      const step=Math.min(team.arrived?dt*2.6:dt*5.2,d);
      e.x+=x*step/d;e.z+=z*step/d;e.stride+=step*3.45;
      e.yaw=Math.atan2(x,-z);
    }else if(team.arrived){
      // Hold the radio's fixed rendezvous, guarding the two flanks.
      const facing=yaw+Math.PI+e.side*.72;
      e.yaw+=Math.atan2(Math.sin(facing-e.yaw),Math.cos(facing-e.yaw))*Math.min(1,dt*7);
    }
  }
}
