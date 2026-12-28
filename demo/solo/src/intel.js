// North is -Z, east is +X. Coordinates stay in the world when the tank moves.
export const stations=[
  ['灯塔','西北哨所',-99,-92,50], ['山雀','北侧林缘',-20,-110,51],
  ['松针','东北高地',75,-99,50], ['红狐','前沿草甸',19,-34,44],
  ['猎犬','东侧田埂',91,-16,55], ['灰鸽','东南路口',101,81,54],
  ['白桦','南部营地',27,111,51], ['野牛','西南前哨',-77,96,50],
  ['橡树','西侧洼地',-108,8,54], ['隼鸟','西侧坡地',-37,28,48]
].map(([name,sector,x,z,radius],id)=>({id,name,sector,x,z,radius}));

const desertSectors=['西北哨所','北侧沙脊','东北高地','绿洲机场','东部荒漠','东南路口','南部营地','西南前哨','西侧洼地','西部沙谷'];
export const sectorName=(s,u)=>s.range?desertSectors[u.id]:u.sector;
export function createIntel(){
  return {known:[],listen:0,pending:null,support:null,reply:'',until:0};
}
export const channelName=id=>'CH '+String(id).padStart(2,'0');
export const stationRange=(s,u)=>Math.round(Math.hypot(s.x-u.x,s.z-u.z));
export function signal(s){
  const u=stations[s.channel];
  return channelName(s.channel)+' · '+u.name+'班　'+sectorName(s,u)+' / '+stationRange(s,u)+' m';
}

export function radioNet(s,notify,sound){
  function tune(){
    const i=s.intel;
    i.pending=null;i.reply='';i.until=0;i.listen=0;
    s.transmit=false;s.echo=0;
    if(!s.radio)return;
    if(!i.known.includes(s.channel))i.listen=1.15;
    else {i.reply=signal(s); i.until=s.time+3;}
  }
  function call(){
    if(!s.radio){s.radio=true;sound('switch');}
    if(s.transmit)return;
    const i=s.intel;
    i.listen=0;
    const linked=i.known.includes(s.channel);
    if(linked&&i.support&&!i.support.arrived){
      notify(stations[i.support.id].name+'班正在赶来，约 '+Math.ceil(i.support.eta)+' 秒');return;
    }
    if(linked&&i.support?.arrived&&stationRange(s,i.support)<12&&s.field.escort.some(e=>e.hp>0)){
      notify(stations[i.support.id].name+'班已在车旁掩护');return;
    }
    s.transmit=true;s.echo=1.55;
    i.pending=linked?'backup':'report';
    sound('radio');
    notify((linked?'请求增援 · ':'请求通报 · ')+stations[s.channel].name+'班',.65);
  }
  function confirm(kind){
    const i=s.intel,u=stations[s.channel];
    if(kind==='backup'){
      // Meet at a fixed rally point outside the hull, never teleport with it.
      const dx=u.x-s.x,dz=u.z-s.z,d=Math.hypot(dx,dz);
      const tx=s.x+(d?dx/d:1)*5.8,tz=s.z+(d?dz/d:0)*5.8;
      const duration=Math.max(2,Math.hypot(u.x-tx,u.z-tz)/4.8);
      i.support={id:u.id,x:u.x,z:u.z,tx,tz,eta:duration,duration,arrived:false};
      i.reply=u.name+'班 · 收到，约 '+Math.ceil(duration)+' 秒抵达呼叫点';
    }else{
      if(!i.known.includes(u.id))i.known.push(u.id);
      i.reply=signal(s);
    }
    i.until=s.time+4;
    sound(kind==='listen'?'tuned':'reply'); notify(i.reply+(kind==='backup'?'':'　M 查看'),3.4);
  }
  function step(dt){
    const i=s.intel;
    if(s.radio&&i.listen>0){
      i.listen=Math.max(0,i.listen-dt);
      if(i.listen===0)confirm('listen');
    }
    if(s.echo>0){
      s.echo=Math.max(0,s.echo-dt);
      if(s.transmit&&s.echo<.9){
        s.transmit=false;
        if(s.radio&&i.pending)confirm(i.pending);
        i.pending=null;
      }
    }
    const team=i.support;
    if(team&&!team.arrived){
      const u=stations[team.id];
      team.eta=Math.max(0,team.eta-dt);
      const t=1-team.eta/team.duration;
      team.x=u.x+(team.tx-u.x)*t;team.z=u.z+(team.tz-u.z)*t;
      if(team.eta===0){
        team.arrived=true;notify(u.name+'班已抵达呼叫点 · 就位掩护',3);sound('reply');
      }
    }
  }
  return {tune,call,step};
}
