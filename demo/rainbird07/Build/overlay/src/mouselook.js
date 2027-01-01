// Capture is scoped to active play. A single source supplies the relative
// motion; clicks still reach the in-game reticle through WebView2.
export function mouseLook(canvas,{reset,move,press,release,notice,unlocked,raw=true,
  canCapture=()=>true,requireLock=false,stateChanged}){
  const doc=canvas.ownerDocument,host=doc.defaultView,held=new Set();
  const allowed=()=>!doc.hidden&&canCapture();
  const nativeCapable=()=>host?.swiftRelativeAvailable&&host.chrome?.webview?.postMessage;
  const valid=(dx,dy)=>Number.isFinite(dx)&&Number.isFinite(dy)&&(dx||dy);
  let serial=0,native=0,timer,order=[];
  let state='ready',attempt=null,unlockTime=-Infinity,late=false;
  let lockX,lockY,warpX=0,warpY=0;
  const active=()=>state==='free'||(state==='locked'&&(native!==0||doc.pointerLockElement===canvas));

  function clearWait(){
    if(timer!=null)host.clearTimeout(timer);
    timer=undefined;attempt=null;
  }
  function set(next){
    clearWait();
    if(next===state)return;
    state=next;stateChanged?.(state);held.clear();warpX=warpY=0;
    reset();
  }
  function releaseNative(){
    if(!native)return;
    const id=native;native=0;
    try{host.chrome.webview.postMessage('cabin:relative-off:'+id);}catch{}
  }
  function exit(){
    order=[];releaseNative();set('ready');
    if(doc.pointerLockElement===canvas)doc.exitPointerLock();
  }
  function lost(){
    // The browser or Windows may release the mouse before delivering the
    // same Escape keystroke to the menu. Do not immediately resume.
    unlockTime=performance.now();late=true;
    exit();unlocked?.('lost');
  }

  function request(){
    if(state!=='ready'||!allowed())return;
    const direct=typeof raw==='function'?raw():raw;
    // Default Windows path pins the cursor and consumes WM_INPUT from the
    // first frame. The system acceleration option uses regular pointer lock.
    order=direct?['raw','system']:['system'];
    if(nativeCapable()){
      if(direct)order.unshift('native');
      else order.push('native');
    }
    next();
  }
  function next(){
    releaseNative();
    if(!allowed()){exit();return;}
    set('pending');
    const method=order.shift();
    if(!method){
      if(requireLock||host?.swiftRelativeAvailable){
        // Never start a desktop match with a cursor bounded by the screen.
        exit();unlocked?.('failed');
      }else{
        set('free');notice('鼠标未锁定 · ← → 转身，按住 Alt 将鼠标移回中央');
      }
      return;
    }
    const current=attempt={method,promise:false};
    // Both native registration and WebView requests can time out. A late
    // response cannot take ownership after a fallback, pause or focus change.
    function fail(error){
      if(attempt!==current)return;
      // Unsupported raw movement warrants a regular DOM retry. A refused
      // pointer lock applies to the browser as a whole.
      if(method==='raw'&&error&&!['NotSupportedError','TypeError'].includes(error.name)){
        order=order.filter(path=>path!=='system');
      }
      next();
    }
    current.fail=fail;
    timer=host?.setTimeout?.(()=>fail(new Error('capture timeout')),1200);
    if(method==='native'){
      native=++serial;
      try{host.chrome.webview.postMessage('cabin:relative-on:'+native);}
      catch(error){fail(error);}
      return;
    }
    if(!canvas.requestPointerLock){fail(new Error('unavailable'));return;}
    try{
      const result=method==='raw'?canvas.requestPointerLock({unadjustedMovement:true}):canvas.requestPointerLock();
      if(result?.catch){current.promise=true;result.catch(fail);}
    }catch(error){fail(error);}
  }
  host?.addEventListener('swiftrelative',({detail:d})=>{
    if(!native||native!==d?.id)return;
    if(d.type==='move'){
      if(state==='locked'&&valid(d.dx,d.dy))move(d.dx,d.dy);
    }else if(d.type==='ready'&&state==='pending'){
      if(allowed())set('locked');else exit();
    }else if(d.type==='failed'){
      // Some devices report absolute motion only after their first sample.
      next();
    }else if(d.type==='lost'){
      native=0;lost();
    }
  });
  host?.addEventListener('blur',exit);
  host?.addEventListener('pagehide',exit);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)exit();});
  doc.addEventListener('pointerlockerror',()=>{
    if(attempt&&!native&&!attempt.promise)attempt.fail();
  });
  doc.addEventListener('pointerlockchange',()=>{
    if(native){
      if(doc.pointerLockElement===canvas)doc.exitPointerLock();
      return;
    }
    if(doc.pointerLockElement===canvas){
      if(!allowed()||(state!=='pending'&&state!=='locked')){doc.exitPointerLock();return;}
      set('locked');
    }else if(state==='locked')lost();
  });
  canvas.addEventListener('mouseleave',()=>{
    if(state==='free'){held.clear();reset();}
  });
  doc.addEventListener('mousemove',e=>{
    const {movementX:dx,movementY:dy}=e;
    if(native||!active()||!valid(dx,dy))return;
    if(state==='free'){
      // A bounded cursor can be repositioned without dragging the aim back.
      if(!e.altKey)move(dx,dy);
      return;
    }
    // WebView2 can emit a synthetic jump to (0,0) during capture and a
    // matching return. Discard only that exact pair, never cap real flicks.
    if(dx===warpX&&dy===warpY){warpX=warpY=0;return;}
    warpX=warpY=0;
    if(dx*dx+dy*dy>120*120&&(
      dx===-e.clientX&&dy===-e.clientY||
      e.clientX===0&&e.clientY===0&&dx===-lockX&&dy===-lockY
    )){
      warpX=-dx;warpY=-dy;return;
    }
    move(dx,dy);
  });
  function buttonDown(e){
    if(!held.has(e.button)){held.add(e.button);press(e.button);}
  }
  doc.addEventListener('mousedown',e=>{
    if(state==='ready'){lockX=e.clientX;lockY=e.clientY;}
    // The real cursor is at the centre even when the virtual cursor is on
    // another locker item. Route HUD clicks the same way as pointer lock.
    if(native&&active()){
      e.preventDefault();e.stopPropagation();buttonDown(e);
    }
  },true);
  for(const type of ['click','auxclick','contextmenu']){
    doc.addEventListener(type,e=>{
      if(native&&active()&&(e.detail!==0||type==='contextmenu')){
        e.preventDefault();e.stopPropagation();
      }
    },true);
  }
  canvas.addEventListener('mousedown',e=>{
    if(active())buttonDown(e);
    else if(e.button===0)request();
  });
  doc.addEventListener('mouseup',e=>{
    if(held.delete(e.button)&&active())release(e.button);
  });
  return {get state(){return state;},active,request,exit,
    // Legacy frame hook. There is no turn velocity to advance after mouseup.
    step(){},
    lateEscape(){
      const duplicate=late&&performance.now()-unlockTime<180;
      late=false;return duplicate;
    },
    consumeEscape(){
      if(state==='ready')return performance.now()-unlockTime<180;
      exit();return true;
    }
  };
}
