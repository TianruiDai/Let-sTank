import {portable} from './models.js';
// A single rigid mesh anchored at the centre of the closed right glove.
// Star candy. Wrapped handle, enamel wing guard and double-bevel blade.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const {smoothstep,lerp}=T.MathUtils;

export function steel(){
  const asset=portable('knife');
  if(asset)return asset;
  const pieces=[];
  function place(g,c,x,y,z,angle=0){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');g.rotateZ(angle);g.translate(x,y,z);
    const colors=new Float32Array(3*g.attributes.position.count),pigment=new T.Color(c);
    for(let i=0;i<colors.length;i+=3)pigment.toArray(colors,i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));pieces.push(g);
  }
  function ring(radius,y,h,color){
    place(new T.CylinderGeometry(radius,radius,h,16),color,0,y,0);
  }
  const gunmetal=0x65449b,brass=0xffbb4d;
  ring(.020,0,.18,0x603561);
  for(let i=-6;i<=6;i++)ring(.022,.013*i,.010,i%2?0xff75a3:0xffe2dc);
  for(const side of [-1,1]){
    ring(.024,side*.086,.009,brass);
    ring(.026,side*.094,.009,gunmetal);
    place(new RoundedBoxGeometry(.051,.013,.021,2,.005),gunmetal,side*.047,.093,0,side*-.22);
    place(new RoundedBoxGeometry(.014,.017,.026,2,.004),brass,side*.069,.087,0,side*-.22);
  }
  ring(.026,-.104,.012,0xed5c99);
  ring(.020,-.111,.004,brass);
  place(new RoundedBoxGeometry(.055,.018,.027,2,.004),brass,0,.101,0);
  // The bevels have distinct normals so they catch light independently.
  const sections=[[.109,.024,.009],[.139,.025,.009],[.232,.022,.0075],[.26,.019,.006],[.327,.0004,.0002]];
  for(const side of [-1,1])for(const face of [-1,1]){
    for(const [a,b,c] of [[0,.19,0x9c50d6],[.19,.71,side*face<0?0xffc0de:0xcd9efa],[.71,1,0xf3ffff]]){
      const coords=[];
      const point=(i,u)=>{
        const [y,w,h]=sections[i];return [side*w*u,y,face*h*(u<.2?.96:u<.9?.62:.025)];
      };
      for(let i=1;i<sections.length;i++){
        const p=point(i-1,a),q=point(i-1,b),r=point(i,b),s=point(i,a);
        if(side===face)coords.push(...p,...q,...r,...r,...s,...p);
        else coords.push(...p,...s,...r,...r,...q,...p);
      }
      const bevel=new T.BufferGeometry();
      bevel.setAttribute('position',new T.Float32BufferAttribute(coords,3));
      bevel.computeVertexNormals();place(bevel,c,0,0,0);
    }
  }
  // Mirror the emblems on both faces. The layers follow the taper of the
  // spine so they read as inlays instead of hovering when the blade turns.
  const heart=[[0,-1],[-.88,-.12],[-1,.29],[-.87,.66],[-.54,.83],[-.25,.79],[0,.52],
    [.25,.79],[.54,.83],[.87,.66],[1,.29],[.88,-.12]];
  const star=Array.from({length:10},(_,i)=>{
    const r=i%2?.46:1;
    return [r*Math.sin(.2*Math.PI*i),r*Math.cos(.2*Math.PI*i)];
  });
  function jewel(path,x,y,z,size,color,side){
    const shape=new T.Shape(path.map(([u,v])=>new T.Vector2(u*size,v*size)));
    const mesh=new T.ExtrudeGeometry(shape,{depth:.0014,bevelSize:.00032,bevelThickness:.0003,bevelSegments:1});
    if(side<0)mesh.rotateY(Math.PI);
    place(mesh,color,x,y,side*z);
  }
  for(const side of [-1,1]){
    for(const s of [-1,1]){
      for(let j=0;j<3;j++){
        place(new RoundedBoxGeometry(.033-.006*j,.009,.009,2,.004),j===1?0xffd9ef:0xfff7ec,
          s*(.038-j*.0045),.108-.009*j,side*.012,s*.34);
      }
      jewel(star,.067*s,.087,.013,.009,0xfff2c3,side);
    }
    jewel(heart,0,.100,.026,.026,brass,side);
    jewel(heart,0,.100,.028,.0215,0xfff5ea,side);
    jewel(heart,0,.100,.030,.017,0xff478d,side);
    jewel(star,-.007,.105,.032,.0045,0xfffcce,side);
    for(let i=0;i<3;i++){
      const r=.014-.0037*i,h=.0086-i*.0006;
      jewel(star,0,.15+.035*i,h,r,0xffad50,side);
      jewel(star,0,.15+.035*i,h+.0017,r*.68,0xffffcf,side);
    }
  }
  const g=mergeGeometries(pieces);
  pieces.forEach(p=>p.dispose());
  const blade=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.12}));
  blade.name='crew.knife';
  return blade;
}

export function knifeRig(parent){
  const blade=steel();parent.add(blade);
  const span=blade.isGroup?.822:1;
  const N=10,geometry=new T.BufferGeometry(),points=new T.BufferAttribute(new Float32Array(6*(N+1)),3);
  const colors=[],index=[];
  for(let i=0;i<=N;i++){
    const f=1-i/N;
    colors.push(.012,.43,.95,0,.047,.85,1,.54*f*f);
    const j=2*i;
    if(i)index.push(j-2,j-1,j,j,j-1,j+1);
  }
  geometry.setAttribute('position',points);geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  geometry.setIndex(index);points.setUsage(T.DynamicDrawUsage);
  const trail=new T.Mesh(geometry,new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true
  }));
  trail.name='crew.slash';trail.frustumCulled=false;parent.add(trail);
  const left=new T.Vector3(),leftQ=new T.Quaternion(),rightQ=leftQ.clone();
  const axis=left.clone(),point=left.clone(),euler=new T.Euler(),twist=leftQ.clone();
  const up=new T.Vector3(0,1,0);
  // Sample the whole arc in eye space. The taper follows the blade edge
  // even at low frame rates, and is invisible during draw and recovery.
  function pose(t,narrow,depth){
    const wind=smoothstep(t,.054,.147),sweep=smoothstep(t,.135,.285),retreat=smoothstep(t,.338,.476);
    const reach=Math.sin(Math.PI*sweep);
    const roll=lerp(-.13,1.49,sweep)+.145*reach+.3*(1-wind)-.58*retreat;
    const pitch=-.39-.21*reach+.18*retreat;
    point.set((.37-.47*sweep-.112*reach+.39*retreat)*narrow,
      -.86+.765*wind-.075*sweep-.025*reach-.55*retreat,
      -.372-.165*reach-.056*sweep+.035*retreat-depth*.7);
    axis.set(-Math.sin(roll)*Math.cos(pitch),Math.cos(roll)*Math.cos(pitch),Math.sin(pitch));
    blade.quaternion.setFromEuler(euler.set(pitch,0,roll,'ZXY'));
  }
  blade.visible=trail.visible=false;
  return function slash(s,hands,narrow,depth){
    const t=s.external&&s.melee?s.melee.elapsed:-1;
    blade.visible=t>=.054&&t<.476;
    trail.visible=t>.142&&t<.32;
    // Lower both hands out of frame before exchanging items. The game
    // keeps the original slot, magazine and all reload state.
    const dip=t<0||blade.visible?0:t<.054?smoothstep(t,0,.054):1-smoothstep(t,.476,.56);
    parent.rotation.x=-.64*dip;parent.position.y=-.09*dip;
    if(!blade.visible)return false;
    if(trail.visible){
      trail.material.opacity=smoothstep(t,.142,.18)*(1-smoothstep(t,.251,.32));
      for(let j=0;j<=N;j++){
        pose(t-.054*j/N,narrow,depth);
        point.addScaledVector(axis,span*(.157+.151*j/N));points.setXYZ(j*2,point.x,point.y,point.z);
        point.addScaledVector(axis,span*(.164-.151*j/N));points.setXYZ(j*2+1,point.x,point.y,point.z);
      }
      points.needsUpdate=true;
    }
    pose(t,narrow,depth);blade.position.copy(point);
    rightQ.copy(blade.quaternion).multiply(twist.setFromAxisAngle(up,-.98-.55*smoothstep(t,.143,.244)));
    hands[1](point,rightQ,1,.021,0);
    const brace=smoothstep(t,.054,.159)*(1-smoothstep(t,.18,.26));
    left.set(-.325*narrow,-.56+.247*brace,-.396-.037*brace-depth*.6);
    leftQ.setFromEuler(euler.set(.16,-.36,-.84,'YXZ'));
    hands[0](left,leftQ,0,.04,0,0,0,.087);
    return true;
  };
}
