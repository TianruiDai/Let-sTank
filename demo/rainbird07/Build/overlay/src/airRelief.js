// Northbank flights have a single committed attack line. The wingman
// crosses later, with no mid-run teleport or guidance through the fog.
import {heightAt,atlas} from './escapeMap.js';
import {FOG_FAR} from './northWeather.js';

const clearance=FOG_FAR+16,speed=33;
const climb=d=>{
  const u=Math.min(1,Math.abs(d)/85);
  return 18*u*u*(2-u*u);
};

// An offset approach rolls onto a straight sight line for the burst.
// At pull-up, bank away from the gun line and level out beyond the fog.
// Both offsets have zero slope and zero curvature where the legs meet.
function course(f,d){
  const inbound=d< -42;
  const u=inbound?Math.min(1,(-42-d)/86):Math.max(0,Math.min(1,(d+10)/162));
  const v=1-u,w=u*v;
  let offset,slope,curve;
  if(inbound){
    const a=f.side*18;
    offset=a*u*u*u*(10-15*u+6*u*u);
    slope=-a*30*w*w/86;
    curve=a*60*w*(1-2*u)/(86*86);
  }else{
    const a=f.side*24*64;
    offset=a*w*w*w;
    slope=a*3*w*w*(1-2*u)/162;
    curve=a*6*w*(1-5*w)/(162*162);
  }
  return {x:f.x+d*f.sn+offset*f.c,z:f.z+d*f.c-offset*f.sn,slope,curve};
}

function position(o,d){
  const f=o.ai.airRun,{x,z,slope,curve}=course(f,d);
  f.distance=d;
  // Course tangent drives the fuselage, gun ports and subsequent crash.
  const scale=Math.hypot(1,slope);
  f.rate=speed/scale;
  o.x=x;o.z=z;o.y=f.low+climb(d);
  o.sn=(f.sn+slope*f.c)/scale;o.c=(f.c-slope*f.sn)/scale;
  o.yaw=Math.atan2(o.sn,o.c);
  const u=Math.max(-1,Math.min(1,d/85));
  o.pitch=Math.atan(72*u*(1-u*u)/(85*scale))-.13;
  o.roll=-Math.atan(speed*speed*curve/(9.81*scale**3))*.66;
}

export function sendAir(s,planes,origin,heading,crew,wave){
  const r=s.range;
  if(!r?.run||r.ceasefire||r.goalReached||r.run.failed)return [];
  const flight=[];
  let stagger=108;
  for(const o of planes){
    const yaw=-heading+(flight.length?Math.PI/2:0);
    const sn=Math.sin(yaw),c=Math.cos(yaw);
    const x=origin.x,z=origin.z;
    const path={x,z,sn,c,side:(wave+flight.length)%2?-1:1};
    // A scout may already be a hundred metres ahead of the crew.
    let spawn=course(path,-stagger);
    while(crew.some(q=>Math.hypot(spawn.x-q.x,spawn.z-q.z)<clearance)){
      stagger+=16;spawn=course(path,-stagger);
    }
    // Survey both wing tips and the centreline before committing to a
    // smooth dive. Do not jolt the airframe on a bridge or embankment.
    let low=heightAt(x,z)+20;
    for(let d=-stagger;d<=160;d+=4){
      const p=course(path,d),scale=Math.hypot(1,p.slope);
      for(const w of [-5,0,5]){
        const px=p.x+(c-sn*p.slope)*w/scale,pz=p.z-(sn+c*p.slope)*w/scale;
        low=Math.max(low,heightAt(px,pz)+19-climb(d));
      }
    }
    Object.assign(o,{yaw,sn,c,hp:o.max,hit:0,part:'',fall:0,stride:0,speed,
      flash:0,mgFlash:0,aim:0,glint:0});
    delete o.death;
    o.ai={expedition:true,wave,homeX:x,homeZ:z,aim:0,burst:0,shots:0,delay:0,
      airRun:{...path,low}};
    position(o,-stagger);stagger+=3*speed;
    flight.push(o);
  }
  return flight;
}

export function flyPass(o,dt){
  const a=o.ai,d=a.airRun.distance+a.airRun.rate*dt;
  position(o,d);
  // Continue climbing until well beyond every playable edge. Deactivation
  // is not a kill and must never spawn an explosion or a recoverable wreck.
  if(d>clearance&&(Math.abs(o.x)>atlas.width/2+clearance||Math.abs(o.z)>atlas.length/2+clearance)){
    o.hp=0;o.fall=1;o.speed=0;a.sortieDone=true;
  }
  return d;
}
