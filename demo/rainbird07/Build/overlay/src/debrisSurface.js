// Fixed in fragment coordinates so soot and grain turn with the plank.
// The noise texture is already shared by the street and the smoke renderer.
import * as T from 'three';
import {turbulence} from './frontEffects.js';
import {contactGrade} from './terrainPose.js';

export function debrisSurface(){
  const paint=new T.MeshLambertMaterial({flatShading:true});
  paint.onBeforeCompile=s=>{
    s.uniforms.sootMap={value:turbulence()};
    s.vertexShader='varying vec3 facePoint; varying vec2 patternOffset;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        facePoint=position;
        patternOffset=fract(instanceColor.rb*129.34+instanceColor.gg*47.72);`);
    s.fragmentShader='uniform sampler2D sootMap; varying vec3 facePoint; varying vec2 patternOffset;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 localFace=facePoint.xz+facePoint.y*vec2(.43,.86);
        float scratch=texture2D(sootMap,patternOffset+localFace*vec2(.49,2.97)).r;
        float ash=texture2D(sootMap,patternOffset*2.3+localFace*.84).r;
        float flake=smoothstep(.38,.5,abs(facePoint.x))*smoothstep(.58,.87,scratch);
        diffuseColor.rgb*=.34+.49*scratch+.32*ash;
        diffuseColor.rgb+=vec3(.046,.029,.018)*flake;`);
  };
  return paint;
}

// Wet paving uses a reflector, so ordinary shadow maps don't darken the
// ground beneath loose objects. Reuse the parent's instance buffer; no
// CPU tracking or extra per-frame uploads for resting fragments.
export function contactLayer(mesh,terrain=false){
  const shade=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    defines:terrain?{LOCAL_GRADE:1}:{},
    vertexShader:`
      #ifdef LOCAL_GRADE
      attribute vec3 groundPlane;
      #else
      const vec3 groundPlane=vec3(0.);
      #endif
      varying vec2 uv2d; varying float opacityAtGround;
      void main(){
        vec3 centre=instanceMatrix[3].xyz;
        vec2 x=instanceMatrix[0].xz,z=instanceMatrix[2].xz;
        float gap=max(0.,centre.y-groundPlane.y-.5*abs(instanceMatrix[1].y));
        float spread=.116+min(.22,gap);
        x*=1.+spread/max(.02,length(x));
        z*=1.+spread/max(.02,length(z));
        vec2 p=centre.xz+x*position.x+z*position.y;
        opacityAtGround=.57*(1.-smoothstep(0.,.53,gap));
        uv2d=position.xy*2.;
        float floorY=groundPlane.y+dot(groundPlane.xz,p-centre.xz);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,floorY+.009,p.y,1.);
      }`,
    fragmentShader:`
      varying vec2 uv2d; varying float opacityAtGround;
      void main(){
        vec2 d=smoothstep(vec2(.16),vec2(1.),abs(uv2d));
        gl_FragColor=vec4(.036,.033,.03,(1.-d.x)*(1.-d.y)*opacityAtGround);
      }`
  });
  const plane=new T.InstancedMesh(new T.PlaneGeometry(),shade,0);
  plane.name='debris.contact';plane.frustumCulled=false;
  plane.instanceMatrix=mesh.instanceMatrix;
  plane.userData.nonBlocking=true;plane.raycast=()=>{};
  if(terrain){
    const levels=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*3),3);
    plane.geometry.setAttribute('groundPlane',levels);
  }
  mesh.add(plane);
  return plane;
}

// The flat modes share the original instance transforms. Only newly placed
// or still-moving fragments on Northbank need a separate tangent plane.
const up=new T.Vector3(0,1,0),normal=new T.Vector3(),q=new T.Quaternion();
export function groundFragment(plane,i,pose){
  const {x,y,z}=pose.position;
  const grade=contactGrade(x,z);
  plane.geometry.attributes.groundPlane.setXYZ(i,grade.x,grade.y,grade.z);
  normal.set(-grade.x,1,-grade.z).normalize();
  pose.quaternion.premultiply(q.setFromUnitVectors(up,normal));
  pose.position.y=grade.y+(y-grade.y)/normal.y;
  pose.updateMatrix();
}
