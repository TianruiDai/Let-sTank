import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const leather=0xc97033,honey=0xe99a48,dark=0x703522,ochre=0xad5327;
const drab=0x687944,shadow=0x354431,thread=0xffc665;
const brass=0xe7a23e;

// Model one right-handed fist around a vertical grip. The left is mirrored.
// Each rigid section is one coloured mesh, including piping and stitches.
function sculpt(draw){
  const parts=[];
  function part(geometry,color,p,rotation,scale){
    if(geometry.index)geometry=geometry.toNonIndexed();
    geometry.deleteAttribute('uv');
    if(scale)geometry.scale(...scale);
    if(rotation)geometry.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation)));
    geometry.translate(...p);
    const rgb=new T.Color(color);
    const arr=new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<arr.length;i+=3)rgb.toArray(arr,i);
    geometry.setAttribute('color',new T.BufferAttribute(arr,3));
    parts.push(geometry);
  }
  function pad(color,p,size,r=.009,rotation){
    part(new RoundedBoxGeometry(...size,1,r),color,p,rotation);
  }
  function band(color,z,depth,top,bottom=top){
    part(new T.CylinderGeometry(top,bottom,depth,10),color,[0,0,z],[Math.PI/2,0,0],[1,.93,1]);
  }
  function stud(color,p,r,rot=[0,0,0]){
    part(new T.CylinderGeometry(r*.91,r,r*.48,8),color,p,rot);
  }
  draw({pad,band,stud,part});
  return mergeGeometries(parts);
}
function fist(){
  return sculpt(({pad,stud})=>{
    // Thick leather over the outside of the palm, fitted around the wood.
    pad(dark,[.087,0,.026],[.088,.186,.169],.029,[.04,-.16,.06]);
    pad(ochre,[.09,-.003,.039],[.083,.184,.158],.025,[.04,-.18,.06]);
    pad(leather,[.089,-.014,.086],[.112,.152,.115],.034,[.12,-.22,.02]);
    pad(ochre,[.088,.027,.111],[.103,.078,.081],.02,[.12,-.16,.03]);
    // The fingertips curl behind the handle onto its inboard edge.
    for(let i=0;i<4;i++){
      const y=.071-i*.047, finger=i===0?honey:leather;
      const reach=[.104,.112,.102,.085][i],rise=(1.5-i)*.035;
      pad(dark,[.078,y,-.034],[.078,.049,.101],.019,[rise,.3,0]);
      pad(finger,[.072,y+.003,-.047],[.084,.046,.102],.021,[rise,.36,0]);
      pad(finger,[.014,y,-.085],[.117,.044,.049],.020,[rise,-.08,rise]);
      pad(ochre,[-.049,y,-.064],[.077,.044,.055],.021,[rise,.75,0]);
      pad(i===3?ochre:leather,[-.077+i*.003,y,-.014-i*.007],[.047,.042,reach*.75],.020,[-rise,-.18,.02]);
    }
    pad(honey,[.067,.083,-.001],[.091,.036,.058],.014,[0,.18,.05]);
    pad(ochre,[.076,.057,.054],[.095,.067,.073],.021,[0,.36,-.07]);
    pad(leather,[.091,.062,.066],[.074,.061,.061],.021,[.2,.25,-.16]);
    // Lapped wrist strap with yellow stitching and a brass button.
    pad(dark,[.079,-.016,.122],[.164,.163,.052],.02,[.4,.1,.07]);
    pad(ochre,[.078,.036,.134],[.157,.068,.047],.014,[.42,.1,.08]);
    for(let i=0;i<5;i++)pad(thread,[.035+i*.02,.064+i*.001,.128-i*.002],[.011,.004,.005],.001);
    stud(dark,[.033,.067,.14],.019,[.4,0,0]);
    stud(brass,[.033,.073,.143],.015,[.4,0,0]);
  });
}
function thumb(forMG){
  return sculpt(({pad})=>{
    if(forMG){
      // Local origin on the palm. Tip rests just beside the red button.
      pad(leather,[-.019,.039,.022],[.062,.109,.058],.018,[.41,0,.48]);
      pad(honey,[-.046,.092,.044],[.056,.081,.058],.019,[.29,0,.28]);
      pad(ochre,[-.048,.113,.03],[.046,.042,.035],.013);
    }else{
      pad(ochre,[-.011,-.012,.008],[.074,.079,.059],.018,[0,0,.25]);
      pad(leather,[-.045,.015,.008],[.092,.064,.066],.022,[0,.03,-.54]);
      pad(honey,[-.088,.04,-.002],[.066,.054,.058],.019,[.04,-.29,-.29]);
      pad(ochre,[-.069,.052,-.009],[.005,.013,.045],.002,[.12,-.1,-.3]);
    }
  });
}
function jacket(){
  return sculpt(({band,pad})=>{
    band(shadow,.28,.54,.168,.092);
    band(drab,.311,.45,.171,.109);
    band(0x879457,.119,.083,.135,.12);
    band(0x485a33,.188,.039,.129,.145);
    band(0x728149,.246,.091,.151,.136);
    band(0x54663b,.328,.074,.163,.143);
    band(shadow,.047,.091,.107,.103);
    for(let i=0;i<5;i++)band(i===4?0x75854e:0x5c6741,.013+i*.016,.011,.111+i*.001);
    // Sewn double chevron on the upper sleeve, pointed toward the hand.
    pad(shadow,[0,.119,.135],[.116,.019,.095],.012,[-.09,0,0]);
    for(const z of [.115,.145])for(const side of [-1,1]){
      pad(0xf6bd48,[side*.021,.13,z],[.055,.008,.014],.003,[-.11,-side*.48,0]);
    }
  });
}
function upperSleeve(){
  return sculpt(({part,band})=>{
    part(new T.SphereGeometry(.171,10,7),0x5d713d,[0,0,0]);
    band(drab,.29,.58,.195,.16);
    band(0x53643a,.087,.056,.164,.178);
    band(0x78874c,.138,.074,.182,.167);
    band(0x556337,.196,.052,.173,.181);
    part(new T.SphereGeometry(.195,10,7),drab,[0,0,.58]);
  });
}
export function buildGloves(root){
  const group=new T.Group();
  group.name='crew.gloves';group.visible=false;group.userData.nonBlocking=true;
  root.add(group);
  const palm=fist(),arm=jacket(),upper=upperSleeve(),short=thumb(false),long=thumb(true);
  const axis=new T.Vector3(0,0,1),direction=new T.Vector3();
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.89});
  function mesh(geometry,parent,x=0,y=0,z=0){
    const m=new T.Mesh(geometry,cloth);m.position.set(x,y,z);m.receiveShadow=true;parent.add(m);return m;
  }
  function hand(side,mg){
    const joint=new T.Group();
    group.add(joint);joint.scale.x=side;
    mesh(palm,joint);
    const finger=mesh(mg?long:short,joint,.049,.041,.086);
    const sleeve=mesh(arm,joint,.08,-.032,.112);
    sleeve.rotation.order='YXZ';
    sleeve.rotation.set(.45,-.27,.08);
    const shoulder=new T.Vector3(-.88+side*.345,1.33,-1.54);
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
      if(mg)finger.rotation.x=.25-.39*s.flash;
      else{
        // Relax the thumb on a resting lever and squeeze on the pull.
        const tension=Math.min(1,Math.abs(angle)*2.5);
        finger.rotation.z=.028*Math.sin(s.time*2.1+side)-.13*tension;
        sleeve.rotation.z=.08-.065*tension;
      }
      // The driver can look down at the pedals. Connect each moving elbow
      // to its shoulder in the same local frame as the steering levers.
      if(bicep){
        const elbow=bicep.position.set(0,0,.516).applyQuaternion(sleeve.quaternion)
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
