import {isGun,weaponFov} from './kit.js';

// Radians per mouse count. Never multiply a relative displacement by frame
// time. Scale around the optical centre even during a partial sight raise.
// Keep the free look speed independent of the geared sights and driver's slit.
const baseRate=s=>s.seat&&!s.external ? .00105 : .003;
const tangent=fov=>Math.tan(fov*Math.PI/360);
const hip=tangent(76);
export function angularScale(s,input,touchWidth=0){
  const look=(touchWidth>0?3.85/touchWidth:baseRate(s))*input.gain(0),aim=input.gain(1);
  if(s.external){
    const k=s.kit;
    return look*(1+(aim-1)*k.aim)*tangent(weaponFov(k))/hip;
  }
  if(s.seat===2)return look*aim*tangent(s.zoom?28:68)/hip;
  if(s.seat===3)return look*aim*tangent(s.zoom?13:34)/hip;
  if(s.seat===4&&s.zoom)return look*aim*tangent(28)/tangent(62);
  return look;
}

// Keep the driver's eye fixed for normal aiming. Only pull away from the
// slit to see the dashboard and side equipment, never pan the camera for it.
const ease=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
export function adjustPort(v){
  const retreat=Math.max(ease(-v.pitch,.21,.66),ease(Math.abs(v.yaw),.32,.87),ease(v.pitch,.2,.41));
  return .695*(1-ease(Math.abs(v.z+1.573),.01,.4))*(1-retreat);
}

// Wheel steps visit guns only. Do not turn a noisy trackpad into four
// selections or treat a spare magazine, wrench or empty slot as a weapon.
export function weaponWheel(){
  let last=-Infinity,sign=0,sum=0,changed=-Infinity;
  return (s,dy,mode,now)=>{
    if(!s.external||s.holding||s.work||s.climb||s.motion||s.bandage||s.hp===0||s.melee||s.emoteTime||!dy)return -1;
    const dir=Math.sign(dy);
    if(dir!==sign||now-last>120){sum=0;changed=-Infinity;}
    last=now;sign=dir;
    if(now-changed<95)return -1;
    sum+=mode?48:Math.abs(dy);
    if(sum<36)return -1;
    sum=0;
    const {active,slots}=s.kit,n=slots.length,start=active<0&&dir<0?0:active;
    for(let i=1;i<=n;i++){
      const at=(start+dir*i+n)%n;
      if(at!==active&&isGun(slots[at])){changed=now;return at;}
    }
    return -1;
  };
}

// Mechanical stops are identical for solo input and unacknowledged crew
// input. Replay never issues a new command or touches the host turret.
const rad=Math.PI/180;
export function turnSeat(s,dx,dy){
  const bow=s.seat===2,x=(bow?65:63)*rad;
  s.lookX=Math.max(-x,Math.min(x,s.lookX+dx));
  s.lookY=Math.max((bow?-28:-58)*rad,Math.min((bow?36:24)*rad,s.lookY+dy));
  if(bow){s.bowYaw=s.lookX;s.bowPitch=s.lookY;}
}
export function seatHistory(){
  const pending=[];
  function clear(){pending.length=0;}
  function sent(seq,seat,dx,dy){
    if((seat===1||seat===2)&&(dx||dy)){
      if(pending.length>=128)pending.shift();
      pending.push({seq,seat,dx,dy});
    }
  }
  function replay(ack,s,dx,dy){
    if(!Number.isSafeInteger(ack)||!(s.seat===1||s.seat===2)||s.climb||s.external||!s.hp){clear();return;}
    while(pending.length&&pending[0].seq<=ack)pending.shift();
    for(const p of pending)if(p.seat===s.seat)turnSeat(s,p.dx,p.dy);
    turnSeat(s,dx,dy);
  }
  return {clear,sent,replay};
}
