// Renderer only. The game and crew snapshots already describe contacts,
// shell positions and gun flashes. Never create a second simulation hit.
import * as T from 'three';
import {particles} from './frontEffects.js';
import {heightAt} from './escapeMap.js';
import {FOG_FAR} from './northWeather.js';

const heavy=e=>e.kind==='blast'||e.scale>1&&(e.kind==='spark'||e.kind==='dust');
const clamp=n=>Math.min(1,Math.max(0,n));

// Reuse the battlefield's solid debris batches. Fragments follow their
// velocity, then disappear on contact with the surveyed ground.
export function shellFragments(e,block,spark){
  if(!heavy(e))return false;
  const {x,y,z,age:t,scale}=e,steel=e.kind==='spark',blast=e.kind==='blast';
  if(t>.87)return true;
  const count=blast?23:steel?19:12;
  for(let i=0;i<count;i++){
    const a=i*2.4+x*.15+z*.3,hot=steel||blast&&i%3!==0;
    if(hot&&t>.26+.044*(i%4))continue;
    const speed=scale*(hot?10+2.6*(i%6):2.5+i%5),up=2.8+(i%7)*1.42;
    const u=hot?(1-Math.exp(-2.8*t))/2.8:t;
    const px=x+Math.sin(a)*speed*u,pz=z+Math.cos(a)*speed*u,py=y+t*(up-4.9*t);
    if(py<heightAt(px,pz))continue;
    if(hot){
      const w=(.026+.009*(i%4))*scale;
      spark(t<.12?0xffefbd:0xff8727,px,py,pz,w,w,speed*.037*Math.exp(-2.8*t),
        -Math.atan2(up-9.8*t,speed*Math.exp(-2.8*t)),a);
    }else{
      const w=(.038+.023*(i%5))*scale;
      block(i%2?0x675243:0x45423e,px,py,pz,w,w*.69,w*1.5,a+t*9,t*12+i);
    }
  }
  return true;
}

export function cannonEffects(root){
  const dust=particles(root,'cannon.dust',224,false),hot=particles(root,'cannon.glow',160,true);
  const light=new T.PointLight(0xff9136,0,8,2);
  root.add(light);
  const shots=Array.from({length:10},()=>({t:2}));
  let owner=null,tanks=[],next=0,eye;
  function clear(){
    owner=null;tanks=[];light.visible=false;light.intensity=0;
    for(const shot of shots)shot.t=2;
    for(const pool of [dust,hot]){pool.reset(0);pool.end();}
  }
  clear();
  function bind(range){
    if(owner===range)return;
    clear();owner=range;
    tanks=(range.objects||[]).filter(o=>o.kind==='tank').map(o=>({o,firing:false}));
  }
  function ignite(x,y,z,dx,dy,dz){
    const q=shots[next++%shots.length];
    q.x=x;q.y=y;q.z=z;q.dx=dx;q.dy=dy;q.dz=dz;q.t=0;
  }
  function fire(range,p,v){
    bind(range);ignite(p.x,p.y,p.z,v.x,v.y,v.z);
  }
  // One shadowless, short-range pulse illuminates nearby hulls and paving.
  // Keep it mounted for the whole run so firing never recompiles shaders.
  function pulse(x,y,z,k){
    if(k<=light.intensity)return;
    light.position.set(x,y,z);light.intensity=k;
  }
  function visibility(x,y,z){
    return clamp((FOG_FAR-3-Math.hypot(x-eye.x,y-(eye.y??y),z-eye.z))/46);
  }
  function glow(x,y,z,w,h,tint,a,angle=0){
    hot.put(x,y,z,w,h,tint,a,angle,-1);
  }
  function muzzle(q,dt){
    const {x,y,z,dx,dy,dz}=q;
    // Keep one bright exposure even if input arrived late in the frame.
    const t=q.t+=q.t===0?Math.min(.009,dt):dt;
    const alpha=visibility(x,y,z);
    if(!alpha||t>1.08)return;
    const power=alpha*clamp(1-t/.145)**2;
    if(power>0){
      pulse(x,y,z,128*power);
      glow(x,y,z,4.7,3.7,0xff751a,.93*power);
      glow(x,y,z,1.74,1.38,0xfff6db,1.5*power);
      // Directed jets expand ahead of the bore, then vent sideways.
      for(let i=0;i<5;i++){
        const d=.18+i*.4+5*t,w=1.23-i*.145;
        hot.put(x+dx*d,y+dy*d,z+dz*d,w,w*.91,i<2?0xffe4a1:0xff942e,
          power*(.85-i*.1),i*2.4,i*.17);
      }
    }
    for(const sign of [-1,1]){
      const side=sign*(.36+5.3*t);
      if(power>0)glow(x+dz*side,y,z-dx*side,2.6,.91,0xffad49,power,.16*sign);
      for(let i=0;i<4;i++){
        const d=.4*i+2.8*t,l=side*(.63+i*.11),w=.64+.14*i+2.7*t;
        dust.put(x+dx*d+dz*l,y+dy*d+t*(.46+i*.34),z+dz*d-dx*l,
          w,w*.87,i%2?0xa69e92:0x766e65,.49*alpha*clamp(1-t/.88),sign*(t+i),i*.37);
        const a=sign*(.47+.39*i),r=.2+4.9*(1-Math.exp(-4.3*t));
        const px=x+r*(dx*Math.cos(a)+dz*Math.sin(a)),pz=z+r*(dz*Math.cos(a)-dx*Math.sin(a));
        dust.put(px,heightAt(px,pz)+.09+t*.34,pz,w*1.44,w*.54,0x93816b,
          .68*alpha*clamp(1-t/1.08),.13*Math.sin(a),i*.29);
      }
    }
  }
  function impact(e){
    const {x,y,z,age:t,scale:k}=e,alpha=visibility(x,y,z);
    if(!alpha||t>1.55)return;
    const blast=e.kind==='blast',steel=e.kind==='spark',floor=heightAt(x,z);
    if(blast||steel){
      const power=alpha*clamp(1-t/(blast?.35:.16))**2;
      const size=k*(blast?1:.52);
      if(power>0){
        pulse(x,y+.58,z,226*power*size);
        glow(x,y+.23,z,10*size,8*size,0xff7020,power);
        glow(x,y+.27,z,3.6*size,3.1*size,0xffefbc,1.74*power);
        for(let i=0;i<(blast?8:4);i++){
          const a=i*2.4+z,d=size*(.15+6*t),w=size*(1.34+3.6*t);
          hot.put(x+Math.sin(a)*d,y+.34+t*(2+i%4),z+Math.cos(a)*d,
            w,w*(1+i%3*.47),0xffac54,power*1.28,a,i*.29);
        }
      }
    }
    if(y-floor<1.55&&t<.85){
      // A broken, ground-hugging pressure front, never an upright ring.
      const radius=k*(.12+5.36*(1-Math.exp(-5.7*t)));
      for(let i=0;i<15;i++){
        const a=i*2.4+x,d=radius*(.86+.051*(i%5)),w=k*(.56+3.34*t);
        const px=x+Math.sin(a)*d,pz=z+Math.cos(a)*d;
        dust.put(px,heightAt(px,pz)+.12+.42*t,pz,w*1.7,w*.49,0x9a8771,
          .76*alpha*(1-t/.85),.19*Math.sin(a),i*.35);
      }
    }
    for(let i=0;i<(blast?11:5);i++){
      const a=i*2.4+z,d=k*(.13+Math.sqrt(t)*(.68+.41*(i%4)));
      const w=k*(.72+t*2.13)*(blast?1:.78);
      dust.put(x+Math.sin(a)*d+t*.81,y+.24+t*(.77+.77*(i%5)),z+Math.cos(a)*d,
        w,w*1.27,blast?i%3?0x413c38:0x71675b:0x978470,
        alpha*.84*(1-t/1.55),a+.46*t,i*.22);
    }
  }
  function update(s,dt,camera){
    const r=s.range;
    if(!r?.run){if(owner)clear();return;}
    bind(r);eye=camera?.position??s;
    light.visible=true;light.intensity=0;
    dust.reset(s.time);hot.reset(s.time);
    for(const tank of tanks){
      // A slow guest can miss the short barrel animation between snapshots.
      // The first travelling round still contains its source and flight time.
      const o=tank.o;
      const shell=r.incoming?.find(b=>b.type==='shell'&&b.source===o.index&&b.age<.31);
      const active=o.hp>0&&(o.flash>0||!!shell);
      if(active&&!tank.firing){
        // Rewind the ballistic segment to the actual firing position, even
        // if the vehicle has already begun to withdraw behind cover.
        if(shell){
          const {p,v,age:t}=shell,vy=v.y+9.8*t,speed=Math.hypot(v.x,vy,v.z)||1;
          ignite(p.x-v.x*t,p.y-v.y*t-4.9*t*t,p.z-v.z*t,v.x/speed,vy/speed,v.z/speed);
        }else{
          // A near impact can remove the round before this frame.
          const a=o.yaw+o.turret,h=Math.cos(o.elevation),d=1.25+3.515*h;
          const x=Math.sin(a),z=Math.cos(a),y=Math.sin(o.elevation);
          ignite(o.x+x*d,o.y+2.08+3.515*y,o.z+z*d,x*h,y,z*h);
        }
      }
      tank.firing=active;
    }
    for(const q of shots)if(q.t<1.08)muzzle(q,dt);
    for(const e of r.events||[])if(heavy(e))impact(e);
    for(const b of r.incoming||[])if(b.type==='shell')tip(b.p);
    for(const b of r.bullets||[])if(b.type==='HE'||b.type==='AP')tip(b.p);
    dust.end();hot.end();
  }
  function tip({x,y,z}){
    glow(x,y,z,1.17,1.17,0xff9d3a,visibility(x,y,z));
  }
  return {fire,update,clear};
}
