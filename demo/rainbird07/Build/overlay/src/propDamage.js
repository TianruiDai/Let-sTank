import {heightAt} from './escapeMap.js';
// Small props separate into reusable material-specific parts. Keep the flight
// analytic so a late joiner and a low-FPS client see the same resting debris.
import {settleTime} from './aftermath.js';
const cache=new WeakMap(),pi=Math.PI,g=9.81;
const clamp=x=>Math.min(1,Math.max(0,x));
const wood=[0x69573e,0x525144,0x574335,0x494939,0x615d49,0x454338];
const stone=[0x4b4845,0x693e32,0x52433b,0x604940,0x817563];
const steel=[0x3f403b,0x242827,0x504a42,0x302d2b];
const canvas=[0x716754,0x5f5d4b,0x796f57,0x555345];

function split(o){
  const pieces=[],hit=o.death;
  let key=((hit.seed+.1)*0x7fffffff)>>>0;
  const random=()=>((key=Math.imul(key,1664525)+1013904223>>>0)/4294967296);
  const pick=p=>p[Math.floor(random()*p.length)];
  const duration=settleTime(o.kind);
  // Points and their original orientations are authored in prop space.
  function add(shape,color,x,y,z,w,h,d,pitch=0,yaw=0,roll=0,mass=1,delay=0){
    const X=x*o.c+z*o.sn,Z=z*o.c-x*o.sn;
    const a=random()*2*pi,power=(.24+.76*hit.force)/mass;
    const vx=(Math.cos(a)*1.12+X*.34+hit.dx*(.65+random()*1.5))*power;
    const vz=(Math.sin(a)*1.12+Z*.34+hit.dz*(.65+random()*1.5))*power;
    const vy=(.6+1.87*random())*power,soft=shape===1;
    // Bare paving sits 5–7 mm below zero. Let every fragment come to
    // rest on its support face instead of a random cushion of air.
    const rest=h/2-.003-.002*random();
    const launch=delay+random()*.065;
    const speed=Math.sqrt(vy*vy+2*g*Math.max(0,y-rest)),first=(vy+speed)/g;
    const bounce=speed*(soft ? .095 : .17+random()*.09);
    const second=2*bounce/g,end=first+second+.23;
    // Fit the longest arc (e.g. upper tower courses) inside the network clock.
    const rate=Math.max(1,end/(duration*.97-launch));
    const twist=(random()-.5)*Math.min(5,power*6);
    const targetPitch=(random()-.5)*(soft ? .18 : .11),targetRoll=(random()-.5)*.13;
    pieces.push({shape,color,x:o.x+X,z:o.z+Z,y,w,h,d,pitch,yaw:o.yaw+yaw,roll,
      vx,vy,vz,rate,launch,first,bounce,second,end,rest,twist,targetPitch,targetRoll});
  }
  if(o.kind==='crate'){
    for(const side of [-1,1])for(let i=0;i<4;i++){
      const b=.155+i*.293;
      if(i%2===0){
        const cut=(random()-.5)*.58;
        for(const dir of [-1,1])add(0,pick(wood),(cut+dir*.585)/2,b,.557*side,
          .585-dir*cut,.075,.284,pi/2,0,0,.82);
      }else add(0,pick(wood),0,b,.557*side,1.17,.075,.284,pi/2,0,0,1);
      add(0,pick(wood),.55*side,b,0,1.03,.076,.284,pi/2,pi/2,0,1.17);
    }
    for(let i=0;i<4;i++)add(0,pick(wood),0,1.14,i*.286-.429,1.18,.086,.28,0,0,0,1.08);
    for(const side of [-1,1])add(0,0x393933,side*.39,.61,.597,.06,.047,1.16,pi/2,0,0,.9);
  }else if(o.kind==='sandbags'){
    for(let j=0;j<4;j++)for(let i=0;i<4;i++){
      const x=-1.18+i*.784+(j%2 ? .06 : -.06);
      add(1,pick(canvas),x,.135+j*.24,random()*.09-.04,.78,.232,.62,
        0,(random()-.5)*.2,0,2.36-j*.28,.065*j);
    }
  }else if(o.kind==='drum'){
    for(const y of [.04,1.07])add(2,pick(steel),0,y,0,.72,.051,.72,0,0,0,1.03);
    for(let i=0;i<8;i++){
      const a=i*pi/4;
      add(0,i%3?pick(steel):0x693b2e,Math.sin(a)*.328,.56,Math.cos(a)*.328,
        .295,.045,1.04,pi/2,a,0,.91);
    }
  }else if(o.kind==='truck'){
    for(const sign of [-1,1]){
      add(0,0x272725,sign*.69,.68,0,.18,.21,4.86,0,0,0,4);
      for(const p of [-1.7,1.66])add(2,0x1c1d1b,sign*.96,.47,p,.83,.32,.83,0,0,pi/2,1.76);
      for(let k=0;k<4;k++)add(0,pick(steel),sign*1.1,1.54,k*1.13-1.67,1.12,.137,1.26,pi/2,pi/2,0,1.2);
    }
    for(let i=0;i<8;i++)add(0,pick(steel),0,1.04,i*.63-2.24,2.11,.16,.56,0,0,0,2.14);
  }else if(o.kind==='tower'){
    for(let j=0;j<8;j++)for(let i=0;i<6;i++){
      const a=pi/3*(i+.5*(j%2));
      add(0,pick(stone),Math.sin(a)*.9,.47+j*.88,Math.cos(a)*.9,.87,.32+random()*.25,.65,
        0,a,0,1.32,j*.038+random()*.13);
    }
  }
  cache.set(hit,pieces);
  return pieces;
}

// One ballistic flight, an inelastic bounce, then a short friction slide.
// Snapshot transforms after settling so intact or static pieces cost no trig.
export function drawWreck(o,block,bag,disc){
  if(!o.death||o.hp||o.kind==='soldier')return false;
  const pieces=cache.get(o.death)||split(o),time=o.fall*settleTime(o.kind);
  for(const p of pieces){
    const emit=p.shape===1?bag:p.shape===2?disc:block;
    const t=Math.min(p.end,Math.max(0,time-p.launch)*p.rate);
    if(t===p.end&&p.final){emit(...p.final);continue;}
    const b=t-p.first,r=clamp(b/(p.end-p.first));
    const travel=Math.min(t,p.first)+(p.end-p.first)*.48*r*(1-.5*r);
    const x=p.x+p.vx*travel,z=p.z+p.vz*travel;
    const arc=b<0?p.y+p.vy*t-.5*g*t*t:b<p.second?p.rest+p.bounce*b-.5*g*b*b:p.rest;
    const u=clamp(t/p.first),turn=u*(2-u);
    const pitch=p.pitch*(1-turn)+p.targetPitch*turn+Math.sin(pi*u)*p.twist*.45;
    const roll=p.roll*(1-turn)+p.targetRoll*turn-Math.sin(pi*u)*p.twist*.25;
    // The YXZ support radius differs between a board, a soft bag with
    // .22-radius corners and a drum lid. Avoid balancing on an invisible
    // box corner after the bounce.
    const cy=Math.cos(pitch),a=Math.abs(cy*Math.sin(roll))*p.w;
    const bY=Math.abs(cy*Math.cos(roll))*p.h,c=Math.abs(Math.sin(pitch))*p.d;
    const floor=p.shape===2?.5*(bY+Math.hypot(a,c)):
      p.shape===1?.28*(a+bY+c)+.22*Math.hypot(a,bY,c):.5*(a+bY+c);
    const y=Math.max(floor-.005,arc)+(o.terrain?heightAt(x,z):0),yaw=p.yaw+p.twist*travel;
    if(t===p.end)p.final=[p.color,x,y,z,p.w,p.h,p.d,pitch,yaw,roll];
    emit(p.color,x,y,z,p.w,p.h,p.d,pitch,yaw,roll);
  }
  return pieces.length>0;
}
