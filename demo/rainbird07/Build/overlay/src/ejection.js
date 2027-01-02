// Pooled spent cases in the same eye-space pass as the weapon. Store each
// trajectory in the outdoor frame so it doesn't swing with the sights.
import * as T from 'three';
import {rangeRigs} from './rangeArms.js';

export function ejection(parent){
  const profile=[[0,-.014],[.007,-.014],[.007,-.012],[.005,-.012],[.005,-.010],
    [.0065,-.009],[.006,.014],[.005,.014],[.005,.009],[0,.009]];
  const geometry=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),12);
  const material=new T.MeshStandardMaterial({color:0xf2b451,metalness:.36,roughness:.33});
  const pool=Array.from({length:4},()=>{
    const mesh=new T.Mesh(geometry,material);
    mesh.name='ejected';mesh.visible=false;parent.add(mesh);
    return {mesh,p:new T.Vector3(),v:new T.Vector3(),at:new T.Quaternion(),start:-1};
  });
  const rotation=new T.Euler(),eye=new T.Vector3();
  const frame=new T.Quaternion(),inverse=new T.Quaternion();
  let next=0,boltBack=false;
  return function update(s,type,gun,fresh,travel){
    if(!type){
      for(const part of pool)part.mesh.visible=false;
      boltBack=false;
      return;
    }
    const rig=rangeRigs[type],rifle=type==='rifle',smg=type==='smg',r99=type==='r99',ak=type==='ak47',heavy=type==='pistol2';
    const p=s.outdoor,k=s.kick.hand,scale=parent.scale.x;
    eye.set(p.x,p.y,p.z);
    frame.setFromEuler(rotation.set(Math.min(1.54,p.pitch+k.pitch),-p.yaw-k.yaw,-.42*k.yaw,'YXZ'));
    inverse.copy(frame).invert();
    // A bolt-fed rifle extracts on the rearward stroke, not at discharge.
    const eject=rifle?travel>.68&&!boltBack:fresh;
    boltBack=rifle&&travel>.68;
    if(eject){
      const part=pool[next],phase=k.count*2.17;
      next=(next+1)%pool.length;
      part.p.set(rig?.038:.033,rig?rig.port:rifle?.032:smg?.047:r99?.056:ak?.068:heavy?.046:.030,
        rig?-.021:rifle?-.065:smg?-.107:r99?-.024:ak?-.032:heavy?-.045:-.035)
        .applyQuaternion(gun.quaternion).add(gun.position).multiplyScalar(scale).applyQuaternion(frame).add(eye);
      part.v.set(1.03+.15*Math.sin(phase),.84+.15*Math.cos(phase),.13)
        .multiplyScalar(heavy?1.17:ak?1.08:r99?.95:1).applyQuaternion(frame);
      part.at.copy(frame);part.start=s.time;part.spin=36+12*Math.sin(phase);
      const width=type==='forge'?1.68:type==='halo'?1.14:heavy?1.26:r99?.82:ak?1.05:1;
      part.mesh.scale.set(width,type==='forge'?1.78:type==='halo'?1.52:rifle?1.95:heavy?1.34:r99?.82:ak?1.12:1,width);
      part.mesh.visible=true;
    }
    for(const {mesh,p,v,start,spin,at} of pool){
      if(!mesh.visible)continue;
      const t=s.time-start;
      if(t<0||t>.31){mesh.visible=false;continue;}
      mesh.position.copy(p).addScaledVector(v,t).sub(eye);
      mesh.position.y-=4.905*t*t;
      mesh.position.applyQuaternion(inverse).divideScalar(scale);
      mesh.rotation.set(1.57+spin*t,-.3+18*t,t*26);
      mesh.quaternion.premultiply(at).premultiply(inverse);
    }
  };
}
