// Only the owner mutates these stocks. No crate, corpse, coordinate or
// requested quantity is ever trusted from the client.
import {gunTitles} from './kit.js';
import {atlas} from './escapeMap.js';
import {streetFoot} from './streetMission.js';
import {tankCapacity,canCapacity} from './fuel.js';

// The full crew state can outlive any given wave. Match the validated
// snapshot bounds even for a crew that stays to harvest many assaults.
export const shellLimit=200,stockLimit=1e7;
function credit(m,key,n){
  const count=Math.min(n,stockLimit-m[key]);
  m[key]+=count;
  return count;
}

export function provision(s) {
  Object.assign(s.range.run,{mg:60,shells:[],meds:3,parts:4,ext:2,
    looted:{},fire:false,lamp:false,burn:0});
  s.fuel=23;s.cans.canA=6;s.cans.canB=0;s.belt=80;
}
export function initCrew(s) {
  s.pack=null;
  s.kit.spares={rifle:5,pistol:7,r99:45,ak47:30};
}
const nearHull=s=>!s.external||
  Math.hypot(Math.max(0,Math.abs(s.outdoor.x)-1.7),Math.max(0,Math.abs(s.outdoor.z)-3.3))<=1.9;
const occupied=s=>!s.hp||s.climb||s.bandage||s.melee||s.work||s.motion||s.holding;
const stopped=s=>Math.abs(s.speed)<.05;
function source(s) {
  const r=s.range,p=streetFoot(s,s);
  let target=null,d=Infinity;
  for(const o of r.objects) {
    if(o.hp!==0||r.run.looted[o.index]||!(o.kind==='tank'||o.kind==='soldier'))continue;
    if(Math.abs(o.x)>atlas.width/2||Math.abs(o.z)>atlas.length/2)continue;
    const dx=p.x-o.x,dz=p.z-o.z;
    if(Math.abs(dx)>5||Math.abs(dz)>5)continue;
    const c=Math.cos(o.yaw||0),sn=Math.sin(o.yaw||0);
    const gap=o.kind==='soldier'?Math.hypot(dx,dz):
      Math.hypot(Math.max(0,Math.abs(dx*c-dz*sn)-1.5),Math.max(0,Math.abs(dx*sn+dz*c)-2.9));
    if(gap<d&&gap<=(o.kind==='soldier'?2.35:1.85)){target=o;d=gap;}
  }
  return target;
}

// Reserve shells are physical rounds recovered from wrecks. The loader can
// transfer them to vacant sockets or select one at the sight.
export function restock(s) {
  const cache=s.range.run.shells;
  let moved=0;
  for(let i=0;i<s.slots.length&&cache.length;i++)if(!s.slots[i]) {
    s.slots[i]=cache.shift();moved++;
  }
  return moved;
}
function transfer(s,m) {
  const litres=24;
  let left=litres;
  function pour(v,limit) {
    const n=Math.min(limit-v,left);
    left-=n;return v+n;
  }
  s.fuel=pour(s.fuel,tankCapacity);
  for(const id of ['canA','canB'])s.cans[id]=pour(s.cans[id],canCapacity);
  m.shells.push('AP','HE','AP');restock(s);
  const excess=Math.max(0,m.shells.length-shellLimit);
  if(excess)m.shells.length=shellLimit;
  return {fuel:Math.round(litres-left),rounds:3-excess,mg:credit(m,'mg',80),
    parts:credit(m,'parts',3),meds:credit(m,'meds',1),ext:credit(m,'ext',1)};
}
export function salvage(s,notify=()=>{}) {
  const m=s.range?.run;
  if(!m||m.failed||s.range.goalReached||!s.hp)return;
  if(occupied(s))return notify('请先腾出双手，收好手中物品');
  if(s.pack!=null) {
    if(!nearHull(s)||!stopped(s))return notify('带回己方坦克，停车后在车旁按 G 卸货');
    if(m.looted[s.pack]!=='carried'){s.pack=null;return;}
    m.looted[s.pack]=true;s.pack=null;
    const q=transfer(s,m);
    return notify('入库  ·  燃油 +'+q.fuel+' L   炮弹 +'+q.rounds+'   机枪 +'+q.mg+
      '   零件 +'+q.parts+'   绷带 +'+q.meds+'   灭火剂 +'+q.ext,3);
  }
  if(!s.external)return notify('下车靠近坦克残骸或阵亡敌兵，按 G 搜寻物资');
  const o=source(s);
  if(!o)return notify('附近没有可搜取的物资');
  if(o.kind==='soldier'){
    m.looted[o.index]=true;
    const fast=o.role==='gunner'?60:30,rifle=o.role==='sniper'?10:5,heavy=rifle*2;
    s.kit.spares.rifle+=rifle;s.kit.spares.pistol+=7;
    s.kit.spares.r99+=fast;s.kit.spares.ak47+=heavy;const meds=credit(m,'meds',1);
    return notify(gunTitles.pistol+' +7   '+gunTitles.rifle+' +'+rifle+'   '+
      gunTitles.r99+' +'+fast+'   '+gunTitles.ak47+' +'+heavy+'   绷带 +'+meds,2.2);
  }
  m.looted[o.index]='carried';s.pack=o.index;
  s.kit.active=-1;s.kit.reload=0;s.kit.aiming=false;s.automatic=false;
  notify('已取出补给箱  ·  带回己方坦克，停车后按 G 卸货',2.5);
}

export function crisis(s,notify=()=>{}) {
  const m=s.range?.run;
  if(!m||m.failed||s.range.goalReached||!s.hp)return;
  if(s.external||s.climb)return notify('回舱后按 H 处理险情');
  if(occupied(s)||s.pack!=null)return notify('先腾出双手');
  if(m.fire){
    if(!m.ext)return notify('灭火剂耗尽  ·  从坦克残骸搬回补给箱');
    m.ext--;m.fire=false;m.burn=0;
    return notify('舱火已扑灭  ·  携扳手到车尾维修发动机');
  }
  if(m.lamp){
    if(!m.parts)return notify('缺少零件  ·  从坦克残骸搬回补给箱');
    m.parts--;m.lamp=false;s.lights=true;
    return notify('舱灯已修复  ·  零件 −1');
  }
  notify('车内无火情，舱灯正常');
}
export function survivalTick(ship,actors,dt) {
  const m=ship.range.run;
  // A casualty returns the box to its source. Temporary disconnects keep
  // the reservation until the host permanently releases the player's slot.
  for(const a of actors)if(!a.hp&&a.pack!=null) {
    if(m.looted[a.pack]==='carried')delete m.looted[a.pack];
    a.pack=null;
  }
  if(!m.fire)return;
  m.burn+=dt;
  while(m.burn>=2) {
    m.burn-=2;
    for(const a of actors)if(a.hp&&!a.external&&!a.climb) {
      const health=ship.crewActors?.find(p=>p.s===a)?.health;
      if(health)health.hurt(5);
      else {a.hp=Math.max(0,a.hp-5);a.hurt=1;a.bandage=0;}
    }
  }
}

// Everyone inside shares one small compartment. Outside, keep the two
// players in the same local hull frame and do not treat through the hull.
export function canTreat(s,p) {
  if(p===s||p.climb||s.climb||p.external!==s.external||p.hp>=100)return false;
  if(!s.external)return true;
  return Math.hypot(s.outdoor.x-p.outdoor.x,s.outdoor.z-p.outdoor.z)<=2.5;
}
export function suppliesHint(s) {
  const m=s.range?.run;
  if(!m||!s.hp||s.climb)return '';
  if(s.pack!=null)return nearHull(s)?(stopped(s)?'G  卸下补给箱':'停车后按 G 卸货'):
    '搬运补给箱   /   己方坦克 '+Math.ceil(Math.hypot(s.outdoor.x,s.outdoor.z))+' m';
  if(m.fire&&!s.external)return m.ext?'舱内起火  ·  H 灭火':'灭火剂耗尽  ·  下车搜取补给箱';
  if(s.bandage)return '';
  if(!s.seat&&(s.mates?.some(p=>(!p.hp||p.wounded)&&canTreat(s,p))||s.crewActors?.some(p=>canTreat(s,p.s)))) {
    return m.meds?'按住 Y  包扎队友   /   绷带 '+m.meds:'绷带耗尽  ·  搜索阵亡敌兵';
  }
  if(s.external&&!s.work&&!s.holding){
    const o=source(s);
    if(o)return o.kind==='tank'?'G  搬取补给箱':'G  搜取物资';
  }
  if(!s.external&&m.lamp)return m.parts?'H  修复舱灯':'舱灯损坏  ·  缺少零件';
  if(s.seat===1&&s.fuel<4)return s.cans.canA+s.cans.canB?
    '燃油不足  ·  停车离座，取油桶向加油口加油':'燃油不足  ·  下车在坦克残骸旁按 G 搬运补给';
  return '';
}
export function stockLine(s) {
  const m=s.range?.run;
  if(!m)return '';
  const rounds=[...s.slots,...m.shells,s.round];
  const n=t=>rounds.filter(r=>r===t).length;
  return '穿甲 '+n('AP')+'   榴弹 '+n('HE')+'   机枪 '+(s.belt+m.mg)+
    '   绷带 '+m.meds+'   零件 '+m.parts+'   灭火剂 '+m.ext;
}
