import {rainbirdCrew} from './rainbirdCrew.js';
import {hasModel} from './models.js';
import * as T from 'three';
import {crewLegs,crewRig,sculpt} from './crewman.js';
import {stations} from './intel.js';
import {hullScale} from './scale.js';

const pi=Math.PI, vec=(...xyz)=>new T.Vector3(...xyz);

export function buildInfantry(scene){
  const neutral=0xffffff;
  const batches=[];
  const lit=new T.MeshLambertMaterial({vertexColors:true,flatShading:false});
  const ink=new T.MeshBasicMaterial();
  const shade=new T.MeshBasicMaterial({color:0x3d251c,transparent:true,depthWrite:false,opacity:.38});
  const part=new T.Object3D(),base=new T.Object3D(),color=new T.Color();
  function pool(geometry,max,material=lit){
    const mesh=new T.InstancedMesh(geometry,material,max);
    scene.add(mesh);mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;batches.push(mesh);
    return (m,c=neutral)=>{
      const n=mesh.count++;
      mesh.setMatrixAt(n,m);
      mesh.setColorAt(n,color.setHex(c));
    };
  }
  const count=stations.length*2+2;
  const crew=hasModel('crew')?[]:null;
  let live=0;
  const friend=crewRig(pool,count);
  const legs=crewLegs(pool,count);
  const shadow=pool(new T.CircleGeometry(1,12).rotateX(-pi/2),count,shade);
  const marker=pool(new T.OctahedronGeometry(1),4,ink);
  const tracer=pool(new T.BoxGeometry(),8,ink);
  const spark=pool(new T.IcosahedronGeometry(1),40,ink);
  const banner=pool(sculpt(({box,tube})=>{
    tube(0x654432,0,1.56,0,.035,3.12);
    box(0x1676ad,.64,2.65,0,1.29,.74,.043);
    box(0xfff6cd,.6,2.64,0,.44,.093,.052);
    box(0xfff6cd,.6,2.64,0,.096,.44,.053);
    box(0x754627,0,.165,0,.58,.33,.46);
    for(const x of [-.17,.17])box(0x2f3735,x,.17,0,.05,.357,.484);
  }),stations.length);
  const p=vec(),dir=vec(),zAxis=vec(0,0,1);
  function pose(x,y,z,w,h=w,d=w){
    part.position.set(x,y,z);part.scale.set(w,h,d);part.rotation.set(0,0,0);part.updateMatrix();
    return part.matrix;
  }
  function soldier(e,t,station,emotion){
    const {x,z,yaw}=e;
    shadow(pose(x,.019,z,.49,.98,.364));
    const fall=e.fall||0;
    base.position.set(x,.26*fall,z);
    base.rotation.set(-1.57*fall-(e.hit||0)*.45,pi-yaw,0,'YXZ');base.updateMatrix();
    // Allocate replicas only for nearby escorts and posts that have
    // actually appeared. Pose them from the existing field simulation.
    const robot=crew&&(crew[live]??=rainbirdCrew(scene));
    if(robot){
      live++;
      robot.avatar.visible=true;
      robot.avatar.position.copy(base.position);
      robot.avatar.quaternion.copy(base.quaternion);
      robot.avatar.scale.setScalar(.91);
      robot.pose(t,e.stride||0,+!!e.moving,0,0,false,null,0,emotion,t%3);
    }else{
      const walk=legs(base.matrix,e.stride,e.moving);
      friend(base.matrix,t+x*.57,emotion,walk);
    }
    if(station||e.hp===0)return;
    const alt=2.22+Math.sin(t*3+x)*.036;
    marker(pose(x,alt,z,.157,.224,.157),0x003959);
    marker(pose(x,alt+.038,z,.14,.211,.14),0x52dfff);
  }
  function effect(item){
    const {a,b,age,impact}=item;
    const fade=1-age/.43;
    if(age<.117){
      dir.set(b.x-a.x,b.y-a.y,b.z-a.z);
      const len=dir.length();
      if(len>.01){
        p.copy(dir).multiplyScalar(.22+age*5.3).add(a);
        pose(p.x,p.y,p.z,.017,.017,Math.min(len*.31,2.5));
        part.quaternion.setFromUnitVectors(zAxis,dir.normalize());part.updateMatrix();
        tracer(part.matrix,0xffee96);
      }
    }
    if(!impact)return;
    for(let i=0;i<5;i++){
      const r=age*(.56+i*.156);
      const y=b.y+age*(.9+i*.33)-age*age*3.16;
      spark(pose(b.x+Math.sin(i*5)*r,y,b.z+Math.cos(i*5)*r,fade*(impact==='dust'?.143:.068)),
        impact==='dust'?0xd39d5b:i%2?0xffac2b:0xfffac9);
    }
  }
  return function update(s){
    live=0;
    if(crew)for(const actor of crew)actor.avatar.visible=false;
    for(const mesh of batches)mesh.count=0;
    if(s.field){
      for(const id of s.intel?.known??[]){
        const u=stations[id];
        if(!u||Math.hypot(u.x-s.x,u.z-s.z)<3.6*hullScale)continue;
        pose(u.x,0,u.z,1);part.rotation.y=-Math.atan2(s.x-u.x,u.z-s.z)+Math.sin(s.time*2+id)*.1;
        part.updateMatrix();banner(part.matrix);
        for(const side of [-1,1]){
          const x=u.x+side*1.35,z=u.z+.48*side;
          if(Math.hypot(x-s.x,z-s.z)>3.6*hullScale) soldier({...s.field.posts[id+':'+side],x,z,yaw:Math.atan2(s.x-x,z-s.z)},s.time,true);
        }
      }
      for(const e of s.field.escort){
        const responding=e.hp>0&&s.external&&s.emote&&s.emote!=='idle'&&!e.moving;
        const py=s.yaw,cs=Math.cos(py),sn=Math.sin(py);
        const dx=s.x+s.outdoor.x*cs-s.outdoor.z*sn-e.x;
        const dz=s.z+s.outdoor.x*sn+s.outdoor.z*cs-e.z;
        const near=responding&&dx*dx+dz*dz<144;
        soldier(near?{...e,yaw:Math.atan2(dx,-dz)}:e,s.time,false,near?s.emote:'idle');
      }
      for(const item of s.field.effects)effect(item);
    }
    for(const mesh of batches){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
    }
  };
}
