// Coordinates on the ground are hull-relative. Only the two legs of this
// path meet at the cupola. A station, a view change or a key cannot eject us.
import {footClear} from './range.js';
import {isGun} from './kit.js';
import {trackName,wrenchHint} from './repair.js';
import {clamp,wrap} from './sim.js';
import {rotate,approachPoint,turnKeys} from './walk.js';
import {hullScale} from './scale.js';
export const cupola={x:.46,y:2.02,z:.43};
const smooth=x=>(x=clamp(x,0,1),x*x*(3-2*x));
const mix=(a,b,t)=>a+(b-a)*t;
const opening=a=>rotate(cupola,a);
export const bySide=p=>Math.abs(p.x)<=3.2*hullScale&&Math.abs(p.x)>=1.5*hullScale&&Math.abs(p.z)<1.7*hullScale;
export function turnOutside(p,dx,dy){
  p.yaw=wrap(p.yaw+dx);
  p.pitch=clamp(p.pitch+dy,-1.46,1.46);
}
export function hatchRoute(sim,walk,notify=()=>{},sound=()=>{}){
  const {s}=sim;
  function under(){
    const q=opening(s.turret);
    return Math.hypot(walk.p.x-q.x,walk.p.z-q.z)<.29;
  }
  function guide(){
    if(s.melee||s.climb||walk.body.airborne)return;
    if(s.holding)return notify('攀爬需要双手 · 按 1–4 把物品收进空格');
    if(s.external)return notify(bySide(s.outdoor)?'按 E 攀上车身，从舱口回车':'靠近车身左侧或右侧中段，按 E 上车');
    if(s.seat)return notify('先右键离开操作位');
    if(s.holding||s.motion||s.work)return notify('攀爬需要双手 · 请先放下物品并完成操作');
    walk.go('hatch',cupola);
  }
  // One E press requests the entire trip. The walking task owns the
  // callback, so a cancelled route can never fire on a later interaction.
  function allowed(){
    if(s.range?.drill||s.range?.goalReached||s.range?.run?.failed||!s.hp||s.climb||s.bandage||s.melee||walk.body.airborne)return false;
    if(Math.abs(s.speed)>.01){notify('请先停稳坦克再进出舱');return false;}
    if(s.pack!=null){notify('按 G 卸下补给箱后再进舱');return false;}
    if(s.holding){notify('按 1–4 收好手中物品，再按 E 进出舱');return false;}
    if(s.motion||s.work){notify('完成手上操作后再按 E');return false;}
    return true;
  }
  function through(){
    if(!allowed()||s.seat)return;
    if(!s.external&&!under())return notify('通道受阻 · 移步后按 E 重试');
    if(!s.hatch&&!s.external)sim.use('openHatch');
    if(!s.hatch)return notify('舱盖未开启 · 等待车组开盖');
    interact();
  }
  function request(){
    if(walk.exiting||!allowed())return false;
    if(s.external){
      if(!bySide(s.outdoor)){guide();return false;}
      through();return !!s.climb;
    }
    walk.leave();walk.cancel();
    if(under()){through();return !!s.climb;}
    walk.go('hatch',cupola,through);
    notify('出舱中',1.25);
    return true;
  }
  function interact(close=false){
    if(s.range?.drill||s.pack!=null)return;
    if(s.melee||s.climb||walk.body.airborne||s.seat||s.motion||s.work||Math.abs(s.speed)>.01)return;
    if(s.holding)return notify('攀爬需要双手 · 按 1–4 把物品收进空格');
    if(!s.external){
      if(!under())return;
      if(!s.hatch||close){
        sim.use('hatch');s.hatchTime=s.time;
        notify(s.hatch?'舱盖已打开':'舱盖已关闭',.8);return;
      }
    }else if(!bySide(s.outdoor))return guide();
    if(!s.hatch)return;
    const cap=opening(s.turret),back=s.external;
    let side=back?Math.sign(s.outdoor.x):Math.sign(cap.x)||1;
    if(!back&&!footClear(s,side*2.83,.94)){
      side=-side;
      if(!footClear(s,side*2.83,.94))return notify('两侧落脚点被挡住 · 先移动车辆');
    }
    const end=back?{...s.outdoor}:{x:side*2.83,y:1.59,z:.94,yaw:-side*1.22,pitch:.146};
    if(!back&&s.fault&&s.kit.slots.includes('wrench')){
      s.kit.active=-1;
      // Face the hull on landing. The player must still approach the break.
      end.yaw=-side*.9;end.pitch=-.41;
    }else if(!back&&s.kit.slots.some(isGun)){
      if(!isGun(s.kit.slots[s.kit.active]))s.kit.active=s.kit.slots.findIndex(isGun);
      end.yaw=side*.25;end.pitch=-.05;
    }
    sim.kit.cancel();sim.clear();walk.cancel();walk.body.reset();
    s.outdoor.slide=s.outdoor.moveSpeed=0;
    s.climb={back,elapsed:0,cap,end,side,start:{...walk.view},
      wait:back?0:Math.max(0,.62-(s.time-s.hatchTime))};
    notify(back?'进舱中':'出舱中',1);sound('clunk');
  }
  function climb(dt){
    const c=s.climb,{back,cap,end,side,start}=c;
    c.elapsed+=dt;
    const t=clamp((c.elapsed-c.wait)/2,0,1),phase=back?1-t:t;
    // The inside and outside use slightly different scales. Cross at the
    // hatch rim, masking the lens only for the instant the head passes it.
    const cross=.36;
    s.blink=1-smooth(Math.abs(phase-cross)/.078);
    s.external=phase>=cross;
    if(!s.external){
      const q=phase/cross,ease=smooth(q*1.75);
      const pose=back?{...approachPoint('hatch',null,s.turret),pitch:.08,y:1.36}:start;
      Object.assign(walk.view,{
        x:mix(pose.x,cap.x,ease),z:mix(pose.z,cap.z,ease),
        y:mix(pose.y,2.23,smooth(q)),pitch:mix(pose.pitch,1.14,ease),yaw:pose.yaw
      });
    }else{
      const q=(phase-cross)/(1-cross),toEdge=smooth(q/.69),down=smooth((q-.48)/.52);
      Object.assign(s.outdoor,{
        x:mix(mix(.93*cap.x,side*1.91,toEdge)*hullScale,end.x,down),
        y:mix((3.11+Math.sin(Math.PI*toEdge)*.52)*hullScale,end.y,down),
        z:mix((.86*cap.z-.29)*hullScale,end.z,smooth(q)),pitch:mix(-.63,end.pitch,down),
        yaw:wrap(side*1.32+wrap(end.yaw-side*1.32)*smooth(q))
      });
    }
    if(t<1)return;
    s.blink=0;s.climb=null;
    if(back){
      Object.assign(walk.p,approachPoint('hatch',null,s.turret),{pitch:.1,y:1.36});
      Object.assign(walk.view,walk.p);
    }else if(s.fault)notify(s.kit.slots.includes('wrench')?'':trackName(s)+'待修 · '+wrenchHint(s),2.5);
    sound('step');
  }
  const turn=(dx,dy)=>turnOutside(s.outdoor,dx,dy);
  function step(dt){
    if(s.climb)return climb(dt);
    if(!s.external){
      if(walk.exiting&&!allowed())walk.stopRoute();
      return walk.step(dt);
    }
    const p=s.outdoor,k=code=>+walk.keys.has(code),body=walk.body;
    if(s.hp&&!s.bandage&&!s.emoteTime)turnKeys(walk.keys,dt,turn);
    if(body.sliding&&(!s.hp||s.bandage||s.work||s.motion||s.emoteTime))body.halt();
    const wasRunning=body.running,sliding=body.sliding;
    body.begin(dt);
    const r=k('KeyD')-k('KeyA'),f=k('KeyW')-k('KeyS');
    const aim=s.kit.aim,pace=body.speed(2.7,4.75,1.48);
    const braced=body.crouched?.91:1.42;
    const d=body.advance(dt,r,f,p.yaw,pace+(braced-pace)*aim,true);
    const x=p.x+d.x,z=p.z+d.z;
    // Loose shoes project out of the broken side. Keep the camera and
    // shoulders clear so the player can still look down onto the coupling.
    const clear=(x,z)=>{
      const broken=x>0?s.damage.right:s.damage.left;
      const endPlate=z>0?s.damage.engine:s.damage.armor;
      return Math.abs(x)>(broken?1.83:1.61)*hullScale||Math.abs(z)>(endPlate?3.32:3.05)*hullScale;
    };
    const ox=p.x,oz=p.z;
    if(sliding){
      // Sweep the short path instead of projecting the skid along a wall.
      const steps=Math.ceil(Math.hypot(d.x,d.z)/.1);
      for(let i=1;i<=steps;i++){
        const tx=ox+d.x*i/steps,tz=oz+d.z*i/steps;
        if(!clear(tx,tz)||!footClear(s,tx,tz)){body.halt();break;}
        p.x=tx;p.z=tz;
      }
    }else{
      if(clear(x,p.z)&&footClear(s,x,p.z))p.x=x;
      if(clear(p.x,z)&&footClear(s,p.x,z))p.z=z;
      body.blockedAxis(x!==p.x,z!==p.z);
    }
    p.slide=body.slide;
    const prev=p.stride,travel=Math.hypot(ox-p.x,oz-p.z);
    p.moveSpeed=dt>0?travel/dt:0;
    const moving=!body.airborne&&travel>.0001;
    body.finish(moving);
    // An actual sprint start takes priority. Holding Shift while standing
    // still, pushing against a wall or crouch-walking is not a sprint.
    if(!wasRunning&&body.running&&(r||f))sim.kit.interrupt();
    if(moving&&!sliding)p.stride+=travel*4;
    if((Math.sin(prev)>0)!==(Math.sin(p.stride)>0))sound('step');
    // The gun projects beyond the tracks, even when the turret is broadside.
    const q=rotate({x:p.x/hullScale,z:p.z/hullScale+.29},-s.turret),along=-q.z-.88;
    const ceiling=Math.abs(q.x)<.24&&along>0&&along<2.58+s.weapons.extension
      ?(2.17+along*Math.tan(s.pitch)-.23)*hullScale:2.25;
    const base=body.crouched?.92-.19*p.slide:1.59;
    const y=base+body.rise(dt,Math.max(0,ceiling-base))+(moving&&!sliding?.017*(1-.76*aim)*Math.sin(p.stride*2):0);
    p.y=Math.min(ceiling,p.y+(y-p.y)*(1-Math.exp(-dt*26)));
    p.airborne=body.airborne;
  }
  return {step,under,guide,interact,request};
}
