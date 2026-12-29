// Runtime pose adapter for a Y-up MMD rig in its unrotated bind frame.
// Everything is evaluated from time and the local player's replicated state.
// Do not integrate frame deltas: a remote viewer may join halfway through a gesture.
import {cryTiming,createFoldedSeat,tearDrops} from './cry.js';
import {createStride} from './stride.js';
import {Quaternion,Vector3,MathUtils} from 'three';

const {sin,cos,abs,sqrt,max,PI}=Math;
const {smoothstep,clamp,lerp}=MathUtils;
const gestures=new Set(['happy','salute','angry','sad','shock','wink']);
const vec=()=>new Vector3(),quat=()=>new Quaternion();
const X=new Vector3(1,0,0),Z=new Vector3(0,0,1);

// Positive pitch raises the barrel. The view-model socket and both hand
// solvers use the same angle, including the upward kick and reload arc.
export function weaponPitch(angle=0,aim=0,kick=0,run=0,reload=0){
  return clamp(angle,-.69,.63)+kick*.137-(.12+.19*run)*(1-aim)+.166*sin(PI*reload);
}

export function createPlayerPose(root){
  const joints=[],channels=[],slots=[];
  let character='player';
  root.traverse(o=>{
    if(o.userData?.character)character=o.userData.character;
    else if(o.name==='Ceobe')character='ceobe';
    const match=/^B(\d+)$/.exec(o.name);
    if(match&&o!==root){
      joints[Number(match[1])]=o;
      if(Number.isInteger(o.userData?.pmx))slots[o.userData.pmx]=Number(match[1]);
    }
    if(o.morphTargetInfluences)for(const [k,i] of Object.entries(o.morphTargetDictionary||{})){
      const m=/^M(\d+)$/.exec(k);
      if(m&&+m[1]<40)channels.push({values:o.morphTargetInfluences,i,id:+m[1]});
    }
  });
  if([2,17,34,74,81,90,103,122,129,138,151].some(id=>!joints[id]))return null;
  const ceobe=character==='ceobe'||character==='tide';
  const kokoro=character==='kokoro',miyabi=character==='miyabi';
  const sharedFace=ceobe||kokoro||miyabi;

  // Derive the conversion once, even when an importer scales a parent instead
  // of baking the coordinates. The two ankle chains have identical bind legs.
  const unit=joints[34].position.length()/.42495;
  if(!unit)return null;
  const center=joints[2].position.clone();
  const placeFeet=createStride(joints,unit);
  const sit=createFoldedSeat(joints,character),tears=tearDrops(joints[17],character);
  // In four of the imported rigs B13 is the *pelvis*. Rotating it like
  // the upper chest swings the standing foot below the floor.
  const spine=sharedFace&&joints[23]?[14,15,23]:[13,14,15];
  const morph=new Float32Array(40);
  const turn=(i,x=0,y=0,z=0)=>joints[i]?.rotation.set(x,y,z,'YXZ');
  function limb(a,b){
    const v=vec();
    for(let node=joints[b];node&&node!==joints[a];node=node.parent)v.add(node.position);
    return v.divideScalar(unit);
  }
  const arms=[-1,1].map(sign=>{
    const a=sign===1?74:122,e=a+7,w=a+16;
    const upper=limb(a,e),lower=limb(e,w),finger=limb(w,w+13);
    const l1=upper.length(),l2=lower.length();
    const reach=finger.length()*.84;
    // The bind thumb points towards +Z. Put it on top of the gun, then
    // wrap the support palm around the forestock independently.
    const upright=quat().setFromAxisAngle(Z,-PI*.5-Math.atan2(finger.y,finger.x));
    const shoulder=limb(spine[2],a);
    return {sign,a,e,w,l1,l2,reach,shoulder,upright,grip:vec(),orientation:quat(),
      upper:upper.normalize(),lower:lower.normalize(),finger:finger.normalize()};
  });
  const goal=vec(),pole=vec(),armDir=vec(),foreDir=vec(),fingerDir=vec(),normal=vec();
  const swing=quat(),elbow=quat(),fore=quat(),palm=quat(),twist=quat(),inv=quat();
  const chest=quat(),barrel=quat(),carrier=vec(),delta=vec(),base=vec();
  const middle=arms[0].shoulder.clone().lerp(arms[1].shoulder,.5);
  function holdWeapon({held,aim,pitch,kick,run,reload,walk,stride,crouch}){
    const long=held==='rifle'||held==='smg',rifle=held==='rifle';
    const change=sin(reload*PI),rest=1-aim;
    const angle=weaponPitch(pitch,aim,kick,run,reload);
    chest.identity();
    for(const n of spine)if(joints[n])chest.multiply(joints[n].quaternion);
    inv.copy(chest).invert();
    barrel.setFromAxisAngle(X,-angle);
    // Solve a single two-handed frame. Shorter characters bring the stock
    // in until both wrists fit their arm spans, instead of letting a hand
    // slide away from the trigger when the other arm reaches its limit.
    base.set(long?-.125-.016*abs(angle):-.038,(long?.012:.038)*aim-.111*rest-.093*change+.012*crouch,
      (long?.283:.39+.033*aim)-.024*kick-.041*run*rest-(long?.017:.055)*change);
    // Keep the butt forward of the rib cage at a steep low-ready angle.
    const steep=smoothstep(-angle,.17,.82);
    base.y*=1-.86*steep;
    base.applyQuaternion(barrel);
    base.x+=.009*walk*sin(stride)*rest;
    base.y+=.022*kick+.012*walk*cos(2*stride)*rest;
    let retract=0;
    for(const arm of arms){
      const support=arm.sign>0;
      delta.set(0,0,0);
      if(support){
        if(long)delta.set(.039,rifle?.016:.04,rifle?.257:.244);
        else delta.set(.058,-.01,.029);
        // Drop the off-hand to reach the magazine, then reacquire the grip.
        delta.x+=.053*change;delta.y-=.165*change;delta.z-=change*(long?.13:.049);
      }
      const roll=support?(long?-1.17:-.25):.139;
      const wristBend=support?(long?-.07:-.045):.008;
      const q=arm.orientation;
      q.copy(barrel).multiply(twist.setFromAxisAngle(Z,roll))
       .multiply(twist.setFromAxisAngle(X,-PI*.5+wristBend)).multiply(arm.upright);
      arm.grip.copy(delta).divideScalar(unit).applyQuaternion(barrel).add(base)
        .sub(carrier.copy(arm.shoulder).sub(middle).applyQuaternion(chest))
        .addScaledVector(carrier.copy(arm.finger).applyQuaternion(q),-arm.reach);
      // Project the wrist onto the shot axis. Retract the whole weapon
      // along that axis, keeping the elbow safely away from lockout.
      carrier.copy(arm.grip).applyAxisAngle(X,angle);
      // Reserve elbow flexion in proportion to each rig's measured reach.
      // Ease into the limit over 4 cm to avoid a hard stop on a moving stock.
      const limit=(arm.l1+arm.l2)*(.9+.028*aim-.037*run*rest*(1-steep)-.027*change);
      const over=carrier.z-sqrt(max(0,limit*limit-carrier.x**2-carrier.y**2))-retract;
      if(over>-.02)retract+=over>=.02?over:(over+.02)**2/.08;
    }
    carrier.set(0,0,-retract).applyQuaternion(barrel);
    for(const arm of arms){
      arm.grip.add(carrier).applyQuaternion(inv);
      arm.orientation.premultiply(inv);
    }
  }
  function poseArm(arm,params){
    const {a,e,w,sign:s,l1,l2,upper,lower,finger}=arm;
    const {walk,stride,time,crouch,seat,mood,u,t,pulse,held}=params;
    const {run,forward:travel,strafe,kick,jump,armed,melee}=params;
    const step=walk*sin(stride)*s;
    const swingStep=step*(travel+.36*abs(strafe));
    // Wrist targets are offsets from each shoulder, in metres. The elbow
    // pole stays outside the body and behind the wrist in the neutral pose.
    const idleX=.131+.008*sin(time*1.6+s)+.022*walk+.052*jump-.066*run*swingStep+.031*step*strafe;
    const idleY=-.466+.038*abs(step)+run*(.213+.184*swingStep)+.126*jump;
    const idleZ=.059+(.215+.076*run)*swingStep+.075*run+.09*jump*s;
    let x=idleX,y=idleY,z=idleZ,poleX=.39,poleY=-.19,poleZ=-1;
    let close=.22,thumb=.17,rotation=0,hand=0,point=0;
    poleX+=.28*run;poleY-=.38*run;close+=.27*run;thumb+=.16*run;
    if(seat||crouch){
      const k=seat?1:crouch;
      x=lerp(x,.127,k);y=lerp(y,seat?-.136:-.22+.057*step,k);z=lerp(z,seat?.35:.221+.106*step,k);
      poleY-=.61*k;poleX+=.22*k;close+=.5*k;
    }
    // Let empty hands settle beside the hips. A small asymmetry keeps the
    // wrists apart in depth in a crouch. Both sides follow the same chest
    // breath, with a delayed response on the trailing side.
    const relaxed=!seat&&!held;
    const inhale=sin(time*2.26-.33+.28*s),lag=sin(stride-.36)*walk*s;
    if(relaxed){
      const rest=(1-.78*walk)*(1-jump);
      x-=(.031-.014*crouch)*rest;
      y+=rest*(.011+.008*s+.005*inhale)+.013*s*crouch;
      z+=rest*(.013*s+.009*inhale)+.019*s*crouch;
      rotation=s*(.097+.037*inhale-.09*lag);
      close+=.026*inhale+.019*lag;
    }
    if(held){
      close=.89;thumb=.49;poleX=.51;poleY=-.93;poleZ=-.52;
      if(armed){
        poleX=s<0?.84:.49;poleY=-1.18;poleZ=-.46;
        x=arm.grip.x*s;y=arm.grip.y;z=arm.grip.z;
        point=s<0?.84-.14*kick:.1;
      }else if(held==='knife'){
        const wind=smoothstep(melee,0,.28),cut=smoothstep(melee,.22,.54);
        const recover=smoothstep(melee,.56,1);
        if(s<0){
          x=lerp(.119+.17*wind-.482*cut,.119,recover);
          y=lerp(-.213+.252*wind-.228*cut,-.213,recover);
          z=.276+.177*sin(cut*PI)+.045*(wind-recover);
          rotation=-.39;poleX=.81;
        }else{x=.148;y=-.185;z=.214-.198*sin(PI*melee);close=.35;}
      }else if(held==='wrench'){
        if(s<0){x=.115;y=-.207;z=.272;rotation=-.5;}
        else {close=.24;thumb=.17;poleY=-.1;poleZ=-1;}
      }else if(held==='canA'||held==='canB'){
        x=s<0?.004:.045;y=s<0?-.115:-.285;z=.347;
      }else{x=.078;y=-.246+.046*s;z=.335;rotation=1.16*s;}
    }
    if(u>0){
      // A generous outward sweep clears the face on the way to the brow.
      let k=u,arc=.108*sin(k*PI),tx=0,ty=0,tz=0;
      let flex=.24,roll=0,thumbCurl=.24,forward=0,spread=0;
      switch(mood){
        case 'salute':
          if(s>0){tx=.137;ty=-.49;tz=.047;flex=.09;}
          else{
            tx=.082;ty=.164;tz=.143;flex=.017;thumbCurl=.14;forward=.94;
            fingerDir.set(.917,.394,-.105);spread=.64;roll=-.41;
          }
          break;
        case 'happy':
          tx=-.022;ty=-.179+s*.029+.021*pulse;tz=.24;
          flex=.52;roll=s*.55;spread=.23;
          break;
        case 'angry':
          tx=.076;ty=-.136+.017*sin(24*t+s);tz=.283+.021*sin(t*7+s);
          flex=.98;thumbCurl=.8;roll=s*.43;spread=.14;
          break;
        case 'shock':
          tx=.126+.036*pulse;ty=.06+.051*pulse;tz=.242+.021*sin(16*t);
          forward=.88;fingerDir.set(.21*s,1,.16);spread=.28;
          flex=.025;thumbCurl=.06;roll=s*.87;
          break;
        case 'sad': {
          const {cry,gasp,rock,shiver,palms}=params.sob;
          // Rub under the eyes with opposite phases. Plant open hands
          // beside the hips for the sit-down and the push back to standing.
          const rub=sin(16*t+s*.84),cheek=cry*(1-.124*gasp);
          tx=lerp(.115-.024*palms,-.026+.012*rub,cheek);
          const plant=kokoro?.105:miyabi?.087:ceobe?.077:.092;
          ty=lerp(-.307-plant*palms,.121+.014*rub+.006*shiver,cheek);
          tz=lerp(.198-.036*palms,.148+.017*rock,cheek);
          // Roll onto the edge of the palm before putting weight on it.
          // The longer sleeves and shorter arms need different palm angles.
          const brace=1-smoothstep(t,.52,.94)+smoothstep(t,1.99,2.335);
          forward=cry+palms*(1-cry);
          const down=kokoro?.80:miyabi?.60:ceobe?.43:.37;
          fingerDir.set(s*lerp(-.45,.47,brace),lerp(.87,-down,brace),lerp(-.34,.78,brace)+.44*sin(PI*brace));
          roll=-s*.39*cry;spread=.07+.15*gasp;
          flex=lerp(.29,.86,cry)-.24*palms;thumbCurl=.21+.41*cry;
          break;
        }
        case 'wink':
          if(s<0){
            tx=.029;ty=-.025+.035*pulse;tz=.43;
            flex=.93;thumbCurl=-.31;roll=-.14;spread=.03;
          }else{tx=.048;ty=-.327;tz=.145;flex=.46;spread=.55;}
          break;
      }
      x=lerp(x,tx,k)+arc*.57;y=lerp(y,ty,k);z=lerp(z,tz,k)+arc;
      poleX=lerp(poleX,.62+spread*1.93,k);
      poleY=lerp(poleY,-1+spread*.85,k);poleZ=lerp(poleZ,-.33,k);
      close=lerp(close,flex,k);thumb=lerp(thumb,thumbCurl,k);
      rotation=lerp(rotation,roll,k);hand=forward*k;
    }
    // Analytic two-link solve. Rotate in chest space then return to local
    // frames. Both twists and the helper bones remain in the original chain.
    goal.set(s*x,y,z);
    const d=clamp(goal.length(),abs(l1-l2)+.003,l1+l2-.004);
    goal.normalize();pole.set(s*poleX,poleY,poleZ);
    pole.addScaledVector(goal,-goal.dot(pole)).normalize();
    const along=(l1*l1-l2*l2+d*d)/(2*d);
    armDir.copy(goal).multiplyScalar(along).addScaledVector(pole,sqrt(max(0,l1*l1-along*along)));
    foreDir.copy(goal).multiplyScalar(d).sub(armDir).normalize();armDir.normalize();
    swing.setFromUnitVectors(upper,armDir);
    joints[a].quaternion.copy(swing);
    normal.copy(foreDir).applyQuaternion(inv.copy(swing).invert());
    elbow.setFromUnitVectors(lower,normal);
    joints[e].quaternion.copy(elbow);
    fore.multiplyQuaternions(swing,elbow);
    if(armed){
      joints[w].quaternion.copy(fore).invert().multiply(arm.orientation);
    }else if(hand>0){
      normal.copy(fingerDir).normalize().applyQuaternion(inv.copy(fore).invert());
      palm.setFromUnitVectors(finger,normal);
      joints[w].quaternion.identity().slerp(palm,hand);
    }else joints[w].quaternion.identity();
    if(relaxed&&u<1){
      // A loose palm trails the forearm. Gently bias the metacarpals
      // toward gravity and the body instead of fixing the wrist at bind.
      normal.copy(finger).applyQuaternion(fore);
      normal.x-=s*(.129+.026*inhale)*(1-.62*crouch);
      normal.y-=.135+.058*run;
      normal.z+=.119*lag-.058+.028*inhale;
      normal.normalize().applyQuaternion(inv.copy(fore).invert());
      palm.setFromUnitVectors(finger,normal);
      joints[w].quaternion.slerp(palm,1-u);
    }
    twist.setFromAxisAngle(finger,rotation);
    joints[w].quaternion.multiply(twist);
    for(let digit=0;digit<4;digit++){
      const fold=close*(digit===0?1-point:1)+digit*.022;
      const knuckle=w+9+4*digit;
      const fan=.045-.02*close-(mood==='salute'?.13*u:0);
      turn(knuckle,0,s*(digit-1.35)*fan,-s*.99*fold);
      turn(knuckle+1,0,0,-s*1.21*fold);turn(knuckle+2,0,0,-s*.72*fold);
    }
    turn(w+5,-thumb*.36,-s*thumb*.88,-s*thumb*.56);
    turn(w+6,-thumb*.47,0,-s*thumb*.29);
    turn(w+7,-thumb*.36,0,-s*thumb*.23);
    // The sleeve is a pendulum hanging from the bicep, not an extension
    // of the hand. Cancel inherited upper-arm swing before adding lag.
    const sleeve=s===1?518:542;
    const drape=!sharedFace&&joints[sleeve];
    if(drape){
      const fall=.051+.89*(params.sob?.seat??0)+.036*sin(time*2.5+s)+walk*.084+u*.031+(seat?.053:crouch*.123)
                 +max(0,.21-armDir.x*s)*.63;
      drape.quaternion.copy(swing).invert().multiply(twist.setFromAxisAngle(Z,s*fall));
      // Fold the fabric behind a seated wearer so it clears adjacent stations.
      if(crouch)drape.quaternion.multiply(twist.setFromAxisAngle(X,seat?.364:crouch*.297));
      // Balance the two asymmetric tassels independently. Their bind
      // directions are different and neither should travel with the gun.
      if(s>0){
        for(const j of [444,461]){
          const tail=joints[j];
          if(!tail)continue;
          tail.quaternion.copy(drape.quaternion)
            .multiply(twist.setFromAxisAngle(X,.285+.046*sin(time*2.8)))
            .multiply(twist.setFromAxisAngle(Z,-.648+.053*step));
        }
      }else{
        joints[451]?.quaternion.copy(drape.quaternion)
          .multiply(twist.setFromAxisAngle(Z,-.159*(params.sob?.seat??0)));
      }
      for(const n of [4,9,15,21])
        turn(sleeve+n,-.026*step+.014*sin(time*1.9+s-n*.24),0,.026*sin(time*2.3-n*.3+s)+.154*s*(params.sob?.seat??0));
    }
  }

  return function pose({mood='idle',elapsed=0,time=0,walk=0,stride=0,crouch=0,seat=0,held='',aim=0,yaw=0,pitch=0,
    run=0,forward=1,strafe=0,kick=0,reload=0,jump=0,melee=0,brace}={}){
    const t=clamp(elapsed,0,3),rise=(a,b)=>smoothstep(t,a,b);
    const bell=(a,b,c)=>rise(a,b)-rise(b,c);
    const u=gestures.has(mood)&&!seat?rise(.05,.43)-rise(2.38,2.96):0;
    const sob=mood==='sad'&&!seat?cryTiming(t):null;
    tears(t,sob?.cry??0);
    const breath=sin(2.26*time),h=seat?1:clamp(+crouch,0,1);
    walk=seat?0:clamp(+walk,0,1);
    let pulse=0,bend=0,lean=0,nod=0,turnHead=0,tilt=0,twirl=0,dip=0;
    morph.fill(0);
    const blink=1-smoothstep(abs(((time+.6)%4.1)-2.8),.016,.115);
    morph[0]=blink*(1-u);morph[31]=.12*(1-u);
    if(u>0)switch(mood){
      case 'happy':
        pulse=.5+.5*sin(t*10.8);
        bend=(.144-.194*pulse)*u;nod=(-.064-.102*pulse)*u;
        lean=.065*u*sin(t*5);tilt=-.103*sin(t*5)*u;dip=.053*(1-pulse)*u;
        morph[3]=u;morph[15]=.84*u;morph[20]=(.55+.28*pulse)*u;morph[31]+=.89*u;
        break;
      case 'salute':
        pulse=bell(.7,.9,1.28);bend=-.03*u;nod=(-.05+.117*pulse)*u;
        twirl=.032*u;morph[13]=.55*u;morph[31]+=.62*u;
        morph[0]+=bell(1.75,1.82,1.96);
        break;
      case 'angry':
        pulse=sin(t*18);nod=.081*u;turnHead=.036*pulse*u;bend=.155*u;
        dip=.089*u*(.7+.3*cos(t*8));twirl=.052*sin(t*7)*u;
        morph[10]=.94*u;morph[16]=u;morph[25]=.42*u;morph[32]=.88*u;
        break;
      case 'shock':
        pulse=bell(.09,.38,.92);bend=-.13*u;nod=-.048*u;
        turnHead=.33*(bell(.64,1.03,1.43)-bell(1.24,1.63,2.1));
        dip=(.041+pulse*.056)*u;
        morph[8]=u;morph[9]=.67*u;morph[18]=.85*u;morph[24]=.85*u;
        break;
      case 'sad':
        if(!sob)break;
        pulse=sob.gasp;
        bend=.37*sob.fold+.108*sob.seat-.127*pulse+.033*sob.shiver;
        lean=.053*sob.rock;twirl=.058*sob.rock;
        tilt=-.075*sob.rock;nod=.17*sob.fold+.094*sob.cry-.284*pulse;
        morph[11]=.85*u;morph[14]=u;morph[32]=.66*u;
        morph[0]=.94*sob.cry;morph[25]=.22*u;morph[20]=(.51+.42*pulse)*sob.cry;
        break;
      case 'wink':
        pulse=bell(.56,.88,1.16)+.46*bell(1.52,1.81,2.05);
        twirl=-.12*u;tilt=.129*u;nod=-.04*u+.066*pulse;
        morph[1]=u;morph[15]=.79*u;morph[30]=.76*u;morph[31]+=.2*u;
        break;
    }
    if(sharedFace){
      // Optional rigs are converted to Ceobe's semantic expression slots.
      // Each mesh can have a different order and a subset of these slots.
      morph.fill(0);
      morph[0]=blink*(1-u);
      morph[29]=.18*(1-u);
      switch(mood){
        case 'happy':
          morph[1]=u;morph[35]=.85*u;morph[21]=(.64+.31*pulse)*u;break;
        case 'salute':
          morph[33]=.58*u;morph[24]=.55*u;morph[0]+=bell(1.75,1.82,1.96);break;
        case 'angry':
          morph[9]=.82*u;morph[36]=u;morph[20]=.87*u;break;
        case 'shock':
          morph[7]=u;morph[37]=.73*u;morph[10]=.68*u;morph[16]=.88*u;break;
        case 'sad':
          morph[34]=.96*u;morph[8]=.33*u;morph[30]=.46*u;
          morph[0]=.94*(sob?.cry??0);morph[21]=(.54+.43*pulse)*(sob?.cry??0);break;
        case 'wink':
          morph[2]=u;morph[35]=.54*u;morph[26]=.8*u;break;
      }
    }
    const armed=held==='rifle'||held==='smg'||held==='pistol'||held==='pistol2';
    const long=held==='rifle'||held==='smg';
    const gait=sin(stride)*walk;
    const hip=(seat?1.34:.91*h)+dip+1.77*(sob?.seat??0);
    jump=seat?0:clamp(jump,0,1);
    run=Math.min(walk,clamp(run,0,1))*(1-h);
    const speed=max(1,Math.hypot(forward,strafe));
    forward/=speed;strafe/=speed;
    joints[2].position.copy(center);
    placeFeet(joints[2].position,{stride,walk,run,crouch:h,forward,strafe,jump,dip,seat,armed:brace??+armed});
    if(sob?.seat)sit(joints[2].position,center,sob.seat);
    const motion={walk,run,stride,crouch:h,seat,held,aim,pitch,time,mood,u,t,pulse,sob,
      forward,strafe,jump,melee,armed,kick,reload};
    const attack=held==='knife'?sin(melee*2*PI)*.301:0;
    const torsoPitch=(seat?.12:.322*h)+bend+.052*walk+.147*run+.058*jump+
      (armed?.064-.165*clamp(pitch,-.64,.64):0);
    const yawStep=(.128+.061*run)*gait*(armed?.22:1)*(forward+.36*abs(strafe));
    const shoulderBrace=armed?aim*(long?.129:.048):0;
    const bank=lean+.049*walk*cos(stride)+strafe*(.065*walk+.106*run)+shoulderBrace;
    const torsoYaw=twirl+attack-yawStep-(long?.322:armed?.097:0);
    turn(spine[0],.17*torsoPitch,.19*torsoYaw,bank*.21);
    turn(spine[1],.45*torsoPitch,.47*torsoYaw,bank*.46);
    turn(spine[2],.38*torsoPitch-.014*breath,.34*torsoYaw,bank*.33);
    turnHead-=.87*(torsoYaw-twirl);
    tilt+=1.49*shoulderBrace-.67*(bank-lean);
    turn(16,-.4*torsoPitch+nod*.41-.21*pitch,turnHead*.33+yaw*.24,tilt*.35);
    turn(17,-.34*torsoPitch+nod*.59-.49*pitch+.01*cos(time*1.76),turnHead*.67+.46*yaw+.02*sin(time*1.57),tilt*.65);
    const settle=smoothstep(sob?.seat??0,.13,.97);
    if(sharedFace){
      // Ear and tail bases are part of the head and pelvis in this rig.
      // Their movement is evaluated from the avatar clock for remote joins.
      const joy=mood==='happy'||mood==='wink'?u:0;
      const alert=mood==='shock'||mood==='salute'?u:0;
      const droop=mood==='sad'?u:0;
      for(const sign of [-1,1]){
        const ear=kokoro?(sign>0?316:300):miyabi?(sign>0?151:159):(sign>0?294:301);
        const base=slots[ear]??ear;
        const tilt=.036*sin(time*2.1+sign)+.052*gait+joy*.083*sin(time*13);
        turn(base,tilt-.14*alert+.17*droop,0,sign*(.10*alert-.26*droop+tilt));
        turn(slots[ear+3]??ear+3,tilt*.52,0,.4*sign*tilt);
        const bangs=kokoro?(sign>0?306:290):miyabi?(sign>0?34:49):(sign>0?395:408);
        turn(slots[bangs]??bangs,-.25*nod+.038*walk,0,-.16*lean+.02*sin(time*2.6+sign));
      }
      if(!miyabi)for(let j=0;j<6;j++){
        const k=time*(2.7+4.8*joy)-.39*j;
        if(kokoro)turn(322+3*j,.013*cos(k)+.042*h+[.62,.36,.083,-.13,0,0][j]*settle, .04*sin(k),.013*gait);
        else turn(662+4*j,.028*cos(k)-.055*seat+[.32,.25,.105,-.021,-.064,-.041][j]*settle, (.058+.075*joy)*sin(k),.019*gait);
      }
      if(miyabi||kokoro){
        // Long hair follows a head turn with a small counter-rotation to
        // stay behind the shoulder, especially when bending to aim.
        for(const j of kokoro?[272]:[324,343]){
          turn(j,-.68*nod+.07*h+.32*pitch+.017*sin(time*2.1),-.6*turnHead,-.46*tilt+.03*gait);
          turn(j+11,.47*settle);
          turn(j+6,-.19*nod+.01*sin(time*2.2)+(kokoro?.36:.255)*settle,0,.024*sin(time*1.8)+.04*gait);
        }
      }
    }else{
      // Keep longer hair and the sleeve ribbons trailing through a head turn.
      for(const s of [-1,1]){
        const i=s===1?0:88;
        turn(183+i,.017*sin(time*1.9+s)-.11*nod,0,.019*sin(time*2.8+s));
        turn(187+i,.235*settle-.28*nod+.063*h+walk*.064+.31*pitch,-.58*turnHead,.047*sin(time*1.35+s)-lean*.22);
        turn(195+i,.38*settle);
        turn(191+i,.28*settle+.033*sin(time*1.63+s)-.031*h,0,.032*sin(time*1.48+s));
        turn(178+i,0,0,.045*sin(time*3+s));
      }
      for(let i=0;i<16;i++){
        const angle=i*PI/8,forward=max(0,cos(angle)),side=sin(angle);
        // Bend the cloth at the top of each leg instead of rotating the
        // whole panel from the waist. Leave the back panel hanging.
        const forwardHip=hip*sqrt(forward)*(seat?(i===0?.66:.84):.63);
        const trail=max(0,-cos(angle));
        const lift=-forwardHip+.213*gait*side+.86*trail*settle;
        turn(566+i,lift*.23+.015*sin(time*2.1+angle),0,side*(.045*h+.278*settle));
        turn(598+i,lift*.49);
        turn(614+i,lift*.28);
      }
      // The mesh binds the tail to the back three skirt chains, not
      // the unweighted helper chain. Curl it clear of the floor.
      for(let j=653;j<=655;j++){
        turn(j,.16*settle+.16*h+.018*walk, .06*sin(time*1.78),0);
        turn(j+16,.08*settle+.12*h,.064*sin(time*1.78-.59),0);
        turn(j+32,.06*settle+.068*h,.047*sin(time*1.78-.89),0);
      }
    }
    if(armed)holdWeapon(motion);
    for(const arm of arms)poseArm(arm,motion);
    for(const c of channels)c.values[c.i]=morph[c.id];
  };
}
