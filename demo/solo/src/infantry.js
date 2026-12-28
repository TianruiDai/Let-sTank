import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {stations} from './intel.js';
import {hullScale} from './scale.js';

const pi=Math.PI, vec=(...xyz)=>new T.Vector3(...xyz);

// Bake each joint's coloured parts once. The whole platoon uses the same
// handful of instanced meshes, including its shadow cards and insignia.
function sculpt(build){
  const parts=[];
  function add(g,c,x,y,z,rx=0,ry=0,rz=0){
    if(g.index)g=g.toNonIndexed();
    g.rotateX(rx).rotateY(ry).rotateZ(rz);g.translate(x,y,z);
    g.deleteAttribute('uv');g.computeVertexNormals();
    const n=g.attributes.position.count,color=new T.Color(c);
    const rgb=new T.BufferAttribute(new Float32Array(3*n),3);
    for(let i=0;i<n;i++)rgb.setXYZ(i,color.r,color.g,color.b);
    g.setAttribute('color',rgb);parts.push(g);
  }
  const box=(c,x,y,z,w,h,d,...r)=>add(new T.BoxGeometry(w,h,d),c,x,y,z,...r);
  const round=(c,x,y,z,w,h,d,...r)=>add(new T.SphereGeometry(1,10,7).scale(w,h,d),c,x,y,z,...r);
  const tube=(c,x,y,z,r,h,r2=r,...angles)=>add(new T.CylinderGeometry(r,r2,h,10),c,x,y,z,...angles);
  function limb(c,r,a,b){
    const p=vec(...a),q=vec(...b),mid=p.clone().lerp(q,.5);
    const g=new T.CylinderGeometry(r*.94,r,p.distanceTo(q)+.06,8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),q.sub(p).normalize()));
    add(g,c,mid.x,mid.y,mid.z);
  }
  build({box,round,tube,limb});
  const geo=mergeGeometries(parts);
  parts.forEach(p=>p.dispose());
  return geo;
}
function uniform(){
  const jacket=0x758343,fold=0x515d36;
  const helmet=0x778744,band=0x36adeb;
  const leather=0x653621,bronze=0xc68842,iron=0x272531;
  return sculpt(({box,round,tube,limb})=>{
    // Greatcoat, webbing, bedroll and twin front pouches.
    tube(jacket,0,.31,0,.286,.59,.22);
    tube(fold,0,.045,0,.22,.12,.267);
    box(0x61412a,0,.36,.27,.42,.46,.25);
    tube(0xbd8b4c,0,.595,.294,.089,.535,.089,0,0,pi/2);
    for(const sign of [-1,1]){
      box(leather,sign*.16,.595,.295,.045,.189,.185);
      box(0xbe9856,sign*.13,.369,-.204,.072,.48,.053,0,0,-.13*sign);
      box(0x976235,sign*.137,.149,-.183,.182,.145,.108);
      box(bronze,sign*.137,.19,-.243,.177,.049,.021);
    }
    tube(leather,0,.12,0,.247,.088,.251);
    box(bronze,0,.116,-.248,.081,.068,.022);
    // Steel shell with a cloth band and leather goggles.
    tube(band,0,.608,0,.195,.091,.226);
    round(0xcf8953,0,.779,-.036,.221,.214,.216);
    box(0x4d2517,0,.696,-.221,.154,.036,.042);
    round(0xf0aa66,0,.745,-.25,.055,.044,.047);
    for(const sign of [-1,1]){
      round(leather,sign*.098,.804,-.205,.104,.077,.06);
      round(0x243945,sign*.098,.805,-.221,.083,.063,.059);
      box(0xafeeec,sign*.097,.822,-.28,.044,.019,.01,0,0,.55);
    }
    round(helmet,0,.904,-.022,.286,.221,.278);
    tube(fold,0,.905,-.035,.272,.062,.311);
    tube(helmet,0,.877,-.043,.305,.027,.321);
    box(band,0,.946,-.286,.089,.054,.019);
    // Short shoulder straps and a pair of field glasses held at chest level.
    box(iron,0,.428,-.366,.188,.075,.099);
    for(const side of [-1,1]){
      limb(jacket,.115,[side*.227,.49,.013],[side*.321,.297,-.091]);
      limb(fold,.089,[side*.32,.297,-.09],[side*.178,.395,-.363]);
      tube(band,side*.272,.427,-.029,.118,.064,.122);
      limb(leather,.017,[side*.122,.594,-.165],[side*.105,.424,-.358]);
      tube(iron,side*.095,.431,-.372,.079,.195,.06,-.57);
      tube(0x3a4a45,side*.095,.355,-.421,.084,.04,.085,-.57);
      tube(0x51adbf,side*.095,.336,-.434,.066,.026,.064,-.57);
      round(leather,side*.18,.398,-.367,.065,.084,.093);
    }
  });
}

export function buildInfantry(scene){
  const neutral=0xffffff;
  const batches=[];
  const lit=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
  const ink=new T.MeshBasicMaterial();
  const shade=new T.MeshBasicMaterial({color:0x3d251c,transparent:true,depthWrite:false,opacity:.38});
  const matrix=new T.Matrix4(),part=new T.Object3D(),base=new T.Object3D(),color=new T.Color();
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
  const friend=pool(uniform(),count);
  const thigh=pool(sculpt(({tube})=>tube(0x4b483c,0,-.161,0,.134,.377,.112)),count*2);
  const boot=pool(sculpt(({box,tube})=>{
    tube(0x3c2924,0,-.158,0,.099,.294,.087);
    tube(0x644335,0,-.076,0,.113,.071);
    box(0x302622,0,-.311,-.043,.207,.159,.333);
    box(0x1c1b20,0,-.377,-.043,.212,.047,.348);
  }),count*2);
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
  function soldier(e,t,station=false){
    const {x,z,yaw}=e;
    const walk=e.moving?Math.sin(e.stride)*.5:0;
    const bob=Math.cos(t*3+z)*.012-Math.abs(walk)*.128;
    const y=.745+bob;
    shadow(pose(x,.019,z,.49,.98,.364));
    base.position.set(x,y,z);
    base.rotation.set(0,-yaw,0,'YXZ');base.updateMatrix();
    pose(0,0,0,1);part.rotation.x=e.moving?-.13:-.04;part.updateMatrix();
    friend(matrix.multiplyMatrices(base.matrix,part.matrix));
    for(const sign of [-1,1]){
      const swing=walk*sign,angle=swing+.115;
      pose(.118*sign,0,.055*sign,1);
      part.rotation.x=angle;part.updateMatrix();
      thigh(matrix.multiplyMatrices(base.matrix,part.matrix));
      pose(.118*sign,-.354*Math.cos(angle),.055*sign-.354*Math.sin(angle),1);
      part.rotation.x=swing-.12-.83*Math.max(0,-swing);
      part.updateMatrix();boot(matrix.multiplyMatrices(base.matrix,part.matrix));
    }
    if(station)return;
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
    for(const mesh of batches)mesh.count=0;
    if(s.field){
      for(const id of s.intel?.known??[]){
        const u=stations[id];
        if(!u||Math.hypot(u.x-s.x,u.z-s.z)<3.6*hullScale)continue;
        pose(u.x,0,u.z,1);part.rotation.y=-Math.atan2(s.x-u.x,u.z-s.z)+Math.sin(s.time*2+id)*.1;
        part.updateMatrix();banner(part.matrix);
        for(const side of [-1,1]){
          const x=u.x+side*1.35,z=u.z+.48*side;
          if(Math.hypot(x-s.x,z-s.z)>3.6*hullScale) soldier({x,z,yaw:Math.atan2(s.x-x,z-s.z)},s.time,true);
        }
      }
      for(const e of s.field.escort)soldier(e,s.time);
      for(const item of s.field.effects)effect(item);
    }
    for(const mesh of batches){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
    }
  };
}
