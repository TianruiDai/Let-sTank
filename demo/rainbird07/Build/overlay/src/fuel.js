// Sandbox quantities in litres. These are gameplay timings, not M4 specifications.
export const tankCapacity=100,canCapacity=20;
export const canSockets={canA:{x:.165,y:.54,z:1.08},canB:{x:-.115,y:.54,z:1.08}};
export const fillPoint={x:.433,y:.735,z:.984};
export const isCan=id=>id==='canA'||id==='canB';
export const onRack=(s,id)=>isCan(id)&&!s.claimed?.includes(id)&&s.holding!==id&&s.motion?.type!==id&&
  !s.kit.slots.includes(id)&&!s.loose.some(o=>o.type===id);
export const visibleFuel=s=>s.seat===1&&!s.external&&!s.climb?s.fuel:null;
export const createFuel=()=>({fuel:60,cans:{canA:canCapacity,canB:canCapacity}});

export const fuelCans=Object.keys(canSockets);
export const tipTime=.32;
const litresPerSecond=canCapacity/3;
const eps=1e-8;
const mobileCrew=s=>!s.seat&&!s.climb&&!s.external&&s.hp>0&&!s.bandage&&!s.motion;

// Fuel stays with the same physical can through pickup, stow and drop.
// The tank volume is never inferred from its damage state or engine RPM.
export function fuelActions(s,keys,sound,notify){
  function stopEngine(){
    s.engine=false;s.throttle=s.steer=0;s.brake=true;
    for(const key of ['KeyW','KeyS','KeyA','KeyD'])keys.delete(key);
  }
  function consume(dt){
    if(!s.engine)return;
    const idle=.04,travel=.14*Math.min(1,Math.abs(s.speed)/11);
    // The shorter campaign gearing spends longer on the same road. Keep
    // rolling cost per metre and charge time under power at the lower output.
    const rate=s.range?.run
      ? .025+travel+.087*Math.abs(s.throttle)+.06*Math.abs(s.steer)
      :idle+travel+.18*Math.abs(s.throttle)+.08*Math.abs(s.steer);
    s.fuel=Math.max(0,s.fuel-rate*s.drive.burn*dt);
    if(s.fuel<=eps){
      s.fuel=0;stopEngine();sound('clunk');
    }
  }
  // Invoked only by the single-player training menu, never by a held key.
  function drill(){
    if(s.range?.run||s.crewMember||s.seat!==1||Math.abs(s.speed)>.01||s.throttle||s.steer||s.fuel<=1)return false;
    s.fuel=1;sound('switch');return true;
  }
  function resupply(){
    if(s.range?.run)return notify('下车在坦克残骸旁按 G 取补给，带回车旁再按 G 卸货');
    if(!mobileCrew(s)||s.work||s.holding)return;
    const returned=fuelCans.filter(id=>onRack(s,id));
    if(!returned.length)return notify('先把油桶放回架上');
    for(const id of returned)s.cans[id]=canCapacity;
    sound('latch');notify('架上油桶已补满');
  }
  function begin(){
    if(!mobileCrew(s)||s.work)return;
    if(!isCan(s.holding))return notify('先从油桶架取一桶燃油');
    if(Math.abs(s.speed)>.01)return notify('等车辆停稳');
    if(s.cans[s.holding]<=eps)return notify(s.range?.run?'空桶 · 从坦克残骸搬回补给箱':'空桶 · 放回油桶架后按 F 补给');
    if(tankCapacity-s.fuel<=eps)return notify('加油阀已关闭 · 无需加油');
    if(s.engine)stopEngine();
    s.work='refuel';s.progress=0;
    s.period=tipTime+Math.min(s.cans[s.holding],tankCapacity-s.fuel)/litresPerSecond;
    s.extension=0;sound('clunk');notify('');
  }
  function cancel(){
    if(s.work!=='refuel')return;
    s.work='';s.period=s.progress=0;
  }
  function step(dt){
    if(s.work!=='refuel')return;
    const can=s.holding;
    if(!mobileCrew(s)||!isCan(can)||s.engine||Math.abs(s.speed)>.01)return cancel();
    const prev=s.progress*s.period,next=Math.min(s.period,prev+dt);
    const flowTime=Math.max(0,next-Math.max(prev,tipTime));
    const poured=Math.max(0,Math.min(flowTime*litresPerSecond,s.cans[can],tankCapacity-s.fuel));
    s.fuel+=poured;s.cans[can]-=poured;
    s.progress=next/s.period;
    if(tankCapacity-s.fuel<eps)s.fuel=tankCapacity;
    if(s.cans[can]<eps)s.cans[can]=0;
    if(next>=s.period-eps||s.fuel>=tankCapacity||!s.cans[can]){
      cancel();sound('latch');
      notify('加油结束 · 油桶放回架上或按 1–6 收好',2);
    }else if(flowTime&&(prev<=tipTime||Math.floor((next-tipTime)*3)>Math.floor((prev-tipTime)*3))){
      sound('pour');
    }
  }
  return {consume,drill,begin,cancel,resupply,step};
}
