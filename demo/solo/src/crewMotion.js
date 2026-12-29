// Presentation only. These filters run separately on every rendered actor,
// never on the camera, the walking simulation, or a network snapshot.
import {MathUtils} from 'three';

const {clamp,damp,smoothstep}=MathUtils;
const angle=d=>Math.atan2(Math.sin(d),Math.cos(d));

// Exact critically damped response to a constant target over this frame.
// Keep velocity at direction changes, including the final planted step.
function settle(s,key,velocity,target,dt,hz){
  const decay=Math.exp(-hz*dt),offset=s[key]-target;
  const rate=s[velocity]+hz*offset;
  s[key]=target+(offset+rate*dt)*decay;
  s[velocity]=(s[velocity]-hz*rate*dt)*decay;
}

export function moveCrew(s,m,p,inside,local,dx,dz,distance,rate,yaw,dt,reset){
  const crouchHeight=inside?.57:.67,eye=inside?1.36:1.59;
  const airborne=m.airborne??p.airborne;
  const gun=!!m.gun&&!m.holding&&m.melee==null&&!m.emoteTime&&!m.climb&&!m.seat&&!!m.hp;
  const lift=Math.max(0,s.y-(m.crouched&&airborne?eye-crouchHeight:eye)-.019);
  const duck=m.crouched&&airborne?1:clamp((eye-s.y-.017)/(crouchHeight-.034),0,1);
  const aim=gun?clamp(m.aim??1,0,1):0;
  const hard=reset||distance>.7||m.climb||m.seat||!m.hp;
  const pitch=p.pitch||0;
  if(hard){
    Object.assign(s,{walk:0,run:0,walkVelocity:0,runVelocity:0,forward:1,strafe:0,
      yaw,duck,pitch,aim,brace:+gun,stalled:0,phase:0,stride:0});
  }
  const turn=angle(yaw-s.yaw);
  // Small head lead on a free turn. Keep the muzzle aligned with a local
  // shot, including when the mouse crosses the +/- pi seam.
  const tracking=local&&gun&&!!m.shot;
  const alpha=tracking?1:1-Math.exp(-dt*(gun?32+24*aim:19));
  s.yaw+=turn*alpha;
  s.lookYaw=clamp(angle(s.yaw-yaw),-.56,.56);
  s.pitch=m.shot?pitch:damp(s.pitch,pitch,gun?24+17*aim:23,dt);
  s.aim=m.shot?aim:damp(s.aim,aim,24,dt);
  s.brace=damp(s.brace,+gun,19,dt);
  s.duck=local&&Math.abs(p.y-s.lastY)>.6?duck:damp(s.duck,duck,local?32:39,dt);
  s.lastY=p.y;
  s.jump=clamp(lift/(inside?.275:.53),0,1);
  s.lift=lift;
  if(hard||m.emoteTime>0){
    s.walk=s.run=s.walkVelocity=s.runVelocity=s.phase=0;
    return;
  }
  // Expire stale walking packets: a disconnected peer must not run forever.
  const travel=distance*rate;
  s.stalled=travel>.0001||local?0:s.stalled+dt;
  const outsideSpeed=!inside&&Number.isFinite(p.moveSpeed);
  const step=airborne||s.stalled>.13?0:outsideSpeed?Math.max(0,p.moveSpeed)*dt:travel;
  const speed=dt>0?step/dt:0;
  const walk=Math.min(1,speed/(inside?.59:1.25));
  const run=smoothstep(speed,inside?1.17:2.92,inside?1.75:4.45);
  settle(s,'walk','walkVelocity',walk,dt,airborne?43:29);
  settle(s,'run','runVelocity',run,dt,25);
  if(step>.0001&&distance>1e-6){
    const f=(dx*Math.sin(yaw)-dz*Math.cos(yaw))/distance;
    const r=(dx*Math.cos(yaw)+dz*Math.sin(yaw))/distance;
    const blend=s.walk<.04?1:1-Math.exp(-dt*15);
    s.forward+=(f-s.forward)*blend;s.strafe+=(r-s.strafe)*blend;
  }
  // Integrate the distance left over from the last tick. It reaches the
  // same phase at different render rates and cannot drift while stationary.
  const cadence=(4.8+2*s.duck-1.25*s.run)/(inside?.78:1);
  const delta=step*cadence;
  const decay=Math.exp(-dt*30);
  const next=s.phase*decay+(dt>0?delta*(1-decay)/(dt*30):0);
  s.stride+=s.phase+delta-next;s.phase=next;
}

// Capture the *displayed* pose on each change, including a second change
// during a draw. Blend joint angles, never the positions of the bones.
// The prop is parented to the resulting hand by the regular socket code.
export function itemTransition(root){
  const joints=[];
  const ids=[13,14,15,16,17,23,74,81,90,122,129,138,518,542,444,451,461];
  for(const id of ids){
    const node=root.getObjectByName('B'+id);
    if(node)joints.push({q:node.quaternion,start:node.quaternion.clone()});
  }
  let previous,progress=1,duration=.159;
  return (held,dt,reset)=>{
    if(reset||previous===undefined)progress=1;
    else if(previous!==held){
      progress=0;
      duration=held==='knife'||previous==='knife'?.079:.159;
      for(const joint of joints)joint.start.copy(joint.q);
    }
    previous=held;
    progress=Math.min(1,progress+dt/duration);
    return progress<1?blend:null;
  };
  function blend(){
    const amount=1-smoothstep(progress,0,1);
    for(const {q,start} of joints)q.slerp(start,amount);
  }
}
