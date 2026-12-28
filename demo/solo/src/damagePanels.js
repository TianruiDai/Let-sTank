import * as T from 'three';
import {needsRepair,parts} from './modules.js';
import {hullScale} from './scale.js';

// Build each assembly in a frame whose positive Z points out of the tank.
// The moving pin stays under the same marker throughout the repair.
function panel(hull,batch,target,{dark,metal,light,amber}){
  const root=new T.Group(),pin=new T.Group();
  root.position.set(target.x,target.y,target.z).divideScalar(hullScale);
  root.rotation.y=Math.atan2(target.nx,target.nz);
  hull.add(root);root.add(pin);
  const b=batch(root);
  b.box(dark,0,0,-.14,1.01,.533,.12);
  b.disc(dark,0,0,-.025,.124,.033,'z',12);
  b.ring(amber,0,0,-.009,.112,.012,'z');
  for(const sign of [-1,1]){
    b.box(metal,0,.255*sign,-.068,1.004,.038,.036);
    for(const k of [-1,1]){
      b.box(dark,.471*sign,.172*k,-.054,.071,.137,.068);
      b.disc(light,.47*sign,.204*k,-.01,.022,.022,'z',6);
    }
  }
  b.done();
  const bolt=batch(pin);
  bolt.disc(amber,0,0,.008,.081,.034,'z',6);
  bolt.disc(dark,0,0,.027,.047,.007,'z',6);
  bolt.box(light,0,0,.032,.061,.014,.006);
  bolt.done();
  return {root,update(s){
    root.visible=needsRepair(s,target.id);
    if(!root.visible)return;
    const p=s.repairId===target.id?s.progress:0;
    pin.rotation.z=.39-p*2*Math.PI;
    pin.position.z=-.018*p;
    return p;
  }};
}

function radiator(hull,batch,colors){
  const {amber,light,shade,metal}=colors;
  const {root,update}=panel(hull,batch,parts.engine,colors);
  const fan=new T.Group();
  root.add(fan);
  const blades=batch(fan),housing=batch(root);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    blades.box(metal,.145*Math.cos(a),.145*Math.sin(a),-.053,.134,.064,.018,0,0,a+.28);
    blades.box(light,.195*Math.cos(a),.195*Math.sin(a),-.04,.023,.053,.011,0,0,a+.28);
  }
  blades.done();
  housing.ring(shade,0,0,-.048,.229,.018,'z');
  for(const side of [-1,1]){
    for(let i=-3;i<=3;i++)housing.box(i===0?amber:metal,.34*side,.061*i,-.047,.154,.026,.048,-.3);
    housing.rod(shade,.023,[.43*side,.2,-.027],[.43*side,-.2,-.027]);
  }
  housing.done();
  // A short plume vents between the ribs. Shrink and clear it as the
  // radiator spins up, without hiding the fastener behind the smoke.
  const smoke=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshLambertMaterial({color:0x373635,flatShading:true,transparent:true,opacity:.48,depthWrite:false}),8);
  smoke.frustumCulled=false;root.add(smoke);
  const pivot=new T.Object3D();
  return s=>{
    const p=update(s);
    if(p===undefined)return;
    const broken=s.damage.engine;
    fan.rotation.z=(broken?.1*Math.sin(s.time*9):s.time*(s.engine?6:0))+p*p*12;
    smoke.material.color.setHex(broken?0x373635:0xfff6da);
    smoke.material.opacity=broken?.48:.32;
    for(let i=0;i<smoke.count;i++){
      const a=(i/smoke.count+s.time*.58)%1;
      const r=(.046+.215*a)*(1-a*a)*(1-p)*(broken?1:.63);
      pivot.position.set(.32+.19*a+.065*Math.sin(i+5*a),.13+1.72*a,.014+.08*a);
      pivot.rotation.set(a*4,i+a,0);
      pivot.scale.set(r,r*.94,r*.86);
      pivot.updateMatrix();smoke.setMatrixAt(i,pivot.matrix);
    }
    smoke.instanceMatrix.needsUpdate=true;
  };
}

function armorPlate(hull,batch,colors){
  const {amber,light,dark,green}=colors;
  const {root,update}=panel(hull,batch,parts.armor,colors);
  const joint=batch(root);
  const seam=[[0,.235],[-.075,.17],[.025,.134],[-.021,.04],[.061,-.03],[-.025,-.116],[.06,-.16],[-.01,-.235]];
  for(let i=1;i<seam.length;i++)joint.rod(amber,.01,[...seam[i-1],-.073],[...seam[i],-.073]);
  joint.done();
  const halves=[-1,1].map(sign=>{
    const half=new T.Group();
    const face=batch(half),outline=new T.Shape();
    outline.moveTo(.392*sign,.235);
    for(const [x,y] of seam)outline.lineTo(x,y);
    outline.lineTo(.392*sign,-.235);outline.closePath();
    face.place(green,new T.ShapeGeometry(outline),0,0,-.055);
    for(const k of [-1,1]){
      face.disc(light,sign*.305,k*.169,-.044,.022,.022,'z',6);
      face.rod(dark,.009,[.064*sign,k*.036,-.053],[.177*sign,k*.127,-.053]);
      face.rod(dark,.008,[.177*sign,k*.127,-.053],[.253*sign,k*.107,-.053]);
    }
    face.done();root.add(half);return half;
  });
  return s=>{
    const p=update(s);
    if(p===undefined)return;
    const gap=(s.damage.armor?.09:.012)*(1-T.MathUtils.smoothstep(p,.07,.91));
    halves[0].position.x=-gap;halves[1].position.x=gap;
  };
}

// Both gun linkages have a front-access fitting. Mount the sockets to
// the hull, so slewing either weapon never moves a wrench target.
function weaponSocket(hull,batch,target,{amber,light,dark,metal}){
  const root=new T.Group(),pin=new T.Group();
  root.name='service.'+target.id;
  root.position.set(target.x,target.y,target.z).divideScalar(hullScale);
  root.rotation.y=Math.PI;hull.add(root);root.add(pin);
  const b=batch(root),nut=batch(pin);
  b.disc(dark,0,0,-.216,.133,.371,'z',12);
  b.disc(metal,0,0,-.045,.146,.048,'z',12);
  b.ring(amber,0,0,-.019,.116,.014,'z');
  b.disc(dark,0,0,-.018,.098,.019,'z',12);
  nut.disc(amber,0,0,.006,.079,.038,'z',6);
  nut.disc(dark,0,0,.03,.05,.011,'z',6);
  nut.box(light,0,0,.038,.061,.015,.008);
  b.done();nut.done();
  return s=>{
    root.visible=needsRepair(s,target.id);
    if(!root.visible)return;
    const p=s.repairId===target.id?s.progress:0;
    pin.rotation.z=.39-2*Math.PI*p;
    pin.position.z=-.016*p;
  };
}

export function endDamage(hull,batch,colors){
  const updates=[radiator(hull,batch,colors),armorPlate(hull,batch,colors),
    weaponSocket(hull,batch,parts.barrel,colors),weaponSocket(hull,batch,parts.mg,colors)];
  return s=>{for(const update of updates)update(s);};
}
