import * as T from 'three';
import {getCharacter} from './models.js';
import {glovePair} from './riggedHands.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const leather=0xeba953,honey=0xffcc79,saddle=0xb46136,strap=0x643c2e;
const field=0x77875b,rib=0x546440,thread=0xffda84,brass=0xf4b643;
const halfPi=Math.PI/2;

// Each moving piece is baked into one mesh. A soft colour roll-off around
// the leather keeps the palms and fingers readable in the dim driving seat.
function sculpt(draw){
  const parts=[];
  function part(g,color,p,rotation){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');
    if(rotation)g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation)));
    g.translate(...p);
    const base=new T.Color(color),light=new T.Color(honey),dark=new T.Color(saddle);
    const tint=new T.Color(),norm=g.attributes.normal,colors=new Float32Array(norm.count*3);
    for(let j=0;j<norm.count;j++){
      tint.copy(base);
      if(color===leather){
        const t=norm.getY(j)*.78+norm.getZ(j)*.22;
        tint.lerp(t<0?dark:light,Math.sqrt(Math.abs(t)));
      }
      tint.toArray(colors,j*3);
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    parts.push(g);
  }
  function puff(color,p,scale,rot){
    part(new T.SphereGeometry(1,24,16).scale(...scale),color,p,rot);
  }
  // A continuous padded curve around the grip, with hemispherical ends.
  function curl(points,radius,color=leather){
    const line=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    const steps=points.length*3,g=new T.TubeGeometry(line,steps,radius,16);
    part(g,color,[0,0,0]);
    // Match the tube's seam and vertex normals exactly at the two joins.
    for(const i of [0,steps]){
      const side=i?1:-1;
      const basis=new T.Matrix4().makeBasis(g.normals[i],
        g.tangents[i].clone().multiplyScalar(side),g.binormals[i].clone().multiplyScalar(-side));
      const cap=new T.SphereGeometry(radius,16,6,0,Math.PI*2,0,halfPi);
      part(cap.applyMatrix4(basis),color,i?points.at(-1):points[0]);
    }
  }
  function fold(color,profile,scale=.9){
    const rings=profile.map(([z,r])=>new T.Vector2(r,z));
    const g=new T.LatheGeometry(rings,32).rotateX(halfPi).scale(1,scale,1);
    part(g,color,[0,0,0]);
  }
  draw({puff,curl,fold});
  return mergeGeometries(parts);
}
function fist(){
  return sculpt(({puff,curl})=>{
    puff(leather,[.099,0,.027],[.067,.124,.115],[0,-.17,.05]);
    puff(leather,[.073,-.012,.079],[.085,.103,.084],[0,-.26,.09]);
    // Broad fingertips curl back into view on the inboard side of the wood.
    for(let i=0;i<4;i++){
      const y=.079-i*.052,r=[.033,.034,.033,.03][i];
      curl([[.117,y*.8,.009],[.102,y,-.053],[.058,y,-.091],
        [0,y,-.101],[-.072,y,-.074],[-.102,y,0],[-.082,y-.004,.055],
        [-.045+i*.006,y-.01,.082-i*.002]],r);
    }
  });
}
function thumb(forMG){
  return sculpt(({curl})=>{
    // Origin is the moving thumb joint. The long thumb follows the trigger.
    if(forMG)curl([[.03,-.035,.016],[-.002,.011,.033],[-.032,.065,.046],[-.049,.108,.037]],.043);
    else curl([[.046,-.044,.015],[.012,-.016,.037],[-.03,.018,.037],[-.068,.042,.02],[-.096,.045,0]],.041);
  });
}
function jacket(){
  return sculpt(({fold,puff,curl})=>{
    // The band and snap turn together with the wrist.
    fold(strap,[[-.038,.071],[-.036,.096],[-.032,.103],[-.024,.106],[.012,.106],[.02,.103],[.024,.094],[.025,.075]]);
    puff(0x43291f,[.057,.08,-.005],[.022,.01,.022],[0,0,-.52]);
    puff(brass,[.06,.086,-.005],[.018,.009,.018],[0,0,-.52]);
    fold(rib,[[.012,.09],[.02,.104],[.09,.111],[.106,.104]]);
    for(let i=0;i<4;i++){
      const z=.031+i*.018,r=.109+i*.002;
      fold(0x64764a,[[z-.01,r-.008],[z-.007,r-.003],[z,r],[z+.007,r-.003],[z+.01,r-.008]]);
    }
    fold(field,[[.077,.099],[.083,.116],[.094,.131],[.11,.139],[.14,.142],
      [.19,.144],[.221,.145],[.238,.141],[.249,.142],[.263,.151],[.283,.157],
      [.345,.165],[.424,.174],[.492,.175],[.529,.17],[.553,.143],[.566,.087],[.571,0]]);
    // Twin embroidered chevrons follow the curvature of the fabric.
    for(const z of [.122,.158]){
      const y=.129+(z-.14)*.046;
      curl([[-.051,y-.009,z+.025],[-.025,y-.002,z+.012],[0,y,z],[.025,y-.002,z+.012],[.051,y-.009,z+.025]],.009,thread);
    }
  });
}
// Continue the selected forearm's fabric when looking down at the pedals.
const driverSleeves={
  player:[0x81a2ac,0x354858,0xddad51,0x92adb6],
  ceobe:[0x312c37,0x282433,0xf3b632,0x383342],
  tide:[0xf8dfcf,0xf7dece,0xf6ddce,0xf7decf],
  kokoro:[0x95a3c1,0x8394b4,0xcad0df,0xa1adc7],
  miyabi:[0x353949,0x292c3d,0x575b70,0x363b4e]
};
function upperSleeve(pmx){
  return sculpt(({fold})=>{
    if(pmx){
      // The raised elbow joins the cropped forearm above the steering lever.
      const [elbow,band,piping,cloth]=driverSleeves[getCharacter()]??driverSleeves.player;
      fold(elbow,[[-.078,0],[-.05,.058],[-.02,.075],[.05,.078],[.124,.091],[.215,.088]]);
      fold(band,[[.16,.091],[.177,.106],[.211,.108],[.229,.114],[.3,.12]]);
      fold(piping,[[.184,.108],[.194,.112],[.201,.108]]);
      fold(cloth,[[.229,.116],[.262,.125],[.41,.142],[.562,.143],[.65,.13],[.70,.031],[.71,0]]);
      return;
    }
    fold(field,[[-.139,0],[-.124,.085],[-.102,.123],[-.065,.152],[-.019,.169],
      [.032,.176],[.071,.174],[.092,.169],[.107,.17],[.139,.183],
      [.237,.19],[.48,.204],[.575,.197],[.638,.18],[.69,.147],[.725,.1],[.753,0]],1);
  });
}
export function buildGloves(root){
  const group=new T.Group();
  group.name='crew.gloves';group.visible=false;group.userData.nonBlocking=true;
  root.add(group);
  const pair=glovePair(),gunner=pair&&glovePair()?.[1];
  const upper=upperSleeve(pair?.[0].pmx);
  const fallback=pair?null:{palm:fist(),arm:jacket(),short:thumb(false),long:thumb(true)};
  const axis=new T.Vector3(0,0,1),direction=new T.Vector3();
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.89});
  function mesh(geometry,parent,x=0,y=0,z=0){
    const m=new T.Mesh(geometry,cloth);m.position.set(x,y,z);m.receiveShadow=true;parent.add(m);return m;
  }
  function hand(side,mg){
    const joint=new T.Group();
    const rig=mg?gunner:pair?.[side<0?0:1];
    group.add(joint);
    let finger,sleeve;
    if(rig){
      // The front compartment and controls are drawn in a larger local frame.
      joint.add(rig.skin,rig.sleeve);
      if(rig.pmx)rig.skin.scale.setScalar(1.82);
      else rig.skin.scale.set(2.18,1.58,2.19);
      rig.skin.position.set(side*(rig.pmx?.084:.100),mg?.012:0,rig.pmx?-.005:.012);
      sleeve=rig.sleeve;
      if(rig.pmx)sleeve.scale.set(1.82,1.82,1.65);
      else sleeve.scale.set(1.79,1.79,1.46);
      const bracelet=sleeve.getObjectByName(side>0?'Bracelet_R':'Bracelet_L');
      if(bracelet)bracelet.scale.z=sleeve.scale.x/sleeve.scale.z;
      if(rig.pmx)sleeve.position.set(0,-.010,.067).multiplyScalar(1.82).add(rig.skin.position);
      else sleeve.position.set(side*.100,-.018,.151);
    }else{
      joint.scale.x=side;
      mesh(fallback.palm,joint);
      finger=mesh(mg?fallback.long:fallback.short,joint,.049,.041,.086);
      sleeve=mesh(fallback.arm,joint,.08,-.032,.112);
    }
    const mirror=rig?side:1;
    sleeve.rotation.order='YXZ';
    sleeve.rotation.set(.45,-.27*mirror,.08*mirror);
    if(rig?.fit){
      sleeve.scale.copy(rig.skin.scale);
      sleeve.getObjectByName('Bracelet_'+(side>0?'R':'L'))?.scale.setScalar(1);
    }
    const shoulder=new T.Vector3(-.88+side*.345,1.33,-1.54);
    const rot=new T.Euler(0,0,0,'YXZ'),toward=new T.Vector3();
    const bicep=mg?null:mesh(upper,group);
    const control=root.getObjectByName('front.'+(mg?'trigger':side<0?'left':'right'));
    const gripHeight=mg?-.131:.787;
    return s=>{
      const shown=control&&s.seat===(mg?2:1)&&!s.external;
      joint.visible=shown;
      if(bicep)bicep.visible=shown;
      if(!shown)return;
      // Follow the real pivot, including the raised cradle and recoil.
      // Stop before the shared front transform to avoid applying it twice.
      joint.position.set(0,gripHeight,0);
      joint.quaternion.identity();
      for(let node=control;node!==root;node=node.parent){
        node.updateMatrix();
        joint.position.applyMatrix4(node.matrix);
        joint.quaternion.premultiply(node.quaternion);
      }
      const angle=control.rotation.x;
      sleeve.rotation.x=.45-angle*.8+.014*Math.sin(s.time*2.4+side*.5);
      const tension=Math.min(1,Math.abs(angle)*2.5);
      if(rig)rig.bend(1,.044,0,mg?'button':'drive',mg?s.flash:tension,0,0);
      else if(mg)finger.rotation.x=.25-.39*s.flash;
      else finger.rotation.z=.028*Math.sin(s.time*2.1+side)-.13*tension;
      if(!mg)sleeve.rotation.z=mirror*(.08-.065*tension);
      if(rig?.fit){
        rot.set(sleeve.rotation.x,-.27*mirror,mirror*(.08-.065*tension),'YXZ');
        toward.copy(axis).applyEuler(rot);
        sleeve.quaternion.identity();
        rig.fit(toward,1.0);
      }
      // The driver can look down at the pedals. Connect each moving elbow
      // to its shoulder in the same local frame as the steering levers.
      if(bicep){
        const elbow=bicep.position.copy(rig?.fit?toward:axis).multiplyScalar(.516).applyQuaternion(sleeve.quaternion)
          .add(sleeve.position).multiply(joint.scale).applyQuaternion(joint.quaternion).add(joint.position);
        direction.subVectors(shoulder,elbow);
        bicep.scale.z=direction.length()/.58;
        bicep.quaternion.setFromUnitVectors(axis,direction.normalize());
      }
    };
  }
  const update=[hand(-1,false),hand(1,false),hand(1,true)];
  return s=>{
    group.visible=!s.external&&(s.seat===1||s.seat===2);
    for(const pose of update)pose(s);
  };
}
