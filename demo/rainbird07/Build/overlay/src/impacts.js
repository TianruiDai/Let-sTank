import {heightAt} from './escapeMap.js';
import {barrelStroke} from './weapons.js';
import {mounts} from './modules.js';
import {hullScale} from './scale.js';

// Segment parameter in [0,1] is invariant under the rigid frame changes below.
export function clipBox(p,q,limits){
  let lo=0,hi=1;
  for(let i=0;i<3;i++){
    const v=p[i],dv=q[i]-v,min=limits[2*i],max=limits[2*i+1];
    if(Math.abs(dv)<1e-9){
      if(v<min||v>max)return Infinity;
    }else{
      const a=(min-v)/dv,b=(max-v)/dv;
      lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      if(hi<lo)return Infinity;
    }
  }
  return lo;
}
function yawLocal(x,y,z,yaw){
  const c=Math.cos(yaw),d=Math.sin(yaw);
  return [c*x+d*z,y,c*z-d*x];
}
function pitchLocal([x,y,z],pitch){
  const c=Math.cos(pitch),d=Math.sin(pitch);
  return [x,c*y+d*z,c*z-d*y];
}
export function traceVehicle(s,a,b){
  if(s.range?.drill)return null;
  if(![a,b].every(p=>p&&[p.x,p.y,p.z].every(Number.isFinite))||
    a.x===b.x&&a.y===b.y&&a.z===b.z)return null;
  const local=p=>yawLocal((p.x-s.x)/hullScale,(p.y-(s.range?.run?heightAt(s.x,s.z):0))/hullScale,(p.z-s.z)/hullScale,s.yaw);
  const p=local(a),q=local(b);
  // Hull steel blocks hits even when no replaceable component was struck.
  let id=null,t=Math.min(clipBox(p,q,[-1.41,1.41,0,1.76,-2.72,2.72]),
                         clipBox(p,q,[-1.07,1.07,1.67,2.82,-1.47,.89]));
  if(s.modules){
    const frames={
      hull:v=>v,
      turret:([x,y,z])=>{
        const v=yawLocal(x,y-2.17,z+.29,s.turret);
        v[2]+=.88-barrelStroke*s.recoil;
        return pitchLocal(v,s.pitch);
      },
      bow:([x,y,z])=>pitchLocal(yawLocal(x-.54,y-1.399,z+2.457,s.bowYaw),s.bowPitch)
    };
    for(const part of mounts){
      const frame=frames[part.frame],box=part.bounds.slice();
      if(part.id==='barrel')box[4]-=s.weapons.extension;
      const time=clipBox(frame(p),frame(q),box);
      if(time<t){t=time;id=part.id;}
    }
  }
  return t<=1?{id,t}:null;
}
