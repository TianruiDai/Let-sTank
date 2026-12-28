// Keep the actual motion in opposition.move: no teleporting, changing drive
// limits or steering around a projectile the crew could not yet have seen.
import {traceRange} from './range.js';
import {hullScale} from './scale.js';

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const at=(o,y)=>({x:o.x,y,z:o.z});

function aimedAt(s,o){
  if(s.external||s.seat!==3||s.damage.barrel)return false;
  const dx=o.x-s.x,dz=o.z-s.z,a=s.yaw+s.turret;
  const along=dx*Math.sin(a)-dz*Math.cos(a);
  if(along<5||along>70||Math.abs(dx*Math.cos(a)+dz*Math.sin(a))>2.3)return false;
  const height=hullScale*2.17;
  return Math.abs(height+along*Math.tan(s.pitch)-1.5)<1.8&&
    !traceRange(s.range,at(s,height),at(o,2.08),o);
}

// Score a short, drivable arc in each gear. Prefer a low obstacle hiding
// the hull while leaving the turret's line clear. If that is impossible,
// take an open lateral move rather than backing blind into a solid wall.
function choose(s,o,target,reason,blocked){
  const aim=Math.atan2(target.x-o.x,target.z-o.z);
  let best=null;
  for(const turn of [0,.38,-.38,.76,-.76,1.14,-1.14]){
    const yaw=o.yaw+turn,dx=Math.sin(yaw),dz=Math.cos(yaw);
    const point=d=>({x:o.x+dx*d,z:o.z+dz*d});
    const clear=d=>!blocked(s,o,point(d),true);
    if(!clear(-1.44)||!clear(1.44))continue;
    for(const gear of [-1,1]){
      // Sweep the leading disc. The rest of the hull follows its path.
      let length=0;
      for(let i=1;i<=6&&clear(gear*(1.44+i));i++)length=i;
      if(length<3)continue;
      const p=point(gear*length),range=Math.hypot(target.x-p.x,target.z-p.z);
      if(range<9)continue;
      const sight=!traceRange(s.range,at(p,2.08),target,o);
      if(reason==='flank'&&!sight)continue;
      const screen=traceRange(s.range,at(p,.71),at(s,2.17*hullScale),o,true);
      const side=gear*Math.sin(yaw-aim),back=-gear*Math.cos(yaw-aim);
      const score=length*(.38+Math.abs(side))+(sight?4:0)+(screen?2.6:0)
        +back*(reason==='retreat'?2:1)+(gear<0&&reason==='retreat'?5:0)
        -Math.abs(turn)*3.1-(range>61?3:0);
      if(!best||score>best.score)best={yaw,dx,dz,gear,length,score};
    }
  }
  if(!best)return null;
  return {...best,x:o.x,z:o.z,reason,wait:reason==='retreat'?.14:.26,timeout:6.5};
}

export function evade(s,o,target,dt,move,blocked){
  const r=s.range;
  if(!r?.combat||r.drill||!o.hp||!s.combatLive)return false;
  const a=o.ai;
  const mobility=Math.min(...['left','right','engine'].map(id=>o.modules[id].hp/o.modules[id].max));
  if(!mobility||r.ceasefire||!s.hp){
    a.evasion=null;
    return false;
  }
  const e=a.evasion??={lastHP:o.hp,flash:false,hit:false,dwell:0,probe:0,blind:0,cool:0,hold:0};
  const fired=o.flash>0&&!e.flash;
  const struck=o.hp<e.lastHP||o.hit>0&&!e.hit;
  e.flash=o.flash>0;e.hit=o.hit>0;e.lastHP=o.hp;
  e.cool=Math.max(0,e.cool-dt);
  if(!e.plan&&e.cool===0){
    const close=r.bullets.some(({type,p})=>(type==='AP'||type==='HE')&&p.y<4&&
      (o.x-p.x)**2+(o.z-p.z)**2<25);
    e.dwell=aimedAt(s,o)?e.dwell+dt:0;
    // Occasional observation of blocked sightlines outside of the turn loop.
    e.probe-=dt;
    if(e.probe<=0){
      e.probe=.3;
      e.blind=traceRange(r,at(o,2.08),target,o)?e.blind+.3:0;
    }
    const opening=o.index===0&&r.opposition.time<2.25;
    const reason=struck||close?'impact':fired?'retreat':opening||a.aim>.25?null:
      e.dwell>.82?'aim':e.blind>2.4?'flank':null;
    if(reason){
      e.dwell=e.blind=e.hold=0;
      e.plan=choose(s,o,target,reason,blocked);
      if(!e.plan)e.cool=1.25;
      else a.turn=0;
    }
  }
  if(e.hold>0){
    e.hold-=dt;
    move(s,o,dt,o.yaw,0,true);
    return true;
  }
  const plan=e.plan;
  if(!plan)return false;
  const {x,z,dx,dz,yaw,gear,length}=plan;
  const left=length-gear*((o.x-x)*dx+(o.z-z)*dz);
  plan.timeout-=dt;
  if(a.turn>0||plan.timeout<=0||left<=.12&&Math.abs(o.speed)<.22){
    // A vehicle may have moved into the route. Let the normal obstacle
    // avoidance take over instead of repeatedly forcing the blocked path.
    e.plan=null;e.cool=2.4;
    if(a.turn>0)return false;
    e.hold=1.1;
    move(s,o,dt,o.yaw,0,true);
    return true;
  }
  plan.wait-=dt;
  const pivot=plan.wait>0||Math.abs(wrap(yaw-o.yaw))>.27;
  const limit=(gear<0?2.45:3.15)*mobility;
  const pace=pivot?0:gear*Math.min(limit,Math.sqrt(2*1.55*Math.max(0,left)));
  move(s,o,dt,plan.wait>0?o.yaw:yaw,pace,true);
  return true;
}
