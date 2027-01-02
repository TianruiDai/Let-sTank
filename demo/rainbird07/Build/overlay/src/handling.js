import {heightAt} from './escapeMap.js';
// Angular commands are in radians. The sights, exterior meshes and projectile
// origins read the actual joint angles, never the requested angles.
const rad=Math.PI/180;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const elevation=a=>clamp(a,-10*rad,24*rad);
const joint=()=>({goal:null,rate:0});
const azimuth={speed:.86,accel:9.6,drag:17.2,lead:.115};
const vertical={speed:.43,accel:6.5,drag:11.5,lead:.064};
export const createHandling=()=>({
  handling:{turnRate:0,shift:0,lift:0,yaw:joint(),pitch:joint(),automatic:false}
});

export function clearHandling(s){
  const h=s.handling;
  h.lift=h.shift=h.turnRate=h.yaw.rate=h.pitch.rate=0;
  h.yaw.goal=h.pitch.goal=null;
  h.automatic=false;
}

// Integral of rate during a linear ramp and any time at the speed limit.
function travel(v,target,accel,dt){
  const ramp=Math.min(dt,Math.abs(target-v)/accel);
  const next=dt===ramp?v+Math.sign(target-v)*accel*dt:target;
  return {next,angle:(v+next)*.5*ramp+target*(dt-ramp)};
}

export function steerHull(s,turn,dt){
  const h=s.handling;
  if(s.brake||!s.drive.turn||s.seat!==1){h.turnRate=0;return;}
  const grip=s.drive.turn;
  // At a crawl the tracks can counter-rotate. At speed, available
  // lateral grip limits how quickly the hull can change course.
  const campaign=s.range?.run;
  const top=grip*Math.min(campaign ? .43 : .54,(campaign?1.32:2.35)/Math.max(1,Math.abs(s.speed)));
  const target=top*turn;
  // Work against the hull's momentum before engaging the opposite track.
  // The inside track brakes first, then takes up drive in the other direction.
  let angle=0;
  if(turn*h.turnRate<0){
    const time=Math.min(dt,Math.abs(h.turnRate)/(grip*7.4));
    const stop=travel(h.turnRate,0,grip*7.4,time);
    angle+=stop.angle;dt-=time;h.turnRate=stop.next;
    if(Math.abs(h.turnRate)<1e-12)h.turnRate=0;
  }
  const step=travel(h.turnRate,target,grip*(turn?(campaign?1.04:1.82):9.0),dt);
  h.turnRate=step.next;
  angle+=step.angle;
  if(angle)s.yaw=wrap(s.yaw+angle);
}

// The transmission is simulated once on the host. Only the resulting hull
// pose, speed and controls need to cross the network.
export function driveHull(s,dt){
  const h=s.handling,drive=s.drive,turn=s.steer,power=s.throttle;
  const campaign=s.range?.run;
  const steps=Math.ceil(dt*120),step=steps?dt/steps:0;
  for(let i=0;i<steps;i++){
    const v=s.speed,speed=Math.abs(v),yaw=s.yaw;
    let target=0,rate;
    h.lift=!s.brake&&!power?Math.min(1,h.lift+step):0;
    if(s.brake){
      h.shift=0;rate=campaign?6.2:8.6;
    }else if(!power){
      // Rolling resistance and engine braking keep a released tank on the
      // intended line. Space is still substantially stronger than lift-off.
      h.shift=0;rate=campaign?Math.min(5,1.55+Math.max(0,h.lift-.45)*2.9):Math.min(7.5,2.25+Math.max(0,h.lift-.38)*4.6+1.42*Math.max(0,speed-3.2)+4*Math.max(0,1.3-speed));
    }else if(v*power<0){
      // Arrest both tracks before changing gear. No reverse thrust while
      // the hull is travelling forward, even with a sustained opposite key.
      rate=campaign?5.35:7.2;h.shift=(campaign ? .22 : .11)-Math.max(0,step-speed/rate);
    }else if(h.shift>0){
      h.shift=Math.max(0,h.shift-step);
      h.turnRate=0;
      continue;
    }else if(campaign){
      // Sample both ends of the tracks in the direction of travel. A low
      // ratio pulls away on slopes, high gear trades tractive effort for speed.
      const x=1.8*Math.sin(yaw),z=-1.8*Math.cos(yaw);
      const grade=clamp(power*(heightAt(s.x+x,s.z+z)-heightAt(s.x-x,s.z-z))/3.6,-.12,.20);
      const scrub=Math.min(1,Math.abs(h.turnRate)/.24)*Math.abs(turn);
      const limit=power>0?Math.min(5.4,drive.forward*5.4/11):Math.min(2,drive.reverse*.5);
      const high=clamp((speed-1.8)/2.7,0,1);
      target=power*limit*(1-1.75*Math.max(0,grade))*(1-.35*scrub);
      const pull=drive.accel*(power>0?.46:.31)*(1-.46*high)*(1-.28*scrub);
      rate=speed>Math.abs(target)?2.45:Math.max(.24,pull*(1-2.8*grade));
    }else{
      const limit=power>0?drive.forward:drive.reverse;
      const ratio=clamp(speed/limit,0,1);
      const load=Math.min(1,Math.abs(h.turnRate)/.22)*Math.abs(turn);
      target=power*limit*(1-.36*load);
      rate=speed>Math.abs(target)?3.5:drive.accel*(power>0?.875:.61)*(1-.42*ratio*ratio)*(1-.12*load);
    }
    const stepSpeed=travel(v,target,rate,step);
    s.speed=stepSpeed.next;
    steerHull(s,turn,step);
    // Integrate signed track travel along the midpoint of the arc.
    const heading=yaw+wrap(s.yaw-yaw)*.5;
    s.x+=Math.sin(heading)*stepSpeed.angle;
    s.z-=Math.cos(heading)*stepSpeed.angle;
  }
}

function nudge(axis,value,delta,limit,constrain){
  if(!delta)return;
  const pending=axis.goal===null?0:wrap(axis.goal-value);
  // Reversing discards excess demand, but the motor still needs to brake.
  // A large mouse event must not enqueue seconds of unwanted movement.
  const demand=delta+(pending*delta>0?pending:0);
  axis.goal=constrain(value+clamp(demand,-limit,limit));
}

export function aimTurret(s,dx,dy){
  if(!dx&&!dy)return;
  const h=s.handling;
  if(h.automatic){
    h.yaw.goal=h.pitch.goal=null;h.automatic=false;
    if(!dx)h.yaw.rate=0;
    if(!dy)h.pitch.rate=0;
  }
  nudge(h.yaw,s.turret,dx,azimuth.lead,wrap);
  nudge(h.pitch,s.pitch,dy,vertical.lead,elevation);
}
export function centerTurret(s){
  const h=s.handling;
  h.yaw.goal=0;h.pitch.goal=-2*rad;h.automatic=true;
}
export function alignTurret(s){
  const h=s.handling;
  h.yaw.goal=wrap(s.turret+s.lookX);h.pitch.goal=elevation(s.lookY);
  h.automatic=true;
}

function slew(axis,value,tune,dt,constrain){
  if(axis.goal===null)return value;
  const error=wrap(axis.goal-value),distance=Math.abs(error);
  // Brake early enough to stop on target. The proportional tail near
  // centre keeps sub-pixel corrections while the player is zoomed in.
  const desired=Math.sign(error)*Math.min(tune.speed,Math.sqrt(2*tune.drag*distance),70*distance);
  const braking=(desired-axis.rate)*axis.rate<0;
  const step=travel(axis.rate,desired,braking?tune.drag:tune.accel,dt);
  if(distance<1e-5||(error-step.angle)*error<=0){
    const result=axis.goal;
    axis.goal=null;axis.rate=0;
    return result;
  }
  axis.rate=step.next;
  return constrain(value+step.angle);
}

export function stepTurret(s,dt){
  const h=s.handling;
  if(h.yaw.goal===null&&h.pitch.goal===null)return;
  const original=s.turret;
  const steps=Math.ceil(dt*240);
  for(let i=0;i<steps;i++){
    s.turret=slew(h.yaw,s.turret,azimuth,dt/steps,wrap);
    s.pitch=slew(h.pitch,s.pitch,vertical,dt/steps,elevation);
    if(h.yaw.goal===null&&h.pitch.goal===null){h.automatic=false;break;}
  }
  // Let the commander keep observing a world bearing while the mount turns.
  if(s.seat===4){
    const relative=wrap(s.lookX+original-s.turret);
    s.lookX=Math.abs(relative)<1e-12?0:relative;
  }
}
