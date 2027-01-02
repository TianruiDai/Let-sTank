import {lastBarrage,battlePan} from './battleClock.js';

// Source positions and the host clock drive the echoes. Rain and distant
// reports have separate gains so a host truce can leave the weather audible.
export function frontSound(ctx,noise,destination){
  const shellBus=ctx.createGain(),rainBus=ctx.createGain();
  for(const g of [shellBus,rainBus]){g.gain.value=0;g.connect(destination);}
  const weather=ctx.createBufferSource(),rainFilter=ctx.createBiquadFilter();
  weather.buffer=noise;weather.loop=true;
  rainFilter.type='bandpass';rainFilter.Q.value=.52;
  weather.connect(rainFilter);rainFilter.connect(rainBus);weather.start();
  let lastId=-1,clock=-1;
  const whizzes=new Map();
  function strike(t,pan){
    const ear=ctx.createStereoPanner();ear.pan.value=pan;ear.connect(shellBus);
    return function(freq,end,cut,h,volume,delay=0){
      const at=t+delay,src=freq?ctx.createOscillator():ctx.createBufferSource();
      if(freq){
        src.frequency.setValueAtTime(freq,at);
        src.frequency.exponentialRampToValueAtTime(end,at+h);
      }else src.buffer=noise;
      const f=ctx.createBiquadFilter(),g=ctx.createGain();
      f.frequency.value=cut;src.connect(f);f.connect(g);g.connect(ear);
      g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(volume,at+.008);
      g.gain.exponentialRampToValueAtTime(.0001,at+h);
      src.start(at);src.stop(at+h+.012);
    };
  }
  return function update(s,paused){
    const r=s.range,t=ctx.currentTime,active=!!r?.street&&!s.atTitle&&!paused;
    const live=active&&s.combatLive&&!r.ceasefire&&s.hp>0;
    rainBus.gain.setTargetAtTime(active?(s.external?.066:.029):0,t,.095);
    rainFilter.frequency.setTargetAtTime(s.external?3870:1090,t,.089);
    shellBus.gain.setTargetAtTime(live?(s.external?1:.68):0,t,.033);
    if(!active){if(!r?.street){lastId=clock=-1;whizzes.clear();}return;}
    const seconds=r.opposition?.time??0;
    if(seconds<clock){lastId=-1;whizzes.clear();}
    clock=seconds;
    if(!live)return;
    const yaw=s.yaw+(s.external?s.outdoor.yaw:s.seat===3?s.turret:s.seat===2?s.bowYaw:0);
    const x=s.x+(s.external?s.outdoor.x*Math.cos(s.yaw)-s.outdoor.z*Math.sin(s.yaw):0);
    const z=s.z+(s.external?s.outdoor.z*Math.cos(s.yaw)+s.outdoor.x*Math.sin(s.yaw):0);
    const event=lastBarrage(r);
    if(event&&event.id!==lastId){
      const dx=event.x-x,dz=event.z-z,dist=Math.hypot(dx,dz);
      const delay=dist/343-event.age;
      if(delay<=0){
        lastId=event.id;
        if(delay>-.44){
          const pan=battlePan(yaw,dx,dz),blast=strike(t,pan),tail=strike(t,-pan*.36);
          const k=1/(1+dist*.009);
          blast(88,27,182,.86,.36*k);blast(0,0,812,.45,.44*k);
          tail(0,0,295,1.96,.63*k,.084);tail(61,25,212,1.18,.137*k,.148);
          if(event.id%3!==1)for(let i=0;i<4+event.id%3;i++){
            tail(0,0,1240,.139,.166*k,.15+i*.102);
            tail(149,70,458,.142,.045*k,.15+i*.102);
          }
        }
      }
    }
    // One near-miss sound per gunner per half second. The simulation and
    // network payload remain unchanged even on interpolated guest frames.
    for(const {p,v,type,source} of r.incoming){
      const dx=p.x-x,dz=p.z-z;
      if(type==='shell'||dx*dx+dz*dz>9||dx*v.x+dz*v.z>0||seconds<(whizzes.get(source)??0))continue;
      whizzes.set(source,seconds+.5);
      const crack=strike(t,battlePan(yaw,dx,dz));
      crack(0,0,5220,.09,.129);crack(1430,452,2430,.113,.044);
      break;
    }
  };
}
