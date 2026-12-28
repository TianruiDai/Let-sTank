// Gameplay values. Each column describes what a single direct contact does,
// independent of the cartridge's visual effects or a weapon's rate of fire.
const profile=(infantry,light,aircraft,cover,armor,other={})=>
  Object.freeze({infantry,light,aircraft,cover,armor,...other});
const sidearm=profile(52,14,3,0,0);
export const weapons=Object.freeze({
  knife:profile(115,30,0,0,0),
  pistol:sidearm,pistol2:sidearm,
  smg:profile(27,10,2,0,0),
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
  pistol:[2.55,.49,16],smg:[1.25,.35,12.8],rifle:[4.25,.62,13.5],
  mg:[.39,.17,20],AP:[4.75,1.34,5.25],HE:[4.10,1.13,5.25]
};
export const barrelStroke=.27;
const spring=()=>({yaw:0,pitch:0,vy:0,vp:0,w:20,count:0});
export const createKick=()=>({hand:spring(),main:spring(),mg:spring(),heat:0,burst:0});
const lane=type=>type==='mg'?'mg':type==='AP'||type==='HE'?'main':'hand';
export function kick(s,type){
  const slot=lane(type),k=s.kick[slot];
  const [up,side,freq]=tuning[type==='pistol2'?'pistol':type];
  // Long bursts push the shoulder back. Bracing and aiming reduce the
  // impulse. The first round still follows the current line of sight.
  const braced=s.outdoor?.y<1.12&&!s.outdoor.airborne;
  const scale=slot==='main'?s.weapons.recoil:slot==='hand'?
    (1-.36*s.kit.aim)*(braced?.82:1):1;
  const climb=type==='smg'?s.kick.burst:0;
  if(type==='smg')s.kick.burst=Math.min(1,climb+.21);
  k.w=freq;k.count++;
  // A critically damped impulse peaks after 1/w seconds.
  const rate=Math.E*freq*deg*scale;
  k.vp+=up*rate*(1+.85*climb);
  k.vy+=side*rate*(Math.sin(k.count*2.17)+climb*1.6*Math.sin(k.count*.67));
  if(type==='mg')s.kick.heat=Math.min(1,s.kick.heat+.245);
}
export function settleKick(kick,dt){
  for(const k of [kick.hand,kick.main,kick.mg]){
    const f=Math.exp(-dt*k.w);
    const a=k.vp+k.w*k.pitch,b=k.vy+k.w*k.yaw;
    k.pitch=(k.pitch+dt*a)*f;k.vp=(k.vp-dt*k.w*a)*f;
    k.yaw=(k.yaw+dt*b)*f;k.vy=(k.vy-dt*k.w*b)*f;
    // End the slow carriage return below a hundredth of a degree.
    if(Math.abs(k.pitch)+Math.abs(k.yaw)+Math.abs(k.vp)+Math.abs(k.vy)<(k===kick.main ? .00032 : 1e-6))
      k.pitch=k.yaw=k.vp=k.vy=0;
  }
  kick.burst=Math.max(0,kick.burst-dt*1.14);
  kick.heat=Math.max(0,kick.heat-dt*1.05);
}
// Unstabilised optics move with the hull. The shooter sees exactly the
// same motion as the shot, including in the magnified view.
export function gunAxis(s){
  const k=s.kick.main,motion=Math.min(1,Math.abs(s.speed||0)/10);
  const t=s.time||0;
  return {yaw:s.yaw+s.turret+k.yaw+motion*.007*Math.sin(5*t),
    pitch:s.pitch+k.pitch+motion*(.013*Math.sin(7*t)+.004*Math.sin(15*t))};
}
export function shotDirection(s,kind){
  if(kind==='main')return gunAxis(s);
  const k=s.kick.mg;
  const yaw=s.yaw+s.bowYaw+k.yaw,pitch=s.bowPitch+k.pitch;
  // Reproducible low-discrepancy disk. Barrel climb moves the entire pattern;
  // sustained fire then broadens it. The renderer uses this very same ray.
  const cone=(.16+1.96*s.kick.heat)*deg;
  const r=cone*Math.sqrt(((k.count+1)*.754877666)%1),angle=k.count*2.39996323;
  return {yaw:yaw+r*Math.cos(angle)/Math.cos(pitch),pitch:pitch+r*Math.sin(angle)};
}
