// Distant concussions share the battle clock. They cannot damage a player
// or masquerade as a shot on the vehicle's actual damage indicators.
const rhythm=[1.85,4.71,5.57,11.68,15.3,16.01,20.11,25.52,26.93];
const horizon=[[-52,-54],[2,-85],[44,-91],[84,-26],[-76,7],[-23,-92],[77,-73]];
export function lastBarrage(r){
  if(!r?.street||r.ceasefire||!r.opposition)return null;
  const t=r.opposition.time,period=32;
  let cycle=Math.floor(t/period),i=rhythm.length-1;
  while(i>=0&&t-cycle*period<rhythm[i])i--;
  if(i<0){if(!cycle)return null;i=rhythm.length-1;cycle--;}
  const id=cycle*rhythm.length+i,[x,z]=horizon[id%horizon.length];
  return {id,x,z,age:t-(cycle*period+rhythm[i])};
}
export function battlePan(yaw,dx,dz){
  return .88*(Math.cos(yaw)*dx+Math.sin(yaw)*dz)/Math.max(1,Math.hypot(dx,dz));
}
