import {receiveHit,eyeShift} from './combatFeel.js';
import {flyPass} from './airRelief.js';
// Live range only. Positions and velocities are in metres and seconds.
// The axis models face +Z, while the player's hull faces -Z at yaw zero.
import {heightAt,passable} from './escapeMap.js';
import {FOG_SIGHT} from './northWeather.js';
import {reinforce,advanceRelief} from './reinforcements.js';
import {coverMove,infantryRole,vaultStep} from './coverTactics.js';
import {armourMove,hullBlocked} from './armourCover.js';
import {observePost,supportPost,reactToHits,listen} from './streetTactics.js';
import {evade} from './evasive.js';
import {strafe,respawn} from './drill.js';
import {traceRange,footPosition,touches,strike} from './range.js';
import {traceVehicle,clipBox} from './impacts.js';

// Incoming direct hits only. The same machine gun round can harm an
// exposed crew member, but only vehicle mounts damage armoured modules.
const crewDamage={rifle:10,sniper:22,mg:5,shell:24};
const moduleDamage={shell:31,mg:2.5};
const expeditionDamage={rifle:17,sniper:36,mg:9,shell:48};
// Each detachment has a finite patrol radius. A scout swings onto the
// flank, while a heavy can only edge forward for a longer gun sightline.
const armour={
  light: {reach:43,damage:27,reload:4.8,turn:.78,pace:4.2,patrol:28,flank:1.04,gun:1.19},
  medium:{reach:50,damage:42,reload:6.4,turn:.49,pace:2.4,patrol:15,flank:.57,gun:1.04},
  heavy: {reach:FOG_SIGHT,damage:59,reload:8.9,turn:.33,pace:1.3,patrol:7,flank:.16,gun:.88}
};
const grade=(r,p)=>r.run?heightAt(p.x,p.z):0;
const hullTarget=s=>({x:s.x,y:grade(s.range,s)+1.16,z:s.z});
function footTarget(s){
  const pos=footPosition(s);
  pos.y=grade(s.range,pos)+s.outdoor.y*.66;
  return pos;
}

const clamp=(x,n)=>Math.max(-n,Math.min(n,x));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const at=(o,y,angle,d=0,side=0)=>({
  x:o.x+d*Math.sin(angle)+side*Math.cos(angle),y,
  z:o.z+d*Math.cos(angle)-side*Math.sin(angle)
});
function face(o,a){
  o.yaw=wrap(a);o.c=Math.cos(o.yaw);o.sn=Math.sin(o.yaw);
}
function effect(r,p,kind,scale){
  if(r.events.length>=32)r.events.shift();
  r.events.push({...p,kind,scale,age:0});
}
function warn(s,o,text,seconds,priority){
  const r=s.range;
  if(r.warningTime>0&&priority<r.opposition.priority)return;
  const p=s.external?footPosition(s):s;
  const a=(Math.round(Math.atan2(o.x-p.x,p.z-o.z)*180/Math.PI)+360)%360;
  r.warning=text+' · '+String(a).padStart(3,'0')+'°';
  r.warningTime=seconds;r.opposition.priority=priority;
}

export function startOpposition(r){
  r.incoming=[];r.warning='';r.warningTime=0;r.hitFlash=0;
  r.opposition={time:0,grace:0,priority:0,foot:false};
  if(r.street)r.opposition.posts=[];
  if(r.run)r.opposition.relief={elapsed:0,wave:0,pool:r.objects.filter(o=>o.reserve)};
  let wings=0,armor=0;
  for(const o of r.objects){
    if(!['plane','tank','soldier'].includes(o.kind))continue;
    o.ai={homeX:o.x,homeZ:o.z,aim:0,delay:0,turn:0,shots:0,burst:0};
    if(r.run){
      o.ai.expedition=true;
      if(o.kind==='soldier')o.duck=o.vault=0;
      if(o.kind==='tank')o.ai.profile=armour[o.role]||armour.medium;
      if(o.kind!=='plane')o.y=heightAt(o.x,o.z);
    }
    if(r.street&&o.kind!=='plane'&&o.role!=='wreck'){
      r.opposition.posts.push(o.index);
      o.ai.health=o.hp;
    }
    o.aim=o.glint=o.flash=o.mgFlash=o.speed=o.stride=0;
    if(o.kind==='plane'){
      if(o.reserve&&!o.hp)continue;
      const i=wings++;
      Object.assign(o.ai,{angle:i?1.74:-.18,phase:i?-3.16:-2.03,anchorX:0,anchorZ:0});
      if(r.run)Object.assign(o.ai,{anchorX:o.x,anchorZ:o.z,patrol:true});
      fly(o,0);
    }else if(o.kind==='tank'){
      if(r.street){
        o.ai.delay=r.run?2.1+(o.index%4)*.12:4+(o.index%4)*.38;
        o.ai.secondary=1.1+(o.index%4)*.27;
      }else{
        o.ai.delay=[4.8,11,8.4][armor++]??10;
        o.ai.secondary=5+armor*1.7;
      }
    }else o.ai.delay=r.run ? .72+o.index%5*.073 : o.role==='sniper'?7+o.index%5:4+o.index%6;
  }
}

// A figure-eight provides two nearly straight diving legs with banked turns.
// Reposition the pattern between runs, never snap to the player mid-pass.
function fly(o,dt){
  if(o.ai.airRun)return; // No live target while all crew are climbing.
  const a=o.ai,u=a.phase+=dt*.264;
  const sn=Math.sin(u),cs=Math.cos(u),x=48*sn**3,z=132*sn*cs;
  // Rotate the next strafe line only through the wide end of the
  // patrol. The tangent includes the turning pattern itself, so the
  // nose leads the bank instead of sliding sideways across the skyline.
  const bend=a.patrol?Math.max(0,2*Math.abs(sn)-1):0;
  const spin=(o.index%2?-1:1)*.42*bend*bend;
  a.angle+=.264*dt*spin;
  const dx=144*sn*sn*cs+spin*z,dz=132*(cs*cs-sn*sn)-spin*x;
  const b=Math.cos(a.angle),c=Math.sin(a.angle);
  o.x=a.anchorX+b*x+c*z;o.z=a.anchorZ+b*z-c*x;
  o.y=8.4+30*sn*sn+(a.patrol?heightAt(o.x,o.z)+4:0);
  o.speed=.264*Math.hypot(dx,dz);
  o.pitch=Math.atan2(60*sn*cs,Math.hypot(dx,dz))-.13;
  const yaw=a.angle+Math.atan2(dx,dz);
  if(dt)o.roll+=clamp(clamp(-wrap(yaw-o.yaw)/dt*.9,.91)-o.roll,dt*1.7);
  face(o,yaw);
}

function crash(o,dt,r,sound){
  const a=o.ai;
  if(a.landed||(!r.run&&!o.y))return;
  a.vy=(a.vy??o.speed*Math.tan(o.pitch+.13))-12*dt;
  o.speed*=Math.exp(-.55*dt);
  o.x+=o.sn*o.speed*dt;o.z+=o.c*o.speed*dt;
  o.pitch=Math.atan2(a.vy,o.speed)-.13;o.roll+=1.8*dt;
  const floor=grade(r,o);
  o.y=Math.max(floor,o.y+a.vy*dt);
  if(o.y===floor){
    a.landed=true;
    o.speed=0;o.roll=0;o.pitch=0;
    effect(r,{x:o.x,y:floor+.88,z:o.z},'blast',1.9);sound('blast');
  }
}

// Only acquire an unobstructed target. A moving target, a new obstacle or
// the player's own hull may still intercept the projectile after discharge.
function visible(s,o,p,target){
  if(s.range.run&&(o.x-target.x)**2+(p.y-target.y)**2+(o.z-target.z)**2>FOG_SIGHT**2)return false;
  return !traceRange(s.range,p,target,o)&&(!s.external||!traceVehicle(s,p,target));
}

// Horizontal speed is fixed by the existing projectile integrator. Solve for
// impact time using only measured motion, then add local terrain height.
// Re-evaluate visibility at the lead point, never guide a round in flight.
function lockPoint(s,o,p,target,speed){
  const v=o.ai.velocity;
  if(!s.range.run||!o.ai.seen||!v||!(v.x||v.z))return target;
  const dx=target.x-p.x,dz=target.z-p.z,dot=dx*v.x+dz*v.z;
  const k=speed*speed-v.x*v.x-v.z*v.z;
  const t=(dot+Math.sqrt(dot*dot+k*(dx*dx+dz*dz)))/k;
  const x=target.x+v.x*t,z=target.z+v.z*t;
  const mark={x,z,y:target.y+heightAt(x,z)-heightAt(target.x,target.z)};
  return visible(s,o,p,mark)?mark:target;
}
function fire(s,o,p,target,type,error,sound){
  const shell=type==='shell',rifle=type==='rifle',a=o.ai;
  const speed=shell?48:rifle?53:type==='sniper'?90:78;
  if(s.range.run){
    target=lockPoint(s,o,p,target,speed);
    error=0;
  }
  const reach=Math.max(1,dist(p,target)),time=reach/speed;
  const side=error*Math.sin(++a.shots*2.4+o.index);
  const dy=error*.36*Math.cos(a.shots*4.3);
  const dir=heading(p,target);
  const v={x:(target.x-p.x+side*Math.cos(dir))/time,
    y:(target.y-p.y+dy)/time+4.9*time,z:(target.z-p.z-side*Math.sin(dir))/time};
  s.range.incoming.push({p,v,type,source:o.index,age:0});
  if(type==='mg'&&o.kind==='tank')o.mgFlash=.18;
  else o.flash=.18;
  sound(shell?'enemyGun':rifle?'enemyRifle':type==='sniper'?'enemySniper':'enemyBurst',p);
}

// Move the chassis as three swept discs. Rotate away from obstructions
// instead of cutting across buildings or the player's hull.
function blocked(s,o,p,vehicle,radius=vehicle?1.51:.36,over=null){
  if(s.range.run){
    if(!passable(p.x,p.z,radius))return true;
    const limit=vehicle?o.ai.profile.patrol+1.5:o.role==='rifle'?14:9;
    if((p.x-o.ai.homeX)**2+(p.z-o.ai.homeZ)**2>limit*limit)return true;
  }else if(s.range.street&&!vehicle){
    if(Math.abs(p.x)>63.6||p.z>39.6||p.z< -75.6)return true;
    const reach=o.role==='rifle'?10:7;
    if(Math.hypot(p.x-o.ai.homeX,p.z-o.ai.homeZ)>reach)return true;
  }
  if(!s.range.run&&(Math.abs(p.x)>73||p.z>53||p.z< -93))return true;
  if(dist(p,s)<3.9+radius){
    // The normal avoidance ring may already contain a soldier when the
    // player drives up. Permit outward steps, never through the actual hull.
    if(!s.range.street||vehicle||dist(p,s)<=dist(o,s))return true;
    for(const d of [-1.72,0,1.72]){
      if(Math.hypot(p.x-s.x-d*Math.sin(s.yaw),p.z-s.z+d*Math.cos(s.yaw))<1.75+radius)return true;
    }
  }
  if(s.external&&dist(p,footPosition(s))<radius+.58)return true;
  if(s.range.street&&s.crewActors){
    for(const {s:m} of s.crewActors)
      if(m!==s&&m.external&&m.hp&&!m.climb&&dist(p,footPosition(m))<radius+.58)return true;
  }
  for(const b of s.range.objects){
    if(b===o||b===over||Math.abs(p.x-b.x)>=8||Math.abs(p.z-b.z)>=8)continue;
    if(touches(b,p,radius))return true;
    const landing=b.ai?.flight?.end||b.ai?.runUp?.end;
    if(landing&&dist(p,landing)<radius+.45)return true;
  }
  return false;
}

function move(s,o,dt,yaw,speed,vehicle){
  const a=o.ai;
  a.turn=Math.max(0,a.turn-dt);
  const target=a.turn>0?a.avoid:yaw;
  const next=o.yaw+clamp(wrap(target-o.yaw),dt*(vehicle?(a.profile?.turn??.46):3.4));
  const pace=Math.abs(wrap(next-target))>.68?0:speed;
  const rate=o.speed+clamp(pace-o.speed,dt*(vehicle?1.65:8));
  const d=rate*dt,atStep=l=>at(o,0,next,d+l);
  const blockedStep=vehicle&&s.range.run?hullBlocked(s,o,atStep(0),next,helpers):
    blocked(s,o,atStep(0),vehicle)||vehicle&&(blocked(s,o,atStep(1.44),true)||blocked(s,o,atStep(-1.44),true));
  if(blockedStep){
    if(!a.turn){
      a.turn=vehicle?3.3:1;
      a.avoid=o.yaw+(o.index%2?1.38:-1.38);
    }
    o.speed=0;
    // A stationary soldier may still turn even when backed into a corner.
    if(!vehicle)face(o,next);
    return;
  }
  face(o,next);o.speed=rate;
  o.x+=o.sn*d;o.z+=o.c*d;o.stride+=d;
  if(s.range.run)o.y=heightAt(o.x,o.z);
}

// In the streets the armour covers individual junctions, and each infantry
// team protects a local block rather than pursuing a tank through blind walls.
function streetContacts(s){
  const actors=s.crewActors||[{s}],foot=Array(actors.length);
  let hull;
  for(let i=0;i<actors.length;i++){
    const p=actors[i].s;
    if(!p.hp||p.climb)continue;
    if(p.external)foot[i]={player:p,pos:footTarget(p)};
    else if(!hull||p.seat===3)hull={player:p,pos:hullTarget(p)};
  }
  return {foot,hull};
}

// Fire down the defended street and its flanks. A team getting behind a
// parked vehicle can work on the switches or hit its engine from safety.
const sector=(o,bearing,d)=>d<(o.ai.profile?.reach??48)&&
  (Math.abs(wrap(bearing-o.yaw))<110*Math.PI/180||
   o.ai.expedition&&(d<12||Math.abs(wrap(bearing-o.yaw-o.turret))<.93));

// Acquisition checks are staggered. Every actual shot still tests both
// the gunner's sightline and the muzzle, including a friendly crossing it.
function acquire(o,contacts,t,r){
  const a=o.ai,armour=o.kind==='tank';
  const eye={x:o.x,y:o.y+(armour?2.08:1.15-.27*(o.duck||0)),z:o.z};
  const poll=t>=a.observe||a.observe===undefined;
  if(poll){
    a.observe=r.run?t+(a.engaged?.065:.085)+.008*(o.index%5):t+.12+.014*(o.index%5);
    const seen=q=>{
      if(!q)return false;
      const d=dist(o,q.pos);
      if(r.run&&d>FOG_SIGHT)return false;
      const bearing=heading(o,q.pos);
      const inView=armour?sector(o,bearing,d):
        d<infantryRole(r,o).reach&&(!r.run||d<14||Math.abs(wrap(bearing-o.yaw))<1.87);
      const hearing=r.run&&d<(armour?a.profile.reach:infantryRole(r,o).reach)&&listen(o,q,d,t);
      return (inView||hearing)&&visible(q.player,o,eye,q.pos);
    };
    const {hull,foot}=contacts,hullSeen=seen(hull);
    let focus=-1;
    // Split simultaneous infantry fire among visible dismounted operators.
    if(!armour||!hullSeen){
      for(let i=0;i<foot.length;i++){
        const slot=(o.index+i)%foot.length;
        if(seen(foot[slot])){focus=slot;break;}
      }
    }
    const seenHere=focus>=0||hullSeen;
    const buddy=armour&&!r.run?null:supportPost(r,o,t,seenHere?focus:null);
    a.support=buddy?.index;
    if(!seenHere){
      a.seen=false;a.lead=a.velocity=null;
      if(buddy)focus=buddy.ai.focus;
    }
    if(seenHere||buddy){
      if(!a.engaged||a.focus!==focus){
        // Do not carry a partial burst, velocity estimate or lock to a new target.
        a.seen=false;a.aim=a.burst=0;
        a.cover=a.dodge=a.shift=a.runUp=a.screen=a.search=null;
        a.lookAgain=0;
        const reaction=r.run?(armour?.61:.34):(armour?1.6:.64);
        // The first crew is already loaded. Never shorten a real reload,
        // an injury stagger, or the delay coming out of a ceasefire.
        const ready=reaction+(o.index%5)*(r.run?.047:.13);
        if(r.run&&!a.shots&&!a.recover&&!r.ceasefire&&!a.firstContact)a.delay=ready;
        else a.delay=Math.max(a.delay,ready);
        a.firstContact=true;
      }
      a.engaged=true;a.focus=focus;
      if(seenHere)observePost(o,focus<0?hull:foot[focus],t);
      else{
        a.memory={...buddy.ai.memory};
        a.until=Math.max(a.until||0,t+(r.run?5:3));
        if(r.run)a.alertUntil=t+5;
      }
    }else if(!armour&&!a.engaged&&hull&&dist(o,hull.pos)<10){
      // Sound gives only a rough location. No aiming until direct observation.
      a.engaged=true;a.focus=-1;a.until=t+2;
      a.memory={x:2*Math.round(hull.pos.x/2),z:2*Math.round(hull.pos.z/2),y:hull.pos.y};
    }
  }
  // Permit a deliberate return from a screened position using the last
  // observed point only. No tracking or firing at a hidden target.
  if(!a.engaged||a.until<=t&&!(a.screen&&t<a.screen.until))return null;
  const q=a.focus<0?contacts.hull:contacts.foot[a.focus];
  if(!q)return null;
  // Periodic searches find a new target. Losing visual contact must freeze
  // the existing track immediately, even between those acquisition checks.
  if(a.seen&&!poll&&!visible(q.player,o,eye,q.pos)){a.seen=false;a.lead=a.velocity=null;}
  return a.seen?q:{player:q.player,pos:a.memory};
}

function holdPost(o){
  const a=o.ai;
  if(a.engaged){
    a.engaged=false;a.aim=a.burst=a.turn=0;
    a.seen=false;a.cover=a.dodge=a.shift=a.runUp=a.memory=a.lead=a.velocity=a.screen=a.search=null;
  }
  o.speed=o.aim=o.glint=0;
}

const helpers={blocked,move,face,visible,heading,dist,traceRange,at};
// Losing sight breaks a sniper's lock and ends a machine gun burst.
function infantry(s,o,target,dt,sound){
  const a=o.ai,r=s.range,t=r.opposition.time;
  const sniper=o.role==='sniper',gunner=o.role==='gunner',posted=sniper||gunner;
  const {windup,reach:max}=infantryRole(r,o);
  const tactics=r.drill?null:coverMove(s,o,target,dt,helpers);
  if(r.run){
    const c=a.cover;
    const hiding=c&&c.phase!=='out'&&!c.route.length&&dist(o,c.hide)<1.22;
    const loading=a.runUp&&dist(o,a.runUp.start)<.7;
    const bend=hiding?1:(loading||a.flight) ? .44 : 0;
    o.duck+=clamp(bend-o.duck,dt*(bend?4:4.8));
  }
  const angle=heading(o,target),d=dist(o,target);
  const see=r.street?a.seen&&(!r.run||visible(s,o,{x:o.x,z:o.z,y:o.y+1.15-.27*o.duck},target)):
    d<max+8&&visible(s,o,{x:o.x,z:o.z,y:o.y+1.15-.34*(o.duck||0)},target);
  const aim=!(r.drill&&a.move)&&tactics?.canAim!==false&&!r.ceasefire&&see&&d<max&&a.delay<windup&&s.hp>0&&!s.climb;
  const wave=t*(posted?.35:.53)+o.index*2.6;
  const radius=sniper?1.25:gunner?2.1:5;
  const post={x:a.homeX+radius*Math.sin(wave),z:a.homeZ+radius*.8*Math.cos(wave)};
  const closing=!posted&&s.hp>0&&see&&d>(s.external?9:15);
  if(aim){
    a.turn=0;
    if(!a.aim&&(s.external||r.street&&gunner)){
      const label=sniper?'狙击瞄准':gunner?'机枪压制':'步兵瞄准';
      warn(s,o,label,windup,sniper?4:1);
    }
    a.aim+=dt;
  }else{
    if(a.burst)a.delay=r.street?2.7:5.5;
    a.aim=a.burst=0;
  }
  const speed=aim||d<5?0:closing?1.75:posted?.69:1.18;
  if(r.drill)strafe(o,dt,aim,angle,p=>blocked(s,o,p,false));
  else if(!tactics?.moved)move(s,o,dt,aim||closing?angle:heading(o,post),speed,false);
  o.aim=Math.max(0,Math.min(1,o.aim+dt*(aim?2.5:-4)));
  o.glint=sniper?Math.min(1,a.aim/windup):0;
  if(!aim||a.delay>0||o.aim<1||o.duck>.04||o.vault>.02||Math.abs(wrap(o.yaw-angle))>.18)return;
  if(sniper&&a.aim<windup)return;
  const p=at(o,o.y+1.08,o.yaw,sniper?1.51:gunner?1.31:1.13,-.23);
  if(!visible(s,o,p,target)||traceRange(r,{x:o.x,z:o.z,y:p.y},p,o)){
    // Seeing over a wall does not mean the barrel clears it. Break the
    // stuck aim and re-evaluate a better muzzle position rather than spam.
    if(r.street){a.aim=a.burst=0;a.delay=.7;a.rethink=0;}
    return;
  }
  if(sniper){
    fire(s,o,p,target,'sniper',.08+d*.002,sound);
    o.glint=0;a.delay=r.run?7.8:11.5;
  }else if(gunner){
    fire(s,o,p,target,'mg',.26+d*.009+a.burst*.24,sound);
    if(r.street){
      const salvo=4+(o.index%3);
      a.burst=(a.burst+1)%salvo;
      // Three short bursts per belt with a longer, readable reload window.
      if(a.burst)a.delay=.105+.007*(o.index%4);
      else{
        a.salvos=(a.salvos||0)+1;
        a.delay=a.salvos%3===0?(r.run?4.1:5.25):(r.run?1.49:1.76)+.23*(o.index%4);
      }
    }else{
      a.burst=(a.burst+1)%6;
      a.delay=a.burst?.134:6.5;
    }
  }else{
    fire(s,o,p,target,'rifle',s.external?.42+d*.012:1.3,sound);
    a.delay=r.run?2.16+.28*(o.index%3):(r.street?3.05:4.5)+o.index%3;
  }
}

function tracked(s,o,target,dt,sound){
  const a=o.ai,t=s.range.opposition.time;
  const intact=id=>o.modules[id].hp>0;
  const canDrive=intact('left')&&intact('right')&&intact('engine');
  const d=dist(o,target),bearing=heading(o,target);
  const desired=bearing+(d>30?0:1.19*Math.sin(t*.27+o.index));
  // Parked armour covers its assigned junction. Never rotate or drive the
  // chassis through a wall, across the convoy road or into another post.
  if(!canDrive||s.range.ceasefire&&a.profile){o.speed=0;a.screen=a.search=null;a.withdraw=false;}
  else if(a.profile){
    const profile=a.profile,side=o.index%2?1:-1;
    const mobility=Math.min(...['left','right','engine'].map(id=>o.modules[id].hp/o.modules[id].max));
    const fromPost=Math.hypot(o.x-a.homeX,o.z-a.homeZ);
    if(armourMove(s,o,target,dt,mobility,helpers)){
      a.aim=0;
    }else if(a.seen&&d>18&&fromPost<profile.patrol&&a.delay>.47&&!a.aim){
      move(s,o,dt,bearing+side*profile.flank,profile.pace*mobility,true);
    }else o.speed=0;
  }else if(s.range.street)o.speed=0;
  else if(!evade(s,o,target,dt,move,blocked)){
    if(o.index!==0||t>6.2){
      const mobility=Math.min(...['left','right','engine'].map(id=>o.modules[id].hp/o.modules[id].max));
      move(s,o,dt,desired,d<15||a.aim>.3?0:2.45*mobility,true);
    }else o.speed=0;
  }

  // The expedition turret follows the predicted intercept. The earlier
  // street scenario retains its limited lead on the main gun only.
  const sight={x:o.x,y:o.y+2.08,z:o.z};
  const estimate=a.lead&&{x:target.x+a.lead.x,z:target.z+a.lead.z,y:target.y};
  const aimPoint=a.profile?lockPoint(s,o,sight,target,48):
    estimate&&sector(o,heading(o,estimate),dist(o,estimate))&&visible(s,o,sight,estimate)?estimate:target;
  const angle=heading(o,aimPoint),inRange=s.range.street?sector(o,bearing,d):d<64;
  const live=(!s.range.street||a.seen)&&!s.range.ceasefire&&s.hp>0&&!s.climb&&inRange&&d>6&&
    (!a.profile||!a.screen&&visible(s,o,sight,target));
  const length=a.profile?dist(o,aimPoint):d;
  const pitch=Math.atan2(aimPoint.y-sight.y+4.9*(length/48)**2,length);
  if(intact('turret')){
    o.turret=wrap(o.turret+clamp(wrap(angle-o.yaw-o.turret),dt*(a.profile?.gun??.52)));
    o.elevation+=clamp(clamp(pitch,.25)-o.elevation,dt*(a.profile?.56:.34));
  }
  const tube=o.yaw+o.turret;
  const clear=live&&intact('barrel')&&(!a.profile||intact('turret'))&&Math.abs(wrap(tube-angle))<.035&&Math.abs(pitch-o.elevation)<.05&&
    (s.range.street||visible(s,o,sight,target));
  if(clear&&a.delay<=0){
    if(!a.aim)warn(s,o,'敌炮瞄准',a.profile?.84:1.7,3);
    a.aim+=dt;
    if(a.aim>=(a.profile?.78:1.6)){
      const p=at(o,sight.y+3.515*Math.sin(o.elevation),tube,1.25+3.515*Math.cos(o.elevation));
      if(!traceRange(s.range,sight,p,o)&&visible(s,o,p,aimPoint)&&(!a.profile||visible(s,o,p,target))){
        fire(s,o,p,a.profile?target:aimPoint,'shell',s.external?.87:1.35,sound);
        a.delay=a.profile?a.profile.reload+.23*(o.index%3):(s.range.street?7.2:8.9)+o.index%3;
        if(a.profile&&canDrive)a.withdraw=true;
      }
      a.aim=0;
    }
  }else a.aim=0;
  a.secondary-=dt;
  if(live&&(!s.range.street||t>=4)&&intact('mg')&&d<31&&Math.abs(wrap(o.yaw-bearing))<.28&&a.secondary<=0){
    const p=at(o,o.y+1.48,o.yaw,2.54,.63);
    if(visible(s,o,p,target)&&!traceRange(s.range,{...sight,y:p.y},p,o)){
      fire(s,o,p,target,'mg',s.external?.63:1.48,sound);
      a.secondary=s.range.street?(++a.burst%4?.13:4.6):(++a.burst%3?.15:6.6);
    }
  }
}

function sortie(s,o,target,dt,sound){
  const a=o.ai,t=s.range.opposition.time;
  if(a.airRun){
    if(s.range.ceasefire||s.range.goalReached||s.range.run.failed||!s.hp||s.climb)return;
    const d=flyPass(o,dt);
    if(d>=0||d< -58||!visible(s,o,o,target))return;
    if(!a.diving){warn(s,o,'战机俯冲',2.2,2);sound('flyby');a.diving=true;a.delay=.39;}
    if(d< -36||d> -14||a.delay>0||a.burst>=6||Math.abs(wrap(heading(o,target)-o.yaw))>.29)return;
    const p=at(o,o.y+1.45,o.yaw,1.8,a.burst%2?1.32:-1.32);
    if(visible(s,o,p,target)){
      fire(s,o,p,target,'mg',0,sound);a.delay=.116;a.burst++;
    }
    return;
  }
  const sn=Math.sin(a.phase),cs=Math.cos(a.phase);
  // Outside their own corridor planes continue a visible patrol instead
  // of tailing the player or firing from the other side of the map.
  const patrol=a.patrol&&Math.hypot(target.x-a.homeX,target.z-a.homeZ)>175;
  if(Math.abs(sn)>.5){
    const slew=dt*(a.patrol?13:7);
    a.anchorX+=clamp((patrol?a.homeX:target.x)-a.anchorX,slew);
    a.anchorZ+=clamp((patrol?a.homeZ:target.z)-a.anchorZ,slew);
    a.diving=false;a.burst=0;
  }
  fly(o,dt);
  if(s.range.ceasefire||!s.hp||s.climb||t<4||patrol||a.patrol&&!visible(s,o,o,target))return;
  if(sn*cs<0&&Math.abs(sn)<=.5){
    if(!a.diving){
      warn(s,o,'战机俯冲',2.2,2);
      a.diving=true;sound('flyby');
    }
    if(a.burst>=6||a.delay>0||Math.abs(sn)>.345||Math.abs(sn)<.135)return;
    if(Math.abs(wrap(heading(o,target)-o.yaw))>.29)return;
    const p=at(o,o.y+1.45,o.yaw,1.8,a.burst%2?1.32:-1.32);
    if(visible(s,o,p,target)){
      const drift=s.range.run?0:(a.burst-2.5)*1.33;
      fire(s,o,p,at(target,target.y,o.yaw,drift),'mg',1.85,sound);
      a.delay=.116;a.burst++;
    }
  }
}

const toArray=p=>[p.x,p.y,p.z];
function exposed(s,a,b){
  if(!s.external||s.climb||!s.hp)return Infinity;
  const p=footPosition(s),base=grade(s.range,p),eye=s.outdoor.y;
  const low=s.outdoor.airborne?Math.max(0,eye-1.59):.015;
  const lower=clipBox(toArray(a),toArray(b),[p.x-.31,p.x+.31,base+low,base+eye+.16,p.z-.31,p.z+.31]);
  if(!s.outdoor.lean)return lower;
  const d=eyeShift(s),q=footPosition(s,s.outdoor.x+d.x,s.outdoor.z+d.z);
  return Math.min(lower,clipBox(toArray(a),toArray(b),[q.x-.18,q.x+.18,base+eye-.33,base+eye+.16,q.z-.18,q.z+.18]));
}

// Unlabelled steel is mapped by the impact point, not the attacker's aim:
// a broadside catches a track, a rear hit the motor, a frontal hit the plate.
function steel(s,p){
  const x=p.x-s.x,z=p.z-s.z;
  const side=x*Math.cos(s.yaw)+z*Math.sin(s.yaw);
  const back=z*Math.cos(s.yaw)-x*Math.sin(s.yaw);
  if(Math.abs(side)>.96)return side<0?'left':'right';
  return back>1?'engine':'armor';
}

function projectiles(s,dt,{sound,hit,hurt}){
  const r=s.range;
  for(let i=r.incoming.length-1;i>=0;i--){
    const b=r.incoming[i],{p,v,type}=b;
    const q={x:p.x+v.x*dt,y:p.y+v.y*dt-4.9*dt*dt,z:p.z+v.z*dt};
    v.y-=9.8*dt;b.age=(b.age||0)+dt;
    const obstacle=traceRange(r,p,q,r.objects[b.source]);
    const cover=obstacle?.t??Infinity;
    const hull=traceVehicle(s,p,q);
    let crew=exposed(s,p,q),victim=hurt,recipient=s;
    for(const actor of s.crewActors||[]){
      const t=exposed(actor.s,p,q);
      if(t<crew){crew=t;victim=actor.health.hurt;recipient=actor.s;}
    }
    // Expedition terrain intersections are already part of traceRange.
    const ground=!r.run&&q.y<=0?p.y/(p.y-q.y):Infinity;
    const t=Math.min(ground,cover,hull?.t??Infinity,crew);
    if(t>1&&b.age<3){b.p=q;continue;}
    r.incoming.splice(i,1);
    if(t>1)continue;
    const pos={x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y),z:p.z+t*(q.z-p.z)};
    const shell=type==='shell',state=r.opposition;
    if(t===ground||t===cover){
      // Shared cover, cratering and fuel drum cascades. Don't give the
      // player a hit marker each time a stray round chips a nearby wall.
      const {feedback,timeout}=r;
      strike(r,t===cover?obstacle:null,pos,shell?'HE':'mg',sound);
      if(!shell&&obstacle?.object.kind!=='drum'){r.feedback=feedback;r.timeout=timeout;}
      continue;
    }
    if(t===hull?.t){
      const source=r.objects[b.source];
      const amount=source?.kind==='soldier'?0:
        type==='shell'&&source?.ai?.profile?source.ai.profile.damage:r.run&&type==='mg'?3.5:moduleDamage[type]??0;
      // Smaller crews must leave a station to make repairs. Keep all posts
      // firing, but give a lone driver a chance to get out of the crossfire.
      const count=s.crewActors?.length||1;
      const scale=r.street?(6+count)/10:1;
      if(amount&&hit(hull.id||steel(s,pos),amount*scale,true)){
        if(!r.hitFlash||shell)sound(shell?'hullStrike':'incoming',pos);
        for(const actor of s.crewActors||[{s}])if(!actor.s.external)receiveHit(actor.s,v,shell,true);
        r.hitFlash=1;
      }
    }else if(t===crew&&!state.grace){
      victim((r.run?expeditionDamage:crewDamage)[type]);
      receiveHit(recipient,v,shell);
      if(!s.crewActors)r.hitFlash=1;
      state.grace=1.07;
    }
    effect(r,pos,shell?'blast':'spark',shell?.72:.24);
  }
}

export function stepOpposition(s,dt,actions){
  const r=s.range;
  if(!r?.combat)return;
  const state=r.opposition;
  state.time+=dt;
  r.warningTime=Math.max(0,r.warningTime-dt);
  if(!r.warningTime)r.warning='';
  if(r.ceasefire){
    r.warning='';r.warningTime=0;r.incoming.length=0;
  }
  // Give a newly dismounted crew a moment to move clear of the hatch.
  // This does not restore health or prevent the hull from taking hits.
  const contacts=r.street?streetContacts(s):null;
  if(contacts)reactToHits(r,state.time,traceRange);
  const outside=contacts?contacts.foot.some(Boolean):s.external;
  if(!s.hp||s.climb||outside&&!state.foot)state.grace=4;
  else state.grace=Math.max(0,state.grace-dt);
  state.foot=outside;
  const target=s.external?footTarget(s):hullTarget(s);
  const active=contacts&&r.run?[contacts.hull,...contacts.foot].filter(Boolean):null;
  if(active)reinforce(s,dt,active);
  for(const o of r.objects){
    if(!o.ai||o.reserve&&!o.hp&&(!o.ai.wave||o.ai.sortieDone))continue;
    o.flash=Math.max(0,o.flash-dt);o.mgFlash=Math.max(0,o.mgFlash-dt);
    if(o.ai.flight){
      vaultStep(o,dt);
      if(o.hp)continue;
    }
    if(!o.hp){
      if(o.kind==='soldier'&&r.run&&!o.ai.flight){
        o.duck=o.vault=0;o.ai.runUp=null;
      }
      if(o.mobile&&(!o.reserve||o.ai.wave))o.ai.fallenAt??=state.time;
      o.glint=o.aim=0;
      if(o.kind==='plane')crash(o,dt,r,actions.sound);
      else if(r.drill&&o.kind==='soldier')respawn(o,dt,p=>blocked(s,o,p,false)||dist(p,target)<4);
      else o.speed=0;
      continue;
    }
    if(r.ceasefire){
      o.ai.delay=Math.max(1.3,o.ai.delay-dt);
      if(o.kind==='tank')o.ai.secondary=Math.max(1.5,o.ai.secondary);
    }else o.ai.delay-=dt;
    if(active&&o.kind==='plane'){
      const mark=active[0];
      if(mark)sortie(mark.player,o,mark.pos,dt,actions.sound);
      else fly(o,dt);
    }else if(contacts){
      if(o.duck&&!o.ai.engaged)o.duck=Math.max(0,o.duck-4*dt);
      if(active){
        // Avoid tracing or scanning for support among inactive posts.
        const radius=Math.min(FOG_SIGHT,o.ai.profile?.reach??infantryRole(r,o).reach)+17;
        if(!active.some(q=>(o.x-q.pos.x)**2+(o.z-q.pos.z)**2<radius*radius)){
          if(o.ai.engaged)holdPost(o);
          if(o.ai.march)advanceRelief(s,o,dt,helpers);
          continue;
        }
      }
      const contact=acquire(o,contacts,state.time,r);
      if(!contact){
        if(!o.ai.march||o.ai.engaged)holdPost(o);
        if(o.ai.march)advanceRelief(s,o,dt,helpers);
        continue;
      }
      // A second-hand report on the approach is not a reason to halt
      // outside the effective firing lane selected for the column.
      if(o.ai.march&&!o.ai.seen){advanceRelief(s,o,dt,helpers);continue;}
      if(o.ai.seen)o.ai.march=null;
      if(o.kind==='tank')tracked(contact.player,o,contact.pos,dt,actions.sound);
      else infantry(contact.player,o,contact.pos,dt,actions.sound);
    }else if(o.kind==='plane')sortie(s,o,target,dt,actions.sound);
    else if(o.kind==='tank')tracked(s,o,target,dt,actions.sound);
    else infantry(s,o,target,dt,actions.sound);
  }
  projectiles(s,dt,actions);
}
