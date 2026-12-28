import * as T from 'three';
import {needsRepair,parts} from './modules.js';
import {hullScale} from './scale.js';
import {endDamage} from './damagePanels.js';

// The two runs of shoes unpin above the middle bogie. The end links hang
// between wheels, with the longer end thrown a little farther outboard.
const tails=[
  [.39,.92,1.35,1.73,1.97,2.04],
  [.24,.90,1.60,2.19,2.35]
];
const smooth=T.MathUtils.smoothstep;

export function trackDamage(hull,batch,spacing,finishes){
  const start=-tails[0].length*spacing,end=tails[1].length*spacing;
  const bridge=new T.BoxGeometry(.408,.068,end-start);
  const amber=new T.MeshStandardMaterial({color:0xffaf37,emissive:0xff810b,flatShading:true});
  const palette={...finishes,amber};
  const left=track(hull,batch,spacing,bridge,start,end,parts.left,palette);
  const right=track(hull,batch,spacing,bridge,start,end,parts.right,palette);
  const panels=endDamage(hull,batch,palette);
  const sparks=repairSparks(hull);
  function update(s){
    left(s);right(s);panels(s);sparks(s);
    amber.emissiveIntensity=.7+.24*Math.sin(s.time*4.6);
  }
  return {start,end,update};
}

function track(hull,batch,spacing,bridge,start,end,target,{dark,metal,light,amber}){
  const band=new T.Mesh(bridge,dark);
  band.position.set(target.nx*1.115,1.10,(start+end)/2);
  band.castShadow=band.receiveShadow=true;
  const root=new T.Group(),nut=new T.Group(),split=new T.Group();
  root.scale.x=target.nx;
  hull.add(band,root);root.add(nut,split);
  const steel=new T.MeshStandardMaterial({color:0xacada0,roughness:.73,flatShading:true});
  const socket=batch(root);
  socket.box(dark,1.437,.72,0,.034,.215,.342);
  socket.disc(metal,1.458,.72,0,.123,.041,'x',12);
  socket.ring(amber,1.478,.72,0,.115,.014,'x');
  socket.disc(dark,1.484,.72,0,.099,.018,'x',12);
  for(const sign of [-1,1]){
    socket.box(amber,1.46,.72,.15*sign,.013,.169,.025,.21);
    socket.box(amber,1.427,.873,.219*sign,.025,.073,.072,.33);
  }
  socket.done();
  const pin=batch(nut);
  pin.disc(amber,0,0,0,.081,.057,'x',6);
  pin.disc(dark,.031,0,0,.049,.009,'x',6);
  pin.box(light,.038,0,0,.011,.014,.06);
  pin.done();

  // Bake one shoe with a raised grouser and an exposed hinge pin. Share
  // each finish across all the articulated links.
  const pattern=new T.Group(),shoe=batch(pattern);
  shoe.box(dark,0,0,0,.425,.087,spacing);
  shoe.box(metal,0,0,0,.471,.119,spacing*.74);
  shoe.box(steel,0,.058,0,.469,.026,spacing*.24);
  shoe.box(steel,.224,0,0,.042,.072,spacing*.94);
  shoe.disc(dark,0,0,spacing/2,.036,.505,'x',10);
  shoe.disc(light,.255,0,spacing/2,.024,.019,'x',6);
  shoe.done();
  const links=pattern.children.map(part=>{
    const mesh=new T.InstancedMesh(part.geometry,part.material,tails[0].length+tails[1].length);
    mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
    split.add(mesh);return mesh;
  });
  const tips=new T.InstancedMesh(new T.CylinderGeometry(.039,.039,.052,8).rotateZ(Math.PI/2),amber,2);
  split.add(tips);tips.frustumCulled=false;
  const pivot=new T.Object3D();
  function lift(progress){
    let n=0;
    for(let j=0;j<2;j++){
      const sign=j?1:-1,angles=tails[j];
      // Solve from the broken pin back under the fender. Hoist each end
      // between the tyres, then draw the two pins together at full height.
      const pull=smooth(progress,j*.10,.68+j*.08);
      const close=smooth(progress,.48+j*.06,.93);
      const lateral=(j?.112:.176)*(1-close);
      let z=sign*spacing*angles.reduce((sum,a)=>sum+1-Math.cos(a),0)*(1-close);
      let y=1.10-spacing*angles.reduce((sum,a)=>sum+Math.sin(a*(1-pull)),0);
      pivot.position.set(1.381+lateral,y,z);
      pivot.rotation.set(0,0,0);pivot.scale.setScalar(1-close*.45);
      pivot.updateMatrix();tips.setMatrixAt(j,pivot.matrix);
      pivot.scale.setScalar(1);
      for(let i=angles.length-1;i>=0;i--){
        const a=angles[i]*(1-pull);
        const dy=spacing*Math.sin(a),dz=sign*spacing*Math.cos(a);
        const offset=lateral*(i+1)/angles.length;
        pivot.position.set(1.115+offset,y+dy/2,z+dz/2);
        pivot.rotation.set(Math.atan2(dy,-dz),0,0);
        pivot.updateMatrix();
        for(const mesh of links)mesh.setMatrixAt(n,pivot.matrix);
        n++;y+=dy;z+=dz;
      }
    }
    tips.instanceMatrix.needsUpdate=true;
    for(const mesh of links)mesh.instanceMatrix.needsUpdate=true;
  }
  let previous=-1;
  return s=>{
    root.visible=needsRepair(s,target.id);
    split.visible=s.damage[target.id];
    band.visible=!split.visible;
    if(!root.visible)return;
    const p=s.repairId===target.id?s.progress:0;
    if(split.visible&&p!==previous){lift(p);previous=p;}
    nut.position.set(1.526-.034*p,.72,0);
    nut.rotation.x=.38+p*2*Math.PI;
  };
}

// Only one socket can be worked on at a time. Local +Z is always outboard.
function repairSparks(hull){
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial({color:0xffde82}),12);
  const pivot=new T.Object3D();
  hull.add(sparks);sparks.frustumCulled=false;
  return s=>{
    const t=parts[s.repairId];
    sparks.visible=!!t;
    if(!t)return;
    sparks.position.set(t.x,t.y,t.z).divideScalar(hullScale);
    sparks.rotation.y=Math.atan2(t.nx,t.nz);
    for(let i=0;i<sparks.count;i++){
      const age=(s.time*2.8+i*.37)%1,r=.016*(1-age);
      const v=Math.sin(i*7.5);
      pivot.position.set(.38*age*v,age*(.58+.21*Math.cos(i*4))-.91*age*age,.03+.14*age);
      pivot.rotation.set(0,0,-v+.9*age);
      pivot.scale.set(r,2.3*r,r);pivot.updateMatrix();sparks.setMatrixAt(i,pivot.matrix);
    }
    sparks.instanceMatrix.needsUpdate=true;
  };
}
