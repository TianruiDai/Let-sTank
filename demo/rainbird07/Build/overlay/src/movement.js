// Player input and gravity are shared by the turret deck and the ground.
// The standalone window owns Ctrl. A regular browser can intercept Ctrl+W
// before JavaScript receives W, so the web build uses C for either mode.
const desktop=typeof __WINDOWS_APP__!=='undefined'&&__WINDOWS_APP__;
export const crouchKey=desktop?'Ctrl':'C';
const control=code=>code==='ControlLeft'||code==='ControlRight';
export function acceptsKey(e,inWindow=desktop){
  return !e.altKey&&!e.metaKey&&(inWindow||(!e.ctrlKey&&!control(e.code)));
}
const duckKey=code=>control(code)||code==='KeyC';
export const gameKey=code=>/^(Key[WASDEQRFZC]|Space|Arrow(Up|Down|Left|Right)|(Shift|Control)(Left|Right))$/.test(code);
export function movement(keys,sound){
  let toggleSprint=false,toggleCrouch=false,sprintOn=false,crouchOn=false;
  let height=0,velocity=0,blocked=0,low=false;
  let crouched=false,running=false,landing=0;
  // Velocity belongs to the person, never to an occupied vehicle station.
  // Integrate each short push-off rather than taking a frame-sized impulse.
  let vx=0,vz=0,fromX=0,fromZ=0,command=0,elapsed=0,period=0;
  const delta={x:0,z:0};
  const duration=.68;
  let slide=0,recovery=0,bearing=0,forwardSprint=false;

  // Slide direction belongs to the planted foot, not the camera. Integrate
  // a linear 5.85 -> 1.15 m/s brake so a dropped frame adds no distance.
  function coast(dt,strafe){
    const end=Math.max(0,slide-dt),span=slide-end;
    const turn=strafe*.68*span;
    const distance=span*(1.15+4.7*(slide+end)/duration*.5);
    delta.x=distance*Math.sin(bearing+turn*.5);
    delta.z=-distance*Math.cos(bearing+turn*.5);
    bearing+=turn;slide=end;
    const speed=1.15+4.7*end/duration;
    vx=speed*Math.sin(bearing);vz=-speed*Math.cos(bearing);
    command=-1;
    return delta;
  }
  function halt(){
    slide=0;forwardSprint=false;
    vx=vz=fromX=fromZ=command=elapsed=period=0;
    delta.x=delta.z=0;
  }
  function blockedAxis(x,z){
    if(x)vx=fromX=0;
    if(z)vz=fromZ=0;
  }
  function advance(dt,r,f,yaw,pace,outside=false){
    const airborne=height>0||velocity>0;
    forwardSprint=outside&&running&&f>0&&!airborne;
    if(outside&&slide)return coast(dt,r);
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
  const sprintHeld=()=>keys.has('ShiftLeft')||keys.has('ShiftRight');
  const duckHeld=()=>keys.has('KeyC')||keys.has('ControlLeft')||keys.has('ControlRight');
  const requested=()=>toggleCrouch?crouchOn:duckHeld();
  function setModes(prefs){
    const sprint=prefs.toggleSprint===true,duck=prefs.toggleCrouch===true;
    if(sprint!==toggleSprint||duck!==toggleCrouch)relax();
    toggleSprint=sprint;toggleCrouch=duck;
  }
  function release(code){keys.delete(code);}
  function press(code,time,external,underRoof,canSlide=true){
    if(keys.has(code))return;
    // Flip on the first down edge only, including overlapping left/right keys.
    // A held crouch has priority. A low roof constrains height independently.
    if(duckKey(code)&&!duckHeld()){
      // Require a fresh crouch edge after a real grounded sprint. Releasing
      // crouch changes the exit stance, never the current skid or its aim.
      if(external&&canSlide&&forwardSprint&&running&&!slide&&!recovery&&!height&&!velocity&&
          keys.has('KeyW')&&!keys.has('KeyS')&&Math.hypot(vx,vz)>3.5){
        bearing=Math.atan2(vx,-vz);
        slide=duration;recovery=1.35;
        running=false;crouched=true;
        sound('slide');
      }
      if(toggleCrouch)crouchOn=!crouchOn;
      sprintOn=false;
    }else if((code==='ShiftLeft'||code==='ShiftRight')&&!sprintHeld()){
      crouchOn=false;
      if(toggleSprint&&!requested())sprintOn=!sprintOn;
    }
    keys.add(code);
    if(code!=='Space'||slide||height>0||velocity!==0)return;
    if(underRoof){blocked=.75;return;}
    landing=0;velocity=external?4.25:3.22;
  }
  function relax(){
    halt();keys.clear();crouchOn=sprintOn=running=false;blocked=0;
  }
  function reset(underRoof=false){
    relax();recovery=velocity=height=landing=0;crouched=low=underRoof;
  }
  function begin(dt,underRoof=false){
    low=underRoof;blocked=Math.max(0,blocked-dt);
    recovery=Math.max(0,recovery-dt);
    crouched=low||slide>0||requested();
    if(!low&&crouched)blocked=0;
    running=false;
  }
  function speed(walk,jog,duck){
    if(crouched)return duck;
    running=toggleSprint?sprintOn:sprintHeld();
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
    if(blocked&&!crouched)return '前舱低矮 · '+(toggleCrouch?'按一下 ':'按住 ')+crouchKey+' 蹲下';
    if(height>0||velocity>0)return '跳跃';
    if(low&&!requested())return '低矮处 · 离开后自动起身';
    if(slide)return '滑铲';
    if(crouched)return '蹲姿';
    return running?'跑步':'';
  }
  return {press,release,setModes,relax,reset,begin,speed,advance,halt,blockedAxis,rise,finish,status,
    obstruct(){if(!crouched)blocked=.65;},
    get sliding(){return slide>0;},
    get slide(){return Math.min(1,(duration-slide)/.08,slide/.16);},
    get crouched(){return crouched;},
    get airborne(){return height>0||velocity>0;},
    get running(){return running;},
    get waiting(){return blocked>0&&!low&&!crouched;}};
}
