// The vehicle owns the slot identities. Kits change statistics and mounted
// geometry, never the ID used by hits, inventory, repair or crew messages.
import {hullScale} from './scale.js';

const kit=(name,maxHP,stats)=>Object.freeze({name,maxHP,...stats});
const trackKits={
  stock:kit('标准履带',100,{turnBonus:0}),
  plus:kit('加强履带',150,{turnBonus:.10})
};
function slot(id,name,location,x,y,z,bounds,kits,frame='hull'){
  return Object.freeze({id,name,location,x:x*hullScale,y:y*hullScale,z:z*hullScale,
    frame,nx:z===0?Math.sign(x):0,nz:Math.sign(z),bounds:Object.freeze(bounds),kits:Object.freeze(kits)});
}
// [xmin, xmax, ymin, ymax, zmin, zmax] in model units. Separate collision
// volumes from the small service points deliberately. A hit at either end of
// a track still leaves the wrench socket over the middle truck.
export const parts=Object.freeze({
  left:slot('left','左履带','左侧中段',-1.53,.72,0,[-1.48,-.9,.035,1.18,-2.62,2.62],trackKits),
  right:slot('right','右履带','右侧中段',1.53,.72,0,[.9,1.48,.035,1.18,-2.62,2.62],trackKits),
  engine:slot('engine','发动机','车尾中央',0,1.19,2.85,[-.90,.90,.62,1.65,2.05,2.85],{
    stock:kit('标准引擎',100,{power:1,burn:1}),
    plus:kit('高功率引擎',150,{power:1.2,burn:1.15})
  }),
  armor:slot('armor','前装甲','车头中央',0,.87,-2.96,[-.90,.90,.37,1.60,-2.96,-2.13],{
    stock:kit('标准装甲',100,{crewLoss:25}),
    plus:kit('叠层装甲',150,{crewLoss:10})
  }),
  // Weapon boxes are relative to the pivot. Their fixed service points
  // stay accessible from the front even if the turret stops broadside.
  barrel:slot('barrel','主炮炮管','车头左上',-.616,1.48,-2.67,[-.18,.18,-.18,.18,-2.54,-.28],{
    stock:kit('标准炮管',100,{recoil:1}),
    plus:kit('长炮管（制退器）',150,{recoil:.65,extension:.44})
  },'turret'),
  mg:slot('mg','车首机枪','车头右上',.675,1.316,-2.69,[-.12,.12,-.12,.12,-.81,0],{
    stock:kit('标准机枪',100,{interval:.105}),
    plus:kit('重管机枪',150,{interval:.084})
  },'bow')
});
export const mounts=Object.freeze(Object.values(parts));
const structure=mounts.filter(t=>t.frame==='hull');
export const drillDamage=50;
const has=(obj,id)=>typeof id==='string'&&Object.hasOwn(obj,id);
export function moduleInfo(s,id){
  if(!has(parts,id))return null;
  const {variant,hp}=s.modules[id],def=parts[id],spec=def.kits[variant];
  return {id,name:def.name,location:def.location,variant,hp,maxHP:spec.maxHP,
    kit:spec.name,ratio:hp/spec.maxHP,state:hp===0?'broken':hp<spec.maxHP?'worn':'intact'};
}
export const needsRepair=(s,id)=>{
  const m=s.modules[id];
  return m.hp<parts[id].kits[m.variant].maxHP;
};
export const immobile=s=>s.damage.left||s.damage.right||s.damage.engine;
export const mobilityFault=s=>structure.find(t=>t.id!=='armor'&&s.damage[t.id]);

// Rebuild the transient read model only when a module changes. No tick or
// renderer should have to reverse-engineer a module from the hull gauge.
export function refresh(s){
  let remaining=0;
  s.fault=false;
  for(const {id} of mounts){
    const part=moduleInfo(s,id);
    s.damage[id]=part.state==='broken';
    s.fault||=part.state!=='intact';
    if(parts[id].frame==='hull')remaining+=part.ratio;
  }
  s.hullHP=remaining===structure.length?100:remaining===0?0:Math.min(99,Math.max(1,Math.round(remaining*100/structure.length)));
  const {left,right,engine,barrel,mg}=s.modules;
  const tube=parts.barrel.kits[barrel.variant],bow=parts.mg.kits[mg.variant];
  s.weapons={recoil:tube.recoil*(1+.3*(1-barrel.hp/tube.maxHP)),
    interval:bow.interval*(1+.6*(1-mg.hp/bow.maxHP)),extension:tube.extension||0};
  const motor=parts.engine.kits[engine.variant];
  const tracks=parts.left.kits[left.variant].turnBonus+parts.right.kits[right.variant].turnBonus;
  const traction=Math.min(moduleInfo(s,'left').ratio,moduleInfo(s,'right').ratio);
  const power=motor.power*(.5+.5*engine.hp/motor.maxHP);
  const output=immobile(s)?0:power*(.7+.3*traction);
  s.drive={forward:11*output,reverse:4*output,accel:3.3*output,
    turn:immobile(s)?0:(1+tracks)*(.4+.6*traction),burn:motor.burn};
}
export function createDamage(){
  const modules=Object.fromEntries(mounts.map(t=>[t.id,{variant:'stock',hp:t.kits.stock.maxHP}]));
  const data={modules,damage:{},faultSide:-1,repairId:null,testFire:false};
  refresh(data);
  return data;
}
export function fitError(s,id,variant){
  if(!has(parts,id)||!has(parts[id].kits,variant))return '配件与安装位不匹配';
  if(s.external||s.seat||s.climb||s.work||s.motion||s.holding||!s.hp||s.bandage)return '先回舱并腾出双手';
  if(s.engine||Math.abs(s.speed)>.01)return '请先停车熄火';
  if(needsRepair(s,id))return '先带扳手到车外修好该部件';
  if(s.modules[id].variant===variant)return '已经装配';
  return '';
}
export function fitPart(s,id,variant){
  if(fitError(s,id,variant))return false;
  s.modules[id]={variant,hp:parts[id].kits[variant].maxHP};
  refresh(s);
  return true;
}
export function damagePart(s,id,amount){
  if(!has(parts,id))return false;
  const m=s.modules[id];
  if(amount===undefined)amount=m.hp; // existing one-click failure drill
  if(!m.hp||!Number.isFinite(amount)||amount<=0)return false;
  const hp=Math.max(0,m.hp-amount);
  if(hp===m.hp)return false;
  m.hp=hp;
  if(parts[id].nx)s.faultSide=parts[id].nx;
  refresh(s);
  if(s.damage.engine)s.engine=false;
  if(s.damage.mg)s.mgReload=0;
  if(immobile(s)){s.speed=0;s.brake=true;}
  return true;
}
export function restorePart(s,id){
  if(!has(parts,id)||!needsRepair(s,id))return false;
  const m=s.modules[id];
  m.hp=parts[id].kits[m.variant].maxHP;
  refresh(s);return true;
}
