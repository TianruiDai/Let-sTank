// Body-relative arms for walking. Values are metres in the unscaled eye
// frame. The wrist, rather than a knuckle, is the anchor for an empty hand.
import {Vector3,Euler,MathUtils} from 'three';
import {hullScale} from './scale.js';
const {clamp,damp,smoothstep}=MathUtils;
const {sin,cos}=Math;

export function armMotion(){
  const joint=new Vector3(),euler=new Euler(0,0,0,'YXZ');
  let stride=0,pace=0,run=0,look=0,hover=0,preparation=0,jump=0,duck=0;
  let last=0,source,initialized=false;
  function update(s,v,pose,dt){
    const raw=pose.stride||0;
    if(!initialized||source!==s.external||raw<last){
      source=s.external;last=raw;stride=pace=run=hover=preparation=jump=duck=0;
      look=v.pitch||0;initialized=true;
    }
    const distance=Math.max(0,raw-last)/(s.external?4:7.5*hullScale);
    last=raw;
    const speed=dt>0?distance/dt:0;
    const ground=!v.airborne;
    const amount=smoothstep(speed,.025,s.external?1.7:.84);
    const crouched=pose.crouched??v.crouched;
    const sprint=crouched?0:smoothstep(speed,s.external?2.91:1.14,s.external?4.52:1.8);
    pace=damp(pace,ground?amount:0,12,dt);
    run=damp(run,ground?sprint:0,9,dt);
    jump=damp(jump,ground?0:1,10,dt);
    duck=damp(duck,crouched?1:0,9,dt);
    // Advance by actual travel. Slow steps have shorter strides. Do not
    // accumulate a sprint cycle while pushing against a wall or jumping.
    if(ground)stride+=Math.min(distance*(4.68-1.47*run+1.64*duck),dt*13);
    look=damp(look,v.pitch||0,12,dt);
    const canReach=!s.external&&!s.holding&&!pose.item&&!s.work&&ground;
    // A passing reticle shouldn't make both arms flinch. First turn the
    // wrist, then reach with the index finger if the target stays in focus.
    preparation=damp(preparation,canReach&&pose.reach?1:0,canReach&&pose.reach?8:14,dt);
    hover=damp(hover,smoothstep(preparation,.42,.93)*(1-.8*pace),14,dt);
  }
  function free(side,p,q,s,camera,swayX,swayY,occupied){
    const t=s.time||0,right=side>0;
    const breathe=sin(2.06*t+.65*side);
    const forward=side*pace*sin(stride),lift=side*pace*sin(stride-.48);
    const ready=right?hover:0;
    const down=smoothstep(-look,.12,1.18),up=smoothstep(look,.03,.89);
    const margin=clamp(camera.aspect/1.68,.52,1);
    // A lowered off hand trails the dominant hand. The wrists alternate in
    // depth and pitch as the elbows swing. No mirror-symmetric floating palms.
    const height=(right?.974:1.25)+.094*up-.229*down-.033*duck
      -.026*pace-.032*run-(.104+.183*run)*lift-.093*jump
      -.19*ready+.116*occupied-.018*breathe;
    const half=.243+.008*side;
    const depth=half/Math.tan(camera.fov*Math.PI/360)+.03*forward+.036*run*forward
      +.058*ready+.013*jump+.005*cos(1.54*t+side)+.082*(1-margin);
    const width=side*margin*((right?.244:.283)-.020*forward-.043*run*lift
      -.059*ready+.022*jump+.005*sin(1.6*t+side));
    const pitch=(right?.19:.077)+.037*down+.1*lift+.092*run*forward+.028*ready
      +.046*jump+.016*breathe;
    const yaw=side*((right?.36:.29)-.09*forward-.054*ready+.030*sin(1.9*t+side));
    const roll=side*((right?1.52:1.43)-.15*ready-.18*run-.083*lift-.14*jump+.043*breathe);
    q.setFromEuler(euler.set(pitch,yaw,roll));
    p.set(width+swayX,-half*height+swayY,-depth)
      .sub(joint.set(.039*side,-.010,.067).applyQuaternion(q));
    return clamp(.074+.005*side+.006*breathe+.022*run-.018*jump-.004*ready,-.075,.09);
  }
  return {update,free,reset(){initialized=false;},get reach(){return hover;}};
}

// A pole below and outside the shoulder selects the elbow on the two-link
// solution circle. Extend only the part of the sleeve beyond the cuff to
// the edge of the picture. Neither the wrist nor the prop socket moves.
export function elbowSolver(side){
  const axis=new Vector3(),pole=new Vector3();
  const shoulder=new Vector3(.181*side,-.192,.039);
  const upper=.294,lower=.256;
  return (wrist,out,sidearm=false,long=false)=>{
    // A braced stance advances the support shoulder and draws the
    // shooting elbow behind the receiver. Keep the butt tucked in.
    const armed=long||sidearm;
    shoulder.set(.181*side,-.192,.039);
    if(armed&&side<0)shoulder.set(-.129,-.167,long?-.099:-.026);
    axis.subVectors(shoulder,wrist);
    const d=Math.max(.00001,axis.length());
    axis.multiplyScalar(1/d);
    const along=clamp((d*d+lower*lower-upper*upper)/(2*d),.02,lower);
    const height=Math.sqrt(Math.max(0,lower*lower-along*along));
    pole.set(.57*side,-1,.12);
    pole.addScaledVector(axis,-axis.dot(pole)).normalize();
    out.copy(axis).multiplyScalar(along).addScaledVector(pole,height);
    // At the very end of a reach the shoulder alone would pull the sleeve
    // up across the image. Keep a soft drop as the arm straightens.
    const reach=smoothstep(d,.41,.71);
    out.y-=.10*reach;
    // Spread the elbows on high two-handed lifts so the wrists and
    // forearms cradle the load without covering the centre of the view.
    const raised=smoothstep(wrist.y,-.15,.08);
    out.x+=side*(.034+.093*raised)*reach;
    // A two-handed pistol stance folds the support elbow farther out.
    // This controls the sleeve only. Both palms stay locked to the grip.
    if(sidearm)out.x+=side*(side<0?.081:.056);
    if(armed){
      // Keep the support elbow flexed below the stock. Roll the upper
      // arm down as a magazine comes up into the field of view.
      const cradle=long&&side<0;
      out.y-=.028+.068*raised+(cradle?.041:0);
      if(cradle)out.x+=.018;
      out.z=Math.max(out.z,.056);
      // The wrist guide has 286 mm of cloth at scale 1. Its 350 mm
      // reference vector maps 388 mm here to a maximum of 317 mm.
      return out.setLength(.388);
    }
    out.z=Math.max(out.z,.061);
    out.normalize();
    const endDepth=clamp((-.025-wrist.z)/Math.max(.12,out.z),.34,.90);
    const endBottom=out.y<-.18?Math.max(.34,(wrist.y+.53)/-out.y):.9;
    return out.multiplyScalar(Math.min(endDepth+.035,endBottom));
  };
}
