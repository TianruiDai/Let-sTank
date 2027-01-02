import * as T from 'three';
import {armed} from './kit.js';
const {smoothstep,clamp}=T.MathUtils;
const duration=2.58;
function available(s){
  const k=s.kit;
  return armed(s)&&!s.thirdPerson&&!k.aiming&&k.aim<.035&&!k.reload&&!k.delay&&
    !s.automatic&&!s.outdoor?.airborne&&!(s.outdoor?.moveSpeed>3.3);
}
// Purely local presentation. No changes to the host snapshots or to firing.
export function inspectWeapon(s){
  if(s.inspection||!available(s)){s.inspection=null;return false;}
  s.inspection={item:s.kit.slots[s.kit.active],elapsed:0,shot:s.kick.hand.count};
  return true;
}
export function updateInspection(s,dt){
  const a=s.inspection;if(!a)return;
  a.elapsed+=dt;
  if(a.elapsed>=duration||!available(s)||a.shot!==s.kick.hand.count||a.item!==s.kit.slots[s.kit.active])s.inspection=null;
}
const orient=new T.Quaternion(),tilt=new T.Euler(0,0,0,'YXZ'),location=new T.Vector3();
export function turnForCheck(s,gun,q,long){
  const a=s.inspection;if(!a)return;
  const t=a.elapsed,blend=smoothstep(t,0,.44)*(1-smoothstep(t,2.16,duration));
  const flip=smoothstep(t,.93,1.65),arc=Math.sin(Math.PI*flip);
  const angle=long?.65:.86;
  const turn=angle*(1-1.72*flip);
  const x=(long?.112:.069)*(1-1.68*flip);
  // Travel around the visible receiver. The support hand is solved afterwards.
  location.set(x,-.081-.042*arc+(long?-.026:.026),long?-.345-.053*arc:-.32-.04*arc);
  orient.setFromEuler(tilt.set(.24+.025*Math.sin(t*5.4)+.09*arc,turn,-.47+.86*flip-.17*arc));
  gun.position.lerp(location,blend);q.slerp(orient,blend);
}

// Three layers use separate time scales. Shot feedback never changes the ray
// used to score that shot. The bolt completes its travel ahead of the wrist.
export const cyclePulse=t=>smoothstep(t,0,.015)*(1-smoothstep(t,.026,.079));
export function viewImpulse(id,seconds){
  const timing={smg:.78,pistol2:1.17,rifle:1.08,r99:.725,ak47:1.04,pulse:.69,forge:1.48,halo:1.13};
  const t=seconds/(timing[id]??1);
  if(t>=.202||t<0)return 0;
  const crest=(.32+.68*smoothstep(t,0,.029))*(1-smoothstep(t,.029,.093));
  const check=.124*smoothstep(t,.07,.105)*(1-smoothstep(t,.105,.195));
  return crest-check;
}

// The sight hood is a physical mesh. Leave the optical path clear while
// lowering. Clip the collimated point to the small eye box when shouldered.
// The Thompson carries the enclosed 1x/2x sight; the R-99 has its own
// dual-pattern 1x window at the receiver rail height.
const reflexSpec={smg:{node:'Thompson_bolt',at:[0,.077,-.045]},
  r99:{node:'r99.bolt',at:[0,.088,-.046]}};
export function reflexLens(gun,type='smg'){
  const spec=reflexSpec[type];
  if(!spec||!gun.getObjectByName(spec.node))return;
  const plate=new T.Mesh(new T.PlaneGeometry(.039,.033),new T.ShaderMaterial({
    uniforms:{lit:{value:0},origin:{value:new T.Vector2()}},
    transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 st;void main(){
      st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 st;uniform float lit;uniform vec2 origin;
      void main(){
        vec2 p=(st-.5-origin)*vec2(1.,.846);
        float r=length(p),fw=clamp(fwidth(r),.001,.032);
        float point=1.-smoothstep(.017-fw*.46,.025+fw*.45,r);
        float glow=.45*exp(-22.*r);
        float power=lit*min(1.,point+glow);
        vec3 glass=vec3(.08,.25,.265)+.15*st.y;
        gl_FragColor=vec4(mix(glass,vec3(1.,.045,.003),min(1.,power*2.6)),.08+.92*power);
        #include <colorspace_fragment>
      }`
  }));
  plate.name=type+'.reflex';plate.position.set(...spec.at);plate.renderOrder=3;
  gun.add(plate);
  const ray=new T.Vector3(),normal=new T.Vector3(),center=new T.Vector3();
  const inverse=new T.Quaternion();
  return function sight(aim){
    const u=plate.material.uniforms;
    u.lit.value=smoothstep(aim,.82,.97);
    if(!u.lit.value)return;
    center.copy(plate.position).applyQuaternion(gun.quaternion).add(gun.position);
    normal.set(0,0,1).applyQuaternion(gun.quaternion);
    ray.set(0,0,center.dot(normal)/Math.max(.1,normal.z)).sub(center).applyQuaternion(inverse.copy(gun.quaternion).invert());
    u.origin.value.set(clamp(ray.x/.039,-1,1),clamp(ray.y/.033,-1,1));
  };
}
