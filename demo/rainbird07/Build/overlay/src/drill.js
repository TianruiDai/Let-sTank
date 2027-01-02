// The practice bay is an infantry-only range. Keep the same weapons,
// projectiles, cover, damage and hit protection as the battlefield.
import {drillLayout} from './drillLayout.js';
import {createKit} from './kit.js';
import {createHealth} from './health.js';
import {createKick} from './weapons.js';

export const drillLanes=[
  ['soldier',0,-10,0,'rifle'],
  ['soldier',-5.8,-22,0,'gunner'],
  ['soldier',5.6,-22,0,'rifle'],
  ['soldier',-3,-44,0,'sniper']
];
export const targets=[...drillLanes,...[-6,6].map(x=>['paper',x,-7,Math.atan2(-x,7)]),...drillLayout];
export function practiceState(){
  return {shots:0,hits:0,kills:0,marker:0,lethal:false,revive:0,lives:0,weapon:0};
}
export function resetShooter(s,slot=0){
  const r=s.range,d=r.drill;
  d.lives++;d.revive=d.marker=0;
  d.weapon=slot>=0&&slot<=5?slot:0;
  const kit=createKit();
  kit.slots=['pistol','smg','rifle','pistol2','r99','ak47'];kit.active=d.weapon;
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

export function scoreShot(r,object,wasAlive){
  const d=r.drill;
  d.shots++;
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

// Non-overlapping patrol strips leave room to accelerate and brake before
// reversing. The gunner and marksman plant their feet while firing.
export function strafe(o,dt,aim,turnTo,blocked,random=Math.random){
  const a=o.ai;
  const mid=a.homeZ===-22;
  const min=mid&&a.homeX>0?1:-10,max=mid&&a.homeX<0?-1:10;
  const slow=o.role==='sniper',lock=aim&&o.role!=='rifle';
  a.vx??=0;a.vz??=0;a.x??=o.x;a.z??=o.z;a.travel??=0;
  const dx=a.x-o.x,dz=a.z-o.z;
  if(!lock&&(!(a.travel>0)||Math.hypot(dx,dz)<.22)){
    let next=min+(max-min)*random();
    if(Math.abs(next-o.x)<2.6)next=o.x<(min+max)/2?max:min;
    a.x=next;a.z=a.homeZ+3.8*(random()-.5);
    a.travel=.85+random()*1.95;
    a.pace=(slow?1.45:2.2)+random()*(slow?1:2);
  }
  a.travel-=dt;
  const speed=lock?0:a.pace*(aim?.43:1);
  const rate=1-Math.exp(-dt*8);
  const dist=Math.hypot(a.x-o.x,a.z-o.z)||1;
  a.vx+=((lock?0:speed*(a.x-o.x)/dist)-a.vx)*rate;
  a.vz+=((lock?0:speed*(a.z-o.z)/dist)-a.vz)*rate;
  const point={x:o.x+a.vx*dt,z:o.z+a.vz*dt};
  if(blocked(point)){
    a.travel=a.vx=a.vz=0;
  }else{
    o.x=point.x;o.z=point.z;
  }
  o.speed=Math.hypot(a.vx,a.vz);o.stride+=o.speed*dt;
  const delta=turnTo-o.yaw;
  o.yaw+=Math.max(-5*dt,Math.min(5*dt,Math.atan2(Math.sin(delta),Math.cos(delta))));
  o.c=Math.cos(o.yaw);o.sn=Math.sin(o.yaw);
}
export function respawn(o,dt,blocked){
  const a=o.ai;
  a.recover=(a.recover??3.1)-dt;
  if(a.recover>0)return;
  const x=a.homeX||0,z=a.homeZ;
  const slots=[x,x>0?8:-8,x<0?-2:2];
  a.rotation=((a.rotation||0)+1)%slots.length;
  for(let i=0;i<slots.length;i++){
    const pos=slots[(a.rotation+i)%slots.length];
    if(blocked({x:pos,z}))continue;
    Object.assign(o,{hp:o.max,hit:0,fall:0,x:pos,z,speed:0,aim:0,glint:0,flash:0,part:''});
    Object.assign(a,{delay:4.5,aim:0,burst:0,travel:0,vx:0,vz:0,recover:null});
    return;
  }
  a.recover=.35;
}
