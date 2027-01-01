import {fieldCrew} from './fieldCrew.js';
import * as T from 'three';
import {instantiate} from './models.js';

// Rainbird shares the Swift pose library. Its forearm, sleeve and palm
// are siblings under the jacket, not descendants of an elbow bone.
export function rainbirdCrew(parent,shadows=false){
  const actor=fieldCrew(parent,shadows);
  if(actor)return actor;
  const model=instantiate('crew');
  if(!model)return null;
  const {root:avatar,clips}=model,bones={},skeletons=new Set();
  avatar.traverse(o=>{
    o.raycast=()=>{};
    if(o.isBone)bones[o.name]=o;
    if(o.isSkinnedMesh){
      o.castShadow=shadows;o.frustumCulled=false;
      skeletons.add(o.skeleton);
    }
  });
  const {Pelvis:hips,Jacket:body,Head:head}=bones;
  if(!hips||!body||!head||!bones.SleeveEndL)return null;
  parent.add(avatar);
  avatar.name='crew.rainbird';avatar.userData.nonBlocking=true;
  const mixer=new T.AnimationMixer(avatar);
  const actions=new Map(clips.map(c=>[c.name,mixer.clipAction(c)]));
  let current;
  const v=new T.Vector3();
  function segment(b,start,end){
    const rest=b.quaternion.clone(),axis=end.clone().sub(start);
    const length=axis.length();axis.normalize();
    return (a,z)=>{
      v.subVectors(z,a);
      b.scale.y=v.length()/length;
      b.quaternion.setFromUnitVectors(axis,v.normalize()).multiply(rest);
      b.position.copy(a);
    };
  }
  const sides=[-1,1].map(side=>{
    const suffix=side<0?'R':'L',bone=id=>bones[id+suffix];
    const thigh=bone('Thigh'),shin=bone('Shin'),foot=bone('Boot');
    const upper=bone('Sleeve'),lower=bone('SleeveEnd'),glove=bone('Glove');
    const start=upper.position.clone(),joint=lower.position.clone(),hand=glove.position.clone();
    const arm=segment(upper,start,joint),cuff=segment(lower,joint,hand);
    const hipQ=thigh.quaternion.clone(),shinQ=shin.quaternion.clone(),footQ=foot.quaternion.clone();
    const elbow=new T.Vector3(),target=new T.Vector3();
    return (phase,walk,run,crouch,seated,grip)=>{
      const wave=side*Math.sin(phase)*walk,lift=Math.max(0,side*Math.cos(phase))*walk;
      const hip=seated?-1.41:wave*(.52+.16*run)-.29*lift-crouch*1.04;
      const knee=(seated?1.48:1.94*crouch)+lift*(.51+.17*run);
      thigh.quaternion.copy(hipQ);thigh.rotateX(hip);
      shin.quaternion.copy(shinQ);shin.rotateX(knee);
      foot.quaternion.copy(footQ);foot.rotateX(-hip-knee+.18*lift);
      const held=side<0?grip?.right:grip?.left;
      if(held){
        target.copy(held);
        const bend=side<0?grip.rightElbow:grip.leftElbow;
        if(bend)elbow.copy(bend);
        else{
          elbow.lerpVectors(start,target,.48);
          elbow.x+=side*.11;elbow.y-=.153;
        }
      }else{
        target.copy(hand);elbow.copy(joint);
        target.z+=wave*.22;target.y+=Math.abs(wave)*.048;
        elbow.z+=wave*.125;
      }
      arm(start,elbow);cuff(elbow,target);
      glove.position.copy(target);
      glove.quaternion.setFromEuler(qEuler.set(held?-.22:.02,-.13*side,side*.15));
      // Leg lengths are measured from the original bind pose. Both feet
      // stay level, with the higher hip solution planting the stance boot.
      return .126+.22*Math.cos(hip-.0635)+.225*Math.cos(hip+knee+.0635)-.062*lift;
    };
  });
  const qEuler=new T.Euler();
  function pose(time,phase,walk,run,crouch,seated,grip,look=0,mood,elapsed=0){
    const action=actions.get(mood);
    if(current!==action){
      current?.stop();current=action;
      if(action){action.reset().play();action.paused=true;}
    }
    if(action){
      action.time=T.MathUtils.clamp(elapsed,0,2.9999);mixer.update(0);return;
    }
    let height=0;
    for(const side of sides)height=Math.max(height,side(phase,walk,run,crouch,seated,grip));
    hips.position.set(0,height,-.093*crouch);
    body.rotation.set(.035+.31*crouch+run*.085,.055*walk*Math.sin(phase),.048*walk*Math.cos(phase));
    head.rotation.set(-(grip?.pitch||0)-.18*crouch+.018*Math.sin(time*2.36),
      look+.026*Math.sin(time*1.45),.018*Math.cos(time*1.6));
    if(grip){
      avatar.updateMatrix();hips.updateMatrix();body.updateMatrix();
      grip.body.copy(avatar.matrix).multiply(hips.parent.matrix).multiply(hips.matrix).multiply(body.matrix);
    }
  }
  function draw(slot,m,x,y,z,yaw,duck,inside,action,time,angle,dt,reset,gear){
    avatar.visible=true;
    const size=inside?(m.seat&&m.seat<=2?.65:.74):.91;
    avatar.scale.setScalar(size);
    avatar.position.set(x,y+(inside&&m.seat>=3?.36:0)+slot.fall*.36,z);
    avatar.rotation.set(1.42*slot.fall,Math.PI-yaw,0,'YXZ');
    pose(time,slot.stride,slot.walk,slot.run,Math.max(duck,slot.fall),m.seat,
      gear,slot.lookYaw,action&&m.emote,slot.elapsed);
    if(slot.held)slot.attach();
  }
  function label(out){
    head.getWorldPosition(out);parent.worldToLocal(out);out.y+=avatar.scale.y*.78;
  }
  function dispose(){
    avatar.removeFromParent();
    for(const skeleton of skeletons)skeleton.dispose();
  }
  return {avatar,draw,label,dispose,pose};
}
