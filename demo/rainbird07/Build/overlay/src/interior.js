import {cabinLiner} from './liner.js';
import {getCharacter,hasModel} from './models.js';
import {refitCabin} from './refit.js';
import {dressCabin} from './swift.js';
import {createBody} from './body.js';
import {cabinCamera,wantsThird} from './perspective.js';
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
    buildEquipment(tower,add),buildFuelStation(tower,add)];
  refitCabin(root);
  if(!hasModel('cabin'))dressCabin(root);else cabinLiner(root,tower);
  const sun=new T.DirectionalLight(0xfff3e8,1.25);sun.position.set(1,3,-1);
  const fill=new T.HemisphereLight(0xf3fbff,0xa2c1df,1.47);
  const key=new T.PointLight(0xffe1cc,1,3.8,1.4);key.position.set(.52,1.70,-.58);
  const rear=new T.PointLight(0xffd9d7,1,3.8,1.4);rear.position.set(-.48,1.74,.58);
  const roof=new T.PointLight(0xc0e4ff,0,3,1.7);roof.position.set(.46,2.18,.43);
  scene.add(fill,sun);tower.add(key,rear,roof);
  const consoleLight=new T.PointLight(0xa1ddff,.37,1.8,1.45);
  consoleLight.position.set(0,1.14,-1.92);root.add(consoleLight);
  consoleLight.layers.enable(1);
  // Look through the bow sight using the same gun, trigger, hand and belt
  // meshes. Exclude the hull's narrow walking-view slit from this optical pass.
  const sightLayer=1,updateSight=buildBowSight(camera,sightLayer);
  front.getObjectByName('front.mg').traverse(o=>{if(!o.material?.map)o.layers.enable(sightLayer);});
  // Swap only the two view-model branches, retaining the hull, inventory
  // and simulation. Hidden hands must not participate in device picking.
  const loadouts=new Map();
  let gear;
  function equip(){
    const id=getCharacter();
    if(gear?.id===id)return;
    gear?.gloves.removeFromParent();
    gear?.arms.removeFromParent();
    if(!loadouts.has(id)){
      const steer=buildGloves(front),hold=buildArms(camera,makeItem);
      const gloves=front.getObjectByName('crew.gloves'),arms=camera.getObjectByName('crew.arms');
      gloves.traverse(o=>{o.layers.enable(sightLayer);o.raycast=()=>{};});
      for(const branch of [gloves,arms])branch.userData.character=id;
      loadouts.set(id,{id,gloves,arms,steer,hold});
    }
    gear=loadouts.get(id);
    if(!gear.gloves.parent){front.add(gear.gloves);camera.add(gear.arms);}
  }
  equip();
  updates.push(s=>gear.steer(s));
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
    gear.hold(s,dt,v,{item,base,dir,blend,stride,reach:highlighted?1:0,push,
      spout:s.work==='refuel'?inlet:null});
  }
  // Retain a target in the opening when both metal leaves have swung away.
  const aperture=new T.Mesh(new T.CircleGeometry(.301,36),new T.MeshBasicMaterial({
    colorWrite:false,depthWrite:false,side:T.DoubleSide
  }));
  aperture.position.set(.46,2.02,.43);aperture.rotation.x=Math.PI/2;
  tower.add(aperture);add('hatch',aperture);
  const ray=new T.Raycaster(),access=new T.Raycaster(),fromEye=new T.Vector3(),eye=new T.Vector3();
  const blockers=[];
  const self=new T.Group(),cut=[new T.Plane()],backdrop=new T.Color(0x142439);
  const edge=new T.DirectionalLight(0xffedf1,2.17);
  self.add(edge);scene.add(self);
  // Fade the cut edges into the hull lining before drawing the crew. The
  // overlay never writes depth, so nearby equipment still hides their hands.
  const lining=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,
    uniforms:{ink:{value:backdrop}},
    vertexShader:`varying vec2 pos;
      void main(){pos=position.xy;gl_Position=vec4(pos,0.,1.);}`,
    fragmentShader:`varying vec2 pos;
      uniform vec3 ink;
      void main(){
        float fade=smoothstep(.55,1.45,dot(pos,pos));
        gl_FragColor=vec4(ink,.72*fade);
        #include <colorspace_fragment>
      }`
  }));
  lining.frustumCulled=false;lining.renderOrder=1000;
  scene.add(lining);
  const localBody=createBody(self,true);
  let following=false,cutDistance=0;
  function reachable(hit,target){
    const distance=fromEye.subVectors(hit.point,eye).length();
    if(distance>maxReach)return false;
    if(!following||distance<.045)return true;
    // A cut-away wall close to the lens must never extend a player's reach.
    access.set(eye,fromEye.normalize());access.far=distance-.04;
    blockers.length=0;access.intersectObject(root,true,blockers);
    outer:for(const h of blockers){
      for(let o=h.object;o;o=o.parent){
        if(o===target||!o.visible||o.userData.nonBlocking)continue outer;
      }
      return false;
    }
    return true;
  }
  const intersects=[];
  let highlighted=null,restore=[];
  function highlight(next){
    if(highlighted===next)return;
    for(const [m,mat] of restore){m.material.dispose();m.material=mat;}
    restore=[];highlighted=next;
    if(next)next.traverse(m=>{
      if(!m.isMesh||!m.material.emissive||m.material.map)return;
      restore.push([m,m.material]);
      m.material=m.material.clone();m.material.emissive.setHex(0x094056);m.material.emissiveIntensity=.56;
    });
  }
  function pick(x,y){
    ray.setFromCamera({x,y},camera);
    ray.near=following?cutDistance/Math.max(.1,ray.ray.direction.dot(cut[0].normal)):0;
    intersects.length=0;
    ray.intersectObject(root,true,intersects);
    outer:for(const hit of intersects){
      let target=null;
      for(let o=hit.object;o;o=o.parent){
        if(!o.visible||o.userData.nonBlocking)continue outer;
        if(!target&&o.userData.interact)target=o;
      }
      if(target)return {id:target.userData.interact,obj:target,point:hit.point,near:reachable(hit,target)};
      if(hit.point.y<.13)return {id:'floor',point:hit.point,near:true};
      break;
    }
    return null;
  }
  const mates=crewMates(root,true);
  function render(renderer,s,dt,v,stride,actor,outsideFollow=false){
    following=!s.external&&wantsThird(s);
    self.visible=lining.visible=false;
    localBody(s,dt,following,v);
    if(!s.atTitle&&!following&&!outsideFollow)equip();
    const mg=s.seat===2&&!s.external;
    camera.layers.set(mg?sightLayer:0);
    ray.layers.mask=camera.layers.mask;
    root.visible=!s.external;
    gear.arms.visible=!following&&!s.emoteTime;
    if(s.atTitle||s.external&&(s.emoteTime||outsideFollow))return;
    if(s.external){
      camera.near=.021;camera.position.set(0,0,0);camera.rotation.set(0,0,0);camera.aspect=v.aspect;
      camera.fov=76;camera.updateProjectionMatrix();
      sun.position.set(-1,2,1.7);fill.intensity=1.99;
      gear.hold(s,dt,s.outdoor,{stride:s.outdoor.stride,crouched:v.crouched});
      renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);renderer.autoClear=true;
      return;
    }
    sun.position.set(1,3,-1);
    aperture.visible=s.hatch;
    tower.rotation.y=-s.turret;
    deckItems(s);
    for(const update of updates)update(s,dt);
    if(s.seat>=3)return;
    key.intensity=s.lights?1.25:0;rear.intensity=s.lights?1.12:0;
    roof.intensity=s.hatch?1.46:0;fill.intensity=s.lights?1.38:.72;
    camera.near=.021;camera.aspect=v.aspect;camera.fov=v.fov;
    consoleLight.intensity=s.lights?.37:.08;
    camera.position.set(v.x,v.y,v.z);
    if(s.seat===1){
      // Lean towards the driver's port. Looking to the side or down returns
      // to the original seat and reach, with no changes to collision or walk.
      const retreat=Math.max(T.MathUtils.smoothstep(-v.pitch,.11,.61),
        T.MathUtils.smoothstep(Math.abs(v.yaw),.08,.57),
        T.MathUtils.smoothstep(v.pitch,.17,.49));
      const settled=1-T.MathUtils.smoothstep(Math.abs(v.z+1.573),.01,.4);
      camera.position.z-=.695*settled*(1-retreat);
    }
    const jolt=s.kick.main;
    camera.rotation.set(v.pitch+.17*jolt.pitch,-v.yaw-.17*jolt.yaw,-.0935*jolt.yaw,'YXZ');
    if(mg){
      // The world camera tracks the hull-relative barrel. This camera stays
      // coaxial with the local ring and front post as the shooter leans in.
      camera.position.set(.6248,s.zoom?1.617:1.517,-1.255-(s.zoom?.049:0)-.011*s.flash);
      camera.rotation.set(0,0,.014*s.lookX);
      camera.fov=s.zoom?60:71;
      updateSight(s);
      fill.intensity=1.75;
    }
    eye.copy(camera.position);
    if(following){
      cutDistance=cabinCamera(camera);
      const plane=cut[0];
      camera.getWorldDirection(plane.normal);
      edge.position.set(-1,1.1,1).applyQuaternion(camera.quaternion);
      plane.constant=-plane.normal.dot(camera.position)-cutDistance;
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
    if(following){
      // Slice just the cabin. Both passes use the same depth buffer and
      // projection, so equipment in front still occludes the player's hands.
      gear.gloves.visible=false;
      const previous=renderer.clippingPlanes;
      renderer.clippingPlanes=cut;
      scene.background=backdrop;lining.visible=true;
      renderer.autoClear=true;renderer.render(scene,camera);
      renderer.clippingPlanes=previous;
      scene.background=null;lining.visible=false;self.visible=true;
      root.visible=false;
      renderer.autoClear=false;renderer.render(scene,camera);
      root.visible=true;renderer.autoClear=true;
      return;
    }
    handPose(s,dt,v,stride);
    renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);
    renderer.autoClear=true;
  }
  return {render,pick,highlight,camera,eye,get following(){return following;}};
}
