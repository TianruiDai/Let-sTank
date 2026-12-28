import {blueprint} from './blueprint.js';
import {parts,mounts,moduleInfo,fitError,drillDamage,needsRepair} from './modules.js';

const el=id=>document.getElementById(id);
const turning='单侧转向速度 +10%';
const benefit={left:turning,right:turning,engine:'动力 +20%　油耗 +15%',armor:'击穿时乘员损伤 25 → 10',
  barrel:'瞄具后坐幅度 −35%',mg:'射速 +25%'};
const impact={left:'转向变慢',right:'转向变慢',engine:'动力下降',armor:'防护降低',barrel:'瞄具后坐增大',mg:'射速下降'};
const disabled={left:'无法行驶',right:'无法行驶',engine:'无法启动',armor:'前甲破损',barrel:'主炮停用',mg:'机枪停用'};
const variant=m=>m.variant==='stock'?'plus':'stock';
export function createWorkshop(sim){
  const {s}=sim;
  let selected;
  function reset(){
    selected=mounts.find(t=>needsRepair(s,t.id))?.id||'barrel';
  }
  function action(task){
    if(task.startsWith('select-')&&Object.hasOwn(parts,task.slice(7)))selected=task.slice(7);
    const m=moduleInfo(s,selected);
    if(task==='stop'&&s.engine)sim.use('ignition');
    if(task==='testFire'){
      if(s.multiplayer)return '联机时关闭本车试射损伤';
      s.testFire=!s.testFire;
      return s.testFire?'车外用随身枪械射击本车，每次命中部件扣 50':'已关闭本车试射损伤';
    }
    if(task==='fit'&&sim.fit(selected,variant(m)))return '已装配 · '+moduleInfo(s,selected).kit;
    if((task==='hit'||task==='break')&&sim.hit(selected,task==='hit'?drillDamage:m.hp))
      return m.name+'待修 · 取扳手出舱，前往'+m.location;
    return '';
  }
  function paint(note){
    const states=Object.fromEntries(mounts.map(p=>[p.id,moduleInfo(s,p.id)]));
    const m=states[selected],target=parts[selected].kits[variant(m)],blocked=fitError(s,selected,variant(m));
    const worn=m.state!=='intact',down=m.state==='broken';
    el('lockerTitle').textContent='模块工坊';
    el('lockerLimit').textContent='车体耐久  '+s.hullHP+' / 100';
    el('cards').innerHTML=`<div class="plans">${blueprint(states,selected)}</div>
      <div class="modules">${Object.values(states).map(p=>`
        <button class="part ${p.state}" data-task="select-${p.id}" aria-pressed="${p.id===selected}">
          <strong>${p.name}${p.variant==='plus'?'<i>＋</i>':''}</strong>
          <span>${p.hp} / ${p.maxHP}</span><b><i style="width:${100*p.ratio}%"></i></b>
        </button>`).join('')}
      <div class="partDetail">
        <div><strong>${m.kit}</strong><span>${worn?(down?disabled:impact)[selected]+' · '+m.location:'检修点 · '+m.location}</span></div>
        <p>${worn?'需在车外使用扳手检修，修复后可换装':parts[selected].kits.plus.name+'　'+benefit[selected]}</p>
        ${s.engine?`<button data-task="stop">关闭发动机</button>`:
          `<button data-task="fit" ${blocked?'disabled':''}>换装${target.name}　·　${target.maxHP} 耐久</button>`}
      </div></div>`;
    el('lockerOptions').innerHTML=`<button data-task="hit" ${down?'disabled':''}>模拟命中　−${drillDamage}</button>
       <button data-task="break" ${down?'disabled':''}>模拟损坏</button>
       <button data-task="testFire" aria-pressed="${s.testFire}">本车试射损伤　${s.testFire?'开':'关'}</button>`;
    el('lockerNote').textContent=note||blocked||'点击图纸选择部件 · 试装免费，复位恢复原装';
  }
  return {paint,reset,action};
}
