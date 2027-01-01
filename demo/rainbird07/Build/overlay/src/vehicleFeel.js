// Driver-only suspension. Both passes share the same angular offset, so the
// world and the cabin stay registered. Never modify the input or the hull.
const limit=(x,m)=>Math.max(-m,Math.min(m,x));
export function createRide(){
  let speed=0,yaw=0,travel=0,pitch=0,roll=0,active=false;
  return function sample(s,dt,v){
    if(s.seat!==1||s.external||s.atTitle||!(dt>0)||dt>.24){
      active=false;v.ridePitch=v.rideRoll=0;return;
    }
    if(!active){active=true;speed=s.speed;yaw=s.yaw;travel=pitch=roll=0;}
    const accel=(s.speed-speed)/dt,turn=Math.atan2(Math.sin(s.yaw-yaw),Math.cos(s.yaw-yaw))/dt;
    const mean=(s.speed+speed)*.5;
    travel+=mean*dt;speed=s.speed;yaw=s.yaw;
    const f=1-Math.exp(-dt*13);
    pitch+=(limit(.0019*accel,.018)-pitch)*f;
    roll+=(limit(-.0048*mean*turn,.015)-roll)*f;
    // Wheel travel over uneven ground is distance based and vanishes at rest.
    v.ridePitch=pitch+Math.min(1,Math.abs(mean)*.16)*(.0014*Math.sin(travel*3.3)+.0007*Math.sin(travel*8.9));
    v.rideRoll=roll;
  };
}
export function gunStatus(s){
  if(s.damage.barrel)return '炮管损坏';
  if(!s.loaded)return '空膛';
  return (s.round==='HE'?'榴弹':'穿甲弹')+'  ·  '+(s.gunDelay>0?'闭锁 '+(Math.ceil(s.gunDelay*10)/10).toFixed(1)+' s':'就绪');
}
