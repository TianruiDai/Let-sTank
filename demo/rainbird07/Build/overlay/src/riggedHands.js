// Both the classic and the PMX hand libraries store 15 poses, 0.5 s apart.
// Extract one local quaternion per joint and pose once, then drive the rig
// from the existing procedural grip, aim, trigger and breathing parameters.
import * as T from 'three';
import {instantiate,modelClips,getCharacter,handModel} from './models.js';
import {isLongGun} from './kit.js';
const clamp=T.MathUtils.clamp;
const poses=['free','loose','open','point','flat','shell','grip',
  'pistol','pull','long','longPull','support','drive','button','press'];

// Share immutable key samples across hand pairs. Each animated object keeps
// its own mutable quaternion. PMX finger IDs are identical on body and hands.
const curves=new WeakMap();
function samples(clip){
  if(curves.has(clip))return curves.get(clip);
  const rotations=[];
  for(const track of clip.tracks){
    if(!track.name.endsWith('.quaternion'))continue;
    const joint=track.name.split('.')[0],sample=track.createInterpolant();
    const frames={joint};
    poses.forEach((key,i)=>frames[key]=new T.Quaternion().fromArray(sample.evaluate(i*.5)).normalize());
    rotations.push(frames);
  }
  curves.set(clip,rotations);
  return rotations;
}
// Pose a constant-radius wrist, then extend straight towards the elbow.
// All matrices are local to the unrotated PMX bind frame. Accessory meshes
// carry duplicate guide IDs, so the bracelet and glove share the same arc.
function wristArc(skin,sleeve,suffix){
  const bind=skin.getObjectByName('Bind_Gauntlet_'+suffix);
  if(!bind)return null;
  const guides=[];
  for(let i=0;i<7;i++){
    const nodes=[skin.getObjectByName('Flex_Gauntlet_'+suffix+'_'+i),
      sleeve.getObjectByName('Flex_Sleeve_'+suffix+'_'+i),
      sleeve.getObjectByName('Flex_Bracelet_'+suffix+'_'+i)].filter(Boolean);
    if(!nodes.length)return null;
    guides.push({nodes,depth:nodes[0].userData.distance});
  }
  const eye=bind.parent.scale.x;
  const inverse=bind.quaternion.clone().invert();
  const z=new T.Vector3(0,0,1),goal=new T.Vector3(),origin=new T.Vector3();
  const turn=new T.Quaternion(),start=new T.Quaternion(),r=new T.Quaternion();
  const ray=new T.Vector3(),offset=new T.Vector3();
  const span=guides[4].depth,cuff=guides[5].depth,reach=guides[6].depth;
  return (direction,scale)=>{
    goal.copy(direction).normalize();
    turn.setFromUnitVectors(z,goal);
    // Very short-lived extreme angles can occur during a bolt pull or at
    // the breech. Bound only the visual elbow; never move the grip socket.
    const angle=start.angleTo(turn);
    if(angle>1.43)turn.slerp(start,1-1.43/angle);
    origin.set(0,0,0);
    let d=0;
    for(const {nodes,depth} of guides){
      if(depth>span){
        // Only stretch cloth beyond the cuff and wrist jewellery.
        const extent=depth<=cuff?depth-d:clamp(scale,.85,2.8)*reach/eye-cuff;
        origin.addScaledVector(ray.copy(z).applyQuaternion(turn),extent);
      }else{
        // Integrate the arc using the midpoint tangent. Unlike a linear
        // interpolation between endpoints, this preserves wrist volume.
        r.copy(start).slerp(turn,(depth+d)*.5/span);
        origin.addScaledVector(ray.copy(z).applyQuaternion(r),depth-d);
      }
      d=depth;
      r.copy(start).slerp(turn,Math.min(1,d/span));
      offset.copy(origin).addScaledVector(ray.copy(z).applyQuaternion(r),-d).applyQuaternion(inverse);
      r.premultiply(inverse).multiply(bind.quaternion);
      for(const n of nodes){
        n.position.copy(offset);
        n.quaternion.copy(r);
      }
    }
  };
}

function hand(asset,side){
  const suffix=side<0?'L':'R',name='Gauntlet_'+suffix;
  const skin=asset.root.getObjectByName(name);
  const sleeve=asset.root.getObjectByName('Sleeve_'+suffix);
  const clip=asset.clips.find(c=>c.name===name);
  if(!skin||!sleeve||!clip||clip.duration<(poses.length-1)*.5)return null;
  const bones=[];
  for(const frame of samples(clip)){
    const joint=skin.getObjectByName(frame.joint);
    if(joint?.isBone)bones.push({...frame,q:joint.quaternion});
  }
  if(bones.length!==16)return null;
  skin.position.set(0,0,0);sleeve.position.set(0,0,0);
  skin.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;});
  const target=new T.Quaternion();
  const pmx=!!skin.getObjectByName(side<0?'B90':'B138');
  // Build one soft fist in bind space. The thumb sits along the index,
  // the middle joints fold farther than on a round steering lever.
  if(pmx){
    const hinge=new T.Vector3(0,0,side);
    for(const b of bones){
      const j=Number(b.joint.slice(1))-(side>0?138:90);
      if(j<5)continue;
      b.rest=b.loose.clone();
      b.index=j>=9&&j<=11;
      if(j<9)b.rest.slerp(b.support,.30);
      else{
        const degrees=[3,32,16][(j-9)%4];
        b.rest.slerp(b.drive,.53).multiply(new T.Quaternion().setFromAxisAngle(hinge,degrees*Math.PI/180));
      }
    }
  }
  function bend(grip=0,radius=.069,point=0,weapon=0,trigger=0,flex=0,brace=0){
    const tight=clamp((.07-radius)/.054,0,1),pull=clamp(trigger||0,0,1);
    const curl=clamp(Math.abs(flex)/.09,0,1);
    const rest=T.MathUtils.smoothstep(flex,.017,.087);
    for(const p of bones){
      p.q.copy(p.free).slerp(flex<0?p.open:p.loose,curl)
        .slerp(p.point,point);
      if(p.rest&&rest>0)p.q.slerp(p.rest,rest*(p.index?1-point:1));
      p.q.slerp(p.flat,brace);
      if(grip<=0)continue;
      if(weapon==='drive')target.copy(p.drive).slerp(p.grip,.22*pull);
      else if(weapon==='button')target.copy(p.button).slerp(p.press,pull);
      else if(weapon&&side<0)target.copy(p.support);
      else if(weapon==='rifle')target.copy(p.long).slerp(p.longPull,pull);
      else if(weapon)target.copy(p.pistol).slerp(p.pull,pull);
      else target.copy(p.shell).slerp(p.grip,tight);
      p.q.slerp(target,grip);
    }
  }
  sleeve.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;});
  return {skin,sleeve,bend,fit:wristArc(skin,sleeve,suffix),pmx};
}
export function glovePair(asset=instantiate(handModel(getCharacter()))){
  if(!asset)return null;
  const left=hand(asset,-1),right=hand(asset,1);
  return left&&right?[left,right]:null;
}

// Full body: IK owns the wrist orientation. While a prop occupies a hand,
// route the same local finger rotations to its original 15 finger joints.
export function bindFingerPoses(root,clips=modelClips('hands')){
  if(!clips)return null;
  const groups=[];
  for(const [suffix,wrist] of [['L',90],['R',138]]){
    const clip=clips.find(c=>c.name==='Gauntlet_'+suffix);
    if(!clip)return null;
    const joints=[];
    for(const f of samples(clip)){
      if(!/^B\d+$/.test(f.joint)||f.joint==='B'+wrist)continue;
      const joint=root.getObjectByName(f.joint);
      if(joint?.isBone)joints.push({...f,q:joint.quaternion});
    }
    if(joints.length!==15)return null;
    groups.push(joints);
  }
  const target=new T.Quaternion();
  return (held,seat,kick,time=0,motion={},crouch=0)=>{
    function apply(slot,hold,pull){
      for(const j of groups[slot]){
        target.copy(j[hold]);
        if(pull&&kick>0)target.slerp(j[pull],clamp(kick,0,1));
        j.q.copy(target);
      }
    }
    if(seat===1){apply(0,'drive');apply(1,'drive');}
    else if(seat===2)apply(1,'button','press');
    else if(isLongGun(held)){apply(0,'support');apply(1,'long','longPull');}
    else if(held==='pistol'||held==='pistol2'){apply(0,'support');apply(1,'pistol','pull');}
    else if(held==='AP'||held==='HE'){apply(0,'shell');apply(1,'shell');}
    else if(held==='canA'||held==='canB'){apply(0,'grip');apply(1,'shell');}
    else if(held==='wrench')apply(1,'grip');
    else if(!held&&!seat){
      // Reuse each outfit's own digit fan and relaxed curl. The wrist
      // remains under the full-body solver. No new network state is needed.
      const {walk=0,run=0,stride=0}=motion;
      const step=walk*Math.sin(stride-.47);
      for(let i=0;i<2;i++){
        const side=i?-1:1;
        const breath=Math.sin(time*2.26-.56+.28*side);
        const curl=clamp(.19+.095*breath+.12*step*side+.39*run+.22*crouch,0,1);
        for(const j of groups[i])j.q.copy(j.free).slerp(j.loose,curl);
      }
    }
  };
}
