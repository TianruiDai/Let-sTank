// Older public Scout exports have the standing "sad" clip. Bake the seated
// pose from art/src/crew.py once on load, before cloning any performers.
import {Euler,InterpolateLinear,MathUtils,Quaternion,Vector3} from 'three';
import {cryTiming} from './cry.js';

const {smoothstep}=MathUtils;
const {sin,PI}=Math;
const spin=(x=0,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z,'ZYX'));
const vec=(x,y,z)=>new Vector3(x,y,z);

function foldedLeg(s,k){
  return [
    spin(-1.785*k),
    spin(1.20*k,-s*.996*k),
    spin(0,s*2.41*k**1.12).multiply(spin(0,0,-s*1.57*k*k))
  ];
}

// One rigid, mirrored leg suffices to measure the support height. Project
// its vertices onto the ground normal in each segment's own rest frame.
function supportHeight(skins,anchor){
  const segments=['ThighL','ShinL','BootL'].map(name=>{
    const origin=anchor(name),points=[];
    for(const skin of skins){
      const {position,skinIndex}=skin.geometry.attributes;
      const index=skin.skeleton.bones.findIndex(b=>b.name===name);
      for(let i=0;i<position.count;i++){
        if(skinIndex.getX(i)===index)points.push(vec().fromBufferAttribute(position,i).sub(origin));
      }
    }
    return {origin,points};
  });
  return k=>{
    if(!k)return 0;
    const rotations=foldedLeg(1,k);
    let y=segments[0].origin.y,contact=Infinity;
    segments.forEach(({points,origin},i)=>{
      if(i)y+=origin.clone().sub(segments[i-1].origin).applyQuaternion(rotations[i-1]).y;
      const normal=vec(0,1,0).applyQuaternion(rotations[i].clone().invert());
      for(const point of points)contact=Math.min(contact,y+normal.dot(point));
    });
    const clearance=.00798*smoothstep(k,0,.16)*(1-smoothstep(k,.6,.97));
    return Math.min(.4,contact-.002-clearance);
  };
}

export function adaptCrewCry({scene,animations}){
  const clip=animations.find(c=>c.name==='sad');
  const thigh=clip?.tracks.find(t=>t.name==='ThighL.quaternion');
  // The new export resamples every joint, including static thighs.
  if(!thigh||thigh.values.some((v,i)=>Math.abs(v-thigh.values[i%4])>.0001))return;
  const skins=[];scene.traverse(o=>{if(o.isSkinnedMesh)skins.push(o);});
  const [skin]=skins;
  scene.updateMatrixWorld(true);
  const bone=name=>skin.skeleton.getBoneByName(name);
  const anchor=name=>bone(name).getWorldPosition(vec());
  const drop=supportHeight(skins,anchor);
  const frames=55,times=Float32Array.from({length:frames},(_,i)=>i/18);
  const tracks=new Map(clip.tracks.map(t=>[t.name,t]));
  let frame=0;
  function key(name,value){
    const track=tracks.get(name),size=track.getValueSize();
    if(track.times!==times){
      const values=new Float32Array(frames*size);
      // Preserve the exact rest keys shared by all the old gestures.
      values.set(track.values.subarray(0,size));
      values.set(track.values.subarray(-size),(frames-1)*size);
      track.times=times;
      track.values=values;
      track.setInterpolation(InterpolateLinear); // The old constant tracks use STEP.
    }
    value.toArray(track.values,frame*size);
  }
  function pose(name,rotation,move,scale){
    const b=bone(name),parent=b.parent.getWorldQuaternion(new Quaternion()).invert();
    if(rotation){
      // Express the model-space delta in the unposed parent's axes.
      const local=parent.clone().multiply(rotation).multiply(b.getWorldQuaternion(new Quaternion()));
      key(name+'.quaternion',local);
    }
    if(move)key(name+'.position',move.applyQuaternion(parent).add(b.position));
    if(scale)key(name+'.scale',scale);
  }
  function sleeve(name,start,end,a,b){
    const from=end.clone().sub(start),to=b.clone().sub(a);
    const scale=vec(1,to.length()/from.length(),1);
    pose(name,new Quaternion().setFromUnitVectors(from.normalize(),to.normalize()),a.clone().sub(start),scale);
  }
  for(frame=1;frame<frames-1;frame++){
    const t=frame/18;
    const {seat,cry,gasp,fold,rock}=cryTiming(t);
    const ramp=(a,b)=>smoothstep(t,a,b);
    const blend=ramp(0,.34)-ramp(2.49,3);
    const brace=ramp(.34,.64)-ramp(.64,.90)+ramp(2.02,2.33)-ramp(2.39,2.81);
    const show=blend>.39?.145:0;
    pose('Pelvis',null,vec(0,-drop(seat),-.064*seat));
    pose('Jacket',spin(.09*seat+.11*fold+.054*gasp,0,.039*rock),vec(0,.023*gasp+.007*cry*sin(t*27),0));
    const head=spin(.14*cry+.124*gasp+.014*sin(24*t)*blend,.024*rock,.04*rock);
    pose('Head',head);
    pose('Jaw',null,vec(0,0,show),vec(1,1+.23*gasp,1));
    for(const s of [-1,1]){
      const side=s===1?'L':'R';
      const [upper,lower,shoe]=foldedLeg(s,seat);
      pose('Thigh'+side,upper,vec());
      pose('Shin'+side,upper.clone().invert().multiply(lower),vec());
      pose('Boot'+side,lower.clone().invert().multiply(shoe),vec());
      pose('Eye'+side,null,vec(0,0,-show));
      pose('Lid'+side,null,vec(0,0,show));
      const tear=.5+.5*sin(t*12+s);
      pose('Tear'+side,null,vec((.14+.084*tear)*s*cry,-.115*tear*cry,show+.115*cry),vec(1+.34*cry,1+.25*cry,1));
      const shoulder=anchor('Sleeve'+side),elbow=anchor('SleeveEnd'+side),hand=anchor('Glove'+side);
      const pivot=anchor('Head');
      const cheek=vec(.201*s,1.367+.015*sin(18*t+s),.48).sub(pivot).applyQuaternion(head).add(pivot);
      const target=vec(.444*s,.625,.144).lerp(cheek,cry).lerp(vec(.568*s,.629,.204),brace);
      target.x+=.08*s*sin(PI*cry);
      const arm=vec(.461*s,.746,.128).lerp(vec(.378*s,1.115+.012*gasp,.325),cry).lerp(vec(.49*s,.745,.164),brace);
      const joint=elbow.clone().lerp(arm,blend),palm=hand.clone().lerp(target,blend);
      sleeve('Sleeve'+side,shoulder,elbow,shoulder,joint);
      sleeve('SleeveEnd'+side,elbow,hand,joint,palm);
      pose('Glove'+side,spin(-.18+.21*blend,-s*(.14+.07*blend),s*(2.94-blend*(2.55*cry+brace))),palm.sub(hand));
      pose('Fingers'+side,spin(2.22-blend*(2.37*cry+1.5*brace)));
    }
  }
}
