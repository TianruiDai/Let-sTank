// The wings share immutable feather meshes. A compact leading edge curls
// round the socket, independently of the fan running back to the elbow.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {getBird,birdColors} from './profile.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),back=V(0,0,1);
const parts=new Map();
function shape(id,draw){
  if(parts.has(id))return parts.get(id);
  const list=[];
  function feather(x,y,z,width,height,length,sweep,roll,tint){
    const g=new T.SphereGeometry(1,18,12),a=g.attributes.position;
    const data=new Float32Array(a.count*3);
    for(let i=0;i<a.count;i++){
      const u=a.getX(i),v=a.getY(i),w=a.getZ(i);
      // The root is full and rounded. Feather tips taper toward the grip.
      const k=1+(length>.11?.34:.08)*w;
      a.setXYZ(i,u*width*k,v*height*k,w*length);
      const shade=(.87+.13*v)*tint;
      data.set([shade*.96,shade*.92,.22+.78*shade],3*i);
    }
    g.setAttribute('color',new T.BufferAttribute(data,3));
    g.rotateY(sweep);g.rotateZ(roll);g.translate(x,y,z);g.computeVertexNormals();
    list.push(g);
  }
  draw(feather);
  const g=mergeGeometries(list);
  for(const q of list)q.dispose();
  parts.set(id,g);
  return g;
}
function plumage(){
  const m=new T.MeshPhongMaterial({vertexColors:true,specular:0x171322,shininess:18});
  // Single-pass shaded edge instead of a second, enlarged silhouette which
  // would clip into the stock and disappear during a barrel rotation.
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float edge = smoothstep(.07,.36,abs(dot(normalize(vViewPosition),normal)));
      outgoingLight = mix(vec3(.016,.009,.026),outgoingLight,.18+.82*edge);
      #include <opaque_fragment>`);
  };
  return m;
}
export function wingSleeve(parent,side){
  const mat=plumage(),tag=side<0?'left':'right';
  const group=new T.Group();group.name='wing.'+tag;group.userData.nonBlocking=true;parent.add(group);
  function mesh(name,draw){
    const m=new T.Mesh(shape(name,draw),mat);
    m.name=group.name+'.'+name;m.userData.feathers=true;m.raycast=()=>{};group.add(m);return m;
  }
  const wing=mesh('fan',f=>{
    f(0,0,.17,.062,.073,.228,0,0,.84);
    f(.024,-.043,.129,.043,.039,.171,-.02,.04,.70);
    f(.025,-.001,.124,.044,.043,.19,-.04,0,.89);
    f(.019,.044,.125,.046,.035,.171,.032,-.025,1);
  });
  const tip=mesh('tips',f=>{
    f(.007,-.006,.038,.030,.052,.069,.015,0,.78);
    f(.002,-.038,.002,.032,.023,.071,.17,.09,.74);
    f(.008,-.005,-.004,.034,.022,.081,.19,.08,.88);
    f(.006,.026,.002,.032,.022,.072,.22,-.08,1);
  });
  tip.scale.x=side;
  const fold=new T.Quaternion(),axis=V(0,1,0);
  const pos=V(),direction=V();
  let color;
  function place(point,rotation,radius,grip,wrist,elbow,gun=false){
    const id=getBird().color;
    if(color!==id){color=id;mat.color.setHex(birdColors[id]);}
    const reach=.049+(radius+(gun?.013:.026)-.049)*grip;
    tip.position.copy(pos.set(side*reach,-.006,gun?-.002:.012).applyQuaternion(rotation).add(point));
    tip.quaternion.copy(rotation).multiply(fold.setFromAxisAngle(axis,side*(grip-.54)*.24));
    wing.position.copy(wrist);
    direction.copy(elbow);
    wing.scale.set(side,1,direction.length()/.35);
    wing.quaternion.setFromUnitVectors(back,direction.normalize());
  }
  return {place,group};
}
