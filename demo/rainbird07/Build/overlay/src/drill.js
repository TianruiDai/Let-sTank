// The practice bay is an infantry-only range. Keep the same weapons,
// projectiles, cover, damage and hit protection as the battlefield.
import {drillLayout} from './drillLayout.js';
import {createKit,isGun,slotCount,stepSight} from './kit.js';
import {createHealth} from './health.js';
import {createKick} from './weapons.js';

export const drillLanes=[
  ['soldier',0,-10,0,'rifle'],
  ['soldier',-5.8,-22,0,'gunner'],
  ['soldier',5.6,-22,0,'rifle'],
  ['soldier',-3,-44,0,'sniper'],
  ['soldier',-7.7,-16,0,'rifle'],['soldier',6.6,-16,0,'rifle'],
  ['soldier',-5.2,-31,0,'rifle'],['soldier',7,-31,0,'gunner'],
  ['soldier',5.8,-44,0,'rifle'],['soldier',.8,-50,0,'rifle']
];
export const benchPose=Object.freeze({x:-2.53,z:-1.19,yaw:1.13});
export const starterKit=Object.freeze(['pulse','forge','halo','r99']);
export function nearBench(s){
  if(!s.range?.drill||!s.external||!s.hp||s.bandage||s.melee||s.climb||s.outdoor.airborne)return false;
  const c=Math.cos(s.yaw),d=Math.sin(s.yaw),{x,z}=s.outdoor;
  return Math.hypot(s.x+c*x-d*z-benchPose.x,s.z+d*x+c*z-benchPose.z)<=3.34;
}
export function equipDrill(sim,list,index){
  const {s,kit}=sim;
  if(!nearBench(s)||!Array.isArray(list)||list.length!==slotCount||
    !Number.isInteger(index)||index<0||index>=slotCount||
    new Set(list).size!==slotCount||!Array.from(list).every(isGun))return false;
  kit.cancel();s.automatic=false;s.inspection=null;
  const k=s.kit,d=s.range.drill;
  k.slots=list.slice();k.active=d.weapon=index;
  k.rounds.fill(0);k.marker=0;stepSight(k,0);
  d.loadout=k.slots.slice();
  return true;
}
export const targets=[...drillLanes,...[-6,6].map(x=>['paper',x,-7,Math.atan2(-x,7)]),...drillLayout,['bench',benchPose.x,benchPose.z,benchPose.yaw]];
export function practiceState(){
  return {shots:0,hits:0,kills:0,marker:0,lethal:false,revive:0,lives:0,weapon:0,loadout:starterKit.slice()};
}
export function restoreSights(kit,old){
  for(const key of ['rifleZoom','smgZoom','r99Dot','akZoom','pulseZoom','forgeDot','haloZoom'])kit[key]=!!old[key];
}
export function resetShooter(s,slot=0){
  const r=s.range,d=r.drill;
  d.lives++;d.revive=d.marker=0;
  d.weapon=Number.isInteger(slot)&&slot>=0&&slot<slotCount?slot:0;
  const kit=createKit();
  kit.slots=d.loadout.slice();kit.active=d.weapon;
  if(d.lives>1)restoreSights(kit,s.kit);
  stepSight(kit,0);
  // Park the unused vehicle outside the playable rectangle. Ground
  // coordinates are relative to it just like any normal dismount.
  Object.assign(s,{kit,kick:createKick(),...createHealth(),z:16,x:0,yaw:0,
    melee:null,external:true,downed:false,
    outdoor:{x:0,y:1.59,z:-16,yaw:0,pitch:-.04,stride:0,airborne:false}});
  r.opposition.grace=4;r.incoming.length=0;r.warning='';r.warningTime=0;
  r.hitFlash=r.timeout=0;
  s.field.effects.length=0;
}
export function stepShooter(s,dt){
  const d=s.range.drill;
  d.marker=Math.max(0,d.marker-dt);
  if(s.kit.active>=0)d.weapon=s.kit.active;
  if(!s.hp){
    d.revive=(d.revive||2.4)-dt;
    if(d.revive<=0)resetShooter(s,d.weapon);
  }
}

export function scoreShot(r,object,wasAlive,tally){
  const d=r.drill;
  d.shots++;
  if(tally){
    if(tally.hits){d.hits++;d.marker=.16;d.kills+=tally.kills;d.lethal=tally.kills>0;}
    return;
  }
  if(!wasAlive||!['paper','soldier'].includes(object.kind))return;
  d.hits++;d.marker=.16;
  d.lethal=!object.hp;
  if(d.lethal)d.kills++;
}
export function punchPaper(r,o,p){
  const x=o.c*(p.x-o.x)-o.sn*(p.z-o.z),y=p.y-1.46;
  if(o.marks.length>=32)o.marks.shift();
  o.marks.push({x,y});
  const ring=Math.max(0,10-Math.floor(Math.hypot(x,y)/.068));
  r.feedback=ring?'固定靶 · '+ring+' 环':'固定靶 · 环外';
  r.timeout=.68;
}

// Split paired lanes at the centre. The single runner on the 10 m and
// 50 m lines has the full width. Always spawn in the same assigned lane.
function lane(a){
  if(a.homeZ===-10||a.homeZ===-50)return [-10.1,10.1];
  return a.homeX<0?[-10.1,-.95]:[.95,10.1];
}
const clamp=t=>Math.max(0,Math.min(1,t));
const easing=t=>{const q=clamp(t);return q*q*(3-2*q);};
function envelope(t,d,rise,tail){return easing(t/rise)*easing((d-t)/tail);}
const moves=['jump','slide','duck','slide','jump','duck'];
export function strafe(o,dt,aim,turnTo,blocked,random=Math.random){
  const a=o.ai,[min,max]=lane(a),slow=o.role==='sniper';
  a.vx??=0;a.vz??=0;a.x??=o.x;a.z??=o.z;a.travel??=0;
  a.wait??=.5+((o.index*7)%11)*.24;a.sequence??=o.index%moves.length;
  const lock=aim&&o.role!=='rifle'&&!a.move;
  if(!a.move&&!lock&&(!(a.travel>0)||Math.hypot(a.x-o.x,a.z-o.z)<.24)){
    let next=min+(max-min)*random();
    if(Math.abs(next-o.x)<2.6)next=o.x<(min+max)/2?max:min;
    a.x=next;a.z=a.homeZ+3.5*(random()-.5);
    a.travel=.85+random()*1.95;a.pace=(slow?1.45:2.2)+random()*(slow?1:2);
  }
  a.travel-=dt;a.wait-=dt;
  if(!a.move&&a.wait<=0&&!aim){
    a.move=moves[a.sequence++%moves.length];a.elapsed=0;
    if(a.move==='slide'||a.move==='jump'){
      a.dir=Math.sign(a.vx)||Math.sign(a.x-o.x)||1;
      if(o.x+a.dir*3.7>max||o.x+a.dir*3.7<min)a.dir*=-1;
      a.x=a.dir>0?max:min;
    }
  }
  const t=a.elapsed=(a.elapsed||0)+dt;
  o.y=o.vault=o.duck=o.slide=0;
  const dist=Math.hypot(a.x-o.x,a.z-o.z)||1;
  let speed=lock?0:(a.pace||0)*(aim?.43:1),vx=speed*(a.x-o.x)/dist,vz=speed*(a.z-o.z)/dist;
  let duration=0;
  if(a.move==='jump'){
    // A brief compression before takeoff and a soft plant on landing.
    duration=1.02;
    const u=clamp((t-.13)/.72);
    o.y=.72*4*u*(1-u);o.vault=4*u*(1-u);
    o.duck=.34*envelope(t,.16,.09,.07)+.41*envelope(t-.8,.22,.08,.14);
    vx=3.45*a.dir;vz*=.46;
  }else if(a.move==='slide'){
    duration=.94;
    o.slide=envelope(t,duration,.16,.24);o.duck=o.slide;
    o.slideSide=a.dir;vx=a.dir*(6.05-4.9*clamp(t/duration));vz=0;
  }else if(a.move==='duck'){
    duration=1.3;o.duck=envelope(t,duration,.21,.25);
    vx*=1-.81*o.duck;vz*=1-.81*o.duck;
  }
  if(a.move&&t>=duration){a.move='';a.wait=1.35+random()*2.05;a.travel=0;}
  const rate=1-Math.exp(-dt*(o.slide?13:8));
  a.vx+=(vx-a.vx)*rate;a.vz+=(vz-a.vz)*rate;
  const point={x:Math.max(min,Math.min(max,o.x+a.vx*dt)),z:o.z+a.vz*dt};
  if(blocked(point)){
    a.travel=a.vx=a.vz=0;
  }else{
    o.x=point.x;o.z=point.z;
    if(o.x===min||o.x===max){a.vx=0;a.travel=0;}
  }
  o.speed=Math.hypot(a.vx,a.vz);o.stride+=o.speed*dt;
  const delta=turnTo-o.yaw;
  o.yaw+=Math.max(-5*dt,Math.min(5*dt,Math.atan2(Math.sin(delta),Math.cos(delta))));
  o.c=Math.cos(o.yaw);o.sn=Math.sin(o.yaw);
}
export function respawn(o,dt,blocked){
  const a=o.ai;
  o.y=Math.max(0,o.y-dt*3.5);o.vault=o.duck=o.slide=0;
  a.recover=(a.recover??3.1)-dt;
  if(a.recover>0)return;
  const [lo,hi]=lane(a),z=a.homeZ;
  const slots=[a.homeX,lo+.9,hi-.9];
  a.rotation=((a.rotation||0)+1)%slots.length;
  for(let i=0;i<slots.length;i++){
    const x=slots[(a.rotation+i)%slots.length];
    if(blocked({x,z}))continue;
    Object.assign(o,{hp:o.max,hit:0,fall:0,x,y:0,z,speed:0,aim:0,glint:0,flash:0,part:''});
    delete o.death;
    Object.assign(a,{delay:4.5,aim:0,burst:0,travel:0,vx:0,vz:0,recover:null,move:'',wait:1.2});
    return;
  }
  a.recover=.35;
}
