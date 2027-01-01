// Only send changing actions. All grip transforms are evaluated locally, so
// their geometry and skeletons never have to be replicated over the wire.
import {armed,reloadPeriod} from './kit.js';
import {strokeState} from './loadingStroke.js';

export function propMotion(s,pose={}){
  const k=s.kit,stroke=strokeState(s);
  // The same actor object is reused locally. Undefined clears its last
  // stroke while leaving both fields out of inactive network snapshots.
  pose.feed=stroke?.progress;
  pose.opening=stroke?.opening;
  pose.gun=k&&armed(s)?k.slots[k.active]:null;
  pose.melee=s.melee?Math.min(1,s.melee.elapsed/(s.melee.duration||.56)):undefined;
  pose.aim=pose.gun?k.aim:undefined;
  pose.reload=pose.gun&&k.reload?1-k.reload/reloadPeriod(k):undefined;
  pose.cycle=undefined;
  if(pose.gun==='rifle'&&!k.reload&&k.delay>0){
    const t=1.1-k.delay;
    pose.cycle=Math.max(0,Math.min(1,(t-.22)*7,(.82-t)*6.2));
  }
  return pose;
}
