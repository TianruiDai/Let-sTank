import {fieldCrew} from './fieldCrew.js';
import {cryTiming} from './cry.js';
import * as T from 'three';
import {createPlayerPose} from './playerPose.js';
import {instantiate,getCharacter} from './models.js';
import {crewLegs,crewRig} from './crewman.js';

const {smoothstep,lerp}=T.MathUtils;
const {sin,cos}=Math;

// Evaluate the whole pose from elapsed game time, so clients can join a
// gesture in progress without replaying its wind-up. All angles are radians.
export function gesturePose(emotion,t){
  const rise=(start,end)=>smoothstep(t,start,end);
  const beat=(start,peak,end)=>rise(start,peak)-rise(peak,end);
  const action=rise(0,.34)-rise(2.48,3);
  const p={elapsed:t,face:action>.16?emotion:'idle',bend:0,turn:0,lean:0,
    pitch:0,yaw:0,tilt:0,knees:0,step:0,bob:0};
  // Elbow and wrist targets in jacket space. Blend each hand separately so
  // the lead hand can anticipate the shoulders and the other can follow.
  function arm(side,k,ex,ey,ez,x,y,z,roll,hand='fist',yaw=-side*.13){
    p[side<0?'right':'left']={
      ex:lerp(side*.405,ex,k),ey:lerp(.2,ey,k),ez:lerp(.078,ez,k),
      x:lerp(side*.403,x,k),y:lerp(.073,y,k),z:lerp(.208,z,k),
      roll:lerp(side*.25,roll,k),yaw:lerp(-side*.13,yaw,k),hand:k>.48?hand:'fist'
    };
  }
  switch(emotion){
    case 'happy': {
      // A belly laugh, three quick chuckles and a long exhale.
      const laugh=action*(.5+.5*cos((t-.41)*11))*(1-.54*rise(1.58,2.55));
      const sway=sin(t*5.2)*action;
      p.knees=.55*action-.43*laugh;
      p.bob=.034*laugh;
      p.bend=.19*action-.29*laugh;
      p.lean=.085*sway;
      p.pitch=-.15*laugh;
      p.tilt=.11*sway;
      for(const s of [-1,1]){
        const k=rise(.1+s*.06,.46+s*.06)-rise(2.43+s*.06,2.94);
        arm(s,k,s*.437,.196+.061*laugh,.22,s*.144,.22+.06*laugh+s*.035,.437,-s*.35);
      }
      break;
    }
    case 'salute': {
      // Snap to attention, hold the fingertips at the brim, then sweep out.
      const salute=rise(.11,.39)-rise(2.34,2.68);
      const arc=beat(.08,.25,.38)+beat(2.34,2.54,2.76);
      const nod=beat(.65,.84,1.14);
      p.step=-.83*beat(0,.13,.32);
      p.knees=.27*beat(.22,.33,.56);
      p.bend=-.068*action;
      p.pitch=-.035*action+.117*nod;
      p.bob=.006*action*sin(t*5);
      if(t>1.74&&t<1.846)p.face='blink';
      p.yaw=.04*action;
      arm(-1,salute,-.61-.12*arc,.538,.168,-.454-.165*arc,.764,.364+.05*arc,.415,'salute',-.18);
      arm(1,action,.407,.17,0,.392,-.035,.08,.12);
      break;
    }
    case 'angry': {
      // Alternating stamps with the weight landing just after each boot.
      const shake=sin(t*29)*action;
      const stamp=beat(.51,.79,.91)-beat(1.35,1.6,1.74);
      const impact=beat(.84,.976,1.22)+beat(1.66,1.8,2.06);
      p.knees=.32*action+.39*impact;
      p.step=stamp;
      p.lean=.086*stamp;
      p.bend=.125*action+.105*impact;
      p.pitch=.047*action-.08*impact;
      p.yaw=.033*shake;
      p.tilt=.04*stamp;
      for(const s of [-1,1]){
        const punch=-s*stamp*.09-.115*impact;
        arm(s,action,s*.5,.251+punch,.216,s*.399,.448+punch+.032*shake,.463,-s*.36);
      }
      break;
    }
    case 'shock': {
      const recoil=beat(.04,.317,.83),shake=.024*sin(t*24)*action;
      p.bend=-.105*action-.108*recoil;
      p.knees=.27*action+.175*recoil;
      p.step=.81*beat(.08,.29,.57);
      p.pitch=-.08*action-.064*recoil;
      p.yaw=.31*(beat(.66,.97,1.38)-beat(1.21,1.59,2.11));
      p.tilt=.08*sin(t*6)*action;
      for(const s of [-1,1]){
        arm(s,action,s*.523,.37+.1*recoil,.169,s*(.595+.06*recoil),.624+.13*recoil+s*shake,
          .314,-s*(.38+.19*recoil),'palm');
      }
      break;
    }
    case 'sad': {
      // Classic crew and optional outfits use the same three sobs. Plant
      // both gloves beside the hips before raising them past the cheeks.
      const {seat,cry,gasp,palms,rock,shiver,fold}=cryTiming(t);
      p.seat=seat;
      p.bend=.075*seat+.071*fold+.026*cry-.054*gasp;
      p.pitch=.149*seat+.117*fold-.227*gasp+.023*shiver;
      p.bob=.015*gasp+.004*shiver;
      p.lean=.022*rock;
      p.tilt=-.089*rock+.021*shiver;
      p.yaw=.045*rock;
      for(const s of [-1,1]){
        const reach=rise(.54+s*.023,.89+s*.023)-rise(2.01+s*.022,2.34+s*.022);
        const arc=sin(reach*Math.PI);
        const rub=.029*sin(t*17+s*.83)*cry;
        const ex=s*(.433+.064*palms+.086*arc-.045*reach);
        const ey=.178-.026*palms+reach*(.247+.036*gasp+.012*shiver);
        const ez=.108-.123*palms+reach*.197+arc*.17;
        const x=s*(.426+.146*palms+.078*arc-reach*(.237+rub));
        const y=lerp(.026-.102*palms,.737+.083*gasp+rub,reach);
        const z=lerp(.15-.19*palms,.482+.026*gasp,reach)+arc*.204;
        arm(s,action,ex,ey,ez,x,y,z,-s*(.19+1.36*palms+.27*reach),
          palms>.68&&reach<.25?'palm':'fist',-s*(.124+.267*reach));
      }
      break;
    }
    case 'wink': {
      const thumb=rise(.162,.528)-rise(2.378,2.872);
      const push=beat(.31,.561,.925)+beat(1.52,1.825,2.176);
      if(t>1.055&&t<1.55)p.face='happy';
      p.knees=.279*action-.18*push;
      p.turn=.144*action;
      p.lean=-.09*action;
      p.pitch=.156*beat(.41,.67,1.053)-.047*action;
      p.tilt=-.212*thumb;
      p.yaw=-.19*action;
      arm(-1,thumb,-.485,.26,.238,-.478-.044*push,.436+.085*push,.494+.119*push,.146,'thumb');
      arm(1,action,.551,.197,-.051,.364,.128,.195,.44);
      break;
    }
    default:return null;
  }
  return p;
}

// Feather the contact shadow in vertex alpha, without an image or canvas.
function shadow(){
  const geo=new T.RingGeometry(0,1,40,12).rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  const color=new T.Float32BufferAttribute(new Float32Array(pos.count*4),4);
  for(let i=0;i<pos.count;i++){
    const r=Math.hypot(pos.getX(i),pos.getZ(i));
    color.setXYZW(i,1,1,1,.47*(1-smoothstep(r,.18,1)));
  }
  geo.setAttribute('color',color);
  const obj=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,color:0x2e1a12,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
  obj.position.set(0,.009,.064);obj.scale.set(.584,1,.383);
  return obj;
}

// Detailed actor for the local third-person shot. The caller controls the
// root's world transform and visibility. Feet at y=0, facing local +Z.
// Title shot, live wheel and the third-person camera share the selection,
// but never a mutable skeleton or parent node. Cache at most one of each.
export function performerPool(parent){
  const actors=new Map();
  let last;
  return ()=>{
    const id=getCharacter();
    if(last?.id===id)return last;
    last?.root.removeFromParent();
    if(!actors.has(id)){
      const actor=createPerformer(parent);
      actor.id=id;
      actors.set(id,actor);
    }
    last=actors.get(id);
    if(last.root.parent!==parent)parent.add(last.root);
    return last;
  };
}
export function createPerformer(parent){
  const root=new T.Group();
  root.name='crew.performer';root.userData.nonBlocking=true;
  root.add(shadow());parent.add(root);
  const field=fieldCrew(root,true);
  if(field){
    const draw=(emotion,elapsed,t=elapsed)=>field.pose(t,0,0,0,0,false,null,0,gesturePose(emotion,elapsed));
    draw.root=root;draw.head=field.head;draw('idle',0);return draw;
  }
  const id=getCharacter();
  const player=id!=='crew'&&instantiate(id),pose=player&&createPlayerPose(player.root);
  if(pose){
    root.add(player.root);
    root.traverse(o=>{o.raycast=()=>{};});
    const perform=(mood,elapsed,time=elapsed)=>pose({mood,elapsed,time});
    perform.root=root;
    perform.isPlayer=true;
    perform.head=player.root.getObjectByName('B17');
    perform('idle',0);
    return perform;
  }
  const model=instantiate('crew');
  if(model?.clips.length){
    root.add(model.root);
    const mixer=new T.AnimationMixer(model.root);
    const actions=new Map(model.clips.map(clip=>[clip.name,mixer.clipAction(clip)]));
    // A late packet, a tab switch or repeat never advances a second clock.
    // Sample the exported pose at the simulation's actual elapsed time.
    let current;
    function perform(emotion,elapsed){
      const action=actions.get(emotion)??actions.get('salute');
      if(action!==current){
        current?.stop();
        current=action.reset().setLoop(T.LoopOnce,1).play();
        current.clampWhenFinished=true;
        current.paused=true;
      }
      current.time=actions.has(emotion)?T.MathUtils.clamp(elapsed,0,3):0;
      mixer.update(0);
    }
    root.traverse(o=>{o.raycast=()=>{};if(o.isSkinnedMesh)o.frustumCulled=false;});
    perform('idle',0);
    perform.root=root;
    return perform;
  }
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  const batches=[];
  function pool(geo,count){
    const mesh=new T.InstancedMesh(geo,mat,count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;mesh.visible=false;
    batches.push(mesh);root.add(mesh);
    return m=>mesh.setMatrixAt(mesh.count++,m);
  }
  const body=crewRig(pool,1,true),legs=crewLegs(pool,1,true),base=new T.Matrix4();
  root.traverse(o=>o.raycast=()=>{});
  function draw(emotion,elapsedSeconds,t=elapsedSeconds){
    for(const mesh of batches)mesh.count=0;
    const pose=gesturePose(emotion,elapsedSeconds);
    legs(base.identity(),0,false,false,pose);
    body(base,pose?.elapsed??t,emotion,0,null,pose);
    for(const mesh of batches){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  draw.root=root;
  return draw;
}
