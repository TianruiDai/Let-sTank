// Enemy geometry faces +Z. Treat the hull, yawing turret and recoiling gun as
// separate local frames. Entry fractions are invariant under these transforms.
import {clipBox} from './impacts.js';

const track=side=>[side*1.25-.27,side*1.25+.27,.08,1.08,-2.88,2.88];
const parts={
  left:  ['左履带',55,42,26,track(-1)],
  right: ['右履带',55,42,26,track(1)],
  engine:['发动机',85,96,36,[-1.05,1.05,.59,1.67,-2.84,-1.49]],
  mg:    ['车首机枪',32,23,18,[.46,.80,1.31,1.65,1.80,2.60]],
  armor: ['车体装甲',100,110,40,[-1.19,1.19,.40,1.58,-2.8,2.8]],
  turret:['炮塔',80,82,34,[-1.08,1.08,1.58,2.58,-1.35,1.35]],
  barrel:['炮管',38,30,22,[-.14,.14,-.14,.14,0,3.52]]
};
const ids=Object.keys(parts);
export function enemyModules(){
  return Object.fromEntries(ids.map(id=>{
    const [name,max]=parts[id];
    return [id,{name,hp:max,max}];
  }));
}

export function traceArmor(o,a,b){
  const c=Math.cos(o.turret),sn=Math.sin(o.turret);
  const broken=!o.modules.barrel.hp;
  const elevation=broken?-.21:o.elevation;
  const cp=Math.cos(elevation),sp=Math.sin(elevation);
  const turn=([x,y,z])=>[c*x-sn*z,y,sn*x+c*z];
  const gun=([x,y,z])=>[x,(y-2.08)*cp-(z-1.25)*sp,(y-2.08)*sp+(z-1.25)*cp];
  const p=turn(a),q=turn(b);
  let t=Infinity,id;
  for(const key of ids){
    let u=a,v=b;
    if(key==='turret'){u=p;v=q;}
    if(key==='barrel'){u=gun(p);v=gun(q);}
    const limits=key==='barrel'&&broken?[-.14,.14,-.14,.14,0,1.86]:parts[key][4];
    // The glacis slopes back above the track tops, exposing the bow MG.
    const f=key==='armor'?Math.min(clipBox(u,v,[-1.19,1.19,.4,1.18,-2.8,2.8]),
      clipBox(u,v,[-1.19,1.19,1.18,1.63,-2.8,1.83])):clipBox(u,v,limits);
    if(f<t){t=f;id=key;}
  }
  return id?{object:o,t,id,part:parts[id][0]}:null;
}

// Retain the original 160-point hull pool. A mobility or weapon hit takes
// the subsystem offline without paying the damage of a centre-mass hit.
export function armorDamage(o,id,type,amount){
  if(!amount||!o.modules)return {amount};
  const part=o.modules[id]||o.modules.armor;
  const spec=parts[id]||parts.armor;
  const direct=type==='AP'||type==='HE';
  const n=direct?spec[type==='AP'?2:3]:amount;
  const before=part.hp;
  part.hp=Math.max(0,part.hp-(direct?amount:n));
  const disabled=before>0&&part.hp===0;
  if(disabled){
    if(id==='left'||id==='right'||id==='engine')o.speed=0;
    if(id==='barrel')o.flash=0;
    if(id==='mg')o.mgFlash=0;
  }
  return {amount:n,disabled};
}

// Inverse of the aircraft's YXZ rotation, after the shared yaw transform.
export function aircraftLocal(o,[x,y,z]){
  if(!o.pitch&&!o.roll)return [x,y,z];
  const c=Math.cos(o.pitch),sn=Math.sin(o.pitch),cr=Math.cos(o.roll),sr=Math.sin(o.roll);
  const h=(y-1.436)*c-z*sn;
  return [x*cr+h*sr,h*cr-x*sr+1.436,(y-1.436)*sn+z*c];
}
