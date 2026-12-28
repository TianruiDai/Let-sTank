import * as T from 'three';
import {buildFront} from './front.js';
import {buildHull} from './hull.js';
import {buildRack} from './rack.js';
import {buildEquipment} from './equipment.js';
import {buildGloves} from './gloves.js';
import {maxReach} from './walk.js';

export function interior(){
  const scene=new T.Scene(),root=new T.Group();
  scene.add(root);
  const camera=new T.PerspectiveCamera(71,1,.021,18);
  const add=(id,obj)=>{obj.userData.interact=id;};
  const updates=[buildHull,buildFront,buildRack,buildEquipment,buildGloves].map(fn=>fn(root,add));
  const sun=new T.DirectionalLight(0xfff0cd,1.50);sun.position.set(1,3,-1);
  const fill=new T.HemisphereLight(0xfff4e1,0xa5bfce,1.47);
  const key=new T.PointLight(0xffd087,2,5,1.4);key.position.set(.68,2.05,-1.67);
  const rear=new T.PointLight(0xffcd8b,1.8,5,1.4);rear.position.set(-.68,2.05,1.67);
  const roof=new T.PointLight(0xc0e4ff,0,4,1.7);roof.position.set(0,2.38,0);
  scene.add(fill,sun,key,rear,roof);
  const ray=new T.Raycaster();
  const intersects=[];
  let highlighted=null,restore=[];
  function highlight(next){
    if(highlighted===next)return;
    for(const [m,mat] of restore){m.material.dispose();m.material=mat;}
    restore=[];highlighted=next;
    if(next)next.traverse(m=>{
      if(!m.isMesh||!m.material.emissive||m.material.map)return;
      restore.push([m,m.material]);
      m.material=m.material.clone();m.material.emissive.setHex(0x53320c);m.material.emissiveIntensity=.75;
    });
  }
  function pick(x,y){
    ray.setFromCamera({x,y},camera);
    intersects.length=0;
    ray.intersectObject(root,true,intersects);
    outer:for(const hit of intersects){
      let target=null;
      for(let o=hit.object;o;o=o.parent){
        if(!o.visible||o.userData.nonBlocking)continue outer;
        if(!target&&o.userData.interact)target=o;
      }
      if(target)return {id:target.userData.interact,obj:target,point:hit.point,near:hit.distance<=maxReach};
      if(hit.point.y<.13)return {id:'floor',point:hit.point,near:true};
      break;
    }
    return null;
  }
  function render(renderer,s,dt,v){
    for(const update of updates)update(s,dt);
    key.intensity=s.lights?2.40:0;rear.intensity=s.lights?2.15:0;
    roof.intensity=s.hatch?2.7:0;fill.intensity=s.lights?1.38:.72;
    camera.aspect=v.aspect;camera.fov=v.fov;
    camera.position.set(v.x,v.y,v.z);camera.rotation.set(v.pitch,-v.yaw,0,'YXZ');
    camera.updateProjectionMatrix();
    renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);
    renderer.autoClear=true;
  }
  return {render,pick,highlight,camera};
}
