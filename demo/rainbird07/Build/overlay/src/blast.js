import {heightAt} from './escapeMap.js';
// A drum hits each actor once. Vehicles use the first exposed surface, not
// the centre of their chassis. Resolve one pressure wave before starting
// secondary explosions so a wall broken by this wave still protects its far side.
import {traceVehicle} from './impacts.js';
import {stations} from './intel.js';
import {parts} from './modules.js';

export const drumRadius=5.6;
const owners=new WeakMap();
export function bindCrew(range,s,hit,health,notify){
  owners.set(range,{s,hit,health,notify});
}
export function rebindCrew(from,to){
  if(owners.has(from))owners.set(to,owners.get(from));
}
const falloff=(distance,force)=>Math.max(0,Math.round((1-distance/drumRadius)*force));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function nearPart(s,p){
  const dx=p.x-s.x,dz=p.z-s.z,c=Math.cos(s.yaw),sn=Math.sin(s.yaw);
  const x=c*dx+sn*dz,z=-sn*dx+c*dz;
  return Math.abs(x)*1.8>Math.abs(z)?(x<0?'left':'right'):(z<0?'armor':'engine');
}
export function drumWave(r,p,trace,feet){
  const owner=owners.get(r),s=owner?.s;
  const pending=[];
  const steel=b=>s?traceVehicle(s,p,b):null;
  const path=b=>trace(r,p,b,null,true);
  const blocked=(b,t)=>{
    const hull=steel(b);
    return hull&&hull.t>0&&hull.t<t;
  };
  for(const o of r.objects){
    if(!o.hp)continue;
    const b={x:o.x,y:o.y+Math.min(.94,o.h*.5),z:o.z};
    const d=distance(p,b);
    if(d>drumRadius+o.radius)continue;
    const contact=path(b);
    if(contact&&contact.object!==o)continue;
    if(o.breakage&&!contact)continue;
    const t=contact?.t??1;
    if(blocked(b,t))continue;
    const n=falloff(t*d,o.modules?76:155);
    if(n)pending.push({o,n,id:contact?.id});
  }
  if(!s)return pending;
  const b={x:s.x,y:.88+(r.run?heightAt(s.x,s.z):0),z:s.z};
  const armor=steel(b);
  if(armor){
    const n=falloff(distance(p,b)*armor.t,76);
    const id=armor.id||nearPart(s,p);
    if(n&&!(path(b)?.t<armor.t)&&owner.hit(id,n,true)){
      r.hitFlash=1;
      owner.notify('油桶爆炸 · '+parts[id].name+(s.damage[id]?'损坏':'受损'),1.6);
    }
  }
  function exposure(pos,y){
    const q={x:pos.x,y:y+(r.run?heightAt(pos.x,pos.z):0),z:pos.z},n=falloff(distance(p,q),155);
    return n&&!path(q)&&!blocked(q,1)?n:0;
  }
  for(const actor of s.crewActors||[{s,health:owner.health}]){
    const member=actor.s;
    if(!member.external)continue;
    const amount=exposure(feet(member),Math.max(.38,member.outdoor.y-.55));
    if(amount)actor.health.hurt(amount);
  }
  function exposeAlly(e){
    if(e.hp===0)return;
    const n=exposure(e,.95);
    if(!n)return;
    e.hp=Math.max(0,(e.hp??100)-n);
    e.hit=.3;
    if(!e.hp)e.moving=false;
  }
  for(const e of s.field.escort)exposeAlly(e);
  // The radio also paints a pair of soldiers at each reported station.
  for(const id of s.intel.known){
    const u=stations[id];
    if(!u||Math.hypot(u.x-p.x,u.z-p.z)>drumRadius+2)continue;
    for(const side of [-1,1]){
      const key=id+':'+side;
      const e=s.field.posts[key]??={x:u.x+side*1.35,z:u.z+.48*side,hp:100};
      exposeAlly(e);
    }
  }
  return pending;
}
