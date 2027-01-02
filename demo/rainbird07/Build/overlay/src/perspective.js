// Preserve the original logical eye. The follow lens never changes command
// packets, simulated yaw and pitch, reach, shot origin, or vehicle optics.
import {Vector2,Vector3,MathUtils} from 'three';
import {traceVehicle} from './impacts.js';
import {traceRange} from './range.js';
import {sightLine} from './field.js';
import {armed} from './kit.js';

export function wantsThird(s){
  return !!s.thirdPerson && !s.atTitle&&!s.climb&&!s.seat&&!s.emoteTime&&
    !(s.external&&(s.kit?.aiming||s.kit?.aim>.035));
}

export function cabinCamera(camera){
  // Settle above the shoulder and converge at arm's reach. The cabin uses
  // a separate cut plane so the lens never slices the player's back.
  const back=.92,side=.58*MathUtils.clamp(camera.aspect/1.32,.44,1),above=.195;
  const eye=camera.position.clone(),aim=camera.getWorldDirection(new Vector3());
  const up=MathUtils.smoothstep(camera.rotation.x,.28,1.49);
  aim.multiplyScalar(.82-.235*up).add(eye);
  // Aim above the shoulders at the hatch without orbiting below the waist.
  camera.rotation.x=MathUtils.clamp(camera.rotation.x,-1.03,.055);
  camera.translateZ(back);camera.translateX(side);camera.translateY(above);
  camera.lookAt(aim);
  camera.fov=MathUtils.clamp(72/camera.aspect,61,91)+6*up;
  camera.near=.045;
  return eye.sub(camera.position).dot(camera.getWorldDirection(aim))-.019-.15*up;
}

const probes=[[0,0],[-1,-1],[-1,1],[1,-1],[1,1]];
export function createChase(){
  const eye=new Vector3(),desired=new Vector3(),offset=new Vector3(),boom=new Vector3();
  const probe=new Vector3(),point=new Vector3(),reticle=new Vector2();
  let reach=0,obscured=false,shoulder=0;
  function reset(){reach=0;obscured=false;reticle.set(0,0);}
  function place(camera,s,dt){
    if(!s.external||!wantsThird(s)){reset();return false;}
    eye.copy(camera.position);
    const gun=armed(s);
    const wide=MathUtils.clamp(camera.aspect/1.3,.58,1);
    // Blend into the shooting shoulder so a quick melee attack or a weapon
    // swap doesn't snap the boom. Don't orbit under the feet when looking up.
    shoulder=reach?MathUtils.damp(shoulder,+!!gun,14,dt):+!!gun;
    const distance=2.91-.70*shoulder;
    offset.set((.53+.17*shoulder)*wide,.26-.12*shoulder,0).applyQuaternion(camera.quaternion);
    const pitch=Math.min(.19,camera.rotation.x);
    boom.setFromSphericalCoords(distance,Math.PI/2+pitch,camera.rotation.y);
    offset.add(boom);
    desired.copy(eye).add(offset);
    const length=offset.length();
    let safe=1;
    // Sweep the lens centre and its corners against intact wall columns,
    // destructible cover, moving vehicles and the hull. Leave a soft margin.
    for(const [x,y] of probes){
      probe.set(x*.085,y*.067,0).applyQuaternion(camera.quaternion).add(desired);
      if(!s.range?.run&&probe.y<.11)safe=Math.min(safe,(eye.y-.11)/(eye.y-probe.y));
      const own=traceVehicle(s,eye,probe);
      const scenery=traceRange(s.range,eye,probe,null,true);
      safe=Math.min(safe,own?.t??1,scenery?.t??1);
    }
    const limit=Math.max(0,length*safe-(safe<1?.096:0));
    reach=reach?Math.min(limit,MathUtils.lerp(reach,limit,1-Math.exp(-12*dt))):limit;
    // If there is no shoulder clearance, use the eye until the boom clears.
    // Hysteresis prevents alternating frames in narrow doorways.
    obscured=reach<(obscured?.86:.69);
    if(obscured){reticle.set(0,0);return false;}
    camera.position.addScaledVector(offset,reach/length);
    camera.rotateY(.047);
    camera.rotateX(-.075);
    camera.fov=70-2*shoulder;
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    const target=sightLine(s,gun?s.kit.slots[s.kit.active]:null).contact;
    point.copy(target).project(camera);
    reticle.set(point.x,point.y);
    return true;
  }
  return {place,reset,reticle};
}
