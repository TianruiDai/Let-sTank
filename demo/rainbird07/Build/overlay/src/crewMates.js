import {heightAt} from './escapeMap.js';
import {roundPose} from './loadingStroke.js';
import {birdMate} from './birdMate.js';
import {normalizeBird,birdName} from './profile.js';
import {rainbirdCrew} from './rainbirdCrew.js';
import {moveCrew,itemTransition} from './crewMotion.js';
import {member} from './cast.js';
// Crew are visual replicas. Their meshes never enter device or weapon picking.
// Both render passes read the same remote poses but have different unit scales.
import * as T from 'three';
import {crewLegs,crewRig,sculpt} from './crewman.js';
import {gesturePose} from './gestures.js';
import {makePistol} from './pistol.js';
import {makeLongArm} from './longarm.js';
import {makeItem} from './rack.js';
import {hullScale} from './scale.js';
import {handModel,hasModel,instantiate,modelClips} from './models.js';
import {bindFingerPoses} from './riggedHands.js';
import {createPlayerPose,weaponPitch} from './playerPose.js';
import {steel as makeKnife} from './knifeMesh.js';
import {isLongGun,isGun} from './kit.js';

const colors=[0xf5c869,0x62dad1,0x99beff,0xff937e];
const clamp=T.MathUtils.clamp,PI=Math.PI;
const vec=()=>new T.Vector3();
const ignore=()=>{};

// Fixed canvas slots are reused on disconnect. Drawing the nickname as text
// keeps arbitrary user-provided strings out of the document markup.
function badge(root){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=72;
  const ctx=canvas.getContext('2d');
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,fog:false}));
  sprite.raycast=ignore;
  sprite.visible=false;root.add(sprite);
  let last='',ratio=1;
  function paint(m,color,size){
    const name=birdName(m.name)||'车组';
    if(last!==color+':'+name){
      last=color+':'+name;
      ctx.font='bold 42px system-ui,"Microsoft YaHei",sans-serif';
      const w=Math.min(380,Math.ceil(ctx.measureText(name).width)+90);
      ctx.clearRect(0,0,384,72);
      ctx.fillStyle='rgba(18,27,29,.86)';
      ctx.beginPath();ctx.roundRect(192-w/2,4,w,64,23);ctx.fill();
      ctx.fillStyle='#'+colors[color].toString(16);
      ctx.beginPath();ctx.arc(220-w/2,36,13,0,2*PI);ctx.fill();
      ctx.fillStyle='#fff4d1';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(name,205,36,w-68);
      map.repeat.x=w/384;map.offset.x=(1-map.repeat.x)*.5;
      map.needsUpdate=true;ratio=w/72;
    }
    sprite.scale.set(size*ratio,size,1);
    sprite.visible=true;
  }
  return {sprite,paint};
}

function playerSlot(root,local){
  const cache=new Map();
  const right=vec(),left=vec(),holder=new T.Object3D();
  const grip={body:new T.Matrix4(),head:new T.Matrix4()};
  // Classic crew use a wider tunic. These are local torso units, with the
  // end of the forearm at the glove centre. Share one stock displacement
  // between hands and solve both elbows without lengthening either sleeve.
  const shoulderR=vec().set(-.286,.374,.02),shoulderL=vec().set(.286,.374,.02);
  const elbowR=vec(),elbowL=vec(),ray=vec(),pole=vec();
  const upper=.304,lower=.342;
  function inset(wrist,shoulder,reach){
    ray.subVectors(wrist,shoulder);
    const over=ray.z-Math.sqrt(Math.max(0,reach*reach-ray.x**2-ray.y**2));
    return over<-.02?0:over>.02?over:(over+.02)**2/.08;
  }
  function bend(elbow,wrist,shoulder,side){
    ray.subVectors(wrist,shoulder);
    const length=ray.length();
    ray.normalize();
    pole.set(side*.92,-1,-.22);
    pole.addScaledVector(ray,-ray.dot(pole)).normalize();
    const along=(upper*upper-lower*lower+length*length)/(2*length);
    elbow.copy(shoulder).addScaledVector(ray,along)
      .addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)));
    return elbow;
  }
  const tag=local?null:badge(root);
  let prop=null,held=null;
  function hide(){
    if(prop)prop.visible=false;
    if(tag)tag.sprite.visible=false;
  }
  const base=vec(),axis=vec(),goal=vec(),scale=vec(),position=vec();
  const orientation=new T.Quaternion(),aligned=new T.Quaternion(),inverse=new T.Matrix4();
  // Hold the rear of the cartridge with the right palm. Release the nose
  // before it reaches the lip, so the left glove stays outside the chamber.
  function hands(){
    const {blend,push}=grip.stroke;
    inverse.copy(grip.body).invert();
    const press=T.MathUtils.smoothstep(push,0,.43);
    goal.copy(base).addScaledVector(axis,.095-.158*press);
    goal.y-=.064*(1-press)+.053*Math.sin(PI*press);
    right.lerp(goal.applyMatrix4(inverse),blend);
    goal.copy(base).addScaledVector(axis,.327);goal.y-=.061;
    goal.applyMatrix4(inverse).lerp(ray.set(.212,.186,.328),T.MathUtils.smoothstep(push,0,.26));
    left.lerp(goal,blend);
  }
  function equip(m,angle,kick,action,tank){
    grip.stroke=null;
    grip.pitch=clamp(angle,-.42,.35)*.66;
    grip.left=grip.right=grip.rightElbow=grip.leftElbow=null;
    prop=held=null;
    if(!m.hp||m.climb||action)return grip;
    if(m.seat){
      // Rest both hands at the levers or wheels when not gesturing.
      if(m.seat<4&&m.emote==='idle'){
        grip.right=right.set(-.33,.36,.73);
        grip.left=left.set(.33,.36,.73);
      }
      return grip;
    }
    let id=m.melee!=null?'knife':m.holding||(m.external?m.gun:null);
    if(!id)return grip;
    const long=isLongGun(id),armed=isGun(id);
    if(armed){
      // The weapon points down local -Z. Its two hand sockets follow the
      // stock instead of sliding through it as the barrel rises.
      const aim=this.aim??clamp(m.aim||0,0,1),pitch=clamp(angle,-.55,.44)+kick*.12;
      const reload=Math.sin(PI*clamp(m.reload||0,0,1));
      holder.position.set(long?-.14:-.024,.386+.048*aim+.069*pitch+.031*kick-.043*reload,
        (long?.402:.472)+.034*aim-.027*kick);
      holder.rotation.set(pitch-.09*(1-aim),PI+(long?.30:.04),0,'YXZ');
      holder.updateMatrix();
      right.set(.035,-.059,.012).applyMatrix4(holder.matrix);
      // Local negative X is the crew member's left after turning the gun
      // around. Keep this hand on the near end of the fore-end.
      left.set(-.062,-.069-.108*reload,long?-.205+.079*reload:-.041).applyMatrix4(holder.matrix);
      const reach=(upper+lower)*(.908+.021*aim);
      const retract=Math.max(inset(right,shoulderR,reach),inset(left,shoulderL,reach));
      right.z-=retract;left.z-=retract;holder.position.z-=retract;
      grip.rightElbow=bend(elbowR,right,shoulderR,-1);
      grip.leftElbow=bend(elbowL,left,shoulderL,1);
    }else if(id==='knife'){
      const u=T.MathUtils.smoothstep(m.melee,.23,.57);
      holder.position.set(-.45+.68*u,.19+.13*Math.sin(PI*u),.56+.26*Math.sin(PI*u));
      holder.rotation.set(.44,0,.43-u*1.61);
      right.copy(holder.position);
    }else if(id==='wrench'){
      holder.position.set(-.372,.032,.344);
      holder.rotation.set(.28,0,.13);
      right.set(-.394,.183,.385);
    }else if(id==='canA'||id==='canB'){
      holder.position.set(-.03,-.03,.5);
      holder.rotation.set(0,0,0);
      right.set(-.066,.322,.5);left.set(.129,.148,.5);
    }else if(id==='AP'||id==='HE'){
      holder.position.set(-.295,.163,.456);
      holder.rotation.set(0,0,-1.34);
      right.set(-.193,.113,.455);left.set(.189,.214,.455);
      if(tank&&Number.isFinite(m.feed)){
        grip.stroke=roundPose(clamp(m.feed,0,1),tank.turret,tank.recoil,base,axis);
        grip.alignHands=hands;
        aligned.setFromUnitVectors(up,axis);
      }
    }else return grip;
    grip.right=right;
    if(id!=='wrench'&&id!=='knife')grip.left=left;
    if(!cache.has(id)){
      const mesh=long?makeLongArm(id):armed?makePistol(id):id==='knife'?makeKnife():makeItem(id);
      mesh.traverse(o=>{o.raycast=ignore;o.userData.nonBlocking=true;});
      if(armed){
        const bolt=mesh.getObjectByName('rifle.bolt');
        const slide=mesh.getObjectByName('sidearm.slide');
        const action=mesh.getObjectByName(id==='smg'?'Thompson_bolt':id==='rifle'?'rifle.bolt':id+'.bolt');
        const mag=mesh.getObjectByName(id==='smg'?'smg.magazine':
          id==='r99'?'r99.magazine':id==='ak47'?'ak47.magazine':
          long?null:'sidearm.magazine');
        const boltZ=bolt?.position.z,slideZ=slide?.position.z,magY=mag?.position.y,actionZ=action?.position.z;
        mesh.userData.cycle=(kick,exchange,cycle)=>{
          if(slide)slide.position.z=slideZ+(id==='pistol2'?.05:.036)*kick;
          if(action){
            if(bolt){bolt.position.z=boltZ+.089*cycle;bolt.rotation.z=.86*cycle;}
            else action.position.z=actionZ+(id==='smg'?.043:id==='r99'?.036:.045)*kick;
          }
          if(mag)mag.position.y=magY-(long?.167:.126)*exchange;
        };
      }
      mesh.matrixAutoUpdate=false;root.add(mesh);
      cache.set(id,mesh);
    }
    held=id;prop=cache.get(id);holder.updateMatrix();
    if(armed)prop.userData.cycle(kick,Math.sin(PI*clamp(m.reload||0,0,1)),m.cycle||0);
    return grip;
  }
  function attach(){
    if(!prop)return;
    // The cabin model scales the crew to fit the turret. A cartridge
    // docking with the breech must regain its full size in hull space.
    const blend=grip.stroke?.blend||0;
    if(blend===1)prop.matrix.compose(base,aligned,scale.setScalar(1));
    else{
      prop.matrix.multiplyMatrices(grip.body,holder.matrix);
      if(blend){
        prop.matrix.decompose(position,orientation,scale);
        prop.matrix.compose(position.lerp(base,blend),orientation.slerp(aligned,blend),
          scale.lerp(goal.setScalar(1),blend));
      }
    }
    prop.matrixWorldNeedsUpdate=true;prop.visible=true;
  }
  // The custom skeleton uses metres and local +Z. Keep the same prop meshes
  // as the first-person hand rig, attached to the animated palms.
  const anchor=vec(),direction=vec(),socket=vec(),up=vec().set(0,1,0);
  function attachToHands(frame,main,other,angle,kick,aim,run,reload,melee,cycle){
    if(!prop)return;
    const long=isLongGun(held),gun=isGun(held);
    anchor.copy(main);
    if(gun){
      const pitch=weaponPitch(angle,aim,kick,run,reload);
      holder.rotation.set(pitch,PI,0,'YXZ');
      socket.set(.024,held==='smg'?-.061:long?-.032:-.057,.012);
      const exchange=T.MathUtils.smoothstep(reload,.18,.42)-T.MathUtils.smoothstep(reload,.49,.79);
      prop.userData.cycle(kick,exchange,Math.max(cycle,exchange));
    }else if(held==='knife'){
      const sweep=T.MathUtils.smoothstep(melee,.23,.57);
      holder.rotation.set(.56+.49*Math.sin(Math.PI*sweep),0,.49-sweep*1.73,'ZXY');
      socket.set(0,.01,0);
    }else if(held==='wrench'){
      holder.rotation.set(.32,0,.13);socket.set(0,.148,0);
    }else if(held==='canA'||held==='canB'){
      holder.rotation.set(0,0,0);socket.set(-.06,.35,0);
    }else{
      // Artillery rounds point along local +Y, with centres 30 cm above
      // the base. Both support points move with walking and crouching.
      direction.subVectors(other,main).normalize();
      if(direction.lengthSq()<.5)direction.set(1,0,0);
      holder.quaternion.setFromUnitVectors(up,direction);
      anchor.lerp(other,.5);anchor.y+=.05;
      socket.set(0,.286,0);
    }
    holder.position.copy(anchor).sub(socket.applyQuaternion(holder.quaternion));
    holder.updateMatrix();grip.body.copy(frame);attach();
  }
  return {hide,equip,attach,attachToHands,tag,get held(){return held;}};
}

// The network sends the remaining time roughly every 50 ms. Advance the
// pose between snapshots, correcting drift gently until a replay or late join.
function gesture(slot,m,dt){
  if(!m.hp||m.climb||!(m.emoteTime>0)){
    slot.mood=null;
    return null;
  }
  const elapsed=3-clamp(m.emoteTime,0,3);
  if(slot.mood!==m.emote){
    slot.mood=m.emote;
    slot.elapsed=elapsed;
  }else{
    const previous=slot.elapsed;
    slot.elapsed=Math.min(3,previous+dt);
    if(slot.sample!==elapsed){
      const error=elapsed-slot.elapsed;
      slot.elapsed=Math.abs(error)>.2?elapsed:Math.max(previous,slot.elapsed+.28*error);
    }
  }
  slot.sample=elapsed;
  return gesturePose(m.emote,slot.elapsed);
}

// Each active replica gets its own skeleton and expression weights. Geometry
// and textures stay shared. Never add the live character to the picking pass.
function makeReplica(scene,character,local,inside){
  if(!member(character)||!hasModel(character))return rainbirdCrew(scene,local&&!inside);
  const avatar=instantiate(character).root;
  const pose=createPlayerPose(avatar);
  if(!pose)return null;
  // Rest-pose soles extend below the shared ankle reference on these outfits.
  const sole=character==='miyabi'?.018:character==='tide'?.003:0;
  const clips=modelClips(handModel(character));
  const fingers=clips&&bindFingerPoses(avatar,clips);
  avatar.userData.character=character;
  avatar.name='crew.player';
  avatar.visible=false;
  avatar.userData.nonBlocking=true;
  avatar.traverse(o=>{
    o.raycast=ignore;
    if(local&&o.isMesh){o.castShadow=!inside;o.userData.nonBlocking=true;}
    if(o.isSkinnedMesh){
      // A rest-pose bound can lose an arm or the tail during a gesture.
      o.boundingSphere=new T.Sphere(new T.Vector3(0,.94,0),1.58);
    }
  });
  scene.add(avatar);
  const head=avatar.getObjectByName('B17');
  const wristR=avatar.getObjectByName('B138'),wristL=avatar.getObjectByName('B90');
  const palmR=avatar.getObjectByName('B151')||wristR,palmL=avatar.getObjectByName('B103')||wristL;
  const a=vec(),b=vec(),tmp=vec(),inverse=new T.Matrix4();
  function palm(out,wrist,finger){
    wrist.getWorldPosition(out);
    if(wrist!==finger)out.lerp(finger.getWorldPosition(tmp),.84);
    return out.applyMatrix4(inverse);
  }
  const transition=itemTransition(avatar);
  function draw(slot,m,x,y,z,yaw,duck,inside,action,time,angle,dt,reset){
    avatar.visible=true;
    const front=m.seat===1||m.seat===2;
    const size=inside?(front?.7:.78):1;
    const crouch=m.seat?0:Math.max(duck,slot.fall);
    // Keep the boots on the deck. The high turret seats raise the hips,
    // but the driver and hull gunner remain under the low front plate.
    const width=size*(m.climb?.84:1);
    avatar.scale.set(width,size,width);
    avatar.position.set(x,y+sole*size+(inside&&m.seat>=3?.36:0),z);
    avatar.rotation.set(1.42*slot.fall,PI-yaw,0,'YXZ');
    const aim=m.gun&&slot.held?slot.aim:0;
    const blend=transition(slot.held,dt,reset||action||!m.hp||m.climb||m.seat||m.shot);
    const reload=clamp(m.reload||0,0,1),melee=clamp(m.melee||0,0,1);
    angle=T.MathUtils.lerp(angle,-1.15,m.clearance||0);
    pose({mood:action?m.emote:'idle',elapsed:action?slot.elapsed:0,time,
      walk:slot.walk,stride:slot.stride,crouch,seat:m.seat,held:slot.held||'',
      aim,pitch:angle,yaw:slot.lookYaw,kick:slot.kick,reload,melee,run:slot.run,brace:slot.brace,
      forward:slot.forward,strafe:slot.strafe,jump:slot.jump});
    blend?.();
    if(!action&&m.hp&&!m.climb)fingers?.(slot.held==='knife'?'wrench':slot.held,m.seat,slot.kick,time,slot,crouch);
    if(slot.held&&wristL&&wristR){
      avatar.updateWorldMatrix(true,false);
      inverse.copy(avatar.matrixWorld).invert();
      slot.attachToHands(avatar.matrix,palm(a,wristR,palmR),palm(b,wristL,palmL),angle,slot.kick,aim,Math.min(slot.walk,slot.run)*(1-crouch),reload,melee,m.cycle||0);
    }
  }
  function label(out){
    if(head){
      head.getWorldPosition(out);scene.worldToLocal(out);
      out.y+=avatar.scale.y*.47;
    }else{
      out.copy(avatar.position);out.y+=avatar.scale.y*2.04;
    }
  }
  function dispose(){
    // Only the cloned bones own per-instance GPU data. The meshes and
    // materials are still used by other players and the main menu.
    avatar.removeFromParent();
    const skeletons=new Set();
    avatar.traverse(o=>{if(o.isSkinnedMesh)skeletons.add(o.skeleton);});
    for(const skeleton of skeletons)skeleton.dispose();
  }
  return {avatar,draw,label,dispose};
}

export function crewRenderer(root,inside,local=false){
  const slots=Array.from({length:local?1:3},()=>playerSlot(root,local));
  const meshes=[];
  const lit=new T.MeshLambertMaterial({vertexColors:true});
  const unlit=new T.MeshBasicMaterial({vertexColors:true});
  const ground=new T.MeshBasicMaterial({color:0x332115,transparent:true,depthWrite:false,opacity:.32});
  const tint=new T.Color();
  function pool(geo,n,material=lit){
    const obj=new T.InstancedMesh(geo,material,n);
    obj.count=0;obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
    obj.raycast=ignore;obj.frustumCulled=false;
    meshes.push(obj);root.add(obj);
    return (matrix,color)=>{
      const i=obj.count++;
      obj.setMatrixAt(i,matrix);
      if(color!=null)obj.setColorAt(i,tint.setHex(color));
    };
  }
  const contact=new T.Object3D(),normal=new T.Vector3();
  const shadow=inside?null:pool(new T.CircleGeometry(1,16).rotateX(-PI/2),3,ground);
  const base=new T.Matrix4(),localLegs=new T.Matrix4(),lower=new T.Matrix4(),tmp=new T.Matrix4();
  const scale=vec(),head=vec(),up=vec().set(0,1,0);
  // The shared boot solver returns a hip height in the rig's rest space.
  // Transform both feet relative to the deck before positioning the torso.
  let body,insignia,legs;
  function setupClassic(){
    body=crewRig(pool,3);
    insignia=pool(sculpt(({tube,line})=>{
      for(const side of [-1,1])tube(0xffffff,side*.517,.026,-.015,.051,.011,.051,0,0,PI/2);
      line(0xffffff,.027,[0,.49,.084],[0,.51,-.059],[0,.42,-.303],[0,.21,-.437],[0,.034,-.431]);
    }),3,unlit);
    legs=crewLegs((geo,n)=>{
      const emit=pool(geo,n);
      return matrix=>emit(tmp.multiplyMatrices(lower,matrix));
    },3);
  }
  return function update(s,dt,camera,members=s.mates){
    for(const mesh of meshes)mesh.count=0;
    for(const slot of slots){
      slot.hide();
      if(slot.replica)slot.replica.avatar.visible=false;
    }
    const cy=Math.cos(s.yaw),sy=Math.sin(s.yaw);
    for(let i=0;i<Math.min(slots.length,members.length);i++){
      const m=members[i],color=colors[m.color]?m.color:i;
      const slot=slots[i],p=m.external?m.outdoor:m.view;
      if(!p)continue;
      let x=p.x,z=p.z,y=p.y,yaw=p.yaw;
      // The camera changes spaces as the head clears the rim. Show the
      // boots inside until the climber has actually pulled them through.
      if(inside&&m.external){
        if(!s.hatch||!m.climb||y<3*hullScale)continue;
        x/=.93*hullScale;z=(z/hullScale+.29)/.86;
        const rim=Math.hypot(x,z);
        if(rim>.94)continue;
        y=2.23+y/hullScale-3.11+Math.max(0,rim-.63)*3.8;
      }else if(!inside&&!m.external){
        if(!s.hatch||!m.climb||y<1.74)continue;
        x*=.93*hullScale;z=(z*.86-.29)*hullScale;
        y=(3.11+y-2.23)*hullScale;
      }
      if(inside&&m.seat){
        // The optical camera sits forward of the crew member's shoulders.
        if(m.seat<=2){
          x=m.seat===1?-.625:.625;z=-1.57;
          yaw=clamp(yaw,-.34,.34);
          y=.85;
        }else{
          const a=s.turret||0,c=Math.cos(a),d=Math.sin(a),gunner=m.seat===3;
          const right=gunner?.63:.664,rear=gunner?-.20:.494;
          x=right*c-rear*d;z=right*d+rear*c;
          yaw=a+(gunner?0:-.48);
          y=1.36;
        }
      }
      let footY=inside?.077:0;
      const fallen=!m.hp;
      const fresh=slot.id!==m.id||slot.external!==m.external||slot.seat!==m.seat||!slot.initialized;
      const yawBase=inside?s.turret||0:s.yaw||0;
      if(fresh){
        Object.assign(slot,{initialized:true,id:m.id,seat:m.seat,external:m.external,x,z,y,yaw,kick:0,fall:0,mood:null,base:yawBase});
      }
      // A rotating turret carries anyone standing on its deck. Outside, moving
      // the hull re-bases the walker's local position. Neither counts as a step.
      const delta=yawBase-slot.base;
      slot.base=yawBase;
      if(inside&&delta&&Math.hypot(slot.x,slot.z)<1.05&&slot.z>=-.62&&!m.seat){
        const sa=Math.sin(delta),ca=Math.cos(delta),px=slot.x;
        slot.x=px*ca-slot.z*sa;slot.z=px*sa+slot.z*ca;slot.yaw+=delta;
      }
      const dx=x-slot.x,dz=z-slot.z,dist=Math.hypot(dx,dz);
      const rate=local||dist>.7||m.climb?1:1-Math.exp(-dt*22);
      slot.x+=dx*rate;slot.z+=dz*rate;
      slot.y+=(y-slot.y)*rate;
      moveCrew(slot,m,p,inside,local,dx,dz,dist,rate,yaw,dt,fresh);
      slot.kick=local?m.shot||0:m.shot?1:Math.max(0,slot.kick-dt*9);
      slot.fall+=((fallen?1:0)-slot.fall)*(1-Math.exp(-dt*7));
      const {duck,lift}=slot;
      const unit=inside?(m.seat?.573:.641):.885;
      const width=unit*(m.climb?.83:1);
      const height=(inside?.826:1.01)-.15*duck;
      const legHeight=m.seat?(m.seat<=2?.876:1.16):(inside?1.012:1.182)-.65*duck;
      x=slot.x;z=slot.z;yaw=slot.yaw;
      if(!inside){
        const relativeX=x;
        x=s.x+cy*x-sy*z;z=s.z+sy*relativeX+cy*z;
        yaw+=s.yaw;if(s.range?.run)footY=heightAt(x,z);
      }
      const distance=local?Infinity:Math.hypot(camera.position.x-x,camera.position.z-z);
      if(distance<(inside?.52:.83)&&Math.abs(camera.position.y-slot.y-(inside?0:footY))<1.1){
        // Hide a nearby face, but keep a round already guided by the gun.
        if(inside&&Number.isFinite(m.feed)){
          const grip=slot.equip(m,slot.pitch,slot.kick,null,s);
          if(grip.stroke?.blend===1)slot.attach();
        }
        continue;
      }
      const action=gesture(slot,m,dt);
      const gear=slot.equip(m,slot.pitch,slot.kick,action,inside?s:null);
      // Roster indices can change when someone leaves. Never inherit the
      // previous occupant's appearance or finger rig just because a slot fits.
      const profile=!local&&m.bird?normalizeBird(m.bird):null;
      // The roster is decoded afresh every snapshot. Rebuild a bird only
      // if a wardrobe choice actually changes or an old client slot returns.
      const character=profile?'goose:'+profile.color+'/'+profile.eyes+'/'+profile.hat+'/'+profile.outfit:
        m.character===undefined?'player':m.character;
      if(slot.character!==character){
        slot.replica?.dispose();
        slot.character=character;
        slot.replica=profile?birdMate(root,profile):makeReplica(root,character,local,inside);
      }
      slot.grounded=!!s.range?.run&&!inside&&!m.climb&&!m.seat&&!fallen;
      if(slot.replica){
        slot.replica.draw(slot,m,x,footY+lift,z,yaw,duck,inside,action,s.time+.86*color,slot.pitch,dt,fresh,gear);
      }else{
        if(!body)setupClassic();
        base.makeRotationY(PI-yaw).setPosition(x,footY+lift,z);
        lower.copy(base).scale(scale.set(width,legHeight,width));
        localLegs.identity();
        const swing=legs(localLegs,slot.stride,slot.walk,!!m.seat,m.seat?null:action);
        const h=localLegs.elements[13]*legHeight;
        base.multiply(tmp.makeTranslation(0,h,localLegs.elements[14]*width));
        base.multiply(tmp.makeRotationX((m.seat?.105:.18*duck)+1.45*slot.fall));
        base.scale(scale.set(width,height,width));
        body(base,action?.elapsed??s.time+.86*color,fallen?'sad':m.emote,swing,gear,action);
        slot.attach();insignia(gear.head,colors[color]);
      }
      if(shadow&&!m.climb){
        normal.set(0,1,0);
        if(s.range?.run)normal.set(heightAt(x-.22,z)-heightAt(x+.22,z),.44,
          heightAt(x,z-.22)-heightAt(x,z+.22)).normalize();
        contact.position.set(x,footY+.017,z);
        contact.quaternion.setFromUnitVectors(up,normal);
        contact.scale.set(.41,1,.338);contact.updateMatrix();shadow(contact.matrix);
      }
      if(slot.tag&&!m.climb&&(profile||!s.zoom)&&(profile||distance>(inside?.73:1.06))&&distance<(profile?56:42)){
        if(slot.replica)slot.replica.label(head);
        else head.copy(up).multiplyScalar(.58).applyMatrix4(gear.head);
        // Give the near edge of the hat room when viewed from below. Keep
        // depth testing on the label so it cannot reveal players behind walls.
        if(profile){
          const rim=.285*slot.replica.avatar.scale.y;
          head.y+=clamp((head.y-camera.position.y)*rim/Math.max(.55,distance-rim),0,.43);
        }
        const size=clamp(distance*Math.tan(camera.fov*PI/360)*.063,.064,inside?.122:.465);
        slot.tag.paint(m,color,size);
        slot.tag.sprite.position.copy(head);slot.tag.sprite.position.y+=size*.5;
      }
    }
    for(const mesh of meshes){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  };
}

export function crewMates(scene,inside){
  let root,draw;
  return (s,dt,camera)=>{
    const visible=s.mates?.length&&(!inside||(!s.external&&!s.seat));
    if(!visible){
      if(root)root.visible=false;
      return;
    }
    if(!root){
      root=new T.Group();root.name='crew.mates';root.userData.nonBlocking=true;
      scene.add(root);draw=crewRenderer(root,inside);
    }
    root.visible=true;draw(s,dt,camera);
  };
}
