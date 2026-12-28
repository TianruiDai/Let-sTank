// Mechanical effects only. All sounds are local, no microphone or network.
export function createAudio(){
  let ctx,bus,noise,engine,engineGain,treads,treadGain,traverse,traverseGain,muted=false;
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
        bus=ctx.createGain();bus.gain.value=.6;bus.connect(limiter);limiter.connect(ctx.destination);
        noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
        const d=noise.getChannelData(0);
        for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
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
  function play(name){
    if(muted||!ctx)return;
    const hiss=(len,vol,cutoff,delay)=>pulse(0,0,len,vol,cutoff,delay);
    if(name==='step'){hiss(.16,.14,780);pulse(145,50,.13,.064,220);}
    else if(name==='ratchet'){
      for(const t of [0,.051,.103]){
        hiss(.047,.10,4200,t);pulse(1040,520,.036,.04,2100,t);
      }
      pulse(285,97,.11,.095,900,.15);
    }else if(name==='main'){
      hiss(.34,2,3900);pulse(168,27,.82,1.1,350);hiss(1.8,1.15,450,.04);hiss(.43,.25,1600,.28);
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
    }else if(name==='pistol'){
      hiss(.16,.95,4800);pulse(247,46,.23,.6,720);hiss(.46,.22,1300,.07);
    }else if(name==='pistol2'){
      hiss(.106,1.25,5400);pulse(185,37,.35,.83,490);hiss(.62,.52,960,.037);
      hiss(.085,.22,3400,.105);pulse(770,150,.07,.16,1800,.115);
    }else if(name==='smg'){
      hiss(.10,.66,3950);pulse(212,49,.136,.42,700);hiss(.075,.20,5300,.045);
    }else if(name==='rifle'){
      hiss(.19,1.35,5100);pulse(240,32,.42,.84,680);hiss(.85,.65,830,.06);
      hiss(.52,.15,1630,.26);
    }else if(name==='bolt'||name==='lock'){
      const open=name==='bolt';
      hiss(.12,.24,2750);pulse(open?440:275,120,.09,.12,1300);
      hiss(.11,.26,4000,open?.09:.04);pulse(860,390,.052,.055,2400,.075);
    }else if(name==='mg'){
      hiss(.14,.8,3800);pulse(204,46,.125,.43,400);hiss(.08,.22,6400,.055);
    }else if(name==='pour'){
      hiss(.24,.092,640);pulse(235,118,.12,.105,420);
      pulse(153,267,.09,.067,540,.13);
    }else if(name==='radio'||name==='reply'||name==='tuned'){
      hiss(.55,.16,3600);pulse(name==='radio'?840:650,770,.12,.07,1700,.04);hiss(.2,.1,2900,.3);
    }else if(name==='start'){
      hiss(.8,.6,390);pulse(29,79,.75,.27,200);hiss(.3,.3,800,.28);
    }else{
      const soft=name==='switch';hiss(soft?.07:.19,soft?.14:.42,soft?4500:1700);
      pulse(soft?760:235,soft?380:72,soft?.05:.19,soft?.04:.15,1300);
      if(!soft)hiss(.13,.28,2700,name==='latch'?.16:.075);
      if(name==='jam')hiss(.8,.5,440);
    }
  }
  function update(s,paused){
    if(!ctx||muted)return;
    const t=ctx.currentTime, speed=Math.abs(s.speed);
    engine.frequency.setTargetAtTime(21+s.rpm*.023+Math.sin(s.time*9)*1.1,t,.055);
    engineGain.gain.setTargetAtTime(paused||!s.engine?0:.092+.014*Math.sin(s.time*37)+speed*.006,t,.065);
    const h=s.handling,trackSpeed=Math.hypot(speed,Math.abs(h.turnRate)*4);
    treadGain.gain.setTargetAtTime(paused?0:trackSpeed*(.013+Math.cos(s.time*(14+trackSpeed))*.003),t,.08);
    // Drive the gear whine from actual motor speed. It fades as the mount
    // settles, including when the player stops giving input mid-traverse.
    const slew=Math.min(1,Math.abs(h.yaw.rate)+.7*Math.abs(h.pitch.rate));
    traverse.frequency.setTargetAtTime(69+128*slew,t,.05);
    traverseGain.gain.setTargetAtTime(paused?0:.039*slew,t,.045);
  }
  return {wake,play,update,get muted(){return muted;},toggle(){
    muted=!muted;if(!muted)wake();if(bus)bus.gain.setTargetAtTime(muted?0:.6,ctx.currentTime,.025);
  }};
}
