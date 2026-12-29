import {interruptReload} from './kit.js';
// One local crew member. The HUD never receives other crew vitals.
export const createHealth=()=>({hp:100,hurt:0,bandage:0});
export const visibleHull=s=>s.external||s.climb?null:s.hullHP;

export function healthActions(s,notify,sound){
  function hurt(amount){
    if(!Number.isFinite(amount)||amount<=0||s.hp===0)return;
    s.hp=Math.max(0,s.hp-amount);
    if(!s.hp)interruptReload(s);
    s.hurt=1;s.bandage=0;
    sound('jam');
    notify(s.hp?'负伤 · 按住 Y 包扎':s.range?.drill?'倒地 · 即将返回射击线':'倒地 · 按住 Y 自救',1.5);
  }
  function start(){
    if(s.hp===100)return notify('身体状况良好',1);
    if(s.melee||s.climb||s.motion||s.work||s.seat||(s.hp&&s.holding))return notify('先腾出双手');
    interruptReload(s);
    s.kit.active=-1;s.bandage=.001;notify('');sound('switch');
  }
  function stop(){s.bandage=0;}
  function step(dt){
    s.hurt=Math.max(0,s.hurt-dt*1.7);
    if(!s.bandage)return;
    s.bandage+=dt;
    if(s.bandage>=2){
      const restored=Math.min(50,100-s.hp);
      s.hp+=restored;stop();sound('latch');notify('包扎完成 · 生命 +'+restored,1.4);
    }
  }
  return {hurt,start,stop,step};
}
