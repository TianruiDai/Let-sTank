// Articulated range targets. The simulation owns world poses, damage and
// firing times. Everything below can be replayed or reset without new meshes.
import * as T from 'three';
import {heightAt} from './escapeMap.js';
import {fitGround} from './terrainPose.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const V=(...a)=>new T.Vector3(...a),pi=Math.PI,up=V(0,1,0),front=V(0,0,1);
// Outward is local -Y on the whole belt. The lip, recessed pad and two
// raised hinge ears share one instance, even when a track is thrown.
function tread(){
  const pieces=[];
  function stamp(x,y,z,w,h,d,tint){
    const g=new T.BoxGeometry(w,h,d).translate(x,y,z);
    const rgb=new T.Color(tint).toArray();
    g.setAttribute('color',new T.Float32BufferAttribute(Array(g.attributes.position.count).fill(rgb).flat(),3));
    pieces.push(g);
  }
  stamp(0,.09,0,.95,.73,.91,0xbbb6ae);
  stamp(0,-.285,0,.72,.212,.71,0x918c81);
  stamp(0,-.385,-.23,.96,.23,.16,0xfff9ed);
  for(const sign of [-1,1])stamp(sign*.451,.024,.252,.098,.66,.437,0xe1ded4);
  return mergeGeometries(pieces);
}
const shoe=tread(),flare=new T.OctahedronGeometry(1);
const amber=new T.MeshBasicMaterial({color:0xffc15b,toneMapped:false});
const smooth=T.MathUtils.smoothstep,mix=T.MathUtils.lerp;
const a=V(),b=V(),d=V(),pivot=new T.Object3D(),rot=new T.Quaternion();
export function muzzle(node,x,y,z,size,axis=front){
  const mesh=new T.Mesh(flare,amber);
  mesh.position.set(x,y,z);
  mesh.quaternion.setFromUnitVectors(front,axis);
  mesh.visible=false;
  node.add(mesh);
  return t=>{
    mesh.visible=t>0;
    if(mesh.visible)mesh.scale.set(size*t,size*t,size*t*2.15);
  };
}

// Arc-length parameterized shoes. At the ground contact the belt runs in
// the opposite direction to the hull. Both sides also turn when pivoting.
const outline=[[.067,-2.06],[.067,2.06],[.145,2.551],[.252,2.715],[.404,2.818],[.56,2.853],
  [.733,2.826],[.874,2.745],[.986,2.602],[1.03,2.47],[1.03,-2.47],[.986,-2.602],[.874,-2.745],
  [.733,-2.826],[.56,-2.853],[.404,-2.818],[.252,-2.715],[.145,-2.551],[.067,-2.06]];
let length=0;
const path=outline.slice(1).map(([y,z],i)=>{
  const [y0,z0]=outline[i],h=y-y0,w=z-z0,n=Math.hypot(h,w);
  length+=n;
  return {y,z,h:h/n,w:w/n,end:length,angle:-Math.atan2(h,w)};
});
const links=Math.round(length/.162),step=length/links;
function track(node,side){
  // One batch per side includes the drive sprocket holes and wheel studs.
  const mesh=new T.InstancedMesh(shoe,new T.MeshLambertMaterial({vertexColors:true}),links+16+24);
  const tint=new T.Color();
  for(let i=0;i<mesh.count;i++)
    mesh.setColorAt(i,tint.setHex(i<links?i%3?0x71695c:0x776e60:0x4a3d2c));
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.boundingSphere=new T.Sphere(V(1.23*side,.53,0),3.3);
  mesh.castShadow=mesh.receiveShadow=true;
  node.add(mesh);
  let last=null,broken;
  return (offset,cut)=>{
    if(offset===last&&cut===broken)return;
    last=offset;broken=cut;
    let n=0,j=0;
    function put(x,y,z,w,h,l,angle){
      pivot.position.set(x*side,y,z);pivot.rotation.x=angle;
      pivot.scale.set(w,h,l);pivot.updateMatrix();mesh.setMatrixAt(n++,pivot.matrix);
    }
    const phase=T.MathUtils.euclideanModulo(-offset,length);
    mesh.material.color.setScalar(cut?.48:1);
    for(let i=0;i<links;i++){
      const u=(i*step+phase)%length;
      if(u<step)j=0;
      while(u>path[j].end)j++;
      const p=path[j],v=u-p.end;
      let z=p.z+p.w*v,y=p.y+p.h*v,x=1.229,angle=p.angle;
      // Throw the top run outboard and let the torn ends hang.
      if(cut&&y>.91){
        const drop=Math.max(0,1-Math.abs(z)*.61);
        x+=.53*Math.min(1,drop*2);
        y-=.8*drop;
        angle+=Math.sign(z)*drop*.91;
      }
      put(x,y,z,.488,.135,step*.963,angle);
    }
    for(const end of [-2.4,2.4])for(let i=0;i<8;i++){
      const angle=i*pi/4+offset/.45;
      put(1.46,.578+.235*Math.sin(angle),end-.235*Math.cos(angle),.038,.089,.079,angle);
    }
    for(let i=0;i<8;i++)for(let j=0;j<3;j++){
      const angle=j*pi*2/3+offset/.258;
      put(1.463,.323+.12*Math.sin(angle),.519*(i-3.5)-.12*Math.cos(angle),.026,.04,.04,angle);
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
}
function panzer(r){
  const left=track(r.left,-1),right=track(r.right,1);
  const blast=muzzle(r.barrel,0,0,3.68,.35),flash=muzzle(r.mg,0,0,.81,.071);
  const names=['left','right','engine','armor','mg','turret','barrel','mantlet'];
  function paint(name,f){
    const mat=r[name].material;
    mat.color.copy(r.body.material.color).multiplyScalar(f===0?.17:.58+.42*f);
    mat.emissive.copy(r.body.material.emissive);
  }
  return o=>{
    const modules=o.modules;
    for(const name of names){
      const m=modules?.[name==='mantlet'?'turret':name];paint(name,m?m.hp/m.max:1);
    }
    const travel=o.stride||0,yaw=o.yaw||0;
    left(travel+yaw*1.229,!o.hp||modules?.left?.hp===0);
    right(travel-yaw*1.229,!o.hp||modules?.right?.hp===0);
    const kick=(o.flash||0)/.18;
    r.turret.rotation.y=o.turret||0;
    r.mantlet.rotation.x=modules?.barrel?.hp===0?.21:-(o.elevation||0);
    r.barrel.position.z=-.24*kick;
    r.barrel.scale.z=modules?.barrel?.hp===0?.53:1;
    r.mg.rotation.x=modules?.mg?.hp===0?.207:0;
    r.engine.rotation.x=modules?.engine?.hp===0?.048:0;
    blast(o.hp?kick:0);
    flash(o.hp?(o.mgFlash||0)/.12:0);
  };
}

const stock=V(.902,.482,.095),gunAxis=stock.clone().normalize();
const rest=V(-.451,.764,.316).addScaledVector(stock,.314);
const aimed=new T.Quaternion().setFromUnitVectors(gunAxis,front);
const shoulder=V(),hand=V(),elbow=V();
function bone(mesh,from,to){
  mesh.position.copy(from);
  d.subVectors(to,from);
  mesh.scale.y=d.length();
  mesh.quaternion.setFromUnitVectors(up,d.normalize());
}
function poseArm(r,side,aim){
  shoulder.set(side*.261,1.009,.01);
  hand.copy(stock).multiplyScalar(side<0?0:.413).applyQuaternion(r.rifle.quaternion).add(r.rifle.position);
  // Flex outwards and down. The wrist always meets the actual rifle grip.
  elbow.lerpVectors(shoulder,hand,.47);
  elbow.x+=side*(.13-.045*aim);
  elbow.y-=.162+.041*aim;
  elbow.z-=.047;
  r['elbow'+side].position.copy(elbow);
  bone(r['upper'+side],shoulder,elbow);
  bone(r['lower'+side],elbow,hand);
}
let star;
export function scopeGlint(lens,axis=gunAxis){
  if(!star){
    const n=64,rgba=new Uint8Array(n*n*4);
    for(let i=0;i<n*n;i++){
      const x=((i%n)+.5)/n*2-1,y=(Math.floor(i/n)+.5)/n*2-1,d=Math.hypot(x,y);
      const spokes=Math.exp(-42*Math.min(Math.abs(x),Math.abs(y)));
      const glow=Math.exp(-d*7)*2+spokes*(1-d)*1.8;
      rgba.set([255,222,135,d>=1?0:Math.min(255,255*glow)],4*i);
    }
    star=new T.DataTexture(rgba,n,n);star.magFilter=T.LinearFilter;star.needsUpdate=true;
  }
  // Depth-tested so foliage and walls still mask the scope.
  const sprite=new T.Sprite(new T.SpriteMaterial({map:star,blending:T.AdditiveBlending,
    transparent:true,depthWrite:false,toneMapped:false,rotation:.16}));
  sprite.position.copy(axis).multiplyScalar(.048);
  lens.add(sprite);
  return strength=>{
    sprite.visible=strength>0;
    sprite.material.opacity=strength;
    sprite.scale.setScalar(.32+.88*strength);
  };
}
function soldier(r,role){
  const glint=r.lens?scopeGlint(r.lens):null;
  const tip=stock.clone().multiplyScalar((role==='sniper'?1.612:role==='gunner'?1.436:1.236)-.314);
  const flash=muzzle(r.rifle,tip.x,tip.y,tip.z,.081,gunAxis);
  return o=>{
    const walking=o.hp?smooth(Math.abs(o.speed||0),0,.7):0;
    const cycle=(o.stride||0)*2*pi/1.19;
    const wave=walking*Math.sin(cycle),bounce=walking*Math.sin(cycle*2);
    const aim=o.hp?o.aim||0:0,kick=o.hp?(o.flash||0)/.18:0;
    r.body.position.y=o.hp?-.032*walking+.019*walking*Math.cos(2*cycle):.3*(o.fall||0);
    r.body.rotation.y=wave*.069*(1-aim);
    r.head.rotation.set(-.03*wave+.1*aim,.086*aim-wave*.082,-.13*aim);
    for(const side of [-1,1]){
      const name=side<0?'left':'right',lift=Math.max(0,side*Math.cos(cycle))*walking;
      const boot=r[name+'Boot'];
      const hip=walking*Math.atan2(boot.position.z,.302)-side*wave*.66-.2*lift;
      const ankle=.25*lift-side*.087*wave;
      r[name].rotation.x=hip;
      boot.rotation.x=ankle-hip;
      // Keep the stance foot on the sand while the other foot clears it.
      const heel=ankle>0?.235:-.108;
      const bootY=.308*Math.cos(ankle)+heel*Math.sin(ankle)+.069*lift;
      const rise=.61+r.body.position.y-boot.position.z*Math.sin(hip);
      boot.position.y=o.hp?(bootY-rise)/Math.cos(hip):-.302;
    }
    r.rifle.position.set(mix(rest.x,-.233,aim),mix(rest.y,1.08,aim)+.023*bounce+.022*kick,
      mix(rest.z,.218,aim)-.091*kick);
    r.rifle.quaternion.identity().slerp(aimed,aim);
    rot.setFromAxisAngle(a.set(1,0,0),-(o.pitch||0)*aim-.059*kick);
    r.rifle.quaternion.premultiply(rot);
    poseArm(r,-1,aim);poseArm(r,1,aim);
    flash(kick);
    glint?.(o.hp?o.glint||0:0);
  };
}
function fighter(r,shadow){
  const left=muzzle(r.body,-1.788,1.278,2.32,.117),right=muzzle(r.body,1.788,1.278,2.32,.117);
  return (o,time)=>{
    // The flight state stores absolute altitude. Ground clearance, gear
    // and the aircraft's contact shadow are relative to the local surface.
    const height=(o.y||0)-(o.terrain?heightAt(o.x,o.z):0),inFlight=height>.02;
    r.body.rotation.set(-(o.pitch||0),0,o.roll||0,'YXZ');
    a.set(0,1.436,0);
    r.body.position.copy(a).sub(b.copy(a).applyQuaternion(r.body.quaternion));
    r.body.position.y+=height;
    r.gear.visible=!inFlight;
    r.prop.rotation.z=inFlight?time*39:0;
    const fire=o.hp?(o.flash||0)/.18:0;
    left(fire);right(fire);
    shadow.material.opacity=1/(1+.076*height);
  };
}
export function attachMotion(group,kind,rig,shadow,role){
  const pose=kind==='tank'?panzer(rig):kind==='plane'?fighter(rig,shadow):soldier(rig,role);
  group.axisPose=pose;
  pose({hp:1},0);
}

export function poseAxis(group,o,time){
  group.rotation.set(0,o.yaw,0,'YXZ');
  group.position.set(o.x,o.terrain||o.kind==='soldier'?o.y||0:0,o.z);
  if(o.terrain){
    const k=group.scale.x;
    if(o.kind==='tank')fitGround(group,o.x,o.z,o.yaw,k*1.23,k*2.06,.006);
    if(o.kind==='plane'){
      const y=heightAt(o.x,o.z);
      group.position.y=y;
      const shadow=group.getObjectByName('axis.shadow');
      if(o.y-y>.02){
        // Keep the engine and airframe level with their world flight path.
        // Only the ground projection follows the passing slope.
        fitGround(shadow,o.x,o.z,o.yaw,1.2,2.4);
        shadow.position.set(0,shadow.position.y-y,0);shadow.rotation.y=0;
      }else{
        shadow.position.setScalar(0);shadow.rotation.set(0,0,0);
        fitGround(group,o.x,o.z,o.yaw,1.17,2.8,.018);
      }
    }
    if(o.kind==='soldier'&&!o.hp&&!o.vault){
      fitGround(group,o.x,o.z,o.yaw,.42,.71);
      const f=smooth(o.fall||0,0,.45);
      group.rotation.x*=f;group.rotation.z*=f;
    }
  }
  group.axisPose(o,time);
}
