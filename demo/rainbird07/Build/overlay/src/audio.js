import {battleBank} from './battleAudio.js';
import {frontSound} from './frontSound.js';
// Mechanical effects only. All sounds are local, no microphone or network.
export function createAudio(){
  let ctx,weather,bus,noise,engine,engineGain,treads,treadGain,traverse,traverseGain,armour,bank,listener,head,muted=false;
  function connect(source,gain,cutoff){
    const f=ctx.createBiquadFilter(),g=ctx.createGain();f.frequency.value=cutoff;
    source.connect(f);f.connect(g);g.connect(bus);g.gain.value=gain;return g;
  }
  function wake(){
    if(muted)return;
    try{
      if(!ctx){
        ctx=new (window.AudioContext||window.webkitAudioContext)();
        const limiter=ctx.createDynamicsCompressor();
        // Keep the initial impact distinct from its tail, with a soft ceiling
        // even if several shots and a collision arrive in one host packet.
        limiter.threshold.value=-13;limiter.knee.value=8;limiter.ratio.value=12;
        limiter.attack.value=.002;limiter.release.value=.19;
        const ceiling=ctx.createWaveShaper();
        ceiling.curve=Float32Array.from({length:1025},(_,i)=>.96*Math.tanh((i-512)/485));
        bus=ctx.createGain();bus.gain.value=.6;bus.connect(limiter);limiter.connect(ceiling);ceiling.connect(ctx.destination);
        noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
        const d=noise.getChannelData(0);
        for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
        weather=frontSound(ctx,noise,bus);armour=armourSounds(ctx,bus,d);bank=battleBank(ctx,bus);
        engine=ctx.createOscillator();engine.type='sawtooth';engine.frequency.value=38;
        engineGain=connect(engine,0,155);engine.start();
        treads=ctx.createBufferSource();treads.buffer=noise;treads.loop=true;treadGain=connect(treads,0,510);treads.start();
        traverse=ctx.createOscillator();traverse.type='triangle';
        traverseGain=connect(traverse,0,470);traverse.start();
      }
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    }catch{muted=true;}
  }
  function pulse(freq,end,length,level,cutoff,delay=0){
    const t=ctx.currentTime+delay,src=freq?ctx.createOscillator():ctx.createBufferSource();
    if(freq){src.frequency.setValueAtTime(freq,t);src.frequency.exponentialRampToValueAtTime(end,t+length);}
    else src.buffer=noise;
    const g=connect(src,0,cutoff);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+length);
    src.start(t);src.stop(t+length+.01);
  }
  function play(name,point){
    if(muted||!ctx)return;
    const hiss=(len,vol,cutoff,delay)=>pulse(0,0,len,vol,cutoff,delay);
    const sampled=bank?.(name,point,listener,head);
    if(sampled&&(point||name.startsWith('enemy'))){
      if(name==='hullStrike')pulse(92,25,.49,.71,240);
      return;
    }
    if(name==='slide'){
      hiss(.51,.26,1900);hiss(.37,.16,740,.15);pulse(107,43,.31,.16,180);
      for(const t of [.05,.145,.184,.36])hiss(.071,.105,3100,t);
    }else if(name==='shellHit'||name==='steelHit'||name==='hullStrike'){
      pulse(110,27,.48,.72,280);hiss(.32,.61,3000);
      if(name!=='shellHit')pulse(925,410,.27,.107,1650,.028);
    }else if(name==='step'){hiss(.16,.14,780);pulse(145,50,.13,.064,220);}
    else if(name==='ratchet'){
      for(const t of [0,.051,.103]){
        hiss(.047,.10,4200,t);pulse(1040,520,.036,.04,2100,t);
      }
      pulse(285,97,.11,.095,900,.15);
    }else if(name==='main'){
      armour.cannon();
    }else if(name==='enemyGun'){
      hiss(.32,.64,1500);pulse(124,29,.62,.54,255);hiss(1.14,.32,450,.08);
    }else if(name==='enemyBurst'){
      hiss(.125,.2,2400);pulse(182,76,.105,.105,450);
    }else if(name==='enemyRifle'||name==='enemySniper'){
      const sharp=name==='enemySniper';
      hiss(.12,sharp?.68:.33,sharp?4400:2100);pulse(250,66,.18,sharp?.37:.14,540);
      hiss(.7,sharp?.25:.09,740,.08);
    }else if(name==='flyby'){
      pulse(93,192,1.29,.19,550);pulse(173,58,2.12,.3,435,.93);
      hiss(2.3,.36,850,.81);
    }else if(name==='incoming'){
      pulse(124,56,.21,.45,390);hiss(.17,.51,3500);pulse(667,260,.19,.14,1200,.04);
    }else if(name==='blast'){
      pulse(103,25,.71,.82,342);hiss(.57,1.1,2570);hiss(1.53,.8,610,.04);
    }else if(name==='crash'){
      for(const t of [0,.063,.15,.27])hiss(.25,.49,1040+t*5000,t);
      pulse(110,46,.37,.27,260);
    }else if(name==='slash'){
      hiss(.105,.12,1850);hiss(.15,.49,3580,.093);hiss(.19,.24,1360,.134);
    }else if(name==='knifeHit'){
      hiss(.095,.62,2700);pulse(214,64,.16,.42,800);pulse(1580,530,.12,.086,2300,.01);
    }else if(name==='cloth'){
      hiss(.17,.09,1370);hiss(.085,.065,3450,.13);
    }else if(name==='magSeat'){
      hiss(.065,.27,3700);pulse(360,114,.085,.15,1250);
      hiss(.04,.16,5300,.046);
    }else if(name==='hitConfirm'||name==='killConfirm'){
      hiss(.035,.19,5700);pulse(1780,1120,.055,.046,2900);
      if(name==='killConfirm'){hiss(.056,.23,2820,.038);pulse(498,128,.094,.12,1190,.042);}
    }else if(name==='pistol'){
      hiss(.023,.74,8200);hiss(.056,.16,3650,.073);
      hiss(.16,.95,4800);pulse(247,46,.23,.6,720);hiss(.46,.22,1300,.07);
    }else if(name==='pistol2'){
      hiss(.028,.78,7500);hiss(.106,1.13,5400);pulse(185,37,.35,.83,490);hiss(.62,.52,960,.037);
      hiss(.085,.22,3400,.105);pulse(770,150,.07,.16,1800,.115);
    }else if(name==='smg'){
      hiss(.017,.50,7100);hiss(.22,.083,1450,.071);hiss(.083,.61,3950);pulse(212,49,.136,.42,700);hiss(.075,.20,5300,.045);
    }else if(name==='rifle'){
      hiss(.035,.71,8500);hiss(.19,1.18,5100);pulse(240,32,.42,.84,680);hiss(.85,.65,830,.06);
      hiss(.52,.15,1630,.26);
    }else if(name==='r99'){
      hiss(.012,.46,8200);pulse(255,61,.105,.34,860);hiss(.068,.57,4500);
      hiss(.16,.09,1750,.058);hiss(.043,.17,5900,.032);
    }else if(name==='pulse'){
      hiss(.016,.5,6700);pulse(462,77,.096,.45,1200);hiss(.077,.42,3180);
      pulse(1060,280,.055,.12,1700,.02);
    }else if(name==='forge'){
      hiss(.045,.8,7000);hiss(.21,.91,3900);pulse(168,29,.34,.87,520);
      hiss(.41,.39,830,.036);hiss(.094,.28,3650,.24);pulse(460,82,.123,.2,640,.32);
    }else if(name==='halo'){
      hiss(.024,.73,8400);pulse(310,43,.26,.65,610);hiss(.17,.84,4500);
      pulse(1290,380,.14,.11,1870,.045);hiss(.47,.24,1220,.083);
    }else if(name==='ak47'){
      hiss(.026,.68,6900);hiss(.13,.86,3300);pulse(158,35,.30,.74,540);
      hiss(.66,.43,760,.045);hiss(.11,.21,2100,.095);
    }else if(name==='bolt'||name==='lock'){
      const open=name==='bolt';
      hiss(.12,.24,2750);pulse(open?440:275,120,.09,.12,1300);
      hiss(.11,.26,4000,open?.09:.04);pulse(860,390,.052,.055,2400,.075);
    }else if(name==='mg'){
      armour.burst();
    }else if(name==='latch'){
      // The catch and its spring click a fraction apart.
      pulse(326,114,.128,.144,935);hiss(.081,.30,2360);
      hiss(.075,.168,3920,.063);pulse(610,285,.068,.064,1510,.07);
    }else if(name==='pour'){
      hiss(.24,.092,640);pulse(235,118,.12,.105,420);
      pulse(153,267,.09,.067,540,.13);
    }else if(name==='radio'||name==='reply'||name==='tuned'){
      hiss(.55,.16,3600);pulse(name==='radio'?840:650,770,.12,.07,1700,.04);hiss(.2,.1,2900,.3);
    }else if(name==='start'){
      // Starter teeth, uneven compression strokes, then ignition.
      for(const delay of [0,.124,.228,.316]){
        pulse(93,39,.12,.19,280,delay);hiss(.092,.26,1370,delay);
      }
      hiss(.63,.42,600,.315);pulse(42,88,.48,.16,235,.34);
    }else{
      const soft=name==='switch';hiss(soft?.07:.19,soft?.14:.42,soft?4500:1700);
      pulse(soft?760:235,soft?380:72,soft?.05:.19,soft?.04:.15,1300);
      if(!soft)hiss(.13,.28,2700,.075);
      if(name==='jam')hiss(.8,.5,440);
    }
  }
  function update(s,paused,view){
    listener=s;head=view;
    if(!ctx||muted)return;
    paused=paused||s.atTitle;
    weather(s,paused);
    const t=ctx.currentTime, speed=Math.abs(s.speed);
    const {load,motion,dip,slew}=armour.drive(s,t,paused);
    const rpm=Math.min(3100,s.rpm),idle=Math.sin(s.time*19)+.35*Math.sin(s.time*33);
    engine.frequency.setTargetAtTime((22+rpm*.024+idle*.64)*(1-.14*dip),t,.07);
    engineGain.gain.setTargetAtTime(paused||!s.engine?0:(.059+.006*idle+.033*load+speed*.002)*(1-.32*dip),t,.052);
    treadGain.gain.setTargetAtTime(paused?0:motion*.014,t,.06);
    // Drive the gear whine from actual motor speed. It fades as the mount
    // settles, including when the player stops giving input mid-traverse.
    traverse.frequency.setTargetAtTime(61+105*slew,t,.05);
    traverseGain.gain.setTargetAtTime(paused?0:.062*slew,t,.045);
  }
  return {wake,play,update,get muted(){return muted;},toggle(){
    muted=!muted;if(!muted)wake();if(bus)bus.gain.setTargetAtTime(muted?0:.6,ctx.currentTime,.025);
  }};
}

// Prebake mechanical transients once. One buffer source per shot, regardless
// of the number of pressure, casing and echo layers in a particular effect.
function armourSounds(ctx,bus,noise){
  // Highest transient cutoff is 6.5 kHz. A 24 kHz bank also caps
  // first-click work and memory on 96/192 kHz audio devices.
  const hz=Math.min(24000,ctx.sampleRate);
  let index=0;
  function sample(length,build){
    const buffer=ctx.createBuffer(1,Math.ceil(hz*length),hz),out=buffer.getChannelData(0);
    function layer(delay,duration,volume,frequency,end){
      const n=Math.floor(hz*duration),start=Math.round(hz*delay);
      const alpha=1-Math.exp(-2*Math.PI*frequency/hz),decay=Math.exp(-6/n);
      const attack=Math.max(1,Math.round(hz*.0014));
      let level=volume,phase=0,rumble=0;
      for(let i=0;i<n&&start+i<out.length;i++){
        if(end){
          const u=1-i/n,u2=u*u;
          phase+=(end+(frequency-end)*u2*u2*u)*2*Math.PI/hz;
          rumble=Math.sin(phase);
        }else{
          if(index===noise.length)index=0;
          rumble+=alpha*(noise[index++]-rumble);
        }
        out[start+i]+=rumble*level*Math.min(1,i/attack);
        level*=decay;
      }
    }
    build(layer);
    let peak=1;
    for(let i=0;i<out.length;i++)peak=Math.max(peak,Math.abs(out[i]));
    if(peak>1)for(let i=0;i<out.length;i++)out[i]/=peak;
    return buffer;
  }
  const gun=sample(1.86,hit=>{
    hit(0,.081,.85,6200);hit(.003,.43,1.23,151,44);
    hit(.022,.72,1.45,1020);hit(.06,.92,.54,68,34);
    hit(.092,1.73,1.54,355);hit(.181,.56,.42,1690);
    // Recoil stop, then the shorter return clack as the gun settles.
    hit(.115,.17,.46,219,81);hit(.116,.119,.37,2620);
    hit(.365,.148,.27,228,101);hit(.366,.12,.32,3400);
  });
  const belt=[0,1,2,3].map(i=>sample(.31,hit=>{
    hit(0,.045,.77,6500);hit(.001,.14,.79,186+i*5,55);
    hit(.005,.21,.75,2100);hit(.052,.08,.32,3600);
    hit(.055,.06,.19,496-i*19,151);hit(.083,.22,.24,870);
  }));
  const shift=sample(.235,hit=>{
    hit(0,.17,.34,137,48);hit(.006,.135,.32,1720);hit(.078,.14,.21,654);
  });
  const brake=sample(.47,hit=>{
    hit(0,.34,.34,968);hit(.015,.34,.058,584,302);
    hit(.108,.35,.27,660);hit(.13,.19,.15,97,49);
  });
  const links=sample(1,hit=>{
    for(let i=0;i<8;i++){
      const offset=i/8;
      hit(offset,.082,.57,174+i*3,68);
      hit(offset+.006,.068,.69,1950);
      hit(offset+.034,.077,.36,890);
    }
  });
  function start(buffer,at,output=bus){
    const src=ctx.createBufferSource();
    src.buffer=buffer;src.connect(output);src.start(at);
    return src;
  }
  const shell=ctx.createGain();shell.gain.value=1.34;shell.connect(bus);
  const chain=ctx.createGain();chain.gain.value=0;chain.connect(bus);
  const loop=start(links,0,chain);loop.loop=true;
  let lastShot=-Infinity,variant=0,previous=null,gear=0,changed=-Infinity;
  function burst(){
    // Space shots bunched by a late render or network frame. Never play
    // a long backlog after the trigger was released.
    const now=ctx.currentTime,at=Math.max(now,lastShot+.045);
    if(at>now+.14)return;
    start(belt[variant++%belt.length],at);lastShot=at;
  }
  function drive(s,t,paused){
    const h=s.handling,v=Math.abs(s.speed),dt=previous?t-previous.t:0;
    const continuous=previous&&!paused&&dt>=0&&dt<.8&&s.range===previous.range;
    // Peer snapshots carry angles, but do not replicate motor velocities.
    const rate=(a,b)=>continuous&&dt>.001?Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))/dt:0;
    const turn=s.multiplayer?rate(s.yaw,previous?.yaw):Math.abs(h.turnRate);
    const traverse=s.multiplayer?rate(s.turret,previous?.turret):Math.abs(h.yaw.rate);
    const elevation=s.multiplayer?rate(s.pitch,previous?.pitch):Math.abs(h.pitch.rate);
    const slew=Math.min(1,traverse+.7*elevation);
    const motion=Math.min(14,Math.hypot(v,Math.min(2,turn*4)));
    const load=s.engine&&!s.brake?Math.min(1,Math.abs(s.throttle||0)+.4*Math.abs(s.steer||0)):0;
    chain.gain.setTargetAtTime(paused?0:Math.min(.112,motion*.031),t,.048);
    loop.playbackRate.setTargetAtTime(.52+motion*.34,t,.035);
    // The simulation has continuous drive. Audible shifts use separate up
    // and down thresholds so a vehicle against a wall cannot chatter.
    if(!continuous){
      gear=v>7?2:v>3.5?1:0;changed=-Infinity;
    }else{
      const before=gear;
      if(v>7.3)gear=2;
      else if(v<2.8)gear=0;
      else if(gear===0&&v>3.5||gear===2&&v<6.55)gear=1;
      if(s.brake&&!previous.brake&&Math.max(previous.speed,v)>.6)start(brake,t);
      else if(gear!==before&&load&&t-changed>.45){start(shift,t);changed=t;}
    }
    previous=paused?null:{t,speed:v,brake:s.brake,range:s.range,yaw:s.yaw,turret:s.turret,pitch:s.pitch};
    return {load,motion,slew,dip:Math.max(0,1-(t-changed)/.24)};
  }
  return {cannon:()=>start(gun,ctx.currentTime,shell),burst,drive};
}
