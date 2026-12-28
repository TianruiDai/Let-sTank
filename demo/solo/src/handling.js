// Angular commands are in radians. The sights, exterior meshes and projectile
// origins read the actual joint angles, never the requested angles.
const rad=Math.PI/180;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const elevation=a=>clamp(a,-10*rad,24*rad);
const joint=()=>({goal:null,rate:0});
const azimuth={speed:.86,accel:4.5,drag:8.6,lead:.115};
const vertical={speed:.43,accel:2.9,drag:5.4,lead:.064};
export const createHandling=()=>({
  handling:{turnRate:0,yaw:joint(),pitch:joint(),automatic:false}
});

export function clearHandling(s){
  const h=s.handling;
  h.turnRate=h.yaw.rate=h.pitch.rate=0;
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
  const top=grip*(.44-.013*Math.min(14,Math.abs(s.speed)));
  const target=top*turn;
  // Work against the hull's momentum before engaging the opposite track.
  // Countersteering slows the initial rotation faster than releasing a lever.
  let angle=0;
  if(turn*h.turnRate<0){
    const time=Math.min(dt,Math.abs(h.turnRate)/(grip*2.85));
    const stop=travel(h.turnRate,0,grip*2.85,time);
    angle+=stop.angle;dt-=time;h.turnRate=stop.next;
    if(Math.abs(h.turnRate)<1e-12)h.turnRate=0;
  }
  const step=travel(h.turnRate,target,grip*(turn?1.24:2.2),dt);
  h.turnRate=step.next;
  angle+=step.angle;
  if(angle)s.yaw=wrap(s.yaw+angle);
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
  const desired=Math.sign(error)*Math.min(tune.speed,Math.sqrt(2*tune.drag*distance),30*distance);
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
