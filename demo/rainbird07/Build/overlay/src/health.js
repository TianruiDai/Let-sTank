import {canTreat} from './escapeSupply.js';
import {interruptReload} from './kit.js';
// One local crew member. The HUD never receives other crew vitals.
export const createHealth=()=>({hp:100,hurt:0,bandage:0,fireCue:null});
export const visibleHull=s=>s.external||s.climb?null:s.hullHP;

export function healthActions(s,notify,sound){
  let patient=null,initialHP=0;
  function hurt(amount){
    if(!Number.isFinite(amount)||amount<=0||s.hp===0)return;
    s.hp=Math.max(0,s.hp-amount);
    if(!s.hp)interruptReload(s);
    s.hurt=1;s.bandage=0;
    sound('jam');
    if(s.range?.run)return notify(s.hp?'负伤 · 请队友靠近并按住 Y 包扎':'已倒地 · 等待队友包扎',1.5);
    notify(s.hp?'负伤 · 按住 Y 包扎':s.range?.drill?'倒地 · 即将返回射击线':'倒地 · 按住 Y 自救',1.5);
  }
  function start(){
    if(s.bandage)return;
    if(s.range?.run){
      if(!s.hp)return notify('无法自救 · 等待队友包扎');
      if(s.pack!=null)return notify('先把补给箱卸下');
      if(!s.range.run.meds)return notify('需要绷带 · 搜索阵亡敌兵');
      patient=s.crewActors?.map(a=>a.s).filter(p=>canTreat(s,p)).sort((a,b)=>a.hp-b.hp)[0];
      if(!patient)return notify('请靠近受伤队友 · 车内外不能隔舱包扎');
      initialHP=patient.hp;
    }else if(s.hp===100)return notify('身体状况良好',1);
    if(s.melee||s.climb||s.motion||s.work||s.seat||(s.hp&&s.holding))return notify('先腾出双手');
    interruptReload(s);
    s.kit.active=-1;s.bandage=.001;notify('');sound('switch');
  }
  function stop(){s.bandage=0;patient=null;}
  function step(dt){
    s.hurt=Math.max(0,s.hurt-dt*1.7);
    if(!s.bandage)return;
    const m=s.range?.run;
    if(m&&(!patient||!s.hp||!m.meds||!s.crewActors?.some(a=>a.s===patient)||
      patient.hp!==initialHP||!canTreat(s,patient)))return stop();
    s.bandage+=dt;
    if(s.bandage>=2){
      const recipient=m?patient:s;
      const restored=Math.min(50,100-recipient.hp);
      if(m)m.meds--;
      recipient.hp+=restored;stop();sound('latch');
      notify((m?'队友包扎完成 · 生命 +':'包扎完成 · 生命 +')+restored,1.4);
    }
  }
  return {hurt,start,stop,step};
}
