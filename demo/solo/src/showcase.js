// The title shot uses the playable tank and the same physical backdrop as
// North Africa. No simulation or enemy spawns run while the menu is open.
import * as T from 'three';
import {buildSahara} from './sahara.js';
import {buildProp} from './oasis.js';

export function encampment(){
  const set=new T.Group();
  set.add(buildSahara());
  function prop(kind,x,z,scale,yaw){
    const model=buildProp(kind);
    model.position.set(x,0,z);model.rotation.y=yaw;
    model.scale.setScalar(scale);set.add(model);
  }
  prop('palm',-.4,10,1.25,-2.1);
  prop('palm',1.9,12,.89,1.1);
  prop('palm',12,.2,1.17,2.8);
  prop('palm',16,.35,1.49,1);
  prop('tower',17,4,1.14,-.24);
  prop('tent',6,11,1,.8);
  prop('crate',-3.35,3,.91,.38);
  prop('crate',-3.66,4.1,.79,1.2);
  return set;
}

export function titleShot(camera,aspect){
  const narrow=aspect<1.13;
  camera.position.set(-9.4,1.66,-9.8);
  camera.lookAt(0,1.57,0);
  camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.max(.162, (narrow?.32:.497)/aspect)));
  camera.clearViewOffset();
  camera.aspect=aspect;
  camera.setViewOffset(aspect,1,narrow?0:-.158,narrow?.227:.034,aspect,1);
  camera.updateProjectionMatrix();
}
