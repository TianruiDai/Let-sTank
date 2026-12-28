import {parts} from './repair.js';
import {isGun,kitNames,ammoFor,magSize,reserve} from './kit.js';
const el=id=>document.getElementById(id);
const gear=['smg','rifle','pistol','pistol2'];
const captions={pistol:'M1911 · 单发',pistol2:'M1911 · 单发',smg:'M1A1 · 连射',rifle:'M1903A4 · 栓动'};
const steel='#879c96',wood='#d58242',brass='#ffd17a';
const shapes={
 pistol:`<path d="M48 15h88v18H79v4H51Z" fill="${steel}"/><path d="M43 21h5V29H43ZM52 11h7v4H52ZM126 11h7v4h-7Z" fill="${brass}"/><path d="M83 29H137l-8 12 9 25h-26l-8-24H83Z" fill="#556866"/><path d="M96 36q-2 17 14 15" fill="none"/><path d="M109 36h17l8 25h-17z" fill="${wood}"/><path d="m112 18 2 7m4-7 2 7m4-7 2 7"/><path d="M53 19h50" stroke="#deedcc"/> `,
 smg:`<path d="M7 23h108v9H7ZM50 18h65v17H50Z" fill="${steel}"/><path d="M31 23h24v14H20V27ZM111 27l19 4 17 4h26v22l-34-9-20-10-10-1ZM92 36h15l6 20H99Z" fill="${wood}"/><path d="M66 35h14v30H66ZM5 19h6v14H5zM105 12h6v6h-6z" fill="#607571"/><path d="M81 35q1 14 13 8M42 21v5m-6-5v5M53 35h55" fill="none"/><path d="M56 23h50" stroke="#d9e7d8"/><path d="M123 34l44 9" stroke="#ffb65f"/> `,
 rifle:`<path d="M3 29h110v7H3Z" fill="${steel}"/><path d="M17 33h97l16 3h48v18l-27-4-25-8-19-1-6 4H84v-6L17 38Z" fill="${wood}"/><path d="M89 26v-7h6v7m14 0v-7h6v7M78 16l13-3h30v9H86l-8-2ZM82 26h39v8H82Z" fill="${steel}"/><path d="M82 26v13m-51-6v6m41-6v6m103-2v15M111 42q4 11 12 0" fill="none"/><circle cx="120" cy="32" r="4" fill="${brass}"/>`
};
const gearArt=id=>`<svg viewBox="0 0 180 72" fill="none" stroke="#101c1b" stroke-width="2.6" stroke-linejoin="round" aria-hidden="true">${shapes[id]||shapes.pistol}</svg>`;
export const longIcon=id=>`<g transform="translate(6,19) rotate(-24) scale(.23) translate(0,0)" stroke-width="5">${shapes[id]}</g>`;
function partArt(id){
  const mirror=id==='right'?'translate(180) scale(-1 1)':'';
  const track=`<g transform="${mirror}"><path fill="#75897a" d="M35 18h110l9 8-15 24-10 4H49L28 28Z"/><path d="M53 25h77l-6 19H58Z" fill="#293633"/>${[51,77,103,129].map(x=>`<circle cx="${x}" cy="36" r="12" fill="#bcbe8a"/><circle cx="${x}" cy="36" r="5" fill="#516460"/>`).join('')}<path d="m30 21 10-8 9 8M32 29l8-6 8 6" stroke="${brass}" stroke-width="5"/></g>`;
  const engine=`<path d="M44 13h73v12h15v21l-11 3-6 12H65l-9-14H44Z" fill="${steel}"/><path d="M36 23h13v21H36Zm27-9V7h32v7m23 12V12h18v9h-9v8" fill="${wood}"/>${[60,73,86].map(x=>`<path d="M${x} 23v17" stroke="#38483e" stroke-width="7"/>`).join('')}<circle cx="111" cy="38" r="15" fill="#495c53"/><circle cx="111" cy="38" r="7" fill="${brass}"/>`;
  const armor=`<path d="M54 9H126L149 55H31Z" fill="#93a67b"/><path d="M31 55h118v7H31Z" fill="#526351"/><path d="M87 9l11 17-12 4 10 12-20 13" stroke="#263226" stroke-width="6"/>${[[60,18],[120,18],[45,47],[135,47]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4" fill="${brass}"/>`).join('')}`;
  return `<svg viewBox="0 0 180 72" fill="none" stroke="#131d18" stroke-width="3" stroke-linejoin="round">${id==='armor'?armor:id==='engine'?engine:track}</svg>`;
}
export function createLocker(sim,audio){
  const {s,kit}=sim,kiosk=el('locker'),cursor=el('cursor');
  let mode='',x=0,y=0,hover;
  function point(){
    cursor.style.transform='translate('+x+'px,'+y+'px)';
    const target=document.elementFromPoint(x,y)?.closest('[data-task]');
    if(hover!==target){
      hover?.classList.remove('over');hover=target;
      if(hover){hover.classList.add('over');audio.play('switch');}
    }
  }
  function move(dx,dy){
    x=Math.max(0,Math.min(innerWidth-1,x+dx));y=Math.max(0,Math.min(innerHeight-1,y+dy));
    point();
  }
  function paint(note){
    const k=s.kit,free=k.slots.filter(t=>!t).length,armory=mode==='armory';
    el('lockerTitle').textContent=armory?'车载枪架':'故障演练';
    el('lockerLimit').textContent=armory?'随身格  '+(4-free)+' / 4':'车体耐久  '+s.hullHP+' / 100';
    el('cards').innerHTML=(armory?gear:Object.keys(parts)).map((id,i)=>{
      const j=k.slots.indexOf(id),taken=armory?j!==-1:s.damage[id];
      const label=armory?kitNames[id]:parts[id].name;
      const desc=armory?captions[id]:parts[id].location;
      const act=armory?taken?'归还':'拿取':taken?'待检修':'模拟损坏';
      const ammo=armory?ammoFor(k,id)+' / '+magSize(id)+' 发':taken?'已损坏':'完好';
      return `<button data-task="${id}" class="gearCard ${taken?'taken':''}" ${!armory&&taken?'disabled':''}>
        <div><small>0${i+1}</small><strong>${label}</strong><span>${ammo}</span></div>
        ${armory?gearArt(id):partArt(id)}
        <div><span>${desc}</span><b>${act}</b></div></button>`;
    }).join('');
    el('lockerOptions').innerHTML=armory?
      `<button data-task="mag">＋ 手枪弹匣　${reserve(k,'pistol')} 发</button>
       <button data-task="returnMag" ${k.slots.includes('mag')?'':'disabled'}>退回弹匣</button><button data-task="ammo">补满弹药</button>`:
      '<strong>每处故障扣 25 点耐久</strong><span>前装甲受损时，车内成员损失 25 点生命</span>';
    el('lockerNote').textContent=note||(armory?'轻点枪械拿取或归还':'拿扳手出舱，找橙色标记');
  }
  function open(id,locked){
    mode=id;kiosk.dataset.mode=id;paint();kiosk.hidden=false;
    x=innerWidth/2;y=innerHeight/2;cursor.hidden=!locked;
    if(locked)point();
    audio.play('clunk');
  }
  function close(){
    if(!mode)return;
    mode='';kiosk.hidden=true;hover?.classList.remove('over');hover=null;
    audio.play('switch');document.activeElement?.blur();
  }
  function action(id){
    if(!mode||!id)return;
    if(id==='close'){close();return;}
    const k=s.kit;
    let note='';
    if(mode==='tools'){
      if(!Object.hasOwn(parts,id)||s.damage[id])return;
      sim.maintenance(id);
      if(!s.hp){close();return;}
      note='检修位置 · '+parts[id].location;
    }else if(id==='ammo'){kit.replenish();note='全部枪械和弹匣已补满';}
    else if(id==='returnMag'||isGun(id)&&k.slots.includes(id)){
      const idx=k.slots.indexOf(id==='returnMag'?'mag':id);
      if(idx===-1)return;
      const selected=k.active;
      k.active=idx;kit.putAway();
      if(isGun(k.slots[selected]))k.active=selected;
      note='已归还 · '+kitNames[id==='returnMag'?'mag':id];
    }else if(isGun(id)||id==='mag'){
      const idx=k.slots.indexOf(null);
      kit.take(id);
      note=idx<0?'随身格已满，先归还一件装备':'已放入第 '+(idx+1)+' 格 · '+kitNames[id];
    }
    paint(note);if(!cursor.hidden)point();
  }
  kiosk.addEventListener('click',e=>{
    if(!cursor.hidden)return;
    if(e.target===kiosk)return close();
    action(e.target.closest('[data-task]')?.dataset.task);
  });
  kiosk.oncontextmenu=e=>{e.preventDefault();close();};
  return {open,close,move,press:button=>button===2?close():button===0&&action(hover?.dataset.task),
    get active(){return !!mode;},get mode(){return mode;},releasePointer(){cursor.hidden=true;hover?.classList.remove('over');hover=null;}};
}
