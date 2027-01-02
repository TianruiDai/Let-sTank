import {makeBird} from './bird.js';
// Each actor owns its joints and motion history. The library shares only meshes.
import * as T from 'three';
import {heightAt} from './escapeMap.js';
import {fallingSoldier} from './fallen.js';
import {geometry} from './models.js';
import {makeFieldMaterial} from './fieldCloth.js';

const V=(...x)=>new T.Vector3(...x),down=V(0,-1,0),front=V(0,0,1);
const {sin,cos,PI}=Math,{lerp,smoothstep,clamp,damp}=T.MathUtils,tau=2*PI;
const q=V(),elbow=V(),axis=V(),wrist=V(),pole=V(),torsoOffset=new T.Matrix4().makeTranslation(0,.073,0);
const vertical=V(0,1,0),normal=V(),slopeQ=new T.Quaternion();
const inverse=new T.Quaternion(),rotation=new T.Quaternion(),angles=new T.Euler();
const ignore=()=>{};
const thighLength=.414,shinLength=.392,ankle=.1005;
const reach2=(thighLength+shinLength-.002)**2;

// Narrower lateral steps need a faster cadence. Integrate only the phase
// difference so turning partway through a stride never resets either boot.
function cadence(){
  let previous,phase=0;
  return (distancePhase,ratio,reset)=>{
    const delta=distancePhase-previous;
    previous=distancePhase;
    if(reset||!(delta>=0&&delta<tau))phase=distancePhase;
    else phase+=delta*ratio;
    return phase;
  };
}

function uniform(parent,enemy,shadow){
  const prefix=enemy?'sentinel':'patrol',tag=enemy?'axis.':'crew.';
  const material=makeFieldMaterial(enemy);
  function mesh(owner,id,part,x=0,y=0,z=0){
    const m=new T.Mesh(geometry('crew',part),material);
    m.name=tag+id;m.position.set(x,y,z);
    m.castShadow=shadow;m.receiveShadow=true;
    if(!enemy){m.raycast=ignore;m.userData.nonBlocking=true;}
    owner.add(m);return m;
  }
  const hips=mesh(parent,'body',prefix+'Belt');
  const body=mesh(hips,'jacket',prefix+'Jacket');
  const head=mesh(body,'head',prefix+'Head',0,.571,.014);
  function segment(node,p,end){
    node.position.copy(p);
    axis.subVectors(end,p);
    node.scale.y=axis.length();
    node.quaternion.setFromUnitVectors(down,axis.normalize());
  }
  const limbs=[-1,1].map(side=>{
    const name=side<0?'left':'right';
    const thigh=mesh(hips,name,prefix+'Thigh',side*.1);
    const shin=mesh(thigh,name+'Shin','Puttee',0,-thighLength);
    const boot=mesh(shin,name+'Boot','Boot',0,-shinLength);
    const sleeve=mesh(body,'upper'+side,prefix+'Sleeve');
    const cuff=mesh(body,'lower'+side,prefix+'Cuff');
    const glove=mesh(body,'glove'+side,'Glove');
    const shoulder=V(),origin=V(),foot=V(),knee=V(),sole=new T.Quaternion();
    function arm(target,bend,roll=0,raise=0,drive=0,free=false){
      shoulder.set(side*.211,.449+raise,.005+drive);
      if(bend)elbow.copy(bend);
      else{
        // Reach for the moving socket, with the elbow pointing out and down.
        q.subVectors(target,shoulder);
        const d=q.length();
        q.normalize();
        if(free)pole.set(side*.17,-.42,-.94);
        else pole.set(side*.61,-1,-.42);
        pole.addScaledVector(q,-q.dot(pole)).normalize();
        elbow.lerpVectors(shoulder,target,.485)
          .addScaledVector(pole,Math.sqrt(Math.max(.001,.308**2-(d*.485)**2)));
      }
      segment(sleeve,shoulder,elbow);segment(cuff,elbow,target);
      glove.position.copy(target);glove.rotation.set(-.2,-side*.22,roll);
      glove.scale.x=side;
    }

    function plant(phase,walk,run,duck,x,z,jump,length,brace,terrain){
      // Normalized time starts at heel strike. In stance the boot travels
      // backwards exactly one metre for each metre the root moves forward.
      // The cubic return has the same velocity at lift-off and touchdown.
      const t=T.MathUtils.euclideanModulo(phase/tau+(side<0?.5:0),1);
      const cross=Math.abs(x),stance=.566-.17*run+.039*duck-.093*cross;
      const swing=clamp((t-stance)/(1-stance),0,1);
      const step=length*walk*(stance*.5-t+smoothstep(swing,0,1));
      const lift=sin(PI*swing)**2*(1.29-.62*swing);
      const roll=(.3+.28*run)*smoothstep(t,stance-.13,stance+.13)
        -(.44+.28*run)*smoothstep(swing,.41,.99)-.14*(1-smoothstep(t,0,.104));
      const pitch=roll*walk*z+jump*(.33+.14*side);
      const toe=side*(.087+duck*.14)+x*walk*.41;
      const spread=.117+.04*duck+.12*cross*walk;
      const height=ankle*cos(pitch)+Math.max(.208*sin(pitch),-.083*sin(pitch));
      foot.set(side*spread+step*x,
        height+walk*lift*(.115+.163*run-.036*duck)+jump*(.187+.061*side)*(1-.68*duck),
        step*z+side*(.026+.091*brace+.078*walk*cross+.176*jump));
      sole.setFromEuler(angles.set(pitch,toe,0,'YXZ'));
      // The root stays vertical. Tilt each planted sole about its own
      // ankle and let the leg IK absorb the difference in contact height.
      if(terrain){
        const {x:cx,z:cz,y:level}=terrain.position,a=terrain.rotation.y,c=cos(a),s=sin(a);
        const wx=cx+c*foot.x+s*foot.z,wz=cz+c*foot.z-s*foot.x;
        const dx=(heightAt(wx+.105,wz)-heightAt(wx-.105,wz))/.21;
        const dz=(heightAt(wx,wz+.105)-heightAt(wx,wz-.105))/.21;
        const weight=1-smoothstep(jump,0,.3);
        normal.set((s*dz-c*dx)*weight,1,-(s*dx+c*dz)*weight).normalize();
        sole.premultiply(slopeQ.setFromUnitVectors(vertical,normal));
        foot.y+=weight*clamp(heightAt(wx,wz)-level,-.27,.27)+ankle*(1/normal.y-1);
      }
      origin.copy(thigh.position).applyQuaternion(hips.quaternion).add(hips.position);
      const dx=foot.x-origin.x,dz=foot.z-origin.z;
      return foot.y-origin.y+Math.sqrt(Math.max(0,reach2-dx*dx-dz*dz));
    }
    function solve(height,lateral,seated){
      if(seated){
        thigh.rotation.set(-1.42,0,0);shin.rotation.set(1.51,0,0);boot.rotation.set(-.09,0,0);
        return;
      }
      // Solve in actor space first, then undo the pelvis and thigh rotations.
      // Knee flexion absorbs the weight transfer without stretching the shins.
      origin.y+=height;
      axis.subVectors(foot,origin);
      const d=Math.max(.02,axis.length()),a=(thighLength**2-shinLength**2+d*d)/(2*d);
      axis.divideScalar(d);
      pole.set(.18*side+.39*lateral,0,1);
      pole.addScaledVector(axis,-axis.dot(pole)).normalize();
      knee.copy(axis).multiplyScalar(a).addScaledVector(pole,Math.sqrt(Math.max(0,thighLength**2-a*a)));
      rotation.setFromUnitVectors(down,knee.normalize());
      thigh.quaternion.copy(hips.quaternion).invert().multiply(rotation);
      q.subVectors(foot,origin).addScaledVector(knee,-thighLength);
      inverse.copy(rotation).invert();
      rotation.setFromUnitVectors(down,q.normalize());
      shin.quaternion.copy(inverse).multiply(rotation);
      boot.quaternion.copy(rotation).invert().multiply(sole);
    }
    // The glove is authored with the fingers pointing down. Keep the
    // knuckles in line with the cuff, softening the wrist during a sprint.
    function rest(fore){glove.rotation.x=-.78*fore;}
    return {arm,plant,solve,side,rest};
  });
  function stride(phase,walk,run,duck,seated,x,z,jump,landing,length,brace,terrain){
    const wave=cos(phase-.17)*walk,sway=sin(phase)*walk;
    hips.position.set(.031*sway,0,-.081*duck-.025*landing);
    hips.rotation.set(0,-.108*wave*z+.19*x*walk,.049*sway,'YXZ');
    if(seated){hips.rotation.set(0,0,0);hips.position.set(0,0,0);}
    const absorb=.5+.5*cos(phase*2-.86);
    let height=seated?.1005+.414*cos(1.42)+.392*cos(.09):
      .897-.384*duck-.088*landing-.042*jump-walk*(.044+.024*run+(.052+.048*run)*absorb);
    if(!seated)for(const limb of limbs)
      height=Math.min(height,limb.plant(phase,walk,run,duck,x,z,jump,length,brace,terrain));
    hips.position.y=height;
    for(const limb of limbs)limb.solve(height,x*walk,seated);
  }
  return {mesh,material,hips,body,head,limbs,stride};
}

export function fieldCrew(parent,shadows=false){
  if(!geometry('crew','patrolBelt'))return null;
  const avatar=new T.Group();avatar.name='crew.rainbird';avatar.userData.nonBlocking=true;
  parent.add(avatar);
  const {hips,body,head,limbs,stride,material}=uniform(avatar,false,shadows);
  const advance=cadence();
  let landing=0,previousLift=0;
  function pose(time,phase,walk,run,crouch,seated,grip,look=0,action,motion){
    const jump=motion?.jump||0,brace=motion?.brace||0,aim=motion?.aim||0;
    const kick=clamp(motion?.kick||0,0,1),duck=Math.min(1.18,crouch+(action?.knees||0));
    const x=-(motion?.strafe||0),z=motion?.forward??1;
    const sit=seated||action?.seat>.5;
    if(sit){walk=run=0;}
    walk*=1-jump;
    // Match the distance-to-phase conversion in crewMotion.moveCrew.
    const length=tau/(4.8+2*crouch-1.25*run)/(1+.56*Math.abs(x))*(avatar.scale.x<1?.78/avatar.scale.x:1);
    stride(phase,walk,run,duck,sit,x,z,jump,landing,length,brace,motion?.grounded?avatar:null);
    const wave=walk*cos(phase-.2),sway=walk*sin(phase-.24);
    const breath=sin(time*2.63)*(1-aim*.76);
    const drive=z*(walk*(.047+.098*run)+.006*clamp(motion?.walkVelocity||0,-9,9));
    const twist=.129*wave*z*(1-.77*brace)-hips.rotation.y;
    const lean=.51*(motion?.loadingLean||0);
    body.rotation.set(.045+.309*duck+lean+drive+.085*jump+.146*landing-.071*kick+.009*breath+(action?.bend||0),
      twist-.165*brace-.037*kick+(action?.turn||0),
      -.095*sway-.119*x*walk+.04*brace+(action?.lean||0),'YXZ');
    head.rotation.set(-(grip?.pitch||0)-.22*duck-lean-.74*drive-.081*landing+.028*kick+.012*breath+(action?.pitch||0),
      look-.83*(body.rotation.y+hips.rotation.y)+.018*sin(time*1.4)+(action?.yaw||0),
      -.47*body.rotation.z+(action?.tilt||0),'YXZ');
    if(grip){
      avatar.updateMatrix();hips.updateMatrix();body.updateMatrix();
      grip.body.copy(avatar.matrix).multiply(hips.matrix).multiply(body.matrix).multiply(torsoOffset);
      if(grip.stroke)grip.alignHands();
    }
    for(const limb of limbs){
      const side=limb.side,hand=side<0?'right':'left',gesture=action?.[hand];
      const counter=-side*walk*cos(phase-.46)*z;
      if(gesture){
        wrist.set(gesture.x*.74,gesture.y+.1,gesture.z*.84);
        limb.arm(wrist,elbow.set(gesture.ex*.76,gesture.ey+.067,gesture.ez*.87),gesture.roll);
      }else if(grip?.[hand]){
        wrist.copy(grip[hand]);wrist.y+=.073;
        if(grip.stroke){
          // A late pose update can place a peer too far from the mouth.
          // Do not stretch the forearm to bridge a stale position.
          q.set(side*.211,.449,.005);
          wrist.sub(q).clampLength(0,.615).add(q);
        }
        limb.arm(wrist,null,.09*side*brace,.014*counter+.021*kick+.012*aim,
          .016*counter-.032*kick+(side>0?.042:.008)*brace);
      }else{
        // Swing the upper arm against the foot on the same side. The hand
        // follows a second arc at the elbow; never animate sleeve lengths.
        const stride=walk*(1-.37*duck),sprint=run*stride;
        const pulse=-side*cos(phase-.18)*z,trail=-side*cos(phase-.42)*z;
        const armSwing=(.29*stride+.37*sprint)*pulse;
        const upper=-.15-.13*sprint+.21*duck-.07*jump+armSwing+.009*breath;
        const fore=.234+.19*stride+.95*sprint+.49*duck+.59*jump+
          (.31*stride+.49*sprint)*trail+.012*breath;
        const out=.051+.026*sprint+.077*jump+.032*duck+.012*Math.abs(x)*stride;
        const tip=.01-.056*Math.max(0,trail)*sprint+.011*x*sway*side;
        const a=Math.sqrt(.308**2-out*out),b=Math.sqrt(.304**2-tip*tip);
        const rise=.006*counter,lead=.008*counter;
        elbow.set(side*(.211+out),.449+rise-a*cos(upper),.005+lead+a*sin(upper));
        wrist.set(elbow.x+side*tip,elbow.y-b*cos(fore),elbow.z+b*sin(fore));
        limb.arm(wrist,elbow,side*.06,rise,lead);
        limb.rest(fore);

      }
    }
  }
  function draw(slot,m,x,y,z,yaw,duck,inside,action,time,angle,dt,reset,gear){
    avatar.visible=true;avatar.scale.setScalar(inside?(m.seat?.78:.865):1);
    avatar.position.set(x,y+(inside&&m.seat>=3?.31:0)+slot.fall*.29,z);
    avatar.rotation.set(slot.fall*1.47,PI-yaw,0,'YXZ');
    if(reset||m.seat||m.climb||!m.hp)landing=0;
    else{
      const descent=clamp((previousLift-slot.lift)/Math.max(.001,dt*3),0,1);
      landing=damp(landing,descent*(1-smoothstep(slot.lift,0,.154)),descent?28:14,dt);
    }
    previousLift=slot.lift;
    // Follow the case, then ease the shoulders back when the receiver
    // takes ownership of the round or a round leaves the carrier.
    const press=gear?.stroke?.push||0;
    slot.loadingLean=reset||m.seat||!m.hp?press:damp(slot.loadingLean||0,press,23,dt);
    const phase=advance(slot.stride,1+.56*Math.abs(slot.strafe),reset);
    pose(time,phase,slot.walk,slot.run,Math.max(duck,slot.fall),m.seat,gear,slot.lookYaw,action,slot);
    if(slot.held)slot.attach();
  }
  function label(out){head.getWorldPosition(out);parent.worldToLocal(out);out.y+=avatar.scale.y*.37;}
  function dispose(){avatar.removeFromParent();material.dispose();}
  return {avatar,head,draw,pose,label,dispose};
}

export function fieldSentinel(role,shade,muzzle,scopeGlint){
  const {root:group,hips,body,head,pose}=makeBird(null,true);
  const gun=new T.Mesh(geometry('crew','arm_'+role),makeFieldMaterial(true));
  gun.name='axis.rifle';gun.castShadow=gun.receiveShadow=true;body.add(gun);
  const left=V(),right=V();
  const reach=role==='sniper'?1.29:role==='gunner'?1.09:.91;
  const flash=muzzle(gun,0,.064,reach,.081);
  const lens=role==='sniper'?new T.Group():null;
  if(lens){
    lens.name='axis.lens';lens.position.set(0,.152,.315);
    gun.add(lens);
  }
  const glint=lens?scopeGlint(lens,front):null;
  const shadow=new T.Mesh(shade,new T.MeshBasicMaterial({color:0x1b1814,vertexColors:true,
    transparent:true,depthWrite:false,side:T.DoubleSide}));
  shadow.name='axis.shadow';shadow.userData.nonBlocking=true;group.add(shadow);
  const fall=fallingSoldier(group,hips,body,head,gun,shadow);
  group.userData.articulated=true;
  const advance=cadence();
  let lastTime,lastX,lastZ,walk=0,forward=1,lateral=0;
  group.axisPose=(o,time)=>{
    if(fall(o)){flash(0);glint?.(0);lastTime=undefined;return;}
    // Cover moves may be sideways or backwards while facing the crew.
    const dt=time-lastTime,dx=o.x-lastX,dz=o.z-lastZ,d=Math.hypot(dx,dz);
    const aim=o.hp?o.aim||0:0,kick=o.hp?clamp((o.flash||0)/.18,0,1):0;
    const target=o.hp?smoothstep(Math.abs(o.speed||0),0,.73):0;
    if(!(dt>=0&&dt<.3)||d>.8||!o.hp){
      walk=target;forward=1;lateral=0;
    }else{
      walk=damp(walk,target,18,dt);
      if(d>.0001){
        const c=cos(o.yaw||0),s=sin(o.yaw||0);
        forward=damp(forward,(dx*s+dz*c)/d,22,dt);
        lateral=damp(lateral,(dx*c-dz*s)/d,22,dt);
      }
    }
    lastTime=time;lastX=o.x;lastZ=o.z;
    const duck=o.duck||0,jump=o.vault||0,slide=o.slide||0;
    const crouch=Math.max(.6*aim,duck);
    const ratio=1+.56*Math.abs(lateral)+.25*duck;
    const run=smoothstep(o.speed||0,2.2,3.8)*(1-crouch);
    shadow.position.y=o.terrain?(jump?heightAt(o.x,o.z)-o.y:0):-(o.y||0);
    const cycle=advance((o.stride||0)*tau/1.32,ratio,dt<0||d>.8);
    // Keep the original live muzzle in actor coordinates. The wings
    // solve against the two sockets before the receiver is parented.
    gun.position.set(lerp(-.151,-.23,aim),
      lerp(1.065+.014*walk*cos(cycle*2)-.351*duck-.084*jump-.12*slide,1.016,aim),
      lerp(.247+.024*duck,.22,aim)-.081*kick);
    gun.rotation.set(.29*(1-aim)-.07*kick-(o.pitch||0)*aim+.12*duck,
      (o.terrain?1.355:1.024)*(1-aim)+.04*duck,0,'YXZ');
    right.set(0,-.012,0).applyQuaternion(gun.quaternion).add(gun.position);
    left.set(0,-.012,.302).applyQuaternion(gun.quaternion).add(gun.position);
    pose({time,walk,run,phase:cycle,crouch,air:jump,slide,slideSide:o.slideSide,armed:true,aim,shot:kick,
      forward,strafe:lateral,length:1.32/ratio,terrain:o.terrain?group:null,pitch:(o.pitch||0)*aim,right,left});
    inverse.multiplyQuaternions(hips.quaternion,body.quaternion).invert();
    gun.position.sub(hips.position).applyQuaternion(inverse);gun.quaternion.premultiply(inverse);
    flash(kick);glint?.(o.hp?o.glint||0:0);
  };
  group.axisPose({hp:1},0);
  return group;
}
