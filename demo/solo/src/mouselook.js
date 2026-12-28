// A click only captures the mouse. Equipment requires a subsequent click.
// Use relative mousemove deltas: clientX/Y freeze during pointer lock.
export function mouseLook(canvas,{reset,move,press,release,notice}){
  const doc=canvas.ownerDocument;
  let state=canvas.requestPointerLock?'ready':'fallback';
  let unlockTime=-Infinity;
  function set(next){
    if(next===state)return;
    state=next;
    reset();
  }
  function failed(){
    // Browsers can report both an event and a rejected promise.
    if(state!=='pending')return;
    set('fallback');
    notice('鼠标未锁定 · 可拖动环视或点击下方重试');
  }
  function request(){
    if(!canvas.requestPointerLock||state==='pending'||state==='locked')return;
    set('pending');
    try{canvas.requestPointerLock()?.catch(failed);}catch{failed();}
  }
  function exit(){
    if(state==='pending')set('ready');
    if(doc.pointerLockElement===canvas)doc.exitPointerLock();
  }
  doc.addEventListener('pointerlockerror',failed);
  doc.addEventListener('pointerlockchange',()=>{
    if(doc.pointerLockElement===canvas){
      if(state!=='pending'&&state!=='locked'){exit();return;}
      set('locked');
    }else if(state==='locked'){
      unlockTime=performance.now();
      set('ready');
    }
  });
  const locked=()=>state==='locked'&&doc.pointerLockElement===canvas;
  doc.addEventListener('mousemove',e=>{
    const {movementX:dx,movementY:dy}=e;
    if(!locked()||(!dx&&!dy))return;
    // Some browser hosts warp to the origin after capture or a click, reporting
    // the negative frozen client coordinates as one large relative motion.
    if(Math.hypot(dx,dy)>120&&dx===-e.clientX&&dy===-e.clientY)return;
    move(dx,dy);
  });
  canvas.addEventListener('mousedown',e=>{
    if(state==='fallback')return;
    if(locked())press(e.button);
    else if(e.button===0)request();
  });
  doc.addEventListener('mouseup',e=>{if(locked())release(e.button);});
  return {get state(){return state;},locked,request,exit,
    // An Esc handled by the browser may arrive just after pointerlockchange.
    consumeEscape(){
      if(state!=='locked'&&state!=='pending')return performance.now()-unlockTime<180;
      exit();return true;
    }
  };
}
