import {clamp,wrap} from './sim.js';

const pi=Math.PI;
export const mountViews=[
  null,
  {x:-.88,y:1.51,z:-1.75,yaw:0,pitch:-.17,fov:68},
  {x:.88,y:1.51,z:-1.75,yaw:0,pitch:Math.atan2(-.14,.93),fov:55},
  {x:.79,y:1.534,z:-.40,yaw:pi*.5,pitch:0,fov:49},
  {x:0,y:1.675,z:2.22,yaw:pi,pitch:-.034,fov:54}
];
const start=()=>({x:-.09,y:1.47,z:.74,yaw:0,pitch:-.155,fov:74});
export const maxReach=1.86;
export function rigOf(id){
  if(['drive','forward','brake','left','right','ignition'].includes(id))return 1;
  if(['mg','trigger','belt'].includes(id))return 2;
  if(['gun','elevate','traverse','scope','fire'].includes(id))return 3;
  if(['observe','radio','power','channel','mic'].includes(id))return 4;
  return 0;
}
export function approachPoint(id,point){
  const n=rigOf(id);
  if(n===1||n===2)return {x:mountViews[n].x,z:-1.6,yaw:0,pitch:-.24};
  if(n===3)return {x:.06,z:-.40,yaw:pi/2,pitch:-.18};
  if(n===4)return {x:0,z:1.65,yaw:pi,pitch:-.20};
  if(id==='hatch')return {x:0,z:.62,yaw:0,pitch:1.1};
  if(id==='lamp')return {x:0,z:point.z*.6,yaw:point.z<0?.8:-2.35,pitch:.65};
  if(id==='floor')return {x:point.x,z:point.z};
  return {x:-.14,z:id==='tools'?1.24:.22,yaw:-pi/2,pitch:-.22};
}
// The inside edges of the four workbenches inset by the player's collision radius.
export const bound=({x,z})=>({x:clamp(x,-.945,.964),z:clamp(z,-1.835,2.31)});
export function traveler(sim,sound=()=>{}){
  const {s}=sim,keys=new Set(),p=start(),view=start();
  let goal=null,bob=0,stride=0,hadStep=false;
  function cancel(){goal=null;keys.clear();}
  function reset(){cancel();Object.assign(p,start());Object.assign(view,start());bob=0;stride=0;hadStep=false;}
  function turn(dx,dy){
    goal=null;
    p.yaw=wrap(p.yaw+dx);p.pitch=clamp(p.pitch+dy,-1.41,1.54);
  }
  // Looking around while approaching a marker only releases auto-facing.
  function look(dx,dy){
    if(goal)delete goal.yaw;
    p.yaw=wrap(p.yaw+dx);p.pitch=clamp(p.pitch+dy,-1.41,1.54);
    view.yaw=p.yaw;view.pitch=p.pitch;
  }
  function go(id,point){
    const dest=approachPoint(id,point);
    goal={...dest,...bound(dest)};
  }
  function enter(n){
    if(s.seat||!mountViews[n])return;
    cancel();sim.seat(n);
    if(n===1)s.lookX=s.lookY=0;
  }
  function leave(){
    if(!s.seat)return;
    const {yaw,x,z}=mountViews[s.seat];
    Object.assign(p,bound({x:x-Math.sin(yaw)*.56,z:z+Math.cos(yaw)*.56}),{yaw,pitch:-.18});
    cancel();sim.seat(0);s.external=false;
  }
  function step(dt){
    const k=code=>+keys.has(code);
    let moved=false;
    if(!s.external&&!s.seat){
      const right=k('KeyD')-k('KeyA'),forward=k('KeyW')-k('KeyS');
      const dx=k('ArrowRight')-k('ArrowLeft'),dy=k('ArrowUp')-k('ArrowDown');
      if(dx||dy)turn(dx*1.83*dt,dy*1.3*dt);
      const ox=p.x,oz=p.z;
      if(right||forward){
        goal=null;
        const ds=(k('ShiftLeft')?2.24:1.54)*dt/Math.hypot(right,forward);
        p.x+=ds*(right*Math.cos(p.yaw)+forward*Math.sin(p.yaw));
        p.z+=ds*(right*Math.sin(p.yaw)-forward*Math.cos(p.yaw));
      }else if(goal){
        const a=goal.x-p.x,b=goal.z-p.z,d=Math.hypot(a,b);
        const ratio=Math.min(1,dt*1.9/Math.max(.001,d));
        p.x+=a*ratio;p.z+=b*ratio;
        if(goal.yaw!=null){
          const speed=1-Math.exp(-dt*8.5);
          p.yaw=wrap(p.yaw+wrap(goal.yaw-p.yaw)*speed);
          p.pitch+=(goal.pitch-p.pitch)*speed;
        }
        if(d<.014&&(goal.yaw==null||Math.abs(wrap(goal.yaw-p.yaw))<.025))goal=null;
      }
      Object.assign(p,bound(p));
      const travel=Math.hypot(ox-p.x,oz-p.z);
      moved=travel>.0001;
      stride+=travel*6.55;
      if(moved&&(Math.sin(stride)>0)!==hadStep){hadStep=!hadStep;sound('step');}
      p.y=k('KeyC')?1.04:1.47;
    }
    bob+=((moved?.026:0)-bob)*(1-Math.exp(-dt*15));
    const pose=s.seat?mountViews[s.seat]:p,rate=1-Math.exp(-dt*(s.seat?13:23));
    for(const f of ['x','y','z','pitch','fov']){
      let n=pose[f];
      if(f==='y')n+=bob*Math.sin(stride*2)+Math.min(.008,.0009*Math.abs(s.speed))*Math.sin(s.time*16);
      if(f==='pitch'&&s.seat===1)n+=s.lookY;
      view[f]+=(n-view[f])*rate;
    }
    view.yaw=wrap(view.yaw+wrap(pose.yaw+(s.seat===1?s.lookX:0)-view.yaw)*rate);
  }
  return {p,view,keys,reset,cancel,turn,look,enter,leave,go,step,get walking(){return !!goal;}};
}
