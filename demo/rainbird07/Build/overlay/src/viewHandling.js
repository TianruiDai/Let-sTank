import * as T from 'three';
const {damp,smoothstep,clamp}=T.MathUtils;

// Secondary movement is applied to the common weapon/hand frame before IK.
// All translations are eye-space metres. The sights stay on the simulation
// axis at full ADS. Ground travel, not a held key, drives the stock.
export function handling(){
  const tilt=new T.Euler(0,0,0,'YXZ'),q=new T.Quaternion();
  let last,px,pz,air=false,pace=0,run=0,lean=0,duck=0,hang=0,land=0,
      stroke=0,speedLag=0,course=0,phase=0;
  return function move(gun,orientation,s,pose,dt,aim,exchange,lift,long){
    const v=s.outdoor||{},d=pose.stride||0,jump=!!v.airborne;
    const delta=d-last;
    const reset=!(delta>=0&&delta<3.1&&dt>0&&dt<.22);
    last=d;
    if(reset){
      pace=run=lean=hang=land=stroke=speedLag=course=0;
      air=jump;duck=+(!!v.crouched);px=v.x;pz=v.z;
    }
    dt=clamp(dt,0,.12);
    const speed=reset?0:Math.min(6,delta/(4*dt)),yaw=v.yaw||0;
    const side=((v.x-px)*Math.cos(yaw)+(v.z-pz)*Math.sin(yaw))||0;
    px=v.x;pz=v.z;
    if(air&&!jump)land=1;
    air=jump;
    hang=damp(hang,+jump,12,dt);
    land=damp(land,0,14,dt);
    stroke=damp(stroke,land,35,dt);
    const crouch=+(!!(pose.crouched??v.crouched));
    duck=damp(duck,crouch,12,dt);
    lean=damp(lean,dt?clamp(side/(dt*3.1),-1,1):0,10,dt);
    pace=damp(pace,jump?0:smoothstep(speed,.15,2),12,dt);
    course=damp(course,speed,23,dt);
    speedLag=damp(speedLag,course,7,dt);
    const accel=(course-speedLag)*.24;
    const ready=!s.kit.aiming&&!s.kit.kick&&!crouch&&!jump;
    run=damp(run,ready?smoothstep(speed,2.97,4.45):0,ready?9:23,dt);
    if(!reset&&!jump)phase+=delta*(1.06+.31*duck-.24*run);
    const swing=Math.sin(phase)*pace,bounce=Math.sin(phase*2-.6)*pace;
    const rest=(1-aim)*(1-exchange)*lift;
    const settle=stroke*1.06+.38*(crouch-duck);
    gun.position.x+=rest*(-.021*lean-.046*run+.011*swing);
    gun.position.y+=rest*(-.057*run-.045*settle+.015*hang-.016*accel+.008*bounce);
    gun.position.z+=rest*(.057*run+.023*hang+.032*accel-.008*bounce);
    tilt.set(rest*(-.105*run-.081*settle-.048*accel+.065*hang+.016*bounce),
      rest*((long?.29:.39)*run+.028*lean+.023*swing),
      rest*(-.22*run+.077*lean-.09*hang+.037*swing-.05*duck));
    orientation.premultiply(q.setFromEuler(tilt));
  };
}

// Emissive flame with a hot core, asymmetric jets and a diffuse aureole.
// Only one transparent draw, independent of screen resolution or MSAA.
export function muzzleBloom(){
  const mat=new T.ShaderMaterial({
    uniforms:{strength:{value:1}},transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,side:T.DoubleSide,toneMapped:false,
    vertexShader:`varying vec2 st;
      void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float strength;varying vec2 st;
      void main(){
        float r=length(st),a=atan(st.y,st.x+.00001);
        float jet=pow(.5+.5*sin(a*5.+r*.57),7.)*(.66+.34*cos(3.*a+1.));
        float c=exp(-r*19.)*1.7+exp(-r*5.)*.62;
        float t=(1.-smoothstep(.06,.18+.63*jet,r))*(.62+.38*sin(17.*a+12.*r));
        vec3 hot=mix(vec3(1.,.32,.042),vec3(1.,.95,.69),smoothstep(.08,.68,c));
        gl_FragColor=vec4(hot,min(1.,(c+t)*strength)*(1.-smoothstep(.66,1.,r)));
        #include <colorspace_fragment>
      }`
  });
  mat.forceSinglePass=true;
  const flare=new T.Mesh(new T.PlaneGeometry(.38,.38),mat);
  flare.name='muzzle.flame';
  return flare;
}
