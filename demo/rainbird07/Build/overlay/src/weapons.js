// Gameplay values. Each column describes what a single direct contact does,
// independent of the cartridge's visual effects or a weapon's rate of fire.
const profile=(infantry,light,aircraft,cover,armor,other={})=>
  Object.freeze({infantry,light,aircraft,cover,armor,...other});
const sidearm=profile(52,14,3,0,0);
export const weapons=Object.freeze({
  knife:profile(115,30,0,0,0),
  pistol:sidearm,pistol2:profile(105,26,7,0,0),
  smg:profile(27,10,2,0,0),
  r99:profile(23,9,3,0,0),
  ak47:profile(42,17,9,0,0),
  pulse:profile(35,11,4,0,0),
  forge:profile(17,4,2,0,0),
  halo:profile(70,22,12,0,0),
  rifle:profile(120,34,16,0,0),
  mg:profile(16,9,8,3,0,{speed:104}),
  AP:profile(130,90,110,85,110,{speed:145}),
  HE:profile(150,150,115,150,40,{speed:120,blast:202,radius:6.8})
});
export function directDamage(type,target){
  const spec=weapons[type];
  if(!spec)return 0;
  if(target==='soldier')return spec.infantry;
  if(target==='tank')return spec.armor;
  if(target==='plane')return spec.aircraft;
  if(type==='knife'&&target!=='crate')return 0;
  return ['house','wall','tower','sandbags'].includes(target)?spec.cover:spec.light;
}

// Angular kick and mechanical slide are independent. The camera spring and
// next shot share the same offset. A shot never deflects its own projectile.
const deg=Math.PI/180;
const tuning={
  // pitch impulse (peak degrees), lateral kick, spring frequency
  pistol:[2.06,.32,25],pistol2:[7.8,.97,15.2],smg:[.86,.19,21],rifle:[4.35,.55,17],
  r99:[.58,.108,26.5],ak47:[1.56,.272,20.4],
  pulse:[.79,.12,27],forge:[4.28,.4,14.2],halo:[2.31,.24,20.1],
  mg:[.34,.095,32],AP:[4.75,1.34,5.25],HE:[4.10,1.13,5.25]
};
// Two handed automatic arms. The R-99 snaps back quickly and groups its
// first rounds; the AK-47 asks for shorter bursts through a heavier climb.
const auto={
  smg:{climb:.85,step:.21,steady:.22},
  r99:{climb:.81,step:.226,steady:.31,decay:1.74},
  ak47:{climb:1.08,step:.222,steady:.44,decay:1.52}
};
export const barrelStroke=.27;
const spring=()=>({yaw:0,pitch:0,vy:0,vp:0,w:20,count:0});
export const createKick=()=>({hand:spring(),main:spring(),mg:spring(),heat:0,burst:0});
const lane=type=>type==='mg'?'mg':type==='AP'||type==='HE'?'main':'hand';
export function kick(s,type){
  const slot=lane(type),k=s.kick[slot];
  const [up,side,freq]=tuning[type];
  // Long bursts push the shoulder back. Bracing and aiming reduce the
  // impulse. The first round still follows the current line of sight.
  const braced=s.outdoor?.y<1.12&&!s.outdoor.airborne;
  const run=s.outdoor?.airborne?.43:Math.min(1,(s.outdoor?.moveSpeed||0)/4.75)*.24;
  const scale=slot==='main'?s.weapons.recoil:slot==='hand'?
    (1-.36*s.kit.aim)*(braced?.82:1)*(1+run):1;
  // The shoulder takes the first few impulses. Build climb continuously
  // from the decaying burst meter so that a tap never inherits a queued shot.
  let climb=0;
  const grip=auto[type];
  if(grip){
    // Changing stocks clears sustained-fire pressure, never the live camera spring.
    if(s.kick.stock&&s.kick.stock!==type)s.kick.burst=0;
    s.kick.stock=type;
    const progress=Math.max(0,Math.min(1,(s.kick.burst-.19)/.67));
    climb=progress*progress*(3-2*progress);
    s.kick.burst=Math.min(1,s.kick.burst+grip.step);
  }
  k.w=freq;k.count++;
  if(slot==='main')k.elapsed=0;
  // A critically damped impulse peaks after 1/w seconds.
  const zoom=slot==='hand'?(s.kit.opticBlend||0)*s.kit.aim:0;
  const steady=type==='rifle'?1-.48*zoom:
    type==='smg'?1-.22*zoom:
    type==='pulse'?1-.27*s.kit.aim-.13*zoom:
    type==='halo'?1-.51*s.kit.aim-.12*zoom:
    type==='forge'?1-.23*s.kit.aim:
    // The higher prism magnifies angular recoil. Ease out some of the
    // shoulder impulse without detaching the reticle from the shot ray.
    type==='ak47'?1-grip.steady*s.kit.aim-.105*zoom:
    grip?1-grip.steady*(s.kit.aim||0):1;
  const rate=Math.E*freq*deg*scale*steady;
  const climbGain=grip?grip.climb:.85;
  k.vp+=up*rate*(1+climbGain*climb)*(slot==='mg'?1+.62*s.kick.heat:1);
  k.vy+=side*rate*(Math.sin(k.count*2.17)+climb*1.6*Math.sin(k.count*.67));
  if(type==='mg')s.kick.heat=Math.min(1,s.kick.heat+.235);
}
export function settleHand(kick,dt){
  damp(kick.hand,dt);
  kick.burst=Math.max(0,kick.burst-dt*(auto[kick.stock]?.decay??1.14));
}
function damp(k,dt,threshold=1e-6){
    const f=Math.exp(-dt*k.w);
    const a=k.vp+k.w*k.pitch,b=k.vy+k.w*k.yaw;
    k.pitch=(k.pitch+dt*a)*f;k.vp=(k.vp-dt*k.w*a)*f;
    k.yaw=(k.yaw+dt*b)*f;k.vy=(k.vy-dt*k.w*b)*f;
    // End the slow carriage return below a hundredth of a degree.
    if(Math.abs(k.pitch)+Math.abs(k.yaw)+Math.abs(k.vp)+Math.abs(k.vy)<threshold)
      k.pitch=k.yaw=k.vp=k.vy=0;
}
function shockTime(t,w){
  return t+1.55*t*Math.max(0,1-t*w)**2+2.85*Math.max(0,t-.6);
}
// Shared by the mesh, hit volume and loader. Hold for a beat on the
// rear stop, then run forward and decelerate before the breech locks.
export function returnStroke(t){
  const u=Math.min(1,Math.max(0,(t-.045)/.335));
  return 1-u*u*(3-2*u);
}
export function settleKick(kick,dt){
  settleHand(kick,dt);
  const k=kick.main;
  if(k.elapsed!==undefined){
    // A steep initial impulse, then a hydraulic stop after the recoil
    // stroke. Integrate the response clock, including across a substep.
    const t=k.elapsed;
    k.elapsed=Math.min(t+dt,2);
    damp(k,shockTime(k.elapsed,k.w)-shockTime(t,k.w),.00032);
  }else damp(k,dt,.00032);
  damp(kick.mg,dt);
  kick.heat=Math.max(0,kick.heat-dt*1.05);
}
// The sight and the actual hitscan ray share footfall sway, including ADS.
export function handAxis(s){
  const p=s.outdoor,k=s.kick?.hand||{pitch:0,yaw:0};
  const speed=Math.min(1,(p?.moveSpeed||0)/4.75);
  if(!speed)return k;
  const gain=speed*(.002+.0016*speed)*(1-(s.kit?.aim||0))**2;
  const phase=p.stride||0;
  return {yaw:k.yaw+gain*.62*Math.sin(phase),pitch:k.pitch+gain*Math.sin(2*phase)};
}
// Unstabilised optics move with the hull. The shooter sees exactly the
// same motion as the shot, including in the magnified view.
export function gunAxis(s){
  const k=s.kick.main,motion=Math.min(1,Math.abs(s.speed||0)/10);
  const t=s.time||0;
  return {yaw:s.yaw+s.turret+k.yaw+motion*.003*Math.sin(5*t),
    pitch:s.pitch+k.pitch+motion*(.0055*Math.sin(7*t)+.0018*Math.sin(15*t))};
}
export const mgSpread=heat=>(.13+1.73*heat*heat)*deg;
export function shotDirection(s,kind){
  if(kind==='main')return gunAxis(s);
  const k=s.kick.mg;
  const yaw=s.yaw+s.bowYaw+k.yaw,pitch=s.bowPitch+k.pitch;
  // Reproducible low-discrepancy disk. Barrel climb moves the entire pattern;
  // sustained fire then broadens it. The renderer uses this very same ray.
  const cone=mgSpread(s.kick.heat);
  const r=cone*Math.sqrt(((k.count+1)*.754877666)%1),angle=k.count*2.39996323;
  return {yaw:yaw+r*Math.cos(angle)/Math.cos(pitch),pitch:pitch+r*Math.sin(angle)};
}
