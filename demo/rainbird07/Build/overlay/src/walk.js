import {isGun,gunOnRack} from './kit.js';
import {clearHandling} from './handling.js';
import {canSockets,fillPoint} from './fuel.js';
import {hullScale} from './scale.js';
import {movement} from './movement.js';
import {clamp,wrap} from './sim.js';

// Fixed angular velocity only while the key is physically held.
export function turnKeys(keys,dt,turn){
  const dx=+keys.has('ArrowRight')-keys.has('ArrowLeft');
  const dy=+keys.has('ArrowUp')-keys.has('ArrowDown');
  if(dx||dy)turn(dx*1.83*dt,dy*1.3*dt);
}
export const mountViews=[
  null,
  {x:-.625,y:1.115,z:-1.573,yaw:0,pitch:-.065,fov:69},
  {x:.6248,y:1.105,z:-1.573,yaw:0,pitch:0,fov:54},
  {x:.56,y:1.36,z:-.26,yaw:0,pitch:0,fov:48},
  {x:.46,y:1.72,z:.43,yaw:0,pitch:0,fov:62}
];
const start=()=>({x:-.41,y:1.36,z:.74,yaw:0,pitch:-.29,fov:88});
export const maxReach=1.26;
export function rigOf(id){
  if(['drive','forward','brake','left','right','ignition'].includes(id))return 1;
  if(['mg','trigger','belt'].includes(id))return 2;
  if(['gun','elevate','traverse','scope','fire'].includes(id))return 3;
  if(['observe','radio','power','channel','mic'].includes(id))return 4;
  return 0;
}
export function rotate({x,z},angle){
  const c=Math.cos(angle),s=Math.sin(angle);
  return {x:x*c-z*s,z:z*c+x*s};
}
// Aim through the handle to the face of the can, not the pivot at its foot.
function fuelPose(point,eye=1.36){
  const x=.10,z=.37,dx=point.x-x,dz=z-point.z;
  return [x,z,Math.atan2(dx,dz),Math.atan2(point.y-eye,Math.hypot(dx,dz))];
}
const fuelPoints={filler:fillPoint,canRack:{x:.025,y:.68,z:1.03}};
for(const [id,p] of Object.entries(canSockets))fuelPoints[id]={x:p.x,y:p.y+.16,z:p.z-.073};
export const poses={
  ...Object.fromEntries(Object.entries(fuelPoints).map(([id,p])=>[id,fuelPose(p)])),
  drive:[-.625,-1.4,0,-.19],mg:[.625,-1.4,0,.14],
  scope:[.56,.10,0,-.18],observe:[.43,.24,Math.PI,.55],
  radio:[.015,.37,Math.PI,.135],armory:[.42,.38,1.13,.06],rack:[-.39,.38,-1.08,-.8],
  breech:[-.31,.80,.41,-.17],tools:[-.27,.44,-1.802,-.944],
  hatch:[.46,.39,Math.PI,Math.atan2(2.02-1.36,.43-.39)]
};
function station(id){
  if(['armory','pistol','pistol2','smg','rifle','r99','ak47','mag','ammo'].includes(id))return 'armory';
  if(id==='chart')return 'radio';
  const n=rigOf(id);
  return n===1?'drive':n===2?'mg':n===3?'scope':n===4?(id==='observe'?id:'radio'):
    id==='wrench'?'tools':id.startsWith('slot')?'rack':id;
}
export function approachPoint(id,point,a=0){
  const name=station(id),pose=poses[name];
  if(!pose)return {x:point.x,z:point.z};
  const [x,z,yaw,pitch]=pose,angle=['drive','mg'].includes(name)?0:a;
  return {...rotate({x,z},angle),yaw:wrap(angle+yaw),pitch};
}
// Ray reach, deck and side of approach determine both highlighting and use.
// A distant click must not change the crew member's position or aim.
export function cabinTarget(s,p,hit){
  if(!hit?.near||hit.obj?.userData?.rackFixture)return false;
  if(isGun(hit.id))return !s.seat&&!s.holding&&!s.external&&!s.climb&&!s.work&&!s.motion&&gunOnRack(s,hit.id);
  if(s.range?.run&&(hit.id==='mag'||hit.id==='ammo'))return false;
  if(hit.id==='floor')return !!s.holding;
  const rig=rigOf(hit.id);
  if(s.seat)return rig===s.seat;
  if(rig&&(rig<=2)!==lowAt(p))return false;
  if(hit.id==='breech'&&rotate(p,-s.turret).z<.31)return false;
  return true;
}
// The short cab sits below the turret shoulder. Duck under the mantlet at
// the outer edge of the platform and follow the gun around its rear.
export function clearPath({x,z},a=0,pad=0){
  // Stations stay in model coordinates. Scale the capsule margin and
  // walking distances in that frame so the same crew fits the larger hull.
  pad-=.15*(1-1/hullScale);
  const d=Math.hypot(x,z);
  const cab=z<-.62-pad&&z>=-1.755+pad&&Math.abs(x)<.893-pad;
  if(d>1.05-pad&&!cab)return false;
  // Once clear of the rotating platform the bow seats stay accessible
  // even with the rack or bustle facing the driver.
  if(d>1.42+pad)return true;
  const q=rotate({x,z},-a),u=Math.abs(q.x),v=Math.abs(q.z);
  // Basket posts, rack, tool plate and gun controls project past the ring
  // into the bow passage at some turret angles.
  if(Math.hypot(u-1.033,v-.44)<.103+pad)return false;
  if(q.x<-.79+pad&&q.x>-1.21-pad&&v<.49+pad)return false;
  if(Math.abs(.8*(q.x+.86)-.6*(q.z-.62)+.04)<.15+pad&&
     Math.abs(.6*(q.x+.86)+.8*(q.z-.62))<.25+pad)return false;
  if(q.x>.20-pad&&q.x<1+pad&&q.z<-.69+pad&&q.z>-1.12-pad)return false;
  if(d>=1.05+pad)return true;
  if(q.x>.30-pad&&q.x<.44+pad&&Math.abs(q.z-.11)<.105+pad)return false;
  if(u<.39+pad&&q.z<-.65+pad)return false;
  if(Math.abs(q.x)<.34+pad&&q.z<.31+pad)return false;
  if(q.x>.25-pad&&q.z<-.405+pad)return false;
  if(q.x<-.715+pad&&q.z>-.48-pad&&q.z<.48+pad)return false;
  if(q.x<-.65+pad&&q.z>=.48-pad)return false;
  if(q.z>.92-pad&&Math.abs(q.x)<.64+pad)return false;
  return true;
}
// The overhead lip of the turret ring gives way to a 1.27 m high bow.
// Leave space above the eyes for the helmet even when the hatch is open.
export const lowAt=({x,z})=>z<-.62&&Math.hypot(x,z)>=.925;
export function eyeLimit(pos,a){
  if(lowAt(pos))return .92;
  const {x,z}=rotate(pos,-a);
  if(z>.74&&x>.19&&x<.68)return 1.47; // commander's eyepieces
  const rim=clamp((Math.hypot(x,z)-.88)/.14,0,1);
  return 1.66-.27*rim;
}
// Shortest paths on the cabin grid for the assisted hatch transit. No route
// crosses the breech or changes the player's position instantaneously.
function route(p,target,a){
  const res=.056,queue=[{x:p.x,z:p.z,i:0,j:0}],seen=new Set([0]);
  // Check the entire step. Two clear endpoints can still cut a corner,
  // especially when the turret is oblique to the grid.
  function connected(n,q){
    const margin=Math.hypot(q.x-n.x,q.z-n.z)/8;
    for(let i=1;i<4;i++){
      if(!clearPath({x:n.x+(q.x-n.x)*i/4,z:n.z+(q.z-n.z)*i/4},a,margin))return false;
    }
    return true;
  }
  let best=queue[0],cost=Infinity;
  for(let h=0;h<queue.length;h++){
    const n=queue[h],d=Math.hypot(n.x-target.x,n.z-target.z);
    if(d<cost){best=n;cost=d;}
    if(d<res*.75&&connected(n,target))break;
    for(const [di,dj] of [[1,0],[0,1],[-1,0],[0,-1],[-1,-1],[1,1],[-1,1],[1,-1]]){
      const i=n.i+di,j=n.j+dj,k=i*200+j;
      if(seen.has(k))continue;
      const q={x:p.x+res*i,z:p.z+res*j,i,j,parent:n};
      if(!clearPath(q,a,.01)){seen.add(k);continue;}
      if(!connected(n,q))continue;
      seen.add(k);queue.push(q);
    }
  }
  const path=[];
  if(cost<res*1.3&&clearPath(target,a)&&connected(best,target))path.push(target);
  for(let n=best;n.parent;n=n.parent)path.push(n);
  return path;
}
export function traveler(sim,sound=()=>{}){
  const {s}=sim,keys=new Set(),p=start(),view=start();
  const body=movement(keys,sound);
  let goal=null,bob=0,stride=0,hadStep=false,lastAngle=0,blocked=0;
  function cancel(){
    goal=null;body.relax();
    if(s.external)s.outdoor.slide=s.outdoor.moveSpeed=0;
  }
  function press(code,time=performance.now()){
    if(s.climb||s.seat)return;
    const jump=code==='Space'&&!body.airborne;
    if(code==='Space'){
      if(s.work||s.motion)return;
      goal=null;
    }
    const canSlide=s.external&&s.hp>0&&!s.work&&!s.motion&&!s.bandage&&!s.melee&&!s.emoteTime&&
      s.outdoor.moveSpeed>3.5;
    body.press(code,time,s.external,!s.external&&lowAt(p),canSlide);
    if(jump&&s.external&&body.airborne)sim.kit.interrupt();
  }
  function release(code,time=performance.now()){body.release(code,time);}
  function canStep(q){
    if(!clearPath(q,s.turret))return false;
    if(lowAt(q)&&!lowAt(p)&&(!body.crouched||body.airborne||view.y>.92)){
      body.obstruct();return false;
    }
    return true;
  }
  function reset(){cancel();body.reset();Object.assign(p,start());Object.assign(view,start());bob=stride=lastAngle=0;hadStep=false;}
  function turn(dx,dy){
    goal=null;look(dx,dy);
  }
  function look(dx,dy){
    if(goal)delete goal.yaw;
    p.yaw=wrap(p.yaw+dx);p.pitch=clamp(p.pitch+dy,-1.41,1.54);
    view.yaw=p.yaw;view.pitch=p.pitch;
  }
  function go(id,point,onArrive){
    body.halt();clearHandling(s);
    const target=approachPoint(id,point,s.turret);
    goal={...target,station:station(id),path:route(p,target,s.turret),onArrive,angle:s.turret};blocked=0;
  }
  function enter(n){
    if(s.external||s.climb||s.seat||body.airborne||!mountViews[n]||s.holding||s.motion||s.work)return false;
    if((n<=2)!==lowAt(p))return false;
    cancel();body.reset();sim.seat(n);
    if(n===1)s.lookX=s.lookY=0;
    return s.seat===n;
  }
  function leave(){
    if(!s.seat)return;
    const spot=approachPoint(['','drive','mg','scope','radio'][s.seat],null,s.turret);
    Object.assign(p,spot,{y:s.seat<3?.79:1.36});
    body.reset(lowAt(p));
    lastAngle=s.turret;cancel();sim.seat(0);
  }
  function step(dt){
    const k=code=>+keys.has(code),a=s.turret,da=wrap(a-lastAngle);
    lastAngle=a;
    let moved=false,arrived;
    if(!s.external&&!s.seat){
      if(da&&Math.hypot(p.x,p.z)<1.05&&!lowAt(p)){
        Object.assign(p,rotate(p,da));p.yaw=wrap(p.yaw+da);
        if(!goal?.onArrive)goal=null;
      }
      // The gunner can slew while a crew member is walking to the cupola.
      // Replan in small angular increments, without teleporting the walker.
      if(goal?.onArrive&&Math.abs(wrap(a-goal.angle))>.09)go('hatch',null,goal.onArrive);
      body.begin(dt,lowAt(p));
      const pushing=s.work==='load';
      const right=k('KeyD')-k('KeyA'),forward=k('KeyW')-k('KeyS');
      if(!pushing&&s.hp&&!s.bandage&&!s.emoteTime)turnKeys(keys,dt,turn);
      const ox=p.x,oz=p.z;
      if(pushing){
        goal=null;body.halt();
        const approach=approachPoint('breech',null,a);
        const t=1-Math.exp(-dt*12);
        for(const f of ['x','z','pitch'])p[f]+=(approach[f]-p[f])*t;
        p.yaw=wrap(p.yaw+wrap(approach.yaw-p.yaw)*t);
      }else if(right||forward||body.airborne){
        goal=null;
        const d=body.advance(dt,right,forward,p.yaw,body.speed(1.24,2.06,.84)/hullScale);
        const x=ox+d.x,z=oz+d.z;
        if(x!==ox&&canStep({x,z:oz}))p.x=x;
        if(z!==oz&&canStep({x:p.x,z}))p.z=z;
        body.blockedAxis(x!==p.x,z!==p.z);
      }else if(goal){
        let dist=dt*body.speed(1.64,2.06,1.34)/hullScale;
        while(dist>0&&goal.path.length){
          const q=goal.path.at(-1),mx=q.x-p.x,mz=q.z-p.z,d=Math.hypot(mx,mz);
          const r=Math.min(1,dist/Math.max(1e-6,d)),pos={x:p.x+mx*r,z:p.z+mz*r};
          if(!canStep(pos)){
            // A low doorway pauses the route. Keep the remaining waypoints
            // until the player crouches or steers away.
            if(!clearPath(pos,a)&&(blocked+=dt)>.2)goal.path.length=0;
            break;
          }
          blocked=0;
          Object.assign(p,pos);dist-=d;
          if(r===1)goal.path.pop();
        }
        // Keep the same point under the crosshair at either eye height.
        const crouchPitch=fuelPoints[goal.station]?fuelPose(fuelPoints[goal.station],.79)[3]:
          {tools:-.304,radio:.77,armory:.742}[goal.station];
        const aimPitch=(body.crouched&&crouchPitch!=null)?crouchPitch:goal.pitch;
        // Keep the aisle visible until the final approach to the hatch.
        if(goal.yaw!=null&&(!goal.onArrive||goal.path.length<7)){
          const rate=1-Math.exp(-dt*8.5);
          p.yaw=wrap(p.yaw+wrap(goal.yaw-p.yaw)*rate);
          p.pitch+=(aimPitch-p.pitch)*rate;
        }
        if(!goal.path.length&&(goal.yaw==null||Math.abs(wrap(goal.yaw-p.yaw))<.02&&Math.abs(aimPitch-p.pitch)<.02)){
          arrived=goal.onArrive;goal=null;
        }
      }
      // Stop at the control instead of coasting through the aisle.
      if(!right&&!forward&&!body.airborne)body.halt();
      const travel=Math.hypot(ox-p.x,oz-p.z);
      moved=travel>.0001&&!body.airborne;
      body.finish(moved);
      if(moved)stride+=travel*7.5*hullScale;
      if(moved&&(Math.sin(stride)>0)!==hadStep){hadStep=!hadStep;sound('step');}
      const base=body.crouched&&!pushing?.79:1.36;
      p.y=base+body.rise(dt,eyeLimit(p,a)-base);
    }
    bob+=((moved?.016:0)-bob)*(1-Math.exp(-dt*15));
    let pose=s.seat?mountViews[s.seat]:p;
    if(s.seat>=3)pose={...pose,...rotate(pose,a),yaw:wrap(a+pose.yaw)};
    // A seat change or assisted walk still blends from the previous pose.
    // Keep horizontal foot movement tight when already close to the body.
    const rate=1-Math.exp(-dt*(s.seat?16:24));
    const follow=!s.seat&&!goal&&Math.hypot(view.x-p.x,view.z-p.z)<.095?
      1-Math.exp(-dt*86):rate;
    for(const f of ['x','y','z','pitch','fov']){
      let n=pose[f];
      if(f==='y')n+=bob*Math.sin(stride*2)+Math.min(.008,.0009*Math.abs(s.speed))*Math.sin(s.time*16);
      if(f==='pitch'&&s.seat===1)view.pitch=n+s.lookY;
      else view[f]+=(n-view[f])*(f==='x'||f==='z'?follow:rate);
    }
    if(!s.seat)view.y=Math.min(view.y,eyeLimit(p,a));
    // Mouse deltas have already been applied to the driver's local view.
    // Damping this angle would continue steering the camera after release.
    view.yaw=s.seat===1?wrap(pose.yaw+s.lookX):wrap(view.yaw+wrap(pose.yaw-view.yaw)*rate);
    if(arrived)arrived();
  }
  return {p,view,keys,body,press,release,reset,cancel,stopRoute(){goal=null;},turn,look,enter,leave,go,step,get exiting(){return !!goal?.onArrive;},get walking(){return !!goal;},get stride(){return stride;}};
}
