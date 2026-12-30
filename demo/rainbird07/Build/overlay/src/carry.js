import * as T from 'three';
import {tipTime} from './fuel.js';

const {smoothstep}=T.MathUtils;
const V=(...args)=>new T.Vector3(...args);

// A tapered, glinting arc between the moving spout and the fixed receiver.
// Reuse one strip throughout a pour, including the short final trickle.
function makeStream(group){
  const rows=14,cols=5,geo=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array((rows+1)*cols*3),3);
  const rgb=[],idx=[];
  for(let i=0;i<=rows;i++){
    for(const c of [0x984b0d,0xf79d29,0xfff8b4,0xffc647,0xbe6d1c])
      rgb.push(...new T.Color(c).toArray());
    if(i===rows)continue;
    for(let j=0;j<cols-1;j++){
      const a=i*cols+j;
      idx.push(a,a+cols,a+1,a+1,a+cols,a+cols+1);
    }
  }
  geo.setAttribute('position',pos);geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.setIndex(idx);
  const stream=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  stream.name='can.flow';stream.frustumCulled=stream.visible=false;group.add(stream);
  return function draw(a,b,amount=0,time){
    stream.visible=amount>.001;
    if(!stream.visible)return;
    for(let i=0;i<=rows;i++){
      const t=i/rows,fall=t*(.35+.65*t);
      const r=(.011-.005*t)*amount*(1+.075*Math.sin(26*time-18*t));
      for(let j=0;j<cols;j++){
        pos.setXYZ(i*cols+j,a.x+(b.x-a.x)*t+(j-2)*.5*r-.03*t*(1-t),
          a.y+(b.y-a.y)*fall,a.z+(b.z-a.z)*fall);
      }
    }
    pos.needsUpdate=true;
  };
}

export function carryCan(group){
  const stream=makeStream(group),receiver=V(),lip=V(),end=V();
  const pivot=V(-.099,.345,0),up=V(0,1,0);
  const q=new T.Quaternion(),angles=new T.Euler();
  let tilt=0,flow=0;
  function place(can,s,dt,pose,blend,bob,dx,depth){
    if(!can){tilt=flow=0;stream();return;}
    if(can.userData.spout)pivot.fromArray(can.userData.spout);
    const pouring=s.work==='refuel'&&!s.external;
    const elapsed=pouring?s.progress*s.period:0;
    // Re-gripping during release shouldn't jerk the can back to waist level.
    tilt=pouring?Math.max(tilt,Math.min(1,elapsed/tipTime)):Math.max(0,tilt-dt/.29);
    flow=elapsed>=tipTime?1:Math.max(0,flow-dt*18);
    const lift=smoothstep(tilt,0,1);
    const cap=can.getObjectByName('can.cap');
    if(cap)cap.visible=tilt<.5;
    const t=s.time||0;
    // The leading hand grips the handle while the other raises the base.
    // Rotate around the lip so the stream stays on the filler as the can rocks.
    can.quaternion.setFromEuler(angles.set(-.13,-.20,-.089+.02*Math.sin(t*2.1),'YXZ'));
    can.position.set(-.047+dx,-.421+bob,-.696-depth-(s.extension||0));
    if(blend&&pose.base){
      can.position.lerp(pose.base,blend);
      if(pose.dir)can.quaternion.slerp(q.setFromUnitVectors(up,pose.dir),blend);
    }
    if(pouring){
      // Keep the same screen ray through the port even though first-person
      // hands use a shortened camera-local view model to avoid nearby walls.
      if(pose.spout&&pose.spout.z<-.02){
        receiver.copy(pose.spout).multiplyScalar((.55+depth)/-pose.spout.z);
      }else receiver.set(0,0,-.55-depth);
    }
    if(lift>0){
      lip.copy(pivot).applyQuaternion(can.quaternion).add(can.position);
      end.set(.061+.004*Math.sin(t*5),.095+.004*Math.sin(t*4),.018).add(receiver);
      lip.lerp(end,lift);
      lip.y+=.077*Math.sin(lift*Math.PI);
      q.setFromEuler(angles.set(.07,-.32,1.647+.035*Math.sin(t*4),'YXZ'));
      can.quaternion.slerp(q,lift);
      can.position.copy(pivot).applyQuaternion(can.quaternion).negate().add(lip);
    }
    stream(lip,receiver,flow,t);
  }
  function grasp(can,right,p,rot){
    // Slide the support hand under the base as the can rotates. Keep the
    // other hand fixed on the handle and the stream centred on the inlet.
    const lift=smoothstep(tilt,0,1);
    if(right)p.set(.068-.106*lift,.05,.024);
    else if(can.userData.spout)p.set(.008,.331,.015);
    else p.set(.023,.35,.029);
    p.applyQuaternion(can.quaternion).add(can.position);
    if(right)angles.set(-.23,.55-.85*lift,-1.18-1.23*lift,'YXZ');
    else angles.set(.25-.36*lift,-.93+.41*lift,-Math.PI/2,'YXZ');
    q.setFromEuler(angles);
    rot.copy(can.quaternion).multiply(q);
  }
  return {place,grasp};
}
