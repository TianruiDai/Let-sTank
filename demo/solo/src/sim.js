// Shared vehicle state. Times and limits are tuned for an input sandbox, not a simulator.
export const rad=Math.PI/180, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
export const heading=x=>String((Math.round(x/rad)%360+360)%360).padStart(3,'0');
export const ammoName=x=>x==='AP'?'穿甲弹':x==='HE'?'榴弹':'空膛';
const approach=(x,y,d)=>x+clamp(y-x,-d,d);
const fresh=()=>['AP','HE','AP','HE'];
export const workNames={load:'装填',unload:'退弹',repair:'修复履带',refill:'补充弹架'};
export function createSim(notify=()=>{},sound=()=>{},shot=()=>{}){
  const s={}, keys=new Set(), views=Array.from({length:6},()=>[0,0,false]);
  function reset(){
    keys.clear();views.forEach(v=>v.fill(0));
    Object.assign(s,{
      x:0,z:0,yaw:0,speed:0,rpm:0,steer:0,throttle:0,brake:false,engine:false,fault:false,
      turret:0,pitch:-2*rad,seat:0,lights:true,hatch:false,lookX:0,lookY:0,zoom:false,external:false,
      orbit:-2.22,elevation:.18,distance:10.35,time:0,recoil:0,flash:0,gunDelay:0,
      slots:[null,'HE','AP','HE'],slot:0,loaded:true,round:'AP',work:'',progress:0,period:0,
      belt:100,mgDelay:0,mgReload:0,radio:false,channel:3,transmit:false,echo:0
    });
  }
  reset();
  function clear(){keys.clear();s.throttle=s.steer=0;s.brake=true;}
  function seat(n){
    if(n===s.seat||!Number.isInteger(n)||n<0||n>4)return;
    clear();
    views[s.seat]=[s.lookX,s.lookY,s.zoom];
    if(s.seat===1){s.speed=0;}
    s.seat=n;
    [s.lookX,s.lookY,s.zoom]=views[n];

    sound('clunk');
  }
  function start(){
    s.engine=!s.engine;
    if(!s.engine){s.brake=true;keys.clear();}
    sound(s.engine?'start':'clunk');
    if(s.engine&&s.fault)notify('履带故障 · 用左舷工具箱检修');
  }
  function aim(dx,dy){
    if(s.seat===3){
      s.turret=wrap(s.turret+dx);
      s.pitch=clamp(s.pitch+dy,-10*rad,24*rad);
    }else if(s.seat!==0){
      const mx=(s.seat===2?28:63)*rad, my=(s.seat===2?17:24)*rad;
      s.lookX=s.seat===4?wrap(s.lookX+dx):clamp(s.lookX+dx,-mx,mx);
      s.lookY=clamp(s.lookY+dy,s.seat===1?-58*rad:-my,my);
    }
  }
  function operate(work,period){
    if(s.work)return;
    s.work=work;s.period=period;s.progress=0;sound('clunk');
  }
  function select(n){
    if(s.work||n<0||n>3)return;
    s.slot=n;sound('switch');
  }
  function breech(){
    if(s.work)return;
    if(s.loaded){
      if(s.slots.every(Boolean))return notify('弹架已满 · 先去右舷试射');
      if(s.slots[s.slot])s.slot=s.slots.indexOf(null);
      operate('unload',.85);
    }else if(s.slots[s.slot]){
      operate('load',1.15);
    }else notify(s.slots.some(Boolean)?'先点选一枚炮弹':'弹架已空 · 点击弹架底座补满');
  }
  function maintenance(){
    if(s.work)return;
    if(!s.fault){
      s.fault=true;s.speed=0;sound('jam');notify('已模拟断履带 · 再点工具箱修复');
    }else operate('repair',2.5);
  }
  function workDone(){
    const {work,slot,slots}=s;
    if(work==='load'){
      s.loaded=true;s.round=slots[slot];slots[slot]=null;
      notify(ammoName(s.round)+'已入膛'+(s.seat===3?'':' · 右舷可试射'));
    }
    if(work==='unload'){slots[slot]=s.round;s.round=null;s.loaded=false;notify('已退弹');}
    if(work==='repair'){s.fault=false;notify(s.seat===1?'履带已修复':'履带已修复 · 可以开车了');}
    if(work==='refill'){s.slots=s.slots.map((round,i)=>round??fresh()[i]);notify('弹架已补满');}
    s.work='';s.progress=0;sound('latch');
  }
  function fire(){
    if(s.work==='load'||s.work==='unload')return notify('炮闩开启 · 等待操作完成');
    if(!s.loaded)return notify('空膛 · 到左舷选弹，点击炮闩装填');
    if(s.gunDelay>0)return;
    s.recoil=1;s.gunDelay=.6;
    shot(s,'main');sound('main');s.round=null;s.loaded=false;
    if(!s.slots[s.slot]&&s.slots.some(Boolean))s.slot=s.slots.findIndex(Boolean);
  }
  function machineGun(){
    if(s.mgReload>0||s.mgDelay>0)return;
    if(s.belt<=0)return;
    s.belt--;s.flash=1;s.mgDelay=.105;shot(s,'mg');sound('mg');
    if(!s.belt)notify('弹带用尽 · 按 R 换带');
  }
  function radioTest(){
    if(!s.radio){s.radio=true;sound('switch');}
    s.transmit=true;s.echo=1.55;sound('radio');
  }
  function recenter(){
    if(s.external){s.orbit=-2.22;s.elevation=.18;s.distance=10.35;}
    else if(s.seat===3){s.turret=0;s.pitch=-2*rad;}
    else{s.lookX=s.lookY=0;}
  }
  function press(code){
    if(keys.has(code))return;
    if(code.startsWith('Digit')||code.startsWith('Numpad'))return;
    if(code==='KeyV'){s.external=!s.external;sound('switch');return;}
    if(code==='KeyC'){recenter();return;}
    if(code==='KeyZ'&&s.seat>1&&!s.external){s.zoom=!s.zoom;sound('switch');return;}
    if(s.seat===1){
      if(code==='KeyE'){start();return;}
      if(['KeyW','KeyA','KeyS','KeyD'].includes(code)){
        if(s.fault)return notify('履带故障 · 左舷工具箱可修复');
        if(!s.engine)start();
        s.brake=false;
      }
    }
    keys.add(code);
    if(s.seat===2){
      if(code==='Space')machineGun();
      if(code==='KeyR')use('belt');
    }
    if(s.seat===3){
      if(code==='Space')fire();

    }
    if(s.seat===4){
      if(code==='KeyE')use('power');
      if(code==='KeyQ'||code==='KeyR')use('channel',code==='KeyQ'?-1:1);
      if(code==='Space')use('mic');
      if(code==='KeyF')use('align');
    }
  }
  // Only callers that have resolved a nearby mesh may start these actions.
  function use(id,direction=1){
    if(id==='ignition')start();
    if(id==='power'){s.radio=!s.radio;s.echo=0;s.transmit=false;sound('switch');}
    if(id==='channel'){
      s.channel=(s.channel+(direction<0?9:1))%10;s.echo=0;s.transmit=false;sound('switch');
    }
    if(id==='mic')radioTest();
    if(id==='align'){
      s.turret=wrap(s.turret+s.lookX);
      s.pitch=clamp(s.lookY,-10*rad,24*rad);s.lookX=0;
      sound('clunk');notify('炮塔已对准观察方向');
    }
    if(id==='lamp'){s.lights=!s.lights;sound('switch');}
    if(id==='hatch'){s.hatch=!s.hatch;sound('clunk');}
    if(id==='fire')fire();
    if(id==='traverse'){s.turret=wrap(s.turret+.10*direction);sound('switch');}
    if(id==='elevate'){s.pitch=clamp(s.pitch+.025*direction,-10*rad,24*rad);sound('switch');}
    if(id==='belt'&&!s.mgReload){
      if(s.belt===100)notify('弹带已满');else{s.mgReload=1.4;sound('clunk');}
    }
    if(/^slot[0-3]$/.test(id))select(Number(id[4]));
    if(id==='breech')breech();
    if(id==='rack'&&!s.work){
      if(s.slots.every(Boolean))notify('弹架已满');
      else operate('refill',1.2);
    }
    if(id==='tools')maintenance();
  }
  function tick(dt){
    s.time+=dt;
    const k=code=>+keys.has(code), axis=(l,r)=>k(r)-k(l);
    const turn=axis('KeyA','KeyD'),power=axis('KeyS','KeyW');
    s.steer=s.seat===1?turn:0;s.throttle=s.seat===1?power:0;
    s.brake=s.seat!==1||!s.engine||s.fault||!!k('Space');
    if(s.brake)s.speed=approach(s.speed,0,dt*14);
    else{
      const target=power>0?11:power<0?-4:0;
      s.speed=approach(s.speed,target,dt*(!power?2.4:s.speed*power<0?7:3.3));
      s.yaw=wrap(s.yaw+dt*turn*(.56-.014*Math.abs(s.speed)));
    }
    s.rpm=approach(s.rpm,s.engine?650+Math.abs(s.speed)*145+(s.throttle?230:0)+(s.steer?120:0):0,dt*2450);
    s.x+=Math.sin(s.yaw)*dt*s.speed;s.z-=Math.cos(s.yaw)*dt*s.speed;
    if(s.seat!==0){
      const rate=(s.zoom && !s.external ? .25 : 1)*(s.seat===4?1.35:s.seat===2?.55:.75);
      const dx=clamp(axis('ArrowLeft','ArrowRight')+(s.seat===1?0:turn),-1,1);
      const dy=clamp(axis('ArrowDown','ArrowUp')+(s.seat===1?0:power),-1,1);
      aim(dx*dt*rate,dy*dt*rate*.57);
    }
    s.recoil=Math.max(0,s.recoil-dt*2.6);
    s.flash=Math.max(0,s.flash-dt*12);
    s.gunDelay=Math.max(0,s.gunDelay-dt);
    s.mgDelay=Math.max(0,s.mgDelay-dt);
    if(s.mgReload>0){
      s.mgReload=Math.max(0,s.mgReload-dt);
      if(!s.mgReload){s.belt=100;sound('latch');}
    }
    if(s.seat===2&&k('Space'))machineGun();
    if(s.echo>0){
      s.echo=Math.max(0,s.echo-dt);
      if(s.transmit&&s.echo<.9){s.transmit=false;if(s.radio)sound('reply');}
    }
    if(s.work){
      s.progress+=dt/s.period;
      if(s.progress>=1)workDone();
    }
  }
  return {s,keys,press,release:code=>keys.delete(code),clear,seat,use,select,breech,maintenance,aim,tick,reset};
}
