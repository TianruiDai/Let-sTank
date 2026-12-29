// One real 3D actor layer shared by the two render passes. Keeping it out of
// the pickable scene prevents the local model from blocking a tool or a shot.
import * as T from 'three';
import {footClear} from './range.js';
import {hullScale} from './scale.js';
import {cryTiming} from './cry.js';
import {performerPool} from './gestures.js';

// A crew member who has just dismounted usually faces the tracks. Turn the
// pose towards a free patch for the cutaway without changing the player's aim.
export function clearAngle(s){
  const p=s.outdoor;
  for(const turn of [0,.52,-.52,1.04,-1.04,1.57,-1.57,2.09,-2.09,2.61,-2.61,Math.PI]){
    let free=true;
    for(const offset of [0,.25,-.25]){
      const a=p.yaw+turn+offset;
      for(let d=.4;d<3.51;d+=.4){
        const x=p.x+Math.sin(a)*d,z=p.z-Math.cos(a)*d;
        if((!s.range?.drill&&Math.abs(x)<1.72*hullScale&&Math.abs(z)<3.11*hullScale)||!footClear(s,x,z)){
          free=false;break;
        }
      }
      if(!free)break;
    }
    if(free)return turn;
  }
  return Math.atan2(p.x,-p.z)-p.yaw;
}
export function actionCamera(){
  const scene=new T.Scene(),key=new T.DirectionalLight(0xffedd4,2.05);
  const rim=new T.DirectionalLight(0xffcf84,1.45);
  scene.add(new T.HemisphereLight(0xfff7e5,0xbba692,1.85),key,rim);
  const current=performerPool(scene);
  let actor,prevTime=0,turn=0,last=-10;
  const camera=new T.PerspectiveCamera(44,1,.03,635);
  function frame(s,aspect,x,z,yaw){
    actor=current();
    const inside=!s.external,t=3-s.emoteTime;
    if(!inside){
      if(s.emoteTime>prevTime||s.time-last>.3||prevTime===0)turn=clearAngle(s);
      yaw+=turn;
    }
    prevTime=inside?0:s.emoteTime;last=s.time;
    const u=t/3,arc=.20*Math.cos(Math.PI*u);
    const scale=inside?.77:1;
    // Aim lower and look down into the W silhouette, including the toes.
    // Use a slower arc than the pelvis to keep the sobs off the camera.
    const seat=s.emote==='sad'?cryTiming(t).seat:0;
    const drop=seat*(actor.isPlayer?.48:.21);
    const distance=(inside?1.93:3.19)*(1-.049*Math.sin(u*Math.PI));
    const side=Math.sin(yaw+arc),front=-Math.cos(yaw+arc);
    camera.aspect=aspect;
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(scale*(1-.225*drop/.48)*(actor.isPlayer?Math.max(1.17,.84/aspect):Math.max(1.33,1.14/aspect))/distance));
    camera.position.set(x+side*distance,scale*(1.17+.32*seat),z+front*distance);
    camera.lookAt(x,scale*(1.01-drop),z);
    camera.near=inside?distance*.55:.035;
    camera.updateProjectionMatrix();
    key.position.set(side-front,1.4,front+side);
    rim.position.set(-side,1.1,-front);
    actor.root.scale.setScalar(scale);
    actor.root.position.set(x,inside?.048:0,z);
    actor.root.rotation.y=Math.PI-yaw;
    actor(s.emote,t,s.time);
    return camera;
  }
  function draw(renderer){
    camera.near=.025;
    camera.updateProjectionMatrix();
    renderer.autoClear=false;
    renderer.clearDepth();
    renderer.render(scene,camera);
    renderer.autoClear=true;
  }
  return {frame,draw};
}
