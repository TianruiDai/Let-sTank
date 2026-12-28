import * as T from 'three';
import {crewRig} from './crewman.js';

// One small transparent 3D view for the wheel and its reaction badge. Nothing
// is allocated until the player actually uses the wheel for the first time.
export function createPortrait(canvas){
  let render;
  return function draw(mood,t){
    if(!render)render=setup(canvas);
    render(mood,t);
  };
}

function setup(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setSize(360,360,false);
  renderer.setClearColor(0x000000,0);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-.64,.64,.64,-.64,.01,6);
  camera.position.set(0,.739,3);
  const key=new T.DirectionalLight(0xfff0d8,2.28);
  key.position.set(-.8,1.7,2.5);
  const rim=new T.DirectionalLight(0xffd066,3.16);
  rim.position.set(1.2,1.1,-2);
  scene.add(new T.HemisphereLight(0xfffdfc,0xffd0b3,1.83),key,rim);
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  const groups=[];
  // One ordinary mesh per visible joint; no instance buffer for the portrait.
  function pool(geo,count){
    const meshes=Array.from({length:count},()=>{
      const obj=new T.Mesh(geo,mat);obj.matrixAutoUpdate=false;
      obj.frustumCulled=false;scene.add(obj);return obj;
    });
    let index=0;
    groups.push(()=>{index=0;for(const mesh of meshes)mesh.visible=false;});
    return m=>{
      const mesh=meshes[index++];mesh.matrix.copy(m);mesh.matrixWorldNeedsUpdate=true;mesh.visible=true;
    };
  }
  const pose=crewRig(pool,1,true),base=new T.Matrix4();
  return function paint(mood,t){
    for(const hide of groups)hide();
    base.makeRotationY(.068+.06*Math.sin(t*1.9));
    pose(base,t,mood);
    renderer.render(scene,camera);
  };
}
