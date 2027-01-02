// Articulated, replayable falls for the field rig. Positions are local to the
// soldier's heading. Only the visual bones move; the simulation owns hit tests.
import {Vector3,Quaternion,Euler,Matrix4,MathUtils} from 'three';

const V=(...a)=>new Vector3(...a),Q=()=>new Quaternion();
const {sin,cos,PI,atan2,acos,sqrt}=Math;
const {clamp,lerp,smoothstep}=MathUtils,down=V(0,-1,0);
const angles=(x,y=0,z=0)=>Q().setFromEuler(new Euler(x,y,z,'YXZ'));

// Project actual vertex positions on the floor normal, so feet, helmet, pack
// and the different weapon models settle without clip or a floating box.
function bottom(attr,matrix){
  const e=matrix.elements;
  const a=attr.isInterleavedBufferAttribute?attr.data.array:attr.array;
  const stride=attr.data?.stride||3,i0=attr.offset||0;
  let y=Infinity;
  for(let i=i0;i<a.length;i+=stride)y=Math.min(y,a[i]*e[1]+a[i+1]*e[5]+a[i+2]*e[9]);
  return e[13]+y;
}
export function fallingSoldier(group,hips,body,head,gun,shadow){
  const named=id=>group.getObjectByName('axis.'+id);
  const bones=[hips,body,head],identity=new Matrix4();
  const sides=[-1,1].map(side=>{
    const id=side<0?'left':'right';
    const items=[named(id),named(id+'Shin'),named(id+'Boot'),named('upper'+side),named('lower'+side),named('glove'+side)];
    bones.push(...items);
    return items;
  });
  // Use the full geometry for contact even when the camera changes LOD.
  const surfaces=bones.map(m=>m.geometry.getAttribute('position'));
  const gunSurface=gun.geometry.getAttribute('position');
  const parents=bones.map(m=>bones.indexOf(m.parent));
  const transforms=bones.map(()=>new Matrix4());
  function support(){
    let lowest=Infinity;
    for(let i=0;i<bones.length;i++){
      const m=bones[i],world=transforms[i];
      m.updateMatrix();
      world.multiplyMatrices(transforms[parents[i]]||identity,m.matrix);
      lowest=Math.min(lowest,bottom(surfaces[i],world));
    }
    return lowest;
  }
  let animation=null,previous,impact,heading;
  // Reuse the uniform's translucent contact geometry for a detached weapon.
  const gunShadow=shadow.clone();
  gunShadow.visible=false;group.add(gunShadow);
  function start(o){
    const {dx=0,dz=-1,seed=.5,force=.3}=o.death||{};
    const a=atan2(dx,dz)-(o.yaw||0);
    const F=V(sin(a),0,cos(a)),sign=F.z<0?-1:1;
    const R=V(sign*F.z,0,-sign*F.x);
    const yaw=atan2(R.z*-1,R.x),twist=-sign*F.x*.63+(seed-.5)*.29;
    const distance=.27+.22*force+.045*seed;
    const rest=F.clone().multiplyScalar(distance);
    const initial=hips.position.clone(),neck=head.position.clone();
    // The neck unfolds while the bird rolls onto one cheek. The wide bill
    // points along the ground, so neither its tip nor a crest props up the body.
    head.position.set(0,.585,0);
    const from=bones.map(m=>m.quaternion.clone()),to=from.map(q=>q.clone());
    const startBody=Q().multiplyQuaternions(from[0],from[1]);
    const startGun=gun.position.clone(),held=gun.quaternion.clone();
    if(gun.parent===body){
      startGun.applyQuaternion(startBody).add(initial);
      held.premultiply(startBody);
      group.add(gun);
    }
    // Orient the belt and rib cage separately. A lateral hit leaves one
    // shoulder low, with the pelvis following the initial upper-body roll.
    const tilt=(bias,roll)=>angles(sign*(PI/2+bias),yaw).multiply(angles(0,roll));
    const pelvis=tilt(-.014,twist*.36),torso=tilt(.011,twist*.38);
    to[0].copy(pelvis);to[1].copy(pelvis).invert().multiply(torso);
    to[2].copy(angles(.013,(seed<.5?-1:1)*(1.55+.08*seed)-twist*.38,sign*.022));
    const min=(i,q)=>bottom(surfaces[i],identity.makeRotationFromQuaternion(q));
    const h=.006-Math.min(min(0,pelvis),min(1,torso),
      min(2,torso.clone().multiply(to[2]))+head.position.clone().applyQuaternion(torso).y);
    identity.identity();
    const arms=[],q=Q(),target=V();
    for(const [j,parts] of sides.entries()){
      const [thigh,,,upper,lower,glove]=parts,side=j*2-1,i=3+j*6;
      const raised=j===(seed<.5?0:1);
      const wide=raised?.12+.23*Math.abs(cos(seed*8)):.68+.31*Math.abs(sin(seed*9));
      // Knee and ankle elevations are set by the actual boot sole. Preserve
      // both leg lengths as the knees buckle and the toes splay out.
      const bootQ=tilt(.04+.11*wide,side*(sign>0?1.12+.48*wide:.32+.72*wide));
      const ankleY=.008-min(i+2,bootQ),kneeY=.13+.077*wide;
      const leg=(length,dy,spread)=>angles(sign*acos(clamp(-dy/length,-1,1)),yaw-side*sign*spread);
      const legQ=leg(.414,kneeY-h-thigh.position.clone().applyQuaternion(pelvis).y,.064+.66*wide);
      const calfQ=leg(.392,ankleY-kneeY,.15-.44*wide);
      to[i].copy(pelvis).invert().multiply(legQ);
      to[i+1].copy(legQ).invert().multiply(calfQ);
      to[i+2].copy(calfQ).invert().multiply(bootQ);
      const shoulder=V(side*.235,.02,.02),y=h+shoulder.clone().applyQuaternion(torso).y;
      const elbowY=.143+.026*(1-wide),handY=.114;
      function armTarget(length,height,bend){
        const dy=clamp(height,-length+.005,length-.005),l=sqrt(length*length-dy*dy);
        target.copy(R).multiplyScalar(side*l*sin(bend)).addScaledVector(F,-l*cos(bend));
        target.y=dy;
        return torso.clone().invert().multiply(q.setFromUnitVectors(down,target.normalize()));
      }
      const bend=raised?(sign>0?1.14:1.01)+.89*seed:.21+.58*Math.abs(cos(8*seed));
      const elbow=raised?2.22+1.42*Math.abs(sin(12*seed)):bend+.4+.48*seed;
      to[i+3].copy(armTarget(.309,elbowY-y,bend));
      to[i+4].copy(armTarget(.303,handY-elbowY,elbow));
      to[i+5].copy(to[i+4]).multiply(angles(.12,.5*side));
      arms.push({shoulder,origin:upper.position.clone(),upper,lower,glove,u:upper.scale.y,l:lower.scale.y});
    }
    const mid=angles(-1.06),knee=angles(1.85),foot=angles(-.79);
    const out=seed<.5?1:-1;
    const drop=R.clone().multiplyScalar(out*(.88+.068*seed)).addScaledVector(F,-.035);
    const gunYaw=yaw+out*(.12+.14*seed);
    const gunEnd=angles(0,gunYaw,out*PI/2);
    gunShadow.rotation.y=gunYaw;
    const centre=V(0,.025,.30),launch=centre.clone().applyQuaternion(held).add(startGun);
    const floor=new Matrix4(),drift=V();
    identity.identity();
    // Finish sooner for stronger impulses. Individual joints catch up over
    // the final quarter instead of freezing together on first contact.
    return t=>{
      const f=Math.min(1,t*(1+.11*force));
      const buckle=smoothstep(f,0,.28),fall=smoothstep(f,.11,.73),hit=smoothstep(f,.01,.24);
      const settle=sin(PI*smoothstep(f,.705,.92));
      hips.position.lerpVectors(initial,rest,fall);
      hips.position.y=0;
      hips.quaternion.slerpQuaternions(from[0],to[0],fall);
      body.quaternion.slerpQuaternions(from[1],to[1],smoothstep(f,.12,.78));
      body.rotateX(sign*(.21*hit*(1-fall)-.047*settle));
      head.position.copy(neck).lerp(drift.set(0,.585,0),smoothstep(f,.13,.61));
      head.quaternion.slerpQuaternions(from[2],to[2],smoothstep(f,.21,.84));
      head.rotateX(-.14*sign*settle);
      for(let j=0;j<2;j++){
        const i=3+j*6,lag=j*.052;
        const {upper,lower,glove,u,l,origin,shoulder}=arms[j];
        const flex=smoothstep(f,.115+lag,.73+lag);
        bones[i].quaternion.slerpQuaternions(from[i],mid,buckle).slerp(to[i],flex);
        bones[i+1].quaternion.slerpQuaternions(from[i+1],knee,buckle).slerp(to[i+1],flex);
        bones[i+2].quaternion.slerpQuaternions(from[i+2],foot,buckle).slerp(to[i+2],smoothstep(f,.16,.84+lag));
        const spread=smoothstep(f,.07+lag,.64+lag);
        upper.position.lerpVectors(origin,shoulder,spread);
        upper.scale.y=lerp(u,.309,spread);lower.scale.y=lerp(l,.303,spread);
        upper.quaternion.slerpQuaternions(from[i+3],to[i+3],spread);
        lower.quaternion.slerpQuaternions(from[i+4],to[i+4],smoothstep(f,.15,.73+lag));
        lower.position.copy(down).multiplyScalar(upper.scale.y).applyQuaternion(upper.quaternion).add(upper.position);
        glove.position.copy(down).multiplyScalar(lower.scale.y).applyQuaternion(lower.quaternion).add(lower.position);
        glove.quaternion.slerpQuaternions(from[i+5],to[i+5],smoothstep(f,.21,.85+lag));
      }
      hips.position.y=.004-support()+settle*.015;
      // Rotate about the weapon's centre of mass, with a short independent
      // ballistic drop, a damped bounce and the stock resting on the street.
      const g=clamp((f-.055)/.505,0,1),bounce=sin(PI*smoothstep(f,.56,.73));
      gun.quaternion.slerpQuaternions(held,gunEnd,smoothstep(f,.055,.55));
      gun.rotateZ(.20*bounce);
      drift.copy(centre).applyQuaternion(gun.quaternion);
      const surface=.006-bottom(gunSurface,floor.makeRotationFromQuaternion(gun.quaternion));
      gun.position.lerpVectors(launch,drop,1-(1-g)**1.72);
      gun.position.y=lerp(launch.y,surface+drift.y,g*g)+.057*bounce;
      gun.position.sub(drift);
      gunShadow.visible=g>.78;
      if(gunShadow.visible){
        gunShadow.position.set(gun.position.x+drift.x,0,gun.position.z+drift.z);
        gunShadow.scale.set(.37,1,2.05*smoothstep(g,.78,1));
      }
      shadow.rotation.y=a;
      shadow.position.set(hips.position.x,0,hips.position.z);
      shadow.scale.set(lerp(1,.87,fall),1,lerp(1,2.72,fall));
    };
  }
  return o=>{
    if(o.hp){
      if(animation){
        body.add(gun);gunShadow.visible=false;shadow.position.set(0,0,0);shadow.rotation.y=0;shadow.scale.setScalar(1);
        animation=null;previous=undefined;
      }
      return false;
    }
    const t=clamp(o.fall||0,0,1);
    // A late join can replace one settled actor with another in the same
    // cached map slot. Compare the actual hit instead of object identity.
    const d=o.death;
    if(!animation||heading!==o.yaw||impact?.seed!==d?.seed||impact?.force!==d?.force||
      impact?.dx!==d?.dx||impact?.dz!==d?.dz){
      heading=o.yaw;impact=d&&{...d};animation=start(o);
    }else if(previous===t)return true;
    previous=t;
    animation(t);
    return true;
  };
}
