import * as T from 'three';
import {wingSleeve} from './wingSleeve.js';

// The front compartment is authored at twice the view model scale. Track
// each live control's pivot rather than duplicating the steering animation.
export function buildGloves(root){
  const group=new T.Group();group.name='crew.gloves';group.visible=false;
  group.userData.nonBlocking=true;root.add(group);
  function station(side,mg=false){
    const control=root.getObjectByName('front.'+(mg?'trigger':side<0?'left':'right'));
    const joint=new T.Group();group.add(joint);
    const wing=wingSleeve(joint,side);
    const point=new T.Vector3(),wrist=new T.Vector3(side*.062,-.004,.065);
    const rotation=new T.Quaternion(),elbow=new T.Vector3();
    const rest=new T.Vector3(side*.085,-.22,.292);
    return s=>{
      joint.visible=!!control&&s.seat===(mg?2:1)&&!s.external;
      if(!joint.visible)return;
      joint.position.set(0,mg?-.131:.787,0);
      joint.quaternion.identity();
      for(let node=control;node!==root;node=node.parent){
        node.updateMatrix();
        joint.position.applyMatrix4(node.matrix);
        joint.quaternion.premultiply(node.quaternion);
      }
      const pull=control.rotation.x;
      joint.scale.setScalar(1.75);
      elbow.copy(rest);
      elbow.y+=.17*pull+.006*Math.sin((s.time||0)*2.4+side*.5);
      if(!mg)elbow.multiplyScalar(1.42);
      point.z=mg?.011*(s.flash||0):0;
      wing.place(point,rotation,mg?.025:.037,1,wrist,elbow);
    };
  }
  const update=[station(-1),station(1),station(1,true)];
  return s=>{
    group.visible=!s.external&&(s.seat===1||s.seat===2);
    for(const pose of update)pose(s);
  };
}
