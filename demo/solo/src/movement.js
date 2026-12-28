// Player input and gravity are shared by the turret deck and the ground.
// The standalone window owns Ctrl. A regular browser can intercept Ctrl+W
// before JavaScript receives W, so the web build uses C for both tap and hold.
const desktop=typeof __WINDOWS_APP__!=='undefined'&&__WINDOWS_APP__;
export const crouchKey=desktop?'Ctrl':'C';
const control=code=>code==='ControlLeft'||code==='ControlRight';
export function acceptsKey(e,inWindow=desktop){
  return !e.altKey&&!e.metaKey&&(inWindow||(!e.ctrlKey&&!control(e.code)));
}
const duckKey=code=>control(code)||code==='KeyC';
export const gameKey=code=>/^(Key[WASDEQRFZC]|Space|Arrow(Up|Down|Left|Right)|(Shift|Control)(Left|Right))$/.test(code);
export function movement(keys,sound){
  let latched=false,duckAt=null,height=0,velocity=0,blocked=0,low=false;
  let crouched=false,running=false;
  const held=()=>keys.has('KeyC')||keys.has('ControlLeft')||keys.has('ControlRight');
  const requested=()=>latched||held();
  function release(code,time){
    keys.delete(code);
    if(duckKey(code)&&!held()&&duckAt!==null){
      latched=time-duckAt<300?!latched:false;
      duckAt=null;
    }
  }
  function press(code,time,external,underRoof){
    if(keys.has(code))return;
    if(duckKey(code)&&!held())duckAt=time;
    keys.add(code);
    if(code!=='Space'||height>0||velocity!==0)return;
    if(underRoof){blocked=.75;return;}
    velocity=external?4.25:3.22;
  }
  function relax(){
    keys.clear();duckAt=null;latched=running=false;blocked=0;
  }
  function reset(underRoof=false){
    relax();velocity=height=0;crouched=low=underRoof;
  }
  function begin(dt,underRoof=false){
    low=underRoof;blocked=Math.max(0,blocked-dt);
    crouched=low||requested();
    if(!low&&crouched)blocked=0;
    running=false;
  }
  function speed(walk,jog,duck){
    if(crouched)return duck;
    running=keys.has('ShiftLeft')||keys.has('ShiftRight');
    return running?jog:walk;
  }
  function rise(dt,limit){
    if(!height&&!velocity)return 0;
    height+=velocity*dt-8*dt*dt;
    velocity-=16*dt;
    if(height>limit){height=limit;velocity=Math.min(velocity,0);}
    if(height<=0){
      height=velocity=0;
      sound('step');
    }
    return height;
  }
  function finish(moved){if(!moved)running=false;}
  function status(){
    if(low&&blocked)return '头顶空间不足';
    if(blocked&&!crouched)return '前舱低矮 · 点按 '+crouchKey+' 蹲下';
    if(height>0||velocity>0)return '跳跃';
    if(low&&!requested())return '低矮处 · 离开后自动起身';
    if(crouched)return '蹲姿';
    return running?'跑步':'';
  }
  return {press,release,relax,reset,begin,speed,rise,finish,status,
    obstruct(){if(!crouched)blocked=.65;},
    get crouched(){return crouched;},
    get airborne(){return height>0||velocity>0;},
    get running(){return running;},
    get waiting(){return blocked>0&&!low&&!crouched;}};
}
