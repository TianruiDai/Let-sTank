import {shellLimit,stockLimit} from './escapeSupply.js';
import {atlas} from './escapeMap.js';
// The host owns AI, hits and explosions. Each update stands alone so joining
// mid-battle or missing a frame cannot resurrect a prop or replay damage.
import {settleTime} from './aftermath.js';
import {shell} from './destruction.js';
import {enemyModules} from './enemyArmor.js';

const armor=Object.keys(enemyModules());
const actor=o=>o.kind==='tank'||o.kind==='soldier'||o.kind==='plane';
const pose=['x','y','z','yaw','pitch','roll','turret','elevation','speed','stride','flash','mgFlash','aim','glint'];
// Infantry have no turret. Reuse those two wire slots for cover and airborne
// blends so large engagements do not pay for two extra floats per actor.
const footPose=pose.map(k=>k==='turret'?'duck':k==='elevation'?'vault':k);
const poseOf=o=>o.kind==='soldier'&&o.terrain?footPose:pose;
const round=x=>Math.round((x??0)*10000)/10000;
const point=p=>[round(p.x),round(p.y),round(p.z)];
const shot=b=>[b.type,...point(b.p),...point(b.v),round(b.age),b.source??-1];
const packUnit=o=>[o.index,...poseOf(o).map(k=>round(o[k])),...(o.modules?armor.map(k=>o.modules[k].hp):[])];

// The destruction code only lowers or removes columns. Their footprint,
// original ordering and labels already exist in the local map.
const house=shell(true),wall=shell(false);
const masonry=o=>o.kind==='house'?house:o.kind==='wall'?wall:null;
// A full street of breached houses can exceed the CrewLink frame limit.
// Encode each column with one character. '-' retains its original height
// (including the roof), '0' removes it, digits retain whole brick courses.
// Fall back to the numeric representation if a cut is ever off this grid.
const courseHeight=shape=>shape===house?.43:.362;
function columns(o){
  const shape=masonry(o),course=courseHeight(shape);
  let i=0,key='';
  const tops=shape.map(b=>{
    const next=o.boxes[i];
    if(!next||next[0]!==b[0]||next[4]!==b[4]){key+='0';return 0;}
    i++;
    const n=Math.round(next[3]/course);
    if(next[3]===b[3])key+='-';
    else if(!b[2]&&n>=0&&n<10&&n*course===next[3])key+=n;
    return next[3];
  });
  return key.length===tops.length?key:tops;
}
function columnTop(tops,shape,i){
  if(typeof tops!=='string')return tops[i];
  if(tops[i]==='-')return shape[i][3];
  const n=tops.charCodeAt(i)-48;
  return n>=0&&n<=9?n*courseHeight(shape):NaN;
}
function packField(f){
  return {
    yaw:f.call?round(f.call.yaw):null,
    escort:f.escort.map(e=>[round(e.x),round(e.z),round(e.yaw),round(e.stride),+!!e.moving,e.side,e.hp,round(e.hit),round(e.fall)]),
    posts:Object.entries(f.posts).map(([id,e])=>[id,round(e.x),round(e.z),e.hp,round(e.hit),round(e.fall)])
  };
}
// Heavy keyframes only. Empty and uncut brick courses often span most of a
// facade. A-Z encode 2..27 uncut columns and a-z encode 2..27 missing ones.
// The short pair [site, literalRow] only points to a literal in THIS frame.
function internDamage(damage){
  const seen=new Map();
  for(let i=0;i<damage.length;i++){
    const row=damage[i],key=JSON.stringify(row.slice(1));
    if(seen.has(key)){damage[i]=[row[0],seen.get(key)];continue;}
    seen.set(key,i);
    if(typeof row[5]!=='string')continue;
    const short='!'+row[5].replace(/-{2,27}|0{2,27}/g,run=>
      String.fromCharCode((run[0]==='-'?65:97)+run.length-2));
    if(short.length<row[5].length)row[5]=short;
  }
}
function expandDamage(damage){
  const rows=[];
  for(let i=0;i<damage.length;i++){
    let d=damage[i];
    if(row(d,2)){
      const [id,j]=d;
      if(!Number.isInteger(j)||j<0||j>=i||!row(damage[j],6))return;
      d=[id,...rows[j].slice(1)];
    }else if(row(d,6)&&typeof d[5]==='string'&&d[5].startsWith('!')){
      if(d[5].length>=house.length)return;
      d=d.slice();
      d[5]=d[5].slice(1).replace(/[A-Za-z]/g,c=>{
        const k=c.charCodeAt(0);
        return k<97?'-'.repeat(k-65+2):'0'.repeat(k-97+2);
      });
    }
    rows.push(d);
  }
  return rows;
}

// The actor ID fixes the row length. A bit per nonzero field removes the
// idle guns, armour and pose fields without further rounding any numbers.
function sparseUnit(a){
  const out=[a[0],0];
  for(let i=1;i<a.length;i++)if(a[i]!==0){out[1]|=1<<(i-1);out.push(a[i]);}
  return out;
}
function fullUnit(r,a){
  if(!Array.isArray(a)||!Number.isInteger(a[0])||!Number.isInteger(a[1]))return null;
  const n=pose.length+(r.objects[a[0]]?.modules?armor.length:0);
  if(a[1]<0||a[1]>=2**n)return null;
  const out=[a[0]];
  let j=2;
  for(let i=0;i<n;i++)out.push(a[1]&(1<<i)?a[j++]:0);
  return j===a.length?out:null;
}
// The fall impulse is stable across snapshots and rounded to 4 decimals.
// Three base-36 characters hold each site index or biased component exactly
// (0..20000). Checked before unpacking, then validated against the corpses.
function packFalls(rows){
  if(rows.at(-1)[0]>=36**3)return rows;
  const word=n=>n.toString(36).padStart(3,'0');
  let data='';
  for(const a of rows){
    data+=word(a[0]);
    for(let j=1;j<5;j++)data+=word(10000+Math.round(a[j]*10000));
  }
  return data;
}
function readFalls(data,count){
  if(typeof data!=='string')return data;
  if(!data.length||data.length%15||data.length>15*count||/[^a-z0-9]/.test(data))return null;
  const rows=[],word=i=>parseInt(data.slice(i,i+3),36);
  for(let i=0;i<data.length;i+=15){
    const a=[word(i)];
    for(let j=3;j<15;j+=3)a.push((word(i+j)-10000)/10000);
    rows.push(a);
  }
  return rows;
}
// A late-game supply ledger mostly consists of true values. Use sorted
// site IDs instead; a negative -(index + 1) is a crate still being carried.
function packRun(m){
  return {...m,looted:Object.entries(m.looted).map(([k,v])=>v==='carried'?-Number(k)-1:Number(k)),
    shells:m.shells.map(q=>q[0]).join('')};
}
function readRun(r,m){
  if(!list(m?.looted,r.objects.length)||typeof m.shells!=='string'||
     m.shells.length>shellLimit||/[^AH]/.test(m.shells))return null;
  const looted={};
  let last=-1;
  for(const entry of m.looted){
    const i=entry<0?-entry-1:entry;
    if(!Number.isInteger(entry)||i<=last||i>=r.objects.length)return null;
    const o=r.objects[i];
    if(o.kind!=='tank'&&(o.kind!=='soldier'||entry<0))return null;
    last=i;looted[i]=entry<0?'carried':true;
  }
  return {...m,looted,shells:Array.from(m.shells,c=>c==='A'?'AP':'HE')};
}
export function captureRange(s,wire=false){
  const r=s.range;
  if(r?.drill)return null;
  const field=packField(s.field);
  if(!r)return {combat:false,field};
  const damage=[],impulses=[];
  for(const o of r.objects){
    if(o.hp===o.max&&!o.hit&&!o.fall&&!o.breakage)continue;
    if(o.death&&!o.hp){
      const {dx,dz,force,seed}=o.death;
      impulses.push([o.index,round(dx),round(dz),round(force),round(seed)]);
    }
    damage.push([o.index,o.hp,round(o.hit),round(o.fall),o.part??'',o.breakage?columns(o):null]);
  }
  const compact=wire&&r.run&&damage.length>128;
  if(compact)internDamage(damage);
  const units=r.objects.filter(actor).map(packUnit);
  return {
    combat:r.combat,field,damage,...(r.run?{run:compact?packRun(r.run):r.run}:{}),...(impulses.length?{impulses:compact?packFalls(impulses):impulses}:{}),
    ...(compact?{compact:true,units:units.map(sparseUnit)}:{units}),
    ...(r.street?{street:true,goalReached:!!r.goalReached,mission:{...r.mission}}:{}),
    gate:[r.gate.open,round(r.gate.lift)],ceasefire:!!r.ceasefire,
    feedback:r.feedback,timeout:round(r.timeout),warning:r.warning??'',warningTime:round(r.warningTime),
    hitFlash:round(r.hitFlash),time:round(r.opposition?.time),
    bullets:r.bullets.slice(-32).map(shot),incoming:r.incoming.slice(-64).map(shot),
    events:r.events.map(e=>[e.kind,...point(e),round(e.age),round(e.scale)]),
    craters:(r.craters??[]).map(e=>[round(e.x),round(e.z),e.size])
  };
}

// Accept only bounded rows of primitives. Check the whole frame before
// touching the local state, including the map/actor ordering.
const list=(v,n)=>Array.isArray(v)&&v.length<=n;
const row=(v,n)=>Array.isArray(v)&&v.length===n;
const num=(v,lo=-1e7,hi=1e7)=>Number.isFinite(v)&&v>=lo&&v<=hi;
const unit=v=>num(v,0,1);
const text=v=>typeof v==='string'&&v.length<=96;
function numeric(a,from=0){
  for(let i=from;i<a.length;i++)if(!num(a[i]))return false;
  return true;
}
function validField(f){
  return f&&(f.yaw===null||num(f.yaw))&&
    list(f.escort,2)&&f.escort.every(e=>row(e,9)&&numeric(e)&&Math.abs(e[5])===1&&num(e[6],0,100))&&
    list(f.posts,20)&&f.posts.every(e=>row(e,6)&&text(e[0])&&/^[0-9]:-?1$/.test(e[0])&&numeric(e,1)&&num(e[3],0,100));
}
function validShot(b,kinds){
  return row(b,9)&&kinds.includes(b[0])&&numeric(b,1)&&num(b[7],0,4);
}
function validMission(m){
  if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).length!==5)return false;
  const integer=(n,lo,hi)=>Number.isInteger(n)&&num(n,lo,hi);
  return unit(m.a)&&unit(m.b)&&integer(m.need,0,6)&&integer(m.zone,0,2)&&integer(m.count,1,4);
}
function validRange(r,p){
  if(!!r.street!==!!p.street||!!r.run!==!!p.run)return false;
  if(r.run){
    const m=p.run;
    if(!list(m.known,atlas.signals.length)||!m.known.every(i=>Number.isInteger(i)&&atlas.signals[i])||
       !list(m.trail,240)||!m.trail.length||!m.trail.every(v=>row(v,2)&&numeric(v)&&num(v[0],-400,400)&&num(v[1],-464,464))||
       !num(m.until,0)||!num(m.clock,0)||!Number.isInteger(m.report)||!num(m.report,-1,atlas.signals.length-1)||
       !Number.isInteger(m.call)||!num(m.call,0,4)||!Number.isInteger(m.operator)||!num(m.operator,-1,3)||
       !num(m.staff,1,4)||typeof m.failed!=='boolean'||!m.looted||typeof m.looted!=='object'||
       !list(m.shells,shellLimit)||!m.shells.every(q=>q==='AP'||q==='HE')||
       !['parts','meds','mg','burn','ext'].every(k=>num(m[k],0,stockLimit))||
       typeof m.fire!=='boolean'||typeof m.lamp!=='boolean')return false;
  }
  if(r.street&&(p.street!==true||typeof p.goalReached!=='boolean'||!validMission(p.mission)))return false;
  if(!row(p.gate,2)||typeof p.gate[0]!=='boolean'||!unit(p.gate[1])||typeof p.ceasefire!=='boolean'||
    !text(p.feedback)||!text(p.warning)||!num(p.time,0)||!num(p.timeout,0,10)||!num(p.warningTime,0,10)||!unit(p.hitFlash))return false;
  const actors=r.objects.filter(actor);
  if(!row(p.units,actors.length)||!list(p.damage,r.objects.length))return false;
  for(const [i,o] of actors.entries()){
    const a=p.units[i],offset=pose.length+1;
    if(!row(a,offset+(o.modules?armor.length:0))||a[0]!==o.index||!numeric(a,1))return false;
    if(poseOf(o)===footPose&&(!unit(a[7])||!unit(a[8])))return false;
    if(o.modules&&armor.some((k,j)=>!num(a[offset+j],0,o.modules[k].max)))return false;
  }
  let last=-1;
  for(const d of p.damage){
    if(!row(d,6)||!Number.isInteger(d[0])||d[0]<=last||d[0]>=r.objects.length)return false;
    const o=r.objects[last=d[0]],tops=d[5];
    if(!num(d[1],0,o.max)||!unit(d[2])||!unit(d[3])||!text(d[4]))return false;
    if(tops!==null){
      const shape=masonry(o);
      if(!shape||!(typeof tops==='string'||Array.isArray(tops))||tops.length!==shape.length)return false;
      for(let i=0;i<shape.length;i++){
        const h=columnTop(tops,shape,i);
        if(h!==0&&!num(h,shape[i][2],shape[i][3]))return false;
      }
    }
  }
  if(p.impulses!==undefined){
    if(!list(p.impulses,p.damage.length))return false;
    let k=0;
    for(const v of p.impulses){
      if(!row(v,5)||!Number.isInteger(v[0])||!numeric(v)||
        Math.abs(v[1]**2+v[2]**2-1)>.0003||!unit(v[3])||!unit(v[4]))return false;
      while(k<p.damage.length&&p.damage[k][0]<v[0])k++;
      const d=p.damage[k++];
      if(!d||d[0]!==v[0]||d[1]!==0||!settleTime(r.objects[v[0]].kind))return false;
    }
  }
  return list(p.bullets,32)&&p.bullets.every(b=>validShot(b,['AP','HE','mg']))&&
    list(p.incoming,64)&&p.incoming.every(b=>validShot(b,['shell','rifle','sniper','mg']))&&
    list(p.events,32)&&p.events.every(e=>row(e,6)&&['blast','brick','wood','spark','dust'].includes(e[0])&&
      numeric(e,1)&&num(e[4],0,2)&&num(e[5],0,5))&&
    list(p.craters,24)&&p.craters.every(c=>row(c,3)&&numeric(c)&&num(c[2],0,2));
}
function unpackShot([type,x,y,z,vx,vy,vz,age,source]){
  const b={type,p:{x,y,z},v:{x:vx,y:vy,z:vz},age};
  if(source>=0)b.source=source;
  return b;
}

// breachLayer caches geometry using object identity. Preserve unmodified
// breakage and crater records, and restore intact boxes on a host reset.
const versions=new WeakMap();
function applyCover(o,tops){
  if(!tops){
    if(o.breakage){
      delete o.breakage;
      o.boxes=[[-o.w/2,o.w/2,0,o.h,-o.d/2,o.d/2,'']];
    }
    return;
  }
  const key=typeof tops==='string'?tops:tops.join(',');
  if(versions.get(o.breakage)===key)return;
  const shape=masonry(o);
  o.boxes=[];
  for(let i=0;i<tops.length;i++){
    const h=columnTop(tops,shape,i);
    if(!h)continue;
    const box=shape[i].slice();box[3]=h;o.boxes.push(box);
  }
  o.breakage={roof:o.kind==='house'&&!!columnTop(tops,shape,tops.length-1)};
  versions.set(o.breakage,key);
}
function applyField(s,f){
  const team=s.intel?.support;
  s.field.call=team&&f.yaw!==null?{team,yaw:f.yaw}:null;
  s.field.escort=f.escort.map(([x,z,yaw,stride,moving,side,hp,hit,fall])=>({x,z,yaw,stride,moving:!!moving,side,hp,hit,fall}));
  s.field.posts=Object.fromEntries(f.posts.map(([id,x,z,hp,hit,fall])=>[id,{x,z,hp,hit,fall}]));
}

// Apply after the radio state so field.call.team retains its local reference.
// Personal muzzle/tracer effects remain under the crew controller's ownership.
export function applyRange(s,p){
  const r=s.range;
  if(!p||r?.drill||p.combat!==!!r?.combat||!validField(p.field))return false;
  if(!r){
    if(p.units!==undefined)return false;
    applyField(s,p.field);return true;
  }
  if(p.compact!==undefined){
    if(!r.run||p.compact!==true||!list(p.damage,r.objects.length)||!list(p.units,r.objects.length))return false;
    const damage=expandDamage(p.damage);
    const run=readRun(r,p.run);
    if(!damage||!run)return false;
    p={...p,damage,run,units:p.units.map(a=>fullUnit(r,a)),impulses:readFalls(p.impulses,damage.length)};
  }
  if(!validRange(r,p))return false;
  applyField(s,p.field);
  let index=0,impact=0;
  for(const o of r.objects){
    const d=p.damage[index]?.[0]===o.index?p.damage[index++]:null;
    o.hp=d?.[1]??o.max;o.hit=d?.[2]??0;o.fall=d?.[3]??0;o.part=d?.[4]??'';
    if(o.breakage||d?.[5])applyCover(o,d?.[5]);
    if(p.impulses?.[impact]?.[0]===o.index){
      const [,dx,dz,force,seed]=p.impulses[impact++],v=o.death;
      if(!v||v.dx!==dx||v.dz!==dz||v.force!==force||v.seed!==seed)o.death={dx,dz,force,seed};
    }else if(o.death)delete o.death;
  }
  for(const a of p.units){
    const o=r.objects[a[0]];
    const fields=poseOf(o);
    for(let i=0;i<fields.length;i++)o[fields[i]]=a[i+1];
    o.c=Math.cos(o.yaw);o.sn=Math.sin(o.yaw);
    if(o.modules)for(let j=0;j<armor.length;j++)o.modules[armor[j]].hp=a[pose.length+1+j];
  }
  [r.gate.open,r.gate.lift]=p.gate;
  if(r.street){
    r.goalReached=p.goalReached;
    r.mission={...p.mission};if(r.run)r.run=p.run;
  }
  r.ceasefire=p.ceasefire;r.feedback=p.feedback;r.timeout=p.timeout;
  r.warning=p.warning;r.warningTime=p.warningTime;r.hitFlash=p.hitFlash;
  if(r.opposition)r.opposition.time=p.time;
  r.bullets=p.bullets.map(unpackShot);r.incoming=p.incoming.map(unpackShot);
  r.events=p.events.map(([kind,x,y,z,age,scale])=>({kind,x,y,z,age,scale}));
  if(p.craters.length!==(r.craters?.length??0)||p.craters.some(([x,z,size],i)=>{
    const c=r.craters[i];return c.x!==x||c.z!==z||c.size!==size;
  }))r.craters=p.craters.map(([x,z,size])=>({x,z,size}));
  return true;
}
