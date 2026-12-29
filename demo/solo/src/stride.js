// Leg geometry comes from each bind pose, in character-local metres.
// A positive forward vector points down +Z; the avatar's right is -X.
import {Vector3,Quaternion,MathUtils} from 'three';
const {sin,cos,sqrt,abs,max,min}=Math;
const {clamp}=MathUtils;
const vec=()=>new Vector3(),q=()=>new Quaternion();
const X=new Vector3(1,0,0),Y=new Vector3(0,1,0);
const sq=x=>x*x;

export function createStride(joints,unit){
  const legs=[];
  const axis=vec(),pole=vec(),knee=vec(),ankle=vec(),rotation=q(),parent=q(),sole=q();
  for(const sign of [-1,1]){
    // Some garments bind to the MMD proxy and some to the "D" chain.
    const chains=[];
    for(const [a,e,w] of sign>0?[[24,34,39],[63,64,65]]:[[44,54,59],[67,68,69]]){
      if(!joints[a]||!joints[e]||!joints[w])continue;
      const upper=joints[e].position.clone().divideScalar(unit);
      const lower=joints[w].position.clone().divideScalar(unit);
      const rest=upper.clone().add(lower);
      const thigh=upper.length(),shin=lower.length();
      if(thigh*shin<.001)continue;
      chains.push({a,e,w,rest,thigh,shin,upper:upper.normalize(),lower:lower.normalize()});
    }
    if(chains.length)legs.push({sign,chains,shift:vec()});
  }
  function solve(chain,leg,drop,back,sway){
    const {a,e,w,rest,thigh,shin,upper,lower}=chain;
    axis.addVectors(rest,leg.shift);
    axis.x-=sway;axis.y+=drop;axis.z-=back;
    const reach=clamp(axis.length(),abs(thigh-shin)+.001,thigh+shin-.00001);
    axis.normalize();
    // The knee tracks a little outside its toe, opening the stance as the
    // hips go back. The heel can lift independently of the knee.
    pole.set(leg.knee,0,1).addScaledVector(axis,-axis.z-axis.x*leg.knee).normalize();
    const along=(sq(reach)+sq(thigh)-sq(shin))/(2*reach);
    knee.copy(axis).multiplyScalar(along).addScaledVector(pole,sqrt(max(0,sq(thigh)-sq(along))));
    ankle.copy(axis).multiplyScalar(reach).sub(knee).normalize();
    rotation.setFromUnitVectors(upper,knee.normalize());
    joints[a].quaternion.copy(rotation);
    parent.copy(rotation).invert();
    rotation.setFromUnitVectors(lower,ankle);
    joints[e].quaternion.multiplyQuaternions(parent,rotation);
    sole.setFromAxisAngle(Y,leg.yaw).multiply(parent.setFromAxisAngle(X,leg.roll));
    joints[w].quaternion.copy(rotation).invert().multiply(sole);
  }
  return function stridePose(center,{stride,walk,run,crouch,forward,strafe,jump,dip,seat,armed}){
    const h=seat?0:crouch;
    const s=sin(stride),c=cos(stride);
    const airborne=seat?0:jump;
    const step=walk*(1-.73*airborne);
    const width=.303+.107*run-.103*h;
    const sway=step*c*(.026-.011*run+.012*h);
    const back=seat?-.046:-.141*h-.026*step-.024*run*step-.02*armed;
    const idle=seat?.337:.36*h+.032*armed*(1-h)+.105*airborne+dip;
    // A minimum hip bend and a double-frequency rise and fall keep knees
    // away from the straight-leg singularity even at full extension.
    let drop=idle+step*(.033+.038*s*s+.038*run+.014*run*c*c)*(1-.46*h);
    for(const leg of legs){
      const sign=leg.sign;
      const swing=max(0,-sign*c);
      const phase=step*s*sign*(.77+.23*s*s);
      const cross=phase*strafe*.262;
      // A shuffle alternates feet along staggered lanes. On the recovery
      // phase the trailing foot meets the other without crossing its ankle.
      const lateral=sign*cross<0?cross/(1+abs(cross)*15):cross*.83;
      const move=-phase*width;
      leg.shift.set(
        sign*(.032*h+.012*step+.019*armed+.036*!!seat)+lateral,
        step*(.119+.124*run-.051*h)*swing*swing+airborne*(sign<0?.145:.057),
        seat?.327:move*forward+.085*sign*strafe*step+.036*sign*h-.041*h+.049*sign*armed*(1-step)+airborne*(sign<0?-.156:.126)
      );
      leg.knee=sign*(.068+.203*h+.114*!!seat)+lateral*.88;
      leg.yaw=sign*(.061*step+.162*h+.091*armed)-.24*strafe*step;
      leg.roll=step*swing*swing*(.174+.41*run)*(.5+.5*s*sign)*forward+.24*airborne;
      const {rest,thigh,shin}=leg.chains[0];
      const horizontal=sq(rest.x+leg.shift.x-sway)+sq(rest.z+leg.shift.z-back);
      const need=-rest.y-leg.shift.y-sqrt(max(.001,sq(thigh+shin-.0015)-horizontal));
      drop=max(drop,need*min(1,walk*4+armed+crouch+airborne+dip*4));
    }
    for(const leg of legs)for(const chain of leg.chains)solve(chain,leg,drop,back,sway);
    center.x+=sway*unit;
    center.y-=drop*unit;
    center.z+=back*unit;
  };
}
