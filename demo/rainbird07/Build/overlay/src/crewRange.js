// The host owns AI, hits and explosions. Each update stands alone so joining
// mid-battle or missing a frame cannot resurrect a prop or replay damage.
import {settleTime} from './aftermath.js';
import {shell} from './destruction.js';
import {enemyModules} from './enemyArmor.js';

const armor=Object.keys(enemyModules());
const actor=o=>o.kind==='tank'||o.kind==='soldier'||o.kind==='plane';
const pose=['x','y','z','yaw','pitch','roll','turret','elevation','speed','stride','flash','mgFlash','aim','glint'];
const round=x=>Math.round((x??0)*10000)/10000;
const point=p=>[round(p.x),round(p.y),round(p.z)];
const shot=b=>[b.type,...point(b.p),...point(b.v),round(b.age),b.source??-1];
const packUnit=o=>[o.index,...pose.map(k=>round(o[k])),...(o.modules?armor.map(k=>o.modules[k].hp):[])];

// The destruction code only lowers or removes columns. Their footprint,
// original ordering and labels already exist in the local map.
const house=shell(true),wall=shell(false);
const masonry=o=>o.kind==='house'?house:o.kind==='wall'?wall:null;
function columns(o){
  let i=0;
  return masonry(o).map(b=>{
    const next=o.boxes[i];
    if(!next||next[0]!==b[0]||next[4]!==b[4])return 0;
    i++;
    return next[3];
  });
}
function packField(f){
  return {
    yaw:f.call?round(f.call.yaw):null,
    escort:f.escort.map(e=>[round(e.x),round(e.z),round(e.yaw),round(e.stride),+!!e.moving,e.side,e.hp,round(e.hit),round(e.fall)]),
    posts:Object.entries(f.posts).map(([id,e])=>[id,round(e.x),round(e.z),e.hp,round(e.hit),round(e.fall)])
  };
}
export function captureRange(s){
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
  return {
    combat:r.combat,field,damage,...(impulses.length?{impulses}:{}),units:r.objects.filter(actor).map(packUnit),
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
  if(!!r.street!==!!p.street)return false;
  if(r.street&&(p.street!==true||typeof p.goalReached!=='boolean'||!validMission(p.mission)))return false;
  if(!row(p.gate,2)||typeof p.gate[0]!=='boolean'||!unit(p.gate[1])||typeof p.ceasefire!=='boolean'||
    !text(p.feedback)||!text(p.warning)||!num(p.time,0)||!num(p.timeout,0,10)||!num(p.warningTime,0,10)||!unit(p.hitFlash))return false;
  const actors=r.objects.filter(actor);
  if(!row(p.units,actors.length)||!list(p.damage,r.objects.length))return false;
  for(const [i,o] of actors.entries()){
    const a=p.units[i],offset=pose.length+1;
    if(!row(a,offset+(o.modules?armor.length:0))||a[0]!==o.index||!numeric(a,1))return false;
    if(o.modules&&armor.some((k,j)=>!num(a[offset+j],0,o.modules[k].max)))return false;
  }
  let last=-1;
  for(const d of p.damage){
    if(!row(d,6)||!Number.isInteger(d[0])||d[0]<=last||d[0]>=r.objects.length)return false;
    const o=r.objects[last=d[0]],tops=d[5];
    if(!num(d[1],0,o.max)||!unit(d[2])||!unit(d[3])||!text(d[4]))return false;
    if(tops!==null){
      const shape=masonry(o);
      if(!shape||!row(tops,shape.length)||!tops.every((t,i)=>t===0||num(t,shape[i][2],shape[i][3])))return false;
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
  const key=tops.join(',');
  if(versions.get(o.breakage)===key)return;
  const shape=masonry(o);
  o.boxes=[];
  for(let i=0;i<tops.length;i++)if(tops[i]){
    const box=shape[i].slice();box[3]=tops[i];o.boxes.push(box);
  }
  o.breakage={roof:o.kind==='house'&&!!tops.at(-1)};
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
    for(let i=0;i<pose.length;i++)o[pose[i]]=a[i+1];
    o.c=Math.cos(o.yaw);o.sn=Math.sin(o.yaw);
    if(o.modules)for(let j=0;j<armor.length;j++)o.modules[armor[j]].hp=a[pose.length+1+j];
  }
  [r.gate.open,r.gate.lift]=p.gate;
  if(r.street){
    r.goalReached=p.goalReached;
    r.mission={...p.mission};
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
