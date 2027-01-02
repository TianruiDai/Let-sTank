import * as T from 'three';

// The AK-47's laser is a world-perspective beam from the handguard module
// to the same yaw/pitch axis the hitscan shot uses. It lives in camera
// space, so recoil visibly walks the dot off the reticle while firing and
// footfall sway carries it with the shot. It does not depend on renderer
// state or on the rifle's CSS optic layer.
const RANGE=52;
export function laserSight(parent){
  const positions=new Float32Array(6);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  const beam=new T.Line(geometry,new T.LineBasicMaterial({
    color:0xff321c,transparent:true,opacity:0,blending:T.AdditiveBlending,
    depthTest:false,depthWrite:false,toneMapped:false,fog:false
  }));
  beam.name='ak47.laser.beam';beam.frustumCulled=false;beam.renderOrder=9;
  beam.visible=false;parent.add(beam);
  const dot=new T.Mesh(new T.PlaneGeometry(.82,.82),new T.ShaderMaterial({
    uniforms:{opacity:{value:0}},
    transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,
    toneMapped:false,side:T.DoubleSide,
    vertexShader:`varying vec2 st;void main(){
      st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 st;uniform float opacity;
      void main(){
        vec2 p=st*2.-1.;
        float r=length(p);
        float core=1.-smoothstep(.07,.20,r);
        float glow=exp(-r*r*9.)*.50;
        gl_FragColor=vec4(1.,.19,.07,clamp(core+glow,0.,1.)*opacity);
        #include <colorspace_fragment>
      }`
  }));
  dot.name='ak47.laser.dot';dot.position.set(0,0,-RANGE);
  dot.renderOrder=10;dot.visible=false;parent.add(dot);
  const start=new T.Vector3();
  return function update(aim,startInView,viewRotation,axis){
    const alpha=T.MathUtils.smoothstep(aim,.52,.96);
    beam.visible=dot.visible=alpha>.002;
    if(!beam.visible)return;
    start.copy(startInView).applyQuaternion(viewRotation);
    const yaw=axis?.yaw||0,pitch=axis?.pitch||0;
    const x=Math.sin(yaw)*RANGE,y=Math.tan(pitch)*RANGE;
    positions[0]=start.x;positions[1]=start.y;positions[2]=start.z;
    positions[3]=x;positions[4]=y;positions[5]=-RANGE;
    geometry.attributes.position.needsUpdate=true;
    dot.position.set(x,y,-RANGE);
    beam.material.opacity=alpha*.92;
    dot.material.uniforms.opacity.value=alpha;
  };
}
