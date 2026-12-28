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
  pistol:[1.48,.31,23],smg:[.82,.25,18],rifle:[2.55,.43,15],
  mg:[.39,.17,20],AP:[1.84,.24,12.5],HE:[1.6,.21,12.5]
};
const spring=()=>({yaw:0,pitch:0,vy:0,vp:0,w:20,count:0});
export const createKick=()=>({hand:spring(),main:spring(),mg:spring(),heat:0});
const lane=type=>type==='mg'?'mg':type==='AP'||type==='HE'?'main':'hand';
export function kick(s,type){
  const slot=lane(type),k=s.kick[slot];
  const [up,side,freq]=tuning[type==='pistol2'?'pistol':type];
  const scale=slot==='main'?s.weapons.recoil:slot==='hand'?1-.36*s.kit.aim:1;
  k.w=freq;k.count++;
  // A critically damped impulse peaks after 1/w seconds.
  const rate=Math.E*freq*deg*scale;
  k.vp+=up*rate;
  k.vy+=side*rate*Math.sin(k.count*2.17);
  if(type==='mg')s.kick.heat=Math.min(1,s.kick.heat+.245);
}
export function settleKick(kick,dt){
  for(const k of [kick.hand,kick.main,kick.mg]){
    const f=Math.exp(-dt*k.w);
    const a=k.vp+k.w*k.pitch,b=k.vy+k.w*k.yaw;
    k.pitch=(k.pitch+dt*a)*f;k.vp=(k.vp-dt*k.w*a)*f;
    k.yaw=(k.yaw+dt*b)*f;k.vy=(k.vy-dt*k.w*b)*f;
    if(Math.abs(k.pitch)+Math.abs(k.yaw)+Math.abs(k.vp)+Math.abs(k.vy)<1e-6)
      k.pitch=k.yaw=k.vp=k.vy=0;
  }
  kick.heat=Math.max(0,kick.heat-dt*1.05);
}
export function shotDirection(s,kind){
  const main=kind==='main',k=s.kick[main?'main':'mg'];
  const yaw=s.yaw+(main?s.turret:s.bowYaw)+k.yaw;
  const pitch=(main?s.pitch:s.bowPitch)+k.pitch;
  if(main)return {yaw,pitch};
  // Reproducible low-discrepancy disk. Barrel climb moves the entire pattern;
  // sustained fire then broadens it. The renderer uses this very same ray.
  const cone=(.16+1.96*s.kick.heat)*deg;
  const r=cone*Math.sqrt(((k.count+1)*.754877666)%1),angle=k.count*2.39996323;
  return {yaw:yaw+r*Math.cos(angle)/Math.cos(pitch),pitch:pitch+r*Math.sin(angle)};
}
