// Scale only the backing store. Frame deltas are in seconds, unrelated to
// simulation steps, pointer sensitivity or the CSS size of the viewport.
const tiers=[1,.88,.77,.68];
export function createFrameBudget(){
  let tier=0,frames=0,elapsed=0,worst=0,slow=0,fast=0;
  let settle=.24,sinceRaise=Infinity,retry=3;
  function clearWindow(){frames=elapsed=worst=0;}
  function sample(dt,active=true){
    if(!active){
      clearWindow();slow=fast=0;settle=.24;
      return tiers[tier];
    }
    if(!(dt>0&&Number.isFinite(dt)))return tiers[tier];
    dt=Math.min(dt,.08);
    sinceRaise+=dt;
    if(settle>0){settle-=dt;return tiers[tier];}

    // Discard the worst frame of each window so a shader compile or a
    // single asset upload cannot trigger a resolution change.
    elapsed+=dt;frames++;worst=Math.max(worst,dt);
    if(elapsed<.45||frames<8)return tiers[tier];
    const mean=(elapsed-worst)/(frames-1);
    slow=mean>.022?slow+1:0;
    fast=mean<.0178?fast+elapsed:0;
    clearWindow();
    if(slow>=2&&tier<tiers.length-1){
      tier++;
      // A vsync-limited monitor can hide a nearly saturated GPU. If the
      // last upgrade missed budget immediately, delay the next probe.
      retry=sinceRaise<2.5?12:3;
    }else if(fast>=retry&&tier>0){
      tier--;sinceRaise=0;retry=3;
    }else return tiers[tier];
    slow=fast=0;settle=.35;
    return tiers[tier];
  }
  return {sample};
}
