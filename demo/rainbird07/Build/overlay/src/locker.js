import {createWorkshop} from './workshop.js';
const el=id=>document.getElementById(id);
export function createLocker(sim,audio){
  const {s}=sim,kiosk=el('locker'),cursor=el('cursor');
  const workshop=createWorkshop(sim);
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
  // Only the mechanic's bench uses a modal. The rack is picked in 3D.
  function open(id,locked){
    if(id!=='tools')return;
    workshop.reset();
    mode=id;kiosk.dataset.mode=id;workshop.paint();kiosk.hidden=false;
    x=innerWidth/2;y=innerHeight/2;cursor.hidden=!locked;
    if(locked)point();
    audio.play('clunk');
  }
  function releasePointer(){
    cursor.hidden=true;hover?.classList.remove('over');hover=null;
  }
  function close(){
    if(!mode)return;
    mode='';kiosk.hidden=true;releasePointer();
    audio.play('switch');document.activeElement?.blur();
  }
  function action(id){
    if(!mode||!id||s.claimed?.includes(id))return;
    if(id==='close'){close();return;}
    const note=workshop.action(id);
    if(!s.hp){close();return;}
    workshop.paint(note);if(!cursor.hidden)point();
  }
  kiosk.addEventListener('click',e=>{
    if(!cursor.hidden)return;
    if(e.target===kiosk)return close();
    action(e.target.closest('[data-task]')?.dataset.task);
  });
  kiosk.oncontextmenu=e=>{e.preventDefault();close();};
  return {open,close,move,press:button=>button===2?close():button===0&&action(hover?.dataset.task),
    get active(){return !!mode;},get mode(){return mode;},releasePointer};
}
