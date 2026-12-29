// Rain Swift • enamel and press tooling shared by the field model and gallery.
// Distances are in the parent part's local frame. +Z is the decorated face.
import * as T from 'three';

export const ink=0x192a49,navy=0x274266,blue=0x3d7394,aqua=0x65c8d4,
  mint=0xa5e8eb,snow=0xe4faf8,white=0xfffcf2,pink=0xff6483,
  rose=0xb73861,blush=0xffacb2,gold=0xffbe53,sun=0xffeb98;
export const pi=Math.PI,half=pi/2,sides=[-1,1];

// Preserve the original sun bleaching and edge wear within each colour family.
// The source geometry also serves workshop exports, so only replace the colour
// buffer on a local shell. Positions, indices, normals and UVs remain shared.
const coatings=new WeakMap(),swatches=new Map();
function enamel(rgb){
  let result=swatches.get(rgb);
  if(result)return result;
  const r=rgb>>16,g=rgb>>8&255,b=rgb&255;
  const v=.32*r+.53*g+.15*b;
  let tint;
  if(v<48)tint=0x17243b;
  else if(r>g*1.64&&r>114)tint=r>174?pink:rose;
  else if(r>g*1.15&&g>b*1.24)tint=v>132?gold:v>90?blush:v>68?0x96445a:0x553147;
  else if(v>192)tint=white;
  else if(g>b*1.17&&g>=r*.95){
    tint=v>147?snow:v>120?0xc3f0ee:v>96?0x86ced9:v>78?0x457497:v>64?navy:ink;
  }else if(b>=g&&b>r*1.15)tint=v>91?aqua:0x225174;
  else tint=v>157?0xe1f4f5:v>131?0x91bdcf:v>102?0x5d83a2:v>80?0x3f5a79:v>65?0x344962:0x233451;
  result=new T.Color(tint).multiplyScalar(.91+.09*Math.min(v/150,1));
  swatches.set(rgb,result);
  return result;
}
function enamelGeometry(original){
  if(coatings.has(original))return coatings.get(original);
  const geometry=new T.BufferGeometry(),c=original.attributes.color;
  geometry.setIndex(original.index);
  Object.assign(geometry.attributes,original.attributes);
  geometry.groups=original.groups.slice();
  geometry.boundingBox=original.boundingBox;
  geometry.boundingSphere=original.boundingSphere;
  const color=new T.Color(),paint=new T.Float32BufferAttribute(new Float32Array(c.count*3),3);
  for(let i=0;i<c.count;i++){
    const rgb=enamel(color.fromBufferAttribute(c,i).getHex());
    paint.setXYZ(i,rgb.r,rgb.g,rgb.b);
  }
  geometry.setAttribute('color',paint);
  coatings.set(original,geometry);
  return geometry;
}
export function repaint(){
  const finishes=new Map();
  return mesh=>{
    if(!mesh.isMesh||mesh.material.map||mesh.material.transparent||!mesh.material.color)return;
    if(mesh.geometry.attributes.color&&mesh.material.vertexColors)mesh.geometry=enamelGeometry(mesh.geometry);
    else{
      const key=mesh.material;
      if(!finishes.has(key)){
        const material=key.clone();
        material.color.copy(enamel(key.color.getHex()));
        finishes.set(key,material);
      }
      mesh.material=finishes.get(key);
    }
  };
}

// A single draw per moving assembly, including the faceted enamel reliefs.
const temp=new T.Vector3(),up=new T.Vector3(0,1,0),one=new T.Vector3(1,1,1);
const normal=new T.Vector3(),angle=new T.Quaternion(),euler=new T.Euler();
const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.69,metalness:.065});
const cabinPaint=new T.MeshLambertMaterial({vertexColors:true});
const noPick=()=>{};
export function press(parent,name,cabin=false){
  const positions=[],colors=[],frame=new T.Matrix4(),part=new T.Matrix4(),world=new T.Matrix4();
  const swatch=new T.Color();
  function at(x=0,y=0,z=0,yaw=0,pitch=0,roll=0,scale=1){
    frame.compose(temp.set(x,y,z),angle.setFromEuler(euler.set(pitch,yaw,roll,'YXZ')),one.setScalar(scale));
  }
  function add(tint,g,x,y,z,rx=0,ry=0,rz=0){
    swatch.setHex(tint);
    if(!rx?.isQuaternion)angle.setFromEuler(euler.set(rx,ry,rz,'YXZ'));
    part.compose(temp.set(x,y,z),rx?.isQuaternion?rx:angle,one.setScalar(1));
    world.multiplyMatrices(frame,part);
    const {index,attributes:{position}}=g;
    for(let i=0,n=index?.count??position.count;i<n;i++){
      temp.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(world);
      positions.push(temp.x,temp.y,temp.z);colors.push(swatch.r,swatch.g,swatch.b);
    }
    g.dispose();
  }
  const block=(c,x,y,z,w,h,d,...a)=>add(c,new T.BoxGeometry(w,h,d),x,y,z,...a);
  const cap=(c,x,y,z,r,h,n=16,front=r)=>add(c,new T.CylinderGeometry(front,r,h,n),x,y,z,half);
  const rim=(c,x,y,z,r,t,n=24)=>add(c,new T.TorusGeometry(r,t,5,n),x,y,z);
  function bar(c,r,start,end,n=6){
    const a=new T.Vector3(...start),b=new T.Vector3(...end);
    normal.subVectors(b,a);
    const length=normal.length();
    a.lerp(b,.5);
    add(c,new T.CylinderGeometry(r,r,length,n),a.x,a.y,a.z,angle.setFromUnitVectors(up,normal.normalize()));
  }
  function stamp(c,points,z,depth=.008,bevel=0){
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:!!bevel,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1});
    add(c,g,0,0,z);
  }
  function plate(c,x,y,z,w,h,d,cut=.025,b=0){
    const a=w/2,f=h/2,k=Math.min(a,f,cut);
    stamp(c,[[-a+k,-f],[a-k,-f],[a,-f+k],[a,f-k],[a-k,f],[-a+k,f],[-a,f-k],[-a,-f+k]]
      .map(([u,v])=>[x+u,y+v]),z,d,b);
  }
  function star(c,x,y,z,r,points=4,rot=0){
    stamp(c,Array.from({length:2*points},(_,i)=>{
      const a=rot+pi*i/points,d=i%2?r*(points===4?.34:.47):r;
      return [x+d*Math.sin(a),y+d*Math.cos(a)];
    }),z,r*.11);
  }
  // The squadron seal. A fork-tailed swift dives through a gilded star,
  // framed by two fans of flight feathers. Geometry stays crisp close up.
  function crest(x,y,z,r){
    const path=(c,points,h)=>stamp(c,points.map(([a,b])=>[x+a*r,y+b*r]),z+h*r,r*.037);
    for(const s of sides){
      for(let i=0;i<3;i++){
        const h=.55-i*.31,l=1.95-i*.26;
        path(ink,[[.68*s,h-.05],[l*s,h+.21],[(l-.26)*s,h-.125],[.65*s,h-.32]],.012);
        path(i===0?pink:i===1?white:gold,[[.82*s,h-.06],[(l-.09)*s,h+.15],[(l-.28)*s,h-.076],[.81*s,h-.23]],.052);
      }
    }
    cap(ink,x,y,z+.04*r,r,r*.154,32);
    cap(gold,x,y,z+.12*r,.92*r,r*.075,32);
    cap(navy,x,y,z+.163*r,.82*r,r*.059,32);
    star(pink,x,y,z+.196*r,.736*r,4,.185);
    path(white,[[-.68,.47],[-.21,.2],[.03,.08],[.26,.19],[.45,.14],[.72,.02],[.38,.028],[.23,-.045],[.1,-.184],[-.28,-.614],[-.209,-.264],[-.6,-.313],[-.296,-.083]],.296);
    star(sun,x+.342*r,y+.43*r,z+.31*r,.178*r);
  }
  function finish(){
    if(!positions.length)return;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
    const mesh=new T.Mesh(g,cabin?cabinPaint:paint);
    mesh.name='swift.'+name;
    mesh.castShadow=mesh.receiveShadow=!cabin;
    mesh.raycast=noPick;mesh.userData.nonBlocking=true;
    parent.add(mesh);return mesh;
  }
  return {at,block,bar,cap,rim,plate,stamp,star,crest,finish};
}
