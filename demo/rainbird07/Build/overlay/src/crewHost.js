import {normalizeBird} from './profile.js';
import {constrainLean} from './combatFeel.js';
import {tickRun,transmit,runEnded} from './escapeMission.js';
import {salvage,initCrew,crisis} from './escapeSupply.js';
const safelyCarried=n=>Number.isInteger(n)&&n>=0;
import {propMotion} from './propMotion.js';
import {member} from './cast.js';
// One simulation owns the vehicle. Member simulations borrow those fields
// by reference and only advance their own sight, hands, health and inventory.
import {createSim,clamp,wrap} from './sim.js';
import {stepOpposition} from './opposition.js';
import {captureRange} from './crewRange.js';
import {footPosition,nearGate,toggleGate,restoreScene,enterBellfoundry,enterEscape} from './range.js';
import {tickStreetMission} from './streetMission.js';
import {toggleOptic,isGun,rackGuns,slotCount} from './kit.js';
import {isRound} from './cargo.js';
import {parts} from './modules.js';

export const seatNames=['自由走动','驾驶员','机枪手','炮手','车长'];
export const mapNames={escape:'国王大道 · 北岸撤离',street:'国王大道',battle:'北非交战',africa:'北非试验场',empty:'空白沙地'};
// Four personal pockets and four shared rack weapons. Reject old six-pocket peers.
export const protocol=19;
// An additive identity field. A v0.17 peer omitted it and used the first
// local model. Only these IDs may cross the network, never a path or URL.
export const crewCharacter=(value='player')=>member(value)?value:'crew';
export const hullFields=('x z yaw speed rpm steer throttle brake engine fuel cans modules faultSide lights hatch hatchTime time bowYaw bowPitch turret pitch recoil flash gunDelay belt mgDelay mgReload loaded round slots loose radio channel transmit echo intel').split(' ');
const linked=[...hullFields,'field','range','handling','damage','hullHP','fault','drive','weapons','itemSeq','woundCrew','crewActors','combatLive'];
const individual=('pack seat hp hurt fireCue bandage holding motion extension loadingTime slot work period progress repairId melee lookX lookY zoom drill').split(' ');
const inputs=/^(?:Key[WASDERQZCF]|Space|Arrow(?:Left|Right|Up|Down))$/;
const command=/^(?:openHatch|hatch|lamp|ignition|fire|belt|power|channel|align|mic|tools|wrench|loose\d{1,6}|canA|canB|canRack|filler|resupply|slot[0-3]|breech|rack|ammo|mag|traverse|elevate)$/;
const stationByDevice={ignition:1,belt:2,fire:3,traverse:3,elevate:3,power:4,channel:4,mic:4};
const pick=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,obj[k]]));
const open=actor=>actor.s.external&&!actor.s.climb;
const number=(x,max=10)=>Number.isFinite(x)?clamp(x,-max,max):0;
export const label=x=>typeof x==='string'?x.replace(/[^\p{L}\p{N}_ -]/gu,'').trim().slice(0,12):'';
export function rebase(p,old,next){
  // Keep a dismounted player at the same world position as the hull moves.
  const c=Math.cos(old.yaw),d=Math.sin(old.yaw),u=Math.cos(next.yaw),v=Math.sin(next.yaw);
  const x=old.x-next.x+c*p.x-d*p.z,z=old.z-next.z+d*p.x+c*p.z;
  p.x=u*x+v*z;p.z=u*z-v*x;p.yaw=wrap(p.yaw+old.yaw-next.yaw);
}
function cleanPose(p,outside){
  if(!p||!['x','y','z','pitch','yaw'].every(k=>Number.isFinite(p[k])))return;
  const limit=outside?1280:4;
  return {x:number(p.x,limit),z:number(p.z,limit),y:clamp(p.y,.15,6),
    yaw:number(p.yaw,7),pitch:number(p.pitch,1.54),stride:number(p.stride,1e6),
    airborne:!!p.airborne,moveSpeed:number(p.moveSpeed,6),slide:number(p.slide||0,1),lean:number(p.lean||0,1)};
}

export function createCrewHost(map='battle'){
  if(!Object.hasOwn(mapNames,map))throw Error('unknown crew map');
  const members=new Map(),effects=[];
  function sound(name,source,who){
    if(effects.length<24)effects.push(source&&Number.isFinite(source.x)&&Number.isFinite(source.z)?
      ['spatial',name,+source.x.toFixed(2),+source.z.toFixed(2),who]:name);
  }
  function shot(state,kind,line){if(effects.length<24)effects.push([kind,line]);}
  const tank=createSim(()=>{},sound,shot),ship=tank.s;
  const escape=map==='escape',street=escape||map==='street';
  tank.reset(map!=='empty',street||map==='battle');
  if(escape)enterEscape(ship);else if(street)enterBellfoundry(ship);
  if(ship.range){
    // enterBellfoundry already took the first AP shell out of the rack.
    if(!ship.loaded){ship.round=ship.slots[0];ship.slots[0]=null;ship.loaded=true;}
    ship.range.ceasefire=!!ship.range.combat;
  }
  const all=()=>Array.from(members.values());
  const online=()=>all().filter(p=>p.online);
  const mission=(dt,active=online())=>{
    if(street)(escape?tickRun:tickStreetMission)(ship,active.map(p=>p.s),dt);
  };
  if(street)mission(0);
  const atSeat=n=>all().find(p=>p.online&&p.s.seat===n);
  const others=p=>all().filter(q=>q!==p);
  const occupied=(p,item)=>others(p).some(q=>q.s.holding===item||q.s.kit.slots.includes(item));
  const working=work=>all().some(p=>p.s.work===work);
  function note(p,text){if(text)p.notice=text;}
  ship.woundCrew=amount=>{
    for(const p of members.values())if(!p.s.external&&!p.s.climb)p.sim.health.hurt(amount);
  };
  function join(id,name,character,bird){
    if(members.has(id)){
      const p=members.get(id);p.online=true;p.away=0;p.idle=0;p.seq=0;return p;
    }
    if(members.size>=4)return null;
    const color=[0,1,2,3].find(i=>!all().some(p=>p.color===i));
    const p={id,bird:bird||escape?normalizeBird(bird):undefined,name:label(name)||('车组 '+(color+1)),character:crewCharacter(character),color,online:true,idle:0,away:0,seq:0,
      view:{x:-.41+color*.2,y:1.36,z:.74,yaw:0,pitch:-.29},notice:'',personal:[]};
    const notify=msg=>note(p,msg);
    const audio=(name,point)=>{
      if(name==='shellHit'||name==='steelHit'||name==='blast')return sound(name,point);
      if(rackGuns.includes(name)){
        p.shooting=.13;
        return sound(name,footPosition(p.s),id);
      }
      if(['main','mg','start','blast','radio','incoming','lock','latch'].includes(name))sound(name);
      else if(p.personal.length<8)p.personal.push(name);
    };
    p.sim=createSim(notify,audio,shot);
    const s=p.s=p.sim.s;
    s.crewMember=true;
    for(const key of linked)Object.defineProperty(s,key,{get:()=>ship[key],set:v=>{ship[key]=v;}});
    for(const key of ['main','mg','heat'])Object.defineProperty(s.kick,key,{get:()=>ship.kick[key],set:v=>{ship.kick[key]=v;}});
    if(escape)initCrew(s);
    members.set(id,p);return p;
  }
  function quiet(p){
    p.s.automatic=false;p.sim.clear();p.sim.kit.cancel();
    if(p.s.seat===1){ship.brake=true;ship.speed=0;}
  }
  function disconnect(id,permanent=false){
    const p=members.get(id);if(!p)return;
    quiet(p);p.online=false;p.away=0;p.s.climb=null;
    if(p.s.seat)p.sim.seat(0);
    if(!permanent)return;
    // Unique items return to their hooks. A carried shell cannot disappear.
    for(const item of [p.s.holding,...p.s.kit.slots]){
      if(!isRound(item))continue;
      const i=ship.slots.indexOf(null);
      if(i>=0)ship.slots[i]=item;
      else ship.loose.push({x:-.55,y:.052,z:.52,id:'loose'+(++ship.itemSeq),type:item});
    }
    if(escape&&safelyCarried(p.s.pack))delete ship.range.run.looted[p.s.pack];
    members.delete(id);
  }
  function pose(p,m){
    const s=p.s,v=cleanPose(m.v,false),body=cleanPose(m.o,true);
    if(v)p.view=v;
    if(!s.seat){
      // The actual climb animation runs locally. A change of side is only
      // accepted during a transit through an open, stationary hatch.
      if(!s.climb&&m.c&&ship.hatch&&s.hp&&s.pack==null&&!s.bandage&&!s.work&&!s.holding&&Math.abs(ship.speed)<.05){
        s.climb=true;p.sim.kit.cancel();
      }
      if(s.climb&&body&&!!m.e!==s.external){
        s.external=!!m.e;
        if(!s.external)s.kit.active=-1;
        else if(!isGun(s.kit.slots[s.kit.active]))s.kit.active=s.kit.slots.findIndex(isGun);
        if(s.external&&s.kit.slots.includes('wrench')&&ship.fault)s.kit.active=-1;
      }
      if(!m.c)s.climb=null;
      if(s.external&&body){
        if(Array.isArray(m.h)&&m.h.length===3&&m.h.every(Number.isFinite)&&!s.climb){
          // Client interpolation accumulates whole turns. Clipping the hull
          // angle would rotate the dismounted player around the tank.
          rebase(body,{x:number(m.h[0],500),z:number(m.h[1],500),yaw:wrap(m.h[2])},ship);
        }
        s.outdoor=body;
        if(body.lean)body.lean=constrainLean(s,body.lean);
      }
    }
    const free=s.external&&!s.climb&&s.hp>0&&!s.bandage&&!s.melee;
    s.automatic=!!m.auto&&free;
    s.kit.aiming=!!m.scope&&free;
    s.emote=['happy','salute','angry','shock','sad','wink'].includes(m.face)?m.face:'idle';
    s.emoteTime=s.emote==='idle'?0:Math.max(0,number(m.faceLeft??3,3));
    if(!s.emoteTime)s.emote='idle';
    if(m.dx||m.dy)p.sim.aim(number(m.dx,1.2),number(m.dy,1.2));
  }
  function station(p,n){
    const {s,sim}=p;
    if(!Number.isInteger(n)||!seatNames[n]||s.climb||s.external||s.work||s.motion||s.holding||s.bandage||!s.hp)return;
    if(n&&s.seat)return;
    if(n&&atSeat(n))return note(p,seatNames[n]+'已由 '+atSeat(n).name+' 操作');
    if(n===1&&all().some(q=>q.s.climb))return note(p,'等队友通过舱盖');
    sim.seat(n);
    if(n===2){s.lookX=s.bowYaw;s.lookY=s.bowPitch;}
    if(n===1)s.lookX=s.lookY=0;
  }
  function use(p,id,dir){
    const {s,sim}=p;
    if(typeof id!=='string'||(!command.test(id)&&!rackGuns.includes(id))||s.external||s.climb)return;
    const target=Object.hasOwn(stationByDevice,id)&&stationByDevice[id];
    if(target&&atSeat(target)&&atSeat(target)!==p)return note(p,'该设备有队友正在操作');
    if(id==='align'&&atSeat(3))return note(p,'炮手正在控制炮塔');
    if(id==='hatch'&&(Math.abs(ship.speed)>.05||all().some(q=>q.s.external||q.s.climb)))return note(p,'停车并等队友回舱后再关盖');
    if((id==='wrench'||id==='canA'||id==='canB'||isGun(id))&&occupied(p,id))
      return note(p,'这件装备在队友手上');
    if((id==='breech'||id==='fire')&&working('load'))return note(p,'队友正在装填');
    if(id==='filler'&&working('refuel'))return note(p,'队友正在加油');
    if(id==='tools'&&!s.holding&&p.id!=='host')return note(p,'只有房主能触发故障演练');
    if(id.startsWith('slot')&&working('refill'))return note(p,'弹架正在补给');
    if(id==='rack'&&(working('refill')||others(p).some(q=>isRound(q.s.holding)||q.s.kit.slots.some(isRound))))return note(p,'先收好队友手里的弹药');
    if(id==='resupply'&&['canA','canB'].some(t=>occupied(p,t)))return note(p,'请队友先放回油桶');
    sim.use(id,Number.isFinite(dir)?clamp(dir,-1,1):1);
  }
  function act(p,[op,a,b]){
    const {s,sim}=p;
    if(op==='clear')return quiet(p);
    if(op==='up'&&typeof a==='string')return sim.release(a);
    if(runEnded(ship))return;
    if(op==='seat')return station(p,a);
    if(escape&&['report','salvage','crisis'].includes(op)){
      if(!s.hp||s.climb||s.work||s.motion||s.bandage||s.melee)return;
      if(op==='report')return transmit(s,text=>note(p,text),sound,a??0,p.color);
      return ({salvage,crisis})[op](s,text=>note(p,text),sound);
    }
    if(op==='bandage')return a?sim.health.start():sim.health.stop();
    if((!s.hp||s.bandage||s.climb)&&!(street&&op==='cease'))return;
    switch(op){
      case 'down':
        if(typeof a!=='string'||!inputs.test(a))break;
        if(s.seat===3&&working('refill')&&['KeyR','KeyF'].includes(a))break;
        if(s.seat===3&&working('load')&&['KeyR','KeyF','Space'].includes(a))break;
        if(s.seat===4&&a==='KeyF'&&atSeat(3))break;
        if(s.seat===1&&(all().some(q=>q.s.climb)||a==='KeyF'))break;
        if(s.seat||s.external&&a==='KeyF')sim.press(a);break;
      case 'use':use(p,a,b);break;
      case 'select':sim.kit.select(a);break;
      case 'return':{
        if(s.external||!Number.isInteger(a)||a<0||a>=slotCount)break;
        const item=s.kit.slots[a];
        if(item!=='mag'&&!rackGuns.includes(item))break;
        s.kit.active=a;sim.kit.putAway();break;
      }
      case 'optic':if(s.external)toggleOptic(s);break;
      case 'trigger':sim.kit.trigger();break;
      case 'reload':sim.kit.reload();break;
      case 'interrupt':sim.kit.interrupt();break;
      case 'cancelKit':sim.kit.cancel();break;
      case 'repair':if(a)sim.repair.begin();else sim.repair.cancel();break;
      case 'shove':sim.hands.shove(number(a,160));break;
      case 'cancelLoad':sim.hands.cancel();break;
      case 'cancelFuel':sim.fuel.cancel();break;
      case 'drop':if(a&&Number.isFinite(a.x)&&Number.isFinite(a.z))sim.hands.drop({x:number(a.x,1.2),y:number(a.y,.5),z:number(a.z,2),fixed:!!a.fixed});break;
      case 'gate':if(nearGate(s))toggleGate(s);break;
      case 'fit':if(typeof a==='string'&&typeof b==='string'&&Object.hasOwn(parts,a))sim.fit(a,b);break;
      case 'practiceHit':if(!escape&&p.id==='host'&&typeof a==='string'&&Object.hasOwn(parts,a))sim.hit(a,number(b,150));break;
      case 'maintenance':if(!escape&&p.id==='host')sim.maintenance();break;
      case 'cease':
        if(p.id==='host'&&ship.range?.combat&&!ship.range.run?.failed&&!ship.range.goalReached){
          const r=ship.range;r.ceasefire=!r.ceasefire;r.incoming.length=0;r.warning='';r.warningTime=0;
          if(!r.ceasefire)r.opposition.grace=3;
        }break;
      case 'restore':
        if(p.id==='host'&&ship.range&&!escape){
          if(all().some(q=>q.s.external||q.s.climb)||!restoreScene(ship))note(p,'复原前先全员回车、移开坦克');
          else {mission(0);note(p,'战场已复原');}
        }break;
    }
  }
  function input(id,m){
    const p=members.get(id);
    if(!p?.online||!Number.isSafeInteger(m?.seq)||m.seq<=p.seq||!Array.isArray(m.ops)||m.ops.length>32)return;
    p.seq=m.seq;p.idle=0;
    // The commander may already be beneath the lid. Leaving the seat,
    // opening the hatch and starting the climb can share a single packet.
    // Reserve it immediately so a driver cannot move before the next pose.
    const startClimb=m.c&&!p.s.climb;
    if(!startClimb)pose(p,m);
    for(const op of m.ops)if(Array.isArray(op)&&op.length<4)act(p,op);
    if(startClimb)pose(p,m);
  }
  function stations(dt,prev){
    for(const p of members.values()){
      // A temporarily disconnected player keeps their world position but
      // does not occupy a seat, fight or contribute to an objective.
      if(open(p))rebase(p.s.outdoor,prev,ship);
      if(!p.online)continue;
      p.sim.crewStep(dt);
      if(p.shooting)p.shooting=Math.max(0,p.shooting-dt);
      if(!p.s.hp&&p.s.seat)p.sim.seat(0);
    }
  }
  function opposition(dt){
    const people=ship.crewActors.filter(a=>a.s.hp&&!a.s.climb);
    const exposed=people.filter(open),gunner=people.find(a=>a.s.seat===3);
    const period=Math.floor(ship.time/6);
    const target=exposed.length&&(!gunner||period%2)?exposed[Math.floor(period/2)%exposed.length]:gunner||people[0];
    if(target)stepOpposition(target.s,dt,{hit:tank.hit,hurt:target.health.hurt,sound});
  }
  function tick(dt){
    for(const p of members.values()){
      if(!p.online){if((p.away+=dt)>12)disconnect(p.id,true);continue;}
      if((p.idle+=dt)>1.15&&(p.sim.keys.size||p.s.automatic))quiet(p);
    }
    const active=online();
    ship.crewActors=active.map(p=>p.sim);
    const driver=atSeat(1);
    tank.keys.clear();
    if(driver&&!active.some(p=>p.s.climb))for(const key of driver.sim.keys)tank.keys.add(key);
    ship.seat=driver?1:0;ship.combatLive=!!ship.range?.combat;
    const before=ship.turret;
    tank.tick(dt,{stations,opposition,repeatMG:lag=>atSeat(2)?.sim.repeatMG(lag)});
    mission(dt,active);
    const commander=atSeat(4);
    if(commander)commander.s.lookX=wrap(commander.s.lookX+before-ship.turret);
  }
  function snapshot(){
    const roster=all().map(({id,name,character,bird,color,view,s,online,shooting})=>({
      id,name,character,bird,color,online,view,seat:s.seat,climb:!!s.climb,external:s.external,outdoor:s.outdoor,
      hp:+!!s.hp,...(escape?{wounded:s.hp<100,pack:s.pack}:{}),emote:s.emote,emoteTime:s.emoteTime,holding:s.holding,...propMotion(s),shot:!!shooting}));
    const common={kind:'state',version:protocol,map,roster,world:pick(ship,hullFields),
      range:captureRange(ship,true),fx:ship.field.effects,audio:effects.splice(0)};
    return id=>{
      const p=members.get(id),s=p.s;
      const {ammo,delay,aiming,...kit}=s.kit;
      const me={...pick(s,individual),kit,kick:s.kick};
      const claimed=others(p).flatMap(q=>[q.s.holding,...q.s.kit.slots])
        .filter(x=>isGun(x)||['wrench','canA','canB'].includes(x));
      const packet={...common,me,claimed,ack:p.seq,notice:p.notice,ear:p.personal.splice(0)};
      p.notice='';return packet;
    };
  }
  return {join,disconnect,input,tick,snapshot,members,tank};
}
