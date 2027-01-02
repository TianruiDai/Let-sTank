import {atlas,heightAt,passable,groundHit,trunkHit,railHit} from './escapeMap.js';
import {reserves} from './reinforcements.js';
import {beginRun} from './escapeMission.js';
const terrain={kind:'ground',name:'地形',hp:0};
// The build stages the Unity workbench document next to this module.
// The solo renderer already uses the map's X/Z frame. Only angles need conversion.
import {recordImpact,settleTime} from './aftermath.js';
import {newMission,unlocked} from './streetMission.js';
import streetMap from './bellfoundry-front.json' with {type:'json'};
import {targets,practiceState,punchPaper} from './drill.js';
import {drumWave,rebindCrew} from './blast.js';
import {hullScale} from './scale.js';
import {weapons,directDamage,shotDirection} from './weapons.js';
import {clipBox} from './impacts.js';
import {startOpposition} from './opposition.js';
import {enemyModules,traceArmor,armorDamage,aircraftLocal} from './enemyArmor.js';
import {breakCover,markGround,coverTouches} from './destruction.js';

const spec={
  // name, hit points, width, height, length
  bench:['选枪桌',1,1.96,.9,.92],
  paper:['固定靶',1,1.54,2.23,.12],
  tank:['敌军坦克',160,3,2.6,5.8],plane:['战斗机',100,10,2.8,9],soldier:['敌军步兵',100,.66,1.8,.58],
  palm:['椰枣树',48,.58,6,.58],wall:['土墙',65,3.2,1.6,.5],crate:['木箱',25,1.2,1.2,1.2],
  drum:['油桶',22,.78,1.12,.78],sandbags:['沙袋',65,3.2,1,.7],tower:['哨塔',95,3,7.3,3],
  truck:['补给卡车',85,2.35,2.6,5.6],flak:['高射炮',72,2.8,2.2,3],
  wire:['铁丝网',28,3.4,1.1,.5],cache:['军需物资',38,2,1.45,1.6],
  house:['土屋',140,6,4.3,5],tent:['军帐',38,5,2.7,4],gate:['道闸',32,6,1.23,.28]
};
// All units are metres. The front of each authored prop points towards +Z.
const box=(x,y,z,w,h,d,part='')=>[x-w/2,x+w/2,y,y+h,z-d/2,z+d/2,part];
const shapes={
  bench:[box(0,.1,0,1.93,.8,.91),box(0,.9,-.365,1.86,.62,.115)],
  paper:[box(0,.69,0,1.54,1.54,.12)],
  truck:[box(0,.46,0,2.34,1.44,5.55),box(0,1.9,-.48,2.25,.7,4.05),
    ...[-1,1].flatMap(i=>[-1.6,1.7].map(j=>box(i*.92,0,j,.49,.84,1)))],
  flak:[box(0,.06,0,2.78,.52,2.92),box(0,.58,0,1.92,1.4,1.38)],
  plane:[box(0,.67,0,1.1,1.39,8.95,'机身'),box(0,1.87,.2,.86,.8,2,'座舱'),
    box(0,1,1,9.98,.31,1.84,'机翼'),box(0,.7,-3.42,3.6,.45,1.27,'尾翼'),
    box(0,1,-3.91,.32,1.4,1.05,'尾翼'),...[-1,1].map(i=>box(.98*i,0,1.25,.43,1.14,.6,'起落架'))],
  soldier:[box(0,.02,0,.6,1.42,.47),box(0,1.43,0,.46,.39,.45)],
  gate:[box(-2.92,0,0,.27,1.38,.34),box(0,1.04,0,5.91,.2,.14)],
  tower:[box(0,4.66,0,3,2.61,3),...[-1,1].flatMap(x=>[-1,1].map(z=>box(x*1.15,0,z*1.15,.28,4.7,.28)))]
};
const layout=[
  ['tank',0,-34,-.53],['tank',-31,-49,.58],['plane',23,-36,-.48],['plane',42,-62,.28],
  ['soldier',-4.65,-15,.28],['soldier',4.2,-19,-.45],['soldier',-10,-23,.42],
  ['soldier',9,-30,-.51],['soldier',18,-38,-.75],['soldier',-24,-37,.2],['soldier',-19,9,2.54],
  ['crate',-6.3,-12,.16],['crate',-7.8,-12,-.25],['drum',-5.18,-12.54],['drum',-6.35,-13.16],
  ['sandbags',-9.96,-19,.15],['wall',4,-16,.12],['wall',7.17,-16.37,.12],
  ['crate',6.5,-15,-.2],['drum',8.52,-15.2],['tower',11,-24,.15],
  ['house',-15,-27,.25],['house',-21,-30,.25],['palm',-10.65,-26],['palm',-16,-22],
  ['palm',-24,-23],['wall',-24,-25],['wall',-27.18,-25],['house',-8.9,-43,.35],
  ['house',-3.5,-48,.05],['palm',-6.5,-38],['palm',-5,-42],['house',7,-51,-.35],
  ['gate',10,-7],['sandbags',14.53,-7],['crate',6.25,-7.13],['drum',15.5,-8.5],
  ['tent',13,-39,-.37],['tent',13,-47,-.37],['crate',16,-34],['drum',16.8,-33],
  ['tent',34,-27,.55],['tent',37,-35,.55],['tower',34,-49],['palm',-31,-17],
  ['house',-33,-8,1.56],['house',-32,-1,1.47],['wall',-27,-4,1.55],['palm',-26,2],
  ['tent',-22,10,2.38],['crate',-18,8],['drum',-17,8],['palm',-25,13],
  ['sandbags',3,18,.2],['tower',-8,23,2.8],['tank',5,32,2.8],['soldier',2,20,3.05],
  ['tent',35,18,3.3],['palm',39,11],['palm',-48,24],['palm',-51,27],
  ['house',-50,-40,.7],['palm',-43,-42],['tower',-18,-64,-.76],['house',-22,-70,.2],
  ['soldier',-12,-40,.28,'sniper'],['soldier',33,-54,-.55,'sniper'],
  ['soldier',15,-23,-.51,'gunner'],['soldier',-19,-24,.67,'gunner'],
  // Supply column and a fallback line along the west road.
  ['truck',-13.7,-10.4,.49],['cache',-11.4,-9.1,-.17],['drum',-12.3,-7.15],
  ['wire',-17,-14,.35],['wire',-20.8,-12.75,.28],['truck',-27.7,-14.3,-.54],
  ['crate',-28.3,-10],['cache',-30.6,-11,.48],['wire',-35,-19,.3],
  ['tent',-43.8,-23,.82],['flak',-39,-27,-.46],['sandbags',-38,-24,-.63],
  ['drum',-42.6,-27.7],['truck',-45,-32,.22],['wire',-48,-30.3,.74],
  ['wall',-34,-36,-.27],['wall',-37.14,-36.9,-.27],['palm',-36,-31],
  // East apron: an unloading point and two anti-aircraft emplacements.
  ['wire',8,-10.9,.08],['cache',12.8,-11,.32],['truck',16.8,-15.1,-.32],
  ['drum',14.7,-13.4],['flak',14.8,-28.7,.74],['sandbags',14.6,-26.5,-.04],
  ['cache',12.2,-28.3,.6],['wire',31.5,-20,-.37],['wire',34.86,-18.8,-.3],
  ['truck',34,-41,1.32],['cache',38.3,-42,-.37],['drum',37,-40.6],
  ['flak',43,-47,-.46],['sandbags',40.42,-46,1.18],['drum',45.1,-46.2],
  ['wire',50,-58,1.3],['cache',34,-58,-.34],['tent',37,-70,2.71],
  // Forward gun pits, with a clear central approach to the first tank.
  ['sandbags',-7,-33,.49],['wire',-5,-29,.21],['cache',-9.3,-34,.32],
  ['drum',-8.7,-32.3],['sandbags',7,-35,-.7],['crate',7.7,-37],
  ['tent',-5.3,-63,1.45],['truck',2.4,-67,-.65],['wire',-3,-59,.25],
  ['drum',4.74,-68],['cache',3,-63,.5],['flak',12,-70,.2],
  // A southern bivouac and a broken checkpoint behind the spawn.
  ['wire',-8.6,12,.42],['sandbags',-11.5,14,.7],['tent',-15,19,-.84],
  ['truck',-18.5,15.5,-1.35],['cache',-21,17],['drum',-22,15.46],
  ['truck',13,17,-.72],['wire',11,11,.28],['crate',14.9,13],
  ['flak',31,5,1.1],['sandbags',29,7,.8],['tent',39,23,2.7]
];
const streetLayout=streetMap.sites.map(({kind,x,z,angle=0,role})=>
  [kind,x,z,angle*Math.PI/180,role||undefined]);
const streetLabels={house:'街屋',tower:'塔楼',wall:'砖墙'};

export function createRange(combat=false,drill=false,street=false,escape=false){
  const sites=escape?atlas.sites.concat(reserves):null;
  const objects=(drill?targets:escape?sites.map(v=>[v.kind,v.x,v.z,v.angle*Math.PI/180,v.role||undefined]):street?streetLayout:layout).map(([kind,x,z,yaw=0,role=kind==='soldier'?'rifle':undefined],index)=>{
    const [label,max,w,h,d]=spec[kind];
    const name=role==='sniper'?'敌军狙击手':role==='gunner'?'敌军机枪手':(street&&streetLabels[kind])||label;
    const boxes=street&&kind==='tower'||!shapes[kind]?[box(0,0,0,w,h,d)]:shapes[kind];
    const radius=kind==='tank'?5:kind==='plane'?6:Math.max(...boxes.map(b=>Math.hypot(Math.max(-b[0],b[1]),Math.max(-b[4],b[5]))));
    const modules=kind==='tank'?enemyModules():undefined;
    return {index,kind,role,name,...(kind==='paper'?{marks:[]}:{}),x,z,y:0,yaw,pitch:0,roll:0,turret:0,elevation:0,stride:0,speed:0,
      flash:0,mgFlash:0,modules,c:Math.cos(yaw),sn:Math.sin(yaw),w,h,d,max,hp:max,
      boxes,radius,open:false,lift:0,hit:0,fall:0,part:''};
  });
  const r={objects,combat,incoming:[],bullets:[],events:[],feedback:'',timeout:0,gate:objects.find(o=>o.kind==='gate')};
  if(drill)r.drill=practiceState();
  if(street){r.street=true;r.goalReached=false;r.mission=newMission();}
  if(escape){
    r.wires=objects.filter(o=>o.role==='tangle');
    r.run={};r.gate={open:true,lift:1};
    for(const o of objects){
      o.y=heightAt(o.x,o.z);o.terrain=true;
      const site=sites[o.index];
      if(site.fence!=null)o.fence=site.fence;
      if(site.guard!=null)o.guard=site.guard;
      if(site.squad!=null)o.squad=site.squad;
      if(site.mobile)o.mobile=true;
      if(sites[o.index].reserve){o.reserve=true;o.hp=0;o.fall=1;}
      if(o.kind==='tank'){
        const [name,hp]=({wreck:['废弃坦克',160],heavy:['重型坦克',240],medium:['中型坦克',160],light:['轻型坦克',95]})[o.role]||['敌军坦克',160];
        o.name=name;o.max=hp;o.hp=o.role==='wreck'||o.reserve?0:hp;
        if(!o.hp){o.fall=1;for(const q of Object.values(o.modules))q.hp=0;}
      }
    }
  }
  if(combat)startOpposition(r);
  return r;
}
// Call after sim.reset(true,true,false). The blast module binds crew damage
// to the range instance, so changing maps must also transfer that binding.
export function enterEscape(s){
  const range=createRange(true,false,true,true);
  rebindCrew(s.range,range);
  Object.assign(s,{range,combatLive:true,...atlas.spawn,yaw:0,speed:0,engine:true});
  const slot=s.slots.indexOf('AP');
  if(slot>=0&&!s.loaded){s.slots[slot]=null;s.round='AP';s.loaded=true;}
  beginRun(s);
}
export function enterBellfoundry(s){
  const range=createRange(true,false,true);
  rebindCrew(s.range,range);
  Object.assign(s,{range,combatLive:true,x:streetMap.spawnX,z:streetMap.spawnZ,
    yaw:streetMap.spawnYaw*Math.PI/180,speed:0,engine:true});
  const slot=s.slots.indexOf('AP');
  if(slot>=0&&!s.loaded){s.slots[slot]=null;s.round='AP';s.loaded=true;}
}
const wreck=o=>o.kind==='tank'||o.kind==='plane';
function local(o,p){
  const x=p.x-o.x,z=p.z-o.z;
  const v=[x*o.c-z*o.sn,p.y-o.y,x*o.sn+z*o.c];
  return o.kind==='plane'?aircraftLocal(o,v):v;
}
export function traceRange(range,a,b,ignore=null,blast=false,tool=false){
  if(!range)return null;
  let hit=null,t=Infinity;
  if(range.run){
    t=Math.min(groundHit(a,b),trunkHit(a,b),railHit(a,b));
    if(t<=1)hit={object:terrain,t};
  }
  for(const o of range.objects){
    // Coils stop tracks and hands. Sightlines and rounds pass between strands.
    if(o.role==='tangle'&&!tool)continue;
    if(o===ignore||blast&&o.kind==='soldier'||!o.hp&&!wreck(o))continue;
    const size=o.radius;
    if(o.x+size<Math.min(a.x,b.x)||o.x-size>Math.max(a.x,b.x)||
      o.z+size<Math.min(a.z,b.z)||o.z-size>Math.max(a.z,b.z))continue;
    const p=local(o,a),q=local(o,b);
    if(o.kind==='tank'){
      const contact=traceArmor(o,p,q);
      if(contact&&contact.t<t){hit=contact;t=hit.t;}
      continue;
    }
    // Project the crouched torso and tucked boots back into the standing
    // volume. Never edit the shared soldier boxes of the other actors.
    if(o.kind==='soldier'&&(o.terrain||range.drill)){
      const tuck=o.vault||0,duck=o.duck||0;
      const walking=Math.min(1,Math.abs(o.speed||0))*(1-tuck);
      const bottom=.09*tuck,drop=.08+Math.max(.32*(o.aim||0),.54*duck)+.06*(walking+tuck);
      const scale=1.8/(1.8-drop-bottom-.19*(o.slide||0));
      p[1]=.02+(p[1]-.02-bottom)*scale;q[1]=.02+(q[1]-.02-bottom)*scale;
    }
    for(const bounds of o.boxes){
      if(o.kind==='gate'&&bounds===o.boxes[1]&&o.lift>.16)continue;
      // On a downhill face the masonry continues below the floor datum.
      // Follow only surviving columns. The terrain itself limits the depth.
      const bed=o.terrain&&!bounds[2]&&(p[1]<0||q[1]<0)&&
        (o.kind==='house'||o.kind==='wall'||o.kind==='tower');
      const u=clipBox(p,q,bed?[bounds[0],bounds[1],-2,bounds[3],bounds[4],bounds[5]]:bounds);
      if(u<t){t=u;hit={object:o,part:bounds[6],t};}
    }
  }
  return hit;
}
const at=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
function event(r,p,kind,scale=1){
  if(r.events.length>=32)r.events.shift();
  r.events.push({x:p.x,y:p.y,z:p.z,kind,scale,age:0});
}
function feedback(r,text){r.feedback=text;r.timeout=1.15;}
function damage(r,o,n,part,sound,point,type,id,velocity){
  if(!o.hp)return;
  if(o.kind==='bench')return;
  if(o.role==='tangle'){feedback(r,'铁丝网 · 下车用扳手拆除');return;}
  if(r.run&&!['tank','soldier','plane'].includes(o.kind)&&
      !['AP','HE','blast'].includes(type))return;
  if(r.street&&o.kind==='wall'&&!['AP','HE','blast'].includes(type)){
    feedback(r,'砖墙 · 换主炮榴弹破墙');return;
  }
  if(r.street&&o.kind==='gate'&&!unlocked(r)){feedback(r,'道闸联锁 · 需要两站供电');return;}
  if(!n){feedback(r,o.name+' · 被挡住');return;}
  if(r.run&&o.role==='barrier'&&type==='HE'){
    // Collapse the middle section of a marked blockade. Keep both flanks
    // as ballistic cover and remove an actual tank-width driving lane.
    const q=atlas.barriers.find(a=>Math.hypot(a.x-o.x,a.z-o.z)<3.3);
    if(q){
      for(const w of r.objects)if(w.hp&&w.role==='barrier'&&Math.hypot(w.x-q.x,w.z-q.z)<3.3){
        const centre=Math.hypot(w.x-q.x,w.z-q.z)<.1;
        const side=Math.sign((w.x-q.x)*w.c-(w.z-q.z)*w.sn);
        breakCover(r,w,centre?n:36,{x:w.x-side*w.c*1.6,y:.35,z:w.z+side*w.sn*1.6},centre?'HE':'AP',sound);
      }
      feedback(r,'路障已破开 · 两翼残墙可掩护步兵');return;
    }
  }
  if(breakCover(r,o,n,point&&r.run?{...point,y:point.y-o.y}:point,type,sound))return;
  const hit=o.modules?armorDamage(o,id,type,n):{amount:n};
  n=hit.amount;
  o.hit=.21;o.part=part;o.hp=Math.max(0,o.hp-n);
  if(o.hp){
    feedback(r,o.name+(part?' · '+part:'')+(hit.disabled&&id&&id!=='armor'?' 已瘫痪':o.hp<=o.max*.5?' 重创':' 命中')+'  −'+n);
    return;
  }
  recordImpact(r,o,point,type,velocity,touches);
  if(o.modules)for(const module of Object.values(o.modules))module.hp=0;
  if(o.kind==='plane'&&o.y>0){
    feedback(r,'战斗机 · 击落');
    return;
  }
  const explosive=wreck(o)||o.kind==='drum'||o.kind==='cache'||o.kind==='truck';
  const p={x:o.x,y:o.y+Math.min(1.35,o.h*.51),z:o.z};
  if(o.kind!=='soldier'){
    event(r,p,explosive?'blast':o.kind==='sandbags'?'dust':['wall','house','tower'].includes(o.kind)?'brick':'wood',
      o.kind==='house'?2:o.kind==='tower'||wreck(o)?1.6:1);
    sound(explosive?'blast':'crash');
  }
  if(o.kind==='drum'||o.kind==='cache'){
    // Its hp has already reached zero, so another drum cannot trigger it again.
    markGround(r,{...p,y:0},'HE');
    for(const {o:target,n,id} of drumWave(r,p,traceRange,footPosition))
      damage(r,target,n,'油桶爆风',sound,p,'blast',id);
  }
  feedback(r,o.name+(o.kind==='soldier'?' · 倒地':o.kind==='drum'?' · 引爆':wreck(o)?' · 击毁':' · 摧毁'));
}
function splash(r,p,radius,force,sound,except){
  for(const o of r.objects){
    if(o===except||!o.hp)continue;
    // The coupled breach already resolved the side courses of this barrier.
    // Do not charge a second structural hit for the same shell's blast.
    if(r.run&&except?.role==='barrier'&&o.role==='barrier'&&Math.hypot(o.x-except.x,o.z-except.z)<7)continue;
    const target={x:o.x,y:o.y+Math.min(1,o.h*.5),z:o.z};
    const d=Math.hypot(o.x-p.x,target.y-p.y,o.z-p.z);
    if(d>=radius)continue;
    // Begin just off the impact surface. Outgoing fragments can escape
    // while rays into an intact hull are still stopped by that same hull.
    const barrier=traceRange(r,at(p,target,1e-5),target)?.object;
    if(barrier&&barrier!==o)continue;
    const n=Math.round(force*(1-d/radius)*(o.kind==='tank'?.15:1));
    if(n>0)damage(r,o,n,'爆风',sound,p,'blast');
  }
}
export function strike(range,contact,p,type,sound=()=>{},velocity){
  const o=contact?.object,part=contact?.part;
  if(!range)return;
  const spec=weapons[type];
  if(!spec)return;
  const heavy=type==='AP'||type==='HE';
  // Cloth, timber and stone should not throw hot metal sparks.
  if(spec.blast)event(range,p,'blast',1.15);
  else if(o?.kind!=='soldier'){
    const dry=o&&['house','tower','wall','crate','sandbags','palm','tent'].includes(o.kind);
    event(range,p,!o||dry?'dust':'spark',heavy?1.15:.4);
  }
  if(heavy)sound(o?.kind==='tank'?'steelHit':spec.blast?'blast':'shellHit',p);
  if(o?.kind==='paper'){
    if(!['mg','knife','HE','AP'].includes(type))punchPaper(range,o,p);
    return;
  }
  if(o)damage(range,o,directDamage(type,o.kind),part,sound,p,type,contact.id,velocity);
  if(heavy&&(!o||o===terrain))markGround(range,{...p,y:p.y-(range.run?heightAt(p.x,p.z):0)},type);
  if(spec.blast)splash(range,p,spec.radius,spec.blast,sound,o);
}
export function launch(s,kind,sound,line=shotDirection(s,kind)){
  const r=s.range;if(!r)return;
  const main=kind==='main',type=main?s.round:'mg';
  const {yaw,pitch}=line;
  const cs=Math.cos(s.yaw),sn=Math.sin(s.yaw);
  const origin={x:s.x+(sn*(main?.29:2.457)+(main?0:.54*cs))*hullScale,
    y:(main?2.17:1.399)*hullScale,z:s.z+((main?0:.54*sn)-cs*(main?.29:2.457))*hullScale};
  if(r.run)origin.y+=heightAt(s.x,s.z);
  const u={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
  const length=(main?3.378+s.weapons.extension:.803)*hullScale;
  const p={x:origin.x+length*u.x,y:origin.y+length*u.y,z:origin.z+length*u.z};
  // Never start a projectile past nearby cover when the muzzle clips it.
  const close=traceRange(r,origin,p);
  if(close){strike(r,close,at(origin,p,close.t),type,sound,u);return;}
  const speed=weapons[type].speed;
  r.bullets.push({p,v:{x:speed*u.x,y:speed*u.y,z:speed*u.z},type,age:0});
}
export function advanceRange(r,dt,sound){
  if(!r)return;
  r.timeout=Math.max(0,r.timeout-dt);
  if(r.hitFlash)r.hitFlash=Math.max(0,r.hitFlash-dt*2.6);
  for(const o of r.objects){
    o.hit=Math.max(0,o.hit-dt);
    if(!o.hp){
      const seconds=settleTime(o.kind);
      o.fall=Math.min(1,o.fall+(seconds?dt/seconds:dt*1.7));
    }else if(o.death)delete o.death;
  }
  const gate=r.gate;
  if(gate)gate.lift=Math.min(1,Math.max(0,gate.lift+(gate.open?1:-1)*dt*(r.street?3:1.25)));
  for(let j=r.events.length-1;j>=0;j--)if((r.events[j].age+=dt)>1.55)r.events.splice(j,1);
  for(let j=r.bullets.length-1;j>=0;j--){
    const b=r.bullets[j],{p,v}=b;
    b.age+=dt;
    const q={x:p.x+dt*v.x,y:p.y+dt*v.y-4.9*dt*dt,z:p.z+dt*v.z};
    v.y-=dt*9.8;
    const contact=traceRange(r,p,q),ground=!r.run&&q.y<=0?p.y/(p.y-q.y):Infinity;
    const t=Math.min(contact?.t??Infinity,ground);
    if(t<=1){
      strike(r,t<ground?contact:null,at(p,q,t),b.type,sound,v);r.bullets.splice(j,1);
    }else if(b.age>2.1)r.bullets.splice(j,1);
    else b.p=q;
  }
}

// Ground contact in the prop's own orientation. The tank uses three
// overlapping discs so that it can reverse and turn away from a corner.
const gap=(n,h)=>Math.max(0,Math.abs(n)-h);
export function touches(o,p,radius){
  if(!o.hp&&!wreck(o))return false;
  if(o.kind==='plane'&&o.y>(o.terrain?heightAt(o.x,o.z):0)+2.9)return false;
  const [x,,z]=local(o,p);
  if(o.breakage)return coverTouches(o,x,z,radius);
  if(o.kind==='gate'&&o.lift>.75)return Math.hypot(x+2.92,z)<radius+.21;
  if(o.kind==='plane')return (gap(x,.56)**2+gap(z,4.45)**2<radius*radius)||
    (gap(x,4.98)**2+gap(z-1,.89)**2<radius*radius);
  return gap(x,o.w/2)**2+gap(z,o.d/2)**2<radius*radius;
}
function within(p,r){
  if(r.run)return passable(p.x,p.z,.28);
  if(r.street)return Math.abs(p.x)<=64&&p.z>=-76&&p.z<=40;
  return Math.abs(p.x)<75&&p.z>-95&&p.z<55;
}
function vehicleTouches(s,o){
  const offset=s.range.street?1.72:1.8,radius=s.range.street?1.75:1.78;
  for(const l of [-offset,0,offset])
    if(touches(o,{x:s.x+l*Math.sin(s.yaw),z:s.z-l*Math.cos(s.yaw)},radius))return true;
  return false;
}
export function moveRange(s,prev,sound){
  const r=s.range;
  if(!r)return;
  // Gate and objective also tick when the hull is parked and the crew walk.
  if(r.street&&!r.run&&r.gate?.hp){
    const g=r.gate;
    const near=a=>{
      if(!a?.external||!a.hp||a.climb)return false;
      const p=footPosition(a);
      return (p.x-g.x)**2+(p.z-g.z)**2<13;
    };
    g.open=unlocked(r)&&((s.x-g.x)**2+(s.z-g.z)**2<62||near(s)||!!s.crewActors?.some(a=>near(a.s)));
  }
  if(s.x!==prev.x||s.z!==prev.z||s.yaw!==prev.yaw)resolveMovement(s,prev,sound);
  if(r.street&&!r.run&&unlocked(r)&&!r.goalReached&&Math.hypot(s.x-streetMap.goalX,s.z-streetMap.goalZ)<=streetMap.goalRadius){
    r.goalReached=true;feedback(r,'车组已抵达终点');
  }
}
function resolveMovement(s,prev,sound){
  const r=s.range;
  const stop=msg=>{Object.assign(s,prev);s.speed=0;feedback(r,msg);};
  if(r.run){
    // A walking crew member is expressed in the previous hull frame.
    // Compare signed clearance after the step, still allowing a driver
    // to back out of close contact instead of locking the controls.
    if(s.crewActors?.length){
      const co=Math.cos(prev.yaw),si=Math.sin(prev.yaw),c=Math.cos(s.yaw),d=Math.sin(s.yaw);
      for(const {s:p} of s.crewActors){
        if(!p.external||p.climb||!p.outdoor)continue;
        const {x,z}=p.outdoor,wx=prev.x-s.x+co*x-si*z,wz=prev.z-s.z+si*x+co*z;
        const clearance=Math.max(Math.abs(wx*c+wz*d)-1.89,Math.abs(wz*c-wx*d)-3.45);
        if(clearance<Math.min(0,Math.max(Math.abs(x)-1.89,Math.abs(z)-3.45))-.000001)
          return stop('队友靠近车体 · 等待让行或倒车');
      }
    }
    for(const k of [-1.72,0,1.72])if(!passable(s.x+k*Math.sin(s.yaw),s.z-k*Math.cos(s.yaw),1.75))
      return stop('深水或障碍 · 倒车绕行');
  }
  if(!within(s,r))return stop(r.street?'街区边缘 · 请调头':'试验场边缘 · 请调头');
  for(const o of r.objects){
    if(Math.abs(s.x-o.x)>10||Math.abs(s.z-o.z)>10||!vehicleTouches(s,o))continue;
    if(o.role==='tangle')return stop('铁丝网 · 下车用扳手拆除');
    if(r.run&&o.kind!=='soldier'||wreck(o)||['house','tower','truck','flak'].includes(o.kind)||r.street&&['gate','wall'].includes(o.kind)||Math.abs(s.speed)<2)
      return stop('前方受阻 · 倒车或转向');
    damage(r,o,o.hp,'碾压',sound,null,'crush',null,{x:s.x-prev.x,z:s.z-prev.z});s.speed*=.81;
  }
}
export function footPosition(s,x=s.outdoor.x,z=s.outdoor.z){
  return {x:s.x+Math.cos(s.yaw)*x-Math.sin(s.yaw)*z,z:s.z+Math.sin(s.yaw)*x+Math.cos(s.yaw)*z};
}
export function footClear(s,x,z){
  if(!s.range)return true;
  const p=footPosition(s,x,z);
  if(s.range.drill&&(Math.abs(p.x)>16.65||p.z< -58.6||p.z>4.6))return false;
  return within(p,s.range)&&!s.range.objects.some(o=>touches(o,p,.25));
}
export function nearGate(s){
  if(!s.range||s.range.street||!s.external||s.climb||!s.range.gate?.hp)return false;
  const g=s.range.gate,p=footPosition(s);
  return Math.hypot(p.x-g.x+2.92,p.z-g.z)<2;
}
export function toggleGate(s){
  const r=s.range,g=r.gate,p=footPosition(s);
  if(g.open&&(vehicleTouches(s,{...g,lift:0})||touches({...g,lift:0},p,.28))){
    feedback(r,'先离开横杆下方');return;
  }
  g.open=!g.open;feedback(r,g.open?'道闸升起':'道闸落下');
}
export function restoreScene(s){
  if(!s.range||s.range.drill||s.range.run)return false;
  const fresh=createRange(s.range.combat,false,s.range.street);
  if(fresh.combat)fresh.ceasefire=s.range.ceasefire;
  if(fresh.objects.some(o=>vehicleTouches(s,o)||s.external&&touches(o,footPosition(s),.27)))return false;
  rebindCrew(s.range,fresh);s.range=fresh;return true;
}
