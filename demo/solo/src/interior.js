import {refitCabin} from './refit.js';
import {crewMates} from './crewMates.js';
import * as T from 'three';
import {buildFront,buildBowSight} from './front.js';
import {buildFuelStation} from './fuelmesh.js';
import {fillPoint} from './fuel.js';
import {buildHull} from './hull.js';
import {buildArms} from './arms.js';
import {mouth} from './cargo.js';
import {buildRack,makeItem} from './rack.js';
import {buildEquipment} from './equipment.js';
import {buildGloves} from './gloves.js';
import {maxReach} from './walk.js';

export function interior(){
  const scene=new T.Scene(),root=new T.Group();

  const camera=new T.PerspectiveCamera(71,1,.021,18);
  const add=(id,obj)=>{obj.userData.interact=id;};
  const tower=new T.Group(),front=new T.Group();
  front.scale.setScalar(.71);front.position.z=-.33;
  scene.add(root,camera);root.add(tower,front);
  const updates=[buildHull(root,add,tower),buildFront(front,add),buildRack(tower,add),
    buildEquipment(tower,add),buildFuelStation(tower,add),buildGloves(front)];
  refitCabin(root);
  const arms=buildArms(camera,makeItem);
  const sun=new T.DirectionalLight(0xfff0cd,1.25);sun.position.set(1,3,-1);
  const fill=new T.HemisphereLight(0xfff4e1,0xa5bfce,1.47);
  const key=new T.PointLight(0xffd087,1,3.8,1.4);key.position.set(.52,1.70,-.58);
  const rear=new T.PointLight(0xffcd8b,1,3.8,1.4);rear.position.set(-.48,1.74,.58);
  const roof=new T.PointLight(0xc0e4ff,0,3,1.7);roof.position.set(.46,2.18,.43);
  scene.add(fill,sun);tower.add(key,rear,roof);
  // Look through the bow sight using the same gun, trigger, hand and belt
  // meshes. Exclude the hull's narrow walking-view slit from this optical pass.
  const sightLayer=1,updateSight=buildBowSight(camera,sightLayer);
  for(const name of ['front.mg','crew.gloves']){
    front.getObjectByName(name).traverse(o=>o.layers.enable(sightLayer));
  }
  for(const light of [sun,fill,key])light.layers.enable(sightLayer);
  // Keep one mesh per loose item, recycling it on the next drop of that type.
  const free={AP:[],HE:[],wrench:[],canA:[],canB:[]},loose=new Map();
  function deckItems(s){
    for(const [item,mesh] of loose){
      if(s.loose.includes(item))continue;
      if(highlighted===mesh)highlight(null);
      mesh.removeFromParent();loose.delete(item);free[item.type].push(mesh);
    }
    for(const item of s.loose){
      if(!loose.has(item)){
        const mesh=free[item.type].pop()||makeItem(item.type);
        (item.fixed?root:tower).add(mesh);
        mesh.position.copy(item);add(item.id,mesh);loose.set(item,mesh);
      }
      loose.get(item).visible=s.motion?.anchor!==item;
    }
  }
  const Y=new T.Vector3(0,1,0),inverse=new T.Quaternion();
  const base=new T.Vector3(),inlet=new T.Vector3(),dir=new T.Vector3(),ease=t=>T.MathUtils.smoothstep(t,0,1);
  function handPose(s,dt,v,stride){
    const motion=s.motion,item=motion?.type||s.holding;
    const anchor=s.work==='load'?mouth:motion?.anchor;
    let blend=0,push=0;
    if(anchor){
      const t=motion?motion.elapsed/motion.duration:0;
      base.copy(anchor);dir.copy(Y);
      if(s.work==='load'||anchor.bore){
        const progress=s.work==='load'?s.progress:(anchor.withdraw??1)*(1-t);
        blend=ease(progress/.32);push=ease((progress-.32)/.68);
        base.z+=.60*(1-push);dir.set(0,0,-1);
      }else{
        blend=motion.reverse?ease(t):1-ease(t);
        base.y+=.20*Math.sin(t*Math.PI);
      }
      if(!anchor.fixed){
        base.applyAxisAngle(Y,-s.turret);dir.applyAxisAngle(Y,-s.turret);
      }
      inverse.copy(camera.quaternion).invert();
      base.sub(camera.position).applyQuaternion(inverse);
      dir.applyQuaternion(inverse);
    }
    if(s.work==='refuel'){
      inlet.copy(fillPoint).applyAxisAngle(Y,-s.turret).sub(camera.position)
        .applyQuaternion(inverse.copy(camera.quaternion).invert());
    }
    arms(s,dt,v,{item,base,dir,blend,stride,reach:highlighted?1:0,push,
      spout:s.work==='refuel'?inlet:null});
  }
  // Retain a target in the opening when both metal leaves have swung away.
  const aperture=new T.Mesh(new T.CircleGeometry(.301,36),new T.MeshBasicMaterial({
    colorWrite:false,depthWrite:false,side:T.DoubleSide
  }));
  aperture.position.set(.46,2.02,.43);aperture.rotation.x=Math.PI/2;
  tower.add(aperture);add('hatch',aperture);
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
  const mates=crewMates(root,true);
  function render(renderer,s,dt,v,stride,actor){
    const mg=s.seat===2&&!s.external;
    camera.layers.set(mg?sightLayer:0);
    ray.layers.mask=camera.layers.mask;
    root.visible=!s.external;
    if(s.atTitle||s.external&&s.emoteTime)return;
    if(s.external){
      camera.position.set(0,0,0);camera.rotation.set(0,0,0);camera.aspect=v.aspect;
      camera.fov=76;camera.updateProjectionMatrix();
      fill.intensity=1.95;
      arms(s,dt,s.outdoor,{stride:s.outdoor.stride});
      renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);renderer.autoClear=true;
      return;
    }
    aperture.visible=s.hatch;
    tower.rotation.y=-s.turret;
    deckItems(s);
    for(const update of updates)update(s,dt);
    if(s.seat>=3)return;
    key.intensity=s.lights?1.25:0;rear.intensity=s.lights?1.12:0;
    roof.intensity=s.hatch?1.46:0;fill.intensity=s.lights?1.38:.72;
    camera.aspect=v.aspect;camera.fov=v.fov;
    camera.position.set(v.x,v.y,v.z);
    const jolt=s.kick.main;
    camera.rotation.set(v.pitch+.17*jolt.pitch,-v.yaw-.17*jolt.yaw,-.0935*jolt.yaw,'YXZ');
    if(mg){
      // The world camera tracks the hull-relative barrel. This camera stays
      // coaxial with the local ring and front post as the shooter leans in.
      camera.position.set(.6248,1.105,-1.255-(s.zoom?.112:0)-.011*s.flash);
      camera.rotation.set(0,0,.037*s.lookX);
      camera.fov=s.zoom?60:71;
      updateSight(s);
      fill.intensity=1.75;
    }
    camera.updateProjectionMatrix();
    if(s.emoteTime){
      // Cut away only foreground cabin geometry. A second pass keeps the
      // actor fully visible even when the camera is inside the breech.
      const lens=actor.frame(s,v.aspect,v.x,v.z,v.yaw);
      camera.visible=false;
      mates(s,dt,lens);
      renderer.autoClear=true;renderer.setClearColor(0x1b2b29);
      renderer.render(scene,lens);
      camera.visible=true;actor.draw(renderer);
      return;
    }
    mates(s,dt,camera);
    handPose(s,dt,v,stride);
    renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);
    renderer.autoClear=true;
  }
  return {render,pick,highlight,camera};
}
