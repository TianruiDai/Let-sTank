// First-person contact points, in millimetres relative to the receiver.
// The physical model is held at the middle metacarpal. Each costume's wrist
// and the length of its actual fingers determine where the palm must go.
import {Vector3,Quaternion,Euler} from 'three';
import {isLongGun} from './kit.js';
import {rangeRigs} from './rangeArms.js';

function guide(type,right,pressed){
  const eagle=type==='pistol2',rifle=type==='rifle',long=isLongGun(type);
  const w=eagle?4:0;
  if(right){
    const trigger=-(eagle?61:long?50:53)+pressed*7;
    const x=long?31:27+w;
    // The support thumb overlaps the primary thumb on sidearms. Long guns
    // instead keep the primary thumb beside the wrist and under the stock.
    const thumb=long&&!rifle?[[22,-31,34],[21,-14,6],[19,-15,-28]]:
      rifle?[[33,-29,78],[30,-4,61],[29,1,31]]:
      [[1,-34,46+w],[-22-w,-27,24],[-29-w,-26,-9]];
    const fingers=[thumb,[[24,-24,trigger],[2,-22,trigger],[-13,-21,trigger+16]]];
    for(let i=0;i<3;i++){
      const y=-53-17*i;
      if(rifle){
        // Each finger sits farther back along the sloped wrist of the stock.
        fingers.push([[3,-48-11*i,15+13*i],[-23,-47-9*i,23+14*i],[-30,-33-9*i,45+14*i]]);
        continue;
      }
      const z=(long?-25:-28-w)+4*i;
      const width=28+w;
      fingers.push([[1,y,z],[-width+5,y,z+8],[-width,y,z+33]]);
    }
    return {anchor:[x,rifle?-44:-54,rifle?14:long?-19:-24-w],angles:rifle?[.09,.25,.15]:long?[.10,.011,.095]:[.13,-.066,.075],fingers};
  }
  if(long){
    // Supinate the forearm under the wooden stock, leaving the barrel clear.
    const x=rifle?31:35;
    const fingers=[[[-42,-35,-267],[-40,-11,-299],[-34,-12,-332]]];
    for(const z of [-301,-282,-263,-244]){
      fingers.push([[x+6,-24,z],[x+6,0,z-3],[x-6,16,z-8]]);
    }
    return {anchor:[7,-38,-282],angles:[.38,-1.01,1.51],fingers};
  }
  const fingers=[[[-39-w,-43,2],[-38-w,-39,-28],[-32-w,-35,-56]]];
  for(let i=0;i<4;i++){
    const y=-55-16*i,z=-45-w+4*i;
    fingers.push([[-4,y,z],[19,y,z+7],[37+w,y,z+24]]);
  }
  return {anchor:[-38-w,-70,-30-w],angles:[.23,-.21,-.095],fingers};
}

function prepare(hand,right,type,pressed){
  const {skin}=hand;
  // Start with the authored curl, retaining each finger's original roll.
  hand.bend(1,.02,0,type,pressed);
  skin.updateWorldMatrix(true,true);
  const get=i=>skin.getObjectByName('B'+((right?138:90)+i));
  const {anchor,angles,fingers}=guide(type,right,pressed);
  const q=new Quaternion().setFromEuler(new Euler(...angles,'YXZ'));
  const grip=new Vector3(...anchor).multiplyScalar(.001);
  const local=bone=>skin.worldToLocal(bone.getWorldPosition(new Vector3()));
  const mount=grip.sub(local(get(13)).applyQuaternion(q));
  const radius=(right?.019:.031)+(type==='pistol2'?.004:0);
  const pose=[],v=new Vector3(),delta=new Quaternion(),axis=new Vector3();
  const inverse=q.clone().invert();
  for(let d=0;d<5;d++){
    for(let j=0;j<3;j++){
      const index=5+4*d+j,bone=get(index),child=get(index+1);
      v.fromArray(fingers[d][j]).multiplyScalar(.001).sub(mount).applyQuaternion(inverse);
      bone.parent.worldToLocal(skin.localToWorld(v)).sub(bone.position).normalize();
      axis.copy(child.position).applyQuaternion(bone.quaternion).normalize();
      delta.setFromUnitVectors(axis,v);
      // Prevent a short terminal phalanx folding back if a decorative
      // glove has a thicker palm than the nominal skeleton.
      const angle=2*Math.acos(Math.min(1,delta.w));
      const limit=!right&&d===0?1.24:.92;
      if(angle>limit)delta.slerp(new Quaternion(),1-limit/angle);
      bone.quaternion.premultiply(delta);
      bone.updateWorldMatrix(false,true);
      pose.push([bone,bone.quaternion.clone()]);
    }
  }
  // Keep the whole pose, thumb included, on the rear part of the
  // fore-end. The box magazine limits rearward travel on the SMG.
  if(!right)mount.z+=rangeRigs[type]?rangeRigs[type].grip+.282:type==='rifle'?.071:isLongGun(type)?.015:0;
  mount.sub(new Vector3((right?1:-1)*(.019+radius),0,0).applyQuaternion(q));
  return {q,mount,pose};
}

export function gunGrip(pair){
  if(!pair?.[1].pmx)return null;
  const grips=new Map(),target=new Quaternion();
  return {
    mount(type,i,p,q,weight){
      if(!grips.has(type)){
        const pose=pair.map((hand,id)=>prepare(hand,id,type,0));
        pose[1].pull=prepare(pair[1],1,type,1).pose;
        grips.set(type,pose);
      }
      const g=grips.get(type)[i];
      p.lerp(g.mount,weight);q.slerp(g.q,weight);
    },
    curl(type,i,weight,kick){
      const {pose,pull}=grips.get(type)[i];
      for(let j=0;j<pose.length;j++){
        const [bone,q]=pose[j];
        target.copy(q);
        if(pull&&kick&&j>=3&&j<6)target.slerp(pull[j][1],kick);
        bone.quaternion.slerp(target,weight);
      }
    }
  };
}
