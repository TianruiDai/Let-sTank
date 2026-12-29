import * as T from 'three';
import {createPerformer} from './gestures.js';

// One small transparent 3D view for the expression wheel. Nothing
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
  camera.position.set(0,1.397,3);
  const key=new T.DirectionalLight(0xfff0d8,2.28);
  key.position.set(-.8,1.7,2.5);
  const rim=new T.DirectionalLight(0xffd066,3.16);
  rim.position.set(1.2,1.1,-2);
  scene.add(new T.HemisphereLight(0xfffdfc,0xffd0b3,1.83),key,rim);
  const actor=createPerformer(scene);
  return function paint(mood,t){
    // Sample the held part of each three-second gesture, so the emote is
    // readable even as the wheel selection changes rapidly.
    actor.root.rotation.y=.068+.06*Math.sin(t*1.9);
    actor(mood,.99+.22*Math.sin(t*3.2),t);
    renderer.render(scene,camera);
  };
}
