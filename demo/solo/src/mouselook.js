// A click only captures the mouse. Equipment requires a subsequent click.
// Use relative mousemove deltas: clientX/Y freeze during pointer lock.
export function mouseLook(canvas,{reset,move,press,release,notice,unlocked}){
  const doc=canvas.ownerDocument;
  let state='ready', edgeX=0, edgeY=0;
  let unlockTime=-Infinity,late=false;
  // Some hosts emit (0,0) instead of the frozen lock point on every warp.
  // Remember the click even if it went to a menu button instead of the canvas.
  let lockX,lockY;
  doc.addEventListener('mousedown',e=>{
    if(state==='ready'){lockX=e.clientX;lockY=e.clientY;}
  },true);
  function set(next){
    if(next===state)return;
    state=next;edgeX=edgeY=0;
    reset();
  }
  function failed(){
    // Browsers can report both an event and a rejected promise.
    if(state!=='pending')return;
    set('free');
    notice('移动鼠标环视 · 靠近画面边缘可持续转向');
  }
  function request(){
    if(state!=='ready')return;
    set('pending');
    if(!canvas.requestPointerLock){failed();return;}
    try{canvas.requestPointerLock()?.catch(failed);}catch{failed();}
  }
  function exit(){
    if(state!=='ready')set('ready');
    if(doc.pointerLockElement===canvas)doc.exitPointerLock();
  }
  doc.addEventListener('pointerlockerror',failed);
  doc.addEventListener('pointerlockchange',()=>{
    if(doc.pointerLockElement===canvas){
      if(state!=='pending'&&state!=='locked'){exit();return;}
      set('locked');
    }else if(state==='locked'){
      unlockTime=performance.now();late=true;
      // Tell the menu about any open wheel before reset clears that wheel.
      unlocked?.();
      set('ready');
    }
  });
  const active=()=>state==='free'||(state==='locked'&&doc.pointerLockElement===canvas);
  // With a bounded cursor, let the last 3% of the viewport sustain a turn.
  function edge(value,size){
    const band=Math.min(36,size*.03);
    return Math.max(0,1-(size-value)/band)-Math.max(0,1-value/band);
  }
  function step(dt){
    if(state==='free'&&(edgeX||edgeY)){
      const t=Math.min(.065,dt);
      move(edgeX*820*t,edgeY*530*t);
    }
  }
  canvas.addEventListener('mouseleave',()=>{
    edgeX=edgeY=0;
    if(state==='free')reset();
  });
  doc.addEventListener('mousemove',e=>{
    const {movementX:dx,movementY:dy}=e;
    if(!active()||(!dx&&!dy))return;
    if(state==='free'){
      edgeX=edge(e.clientX,canvas.clientWidth);
      edgeY=edge(e.clientY,canvas.clientHeight);
      move(dx,dy);return;
    }
    // Some browser hosts warp to the origin after capture or a click, reporting
    // the negative frozen client coordinates as one large relative motion.
    if(Math.hypot(dx,dy)>120&&(
      dx===-e.clientX&&dy===-e.clientY||
      e.clientX===0&&e.clientY===0&&dx===-lockX&&dy===-lockY
    ))return;
    move(dx,dy);
  });
  canvas.addEventListener('mousedown',e=>{
    if(active())press(e.button);
    else if(e.button===0)request();
  });
  doc.addEventListener('mouseup',e=>{if(active())release(e.button);});
  return {get state(){return state;},active,request,exit,step,
    lateEscape(){
      const duplicate=late&&performance.now()-unlockTime<180;
      late=false;return duplicate;
    },
    // An Esc handled by the browser may arrive just after pointerlockchange.
    consumeEscape(){
      if(state==='ready')return performance.now()-unlockTime<180;
      exit();return true;
    }
  };
}
