// Original mono effects. Decode once at first user gesture, so the first
// shot doesn't need to fetch a file or wait on an asynchronous decoder.
import {mixPosition} from './combatFeel.js';
const hz=24000;
const clips=[1.60,1.28,.37,.78,.48];
const cues={
  main:[0,.98,.94],mg:[4,.52,.84],pistol:[2,.87,1.02],pistol2:[2,1,.81],
  smg:[4,.67,1.15],r99:[4,.64,1.28],ak47:[3,1.05,.84],rifle:[3,1,.96],
  enemyGun:[0,1.21,.88],enemyBurst:[4,.55,.92],
  enemySniper:[3,.97,1.03],enemyRifle:[3,.7,1.18],shellHit:[0,.81,.75],
  steelHit:[1,1.34,.98],blast:[0,.8,.7],hullStrike:[1,1.45,.79]
};
const embedded=typeof __ORDNANCE__==='string'?__ORDNANCE__:'';
export function battleBank(ctx,bus,raw=embedded){
  if(!raw)return null;
  const bytes=atob(raw);
  let index=0;
  const bank=clips.map(duration=>{
    const count=Math.round(hz*duration),buffer=ctx.createBuffer(1,count,hz);
    const data=buffer.getChannelData(0);
    for(let i=0;i<count;i++){
      const n=bytes.charCodeAt(index++)|bytes.charCodeAt(index++)<<8;
      data[i]=(n<<16>>16)/32768;
    }
    return buffer;
  });
  if(index!==bytes.length)return null;
  let voices=0,variation=0;
  const last=new Map();
  return function report(name,point,state,head){
    if(!Object.hasOwn(cues,name))return false;
    const [clip,gain,rate]=cues[name],heavy=clip<2;
    const {pan,volume,distance}=mixPosition(state,point,head);
    // Leave voices free for the local weapon and nearby impacts when a
    // whole patrol opens fire together. Limit identical bursts per frame.
    const now=ctx.currentTime;
    if(point&&voices>=(heavy?34:25))return true;
    const key=name+(point?(pan<0?'L':'R'):'self');
    let when=Math.max(now,(last.get(key)??-1)+(heavy?.05:.023));
    if(when-now>.075)return true;
    last.set(key,when);
    when+=Math.min(distance/390,.135);
    const src=ctx.createBufferSource(),g=ctx.createGain();
    src.buffer=bank[clip];
    src.playbackRate.value=rate*(1+.029*Math.sin(++variation*2.31));
    const cabin=!!point&&state&&!state.external&&distance>3;
    const cut=Math.max(1400,11200/(1+distance/43))*(cabin?.45:1);
    g.gain.value=gain*volume*(cabin?.71:1);
    if(point&&ctx.createStereoPanner){
      const filter=ctx.createBiquadFilter(),panner=ctx.createStereoPanner();
      filter.type='lowpass';filter.frequency.value=cut;filter.Q.value=.56;
      panner.pan.value=pan;
      src.connect(filter);filter.connect(panner);panner.connect(g);
    }else src.connect(g);
    g.connect(bus);
    voices++;src.onended=()=>{voices--;g.disconnect();};src.start(when);
    return true;
  };
}
