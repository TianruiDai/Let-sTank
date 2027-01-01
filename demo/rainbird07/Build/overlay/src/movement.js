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
  let crouched=false,running=false,landing=0;
  // Velocity belongs to the person, never to an occupied vehicle station.
  // Integrate each short push-off rather than taking a frame-sized impulse.
  let vx=0,vz=0,fromX=0,fromZ=0,command=0,elapsed=0,period=0;
  const delta={x:0,z:0};
  function halt(){
    vx=vz=fromX=fromZ=command=elapsed=period=0;
    delta.x=delta.z=0;
  }
  function blockedAxis(x,z){
    if(x)vx=fromX=0;
    if(z)vz=fromZ=0;
  }
  function advance(dt,r,f,yaw,pace,outside=false){
    const airborne=height>0||velocity>0;
    const c=Math.cos(yaw),s=Math.sin(yaw),scale=pace/Math.max(1,Math.hypot(r,f));
    const x=(r*c+f*s)*scale,z=(r*s-f*c)*scale;
    if(airborne){
      // The body carries its momentum through a jump. Steering in the air
      // is limited and releasing a key doesn't stop a jump in mid-flight.
      const rate=(r||f)?3.4:.68,decay=Math.exp(-rate*dt);
      delta.x=x*dt+(vx-x)*(1-decay)/rate;
      delta.z=z*dt+(vz-z)*(1-decay)/rate;
      vx=x+(vx-x)*decay;vz=z+(vz-z)*decay;
      command=-1;
      return delta;
    }
    // The aisle has very little clearance. Keep the feet on the input
    // vector and absorb the last few millimetres in the camera instead.
    if(!outside){
      vx=x;vz=z;command=period=0;
      delta.x=x*dt;delta.z=z*dt;
      return delta;
    }
    const direction=(f+1)*3+(r+1);
    const next=r||f?1+direction+(crouched?18:running?9:0):0;
    if(next!==command){
      command=next;elapsed=0;
      const speed=Math.hypot(vx,vz);
      // Don't carry a sprint-speed vector into a slow crouch or sighted step.
      const cap=command&&speed>pace?pace/speed:1;
      fromX=vx*cap;fromZ=vz*cap;
      period=command ? .044 : speed>3.1 ? .032 : .016;
      // A measured walking step from rest has no setback at the start.
      // This also lets a player slide clear of a hull face they pressed into.
      if(command&&!speed&&pace<=3.1)elapsed=period;
    }
    if(!period){delta.x=delta.z=0;return delta;}
    // A monotone velocity blend. Apply most of the new direction immediately
    // and integrate the remaining velocity exactly, including the last fraction
    // of a step. At rest the integrated travel is initial speed * period / 3.
    const a=Math.min(1,elapsed/period),b=Math.min(1,(elapsed+=dt)/period);
    const carry=command ? .24 : 1;
    const lag=carry*period*((1-a)**3-(1-b)**3)/3;
    const weight=carry*(1-b)**2;
    delta.x=x*dt+(fromX-x)*lag;
    delta.z=z*dt+(fromZ-z)*lag;
    vx=x+(fromX-x)*weight;vz=z+(fromZ-z)*weight;
    return delta;
  }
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
    landing=0;velocity=external?4.25:3.22;
  }
  function relax(){
    halt();keys.clear();duckAt=null;latched=running=false;blocked=0;
  }
  function reset(underRoof=false){
    relax();velocity=height=landing=0;crouched=low=underRoof;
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
    // The feet are already grounded during landing compression. Keep jump
    // eligibility separate from this short visual settling motion.
    if(!height&&!velocity){
      if(!landing)return 0;
      landing=Math.max(0,landing-dt);
      return -.034*Math.sin(Math.PI*landing/.146)**2;
    }
    height+=velocity*dt-8*dt*dt;
    velocity-=16*dt;
    if(height>limit){height=limit;velocity=Math.min(velocity,0);}
    if(height<=0){
      if(velocity< -2.2)landing=.146;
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
  return {press,release,relax,reset,begin,speed,advance,halt,blockedAxis,rise,finish,status,
    obstruct(){if(!crouched)blocked=.65;},
    get crouched(){return crouched;},
    get airborne(){return height>0||velocity>0;},
    get running(){return running;},
    get waiting(){return blocked>0&&!low&&!crouched;}};
}
