import {finishItems} from './toolFinish.js';
import {cannonGeometry,detailStation} from './chamber.js';
import {finishGloves} from './forgeLeather.js';
import {Enamel} from './enamel.js';
import {finishArmoury} from './armouryFinish.js';
import {Group} from 'three';
import {adaptCrewCry} from './crewCry.js';
import {cast,member,handId} from './cast.js';
// Geometry is bundled with the page so local HTML and the WebView never need a file server.
// Keep the parametric version as a fallback for unavailable features or corrupt files.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as skeletonClone} from 'three/addons/utils/SkeletonUtils.js';
const library=new Map(),loader=new GLTFLoader();

// A saved choice is valid only when both the body and its view model exist.
// Asset keys are fixed here. A network message never becomes a URL.
let selected='player';
export const handModel=handId;
export const canSelect=id=>!!member(id)&&library.has(id)&&library.has(handId(id));
export function getCharacter(){
  if(canSelect(selected))return selected;
  return cast.find(c=>canSelect(c.id))?.id??cast.find(c=>library.has(c.id))?.id??'crew';
}
export function selectCharacter(id){
  if(!canSelect(id))return false;
  selected=id;
  return true;
}

export async function loadModels(){
  if(typeof __ASSETS__==='undefined')return;
  await Promise.all(Object.entries(__ASSETS__).map(async ([id,data])=>{
    try{
      // Game exports use non-executable data blocks. Drop source strings as
      // they are consumed. Standalone tools can also supply inline base64.
      const tag=data[0]==='#'?document.getElementById(data.slice(1)):null;
      const encoded=tag?tag.textContent:data;
      tag?.remove();
      let bytes;
      if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(encoded);
      else{
        const binary=atob(encoded);
        bytes=new Uint8Array(binary.length);
        for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
      }
      const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const {scene,animations}=await loader.parseAsync(raw,'');
      if(id==='hands'&&scene.getObjectByName('Glove_R')?.material.name==='Forge field gloves')finishGloves(scene);
      else if(id==='hands'||id==='guns')finishArmoury(scene,id==='hands');
      if(id==='items')finishItems(scene);
      if(id==='oasis'||id==='cabin'){
        const seen=new Set();
        scene.traverse(o=>{
          const c=o.geometry?.attributes.color;
          if(!c||seen.has(c))return;
          seen.add(c);
          for(let i=0;i<c.count;i++){
            const r=c.getX(i),g=c.getY(i),b=c.getZ(i);
            const l=.018+.255*Math.pow(.22*r+.68*g+.1*b,.67);
            if(id==='cabin'&&r>.72&&g<.36)c.setXYZ(i,.45,.125,.021);
            else if(id==='cabin'&&b>.73&&g>.44&&r<.4)c.setXYZ(i,.43,.37,.227);
            else if(r>b*1.55)c.setXYZ(i,l*1.21,l*.86,l*.49);
            else if(b>r*1.33)c.setXYZ(i,l*.69,l*.75,l*.68);
            else c.setXYZ(i,l*.94,l,l*.83);
          }
          c.needsUpdate=true;
        });
      }
      // The stock artist's preview has a solid receiver AND a capped
      // cradle. Substitute the four working parts before registering pivots
      // so the turntable, refit and fallback share the same opening.
      if(id==='cabin')scene.traverse(o=>{
        if(o.isMesh)o.geometry=cannonGeometry(o.name)??detailStation(o.name,o.geometry);
      });
      if(id==='crew')adaptCrewCry({scene,animations});
      if(['crew','oasis'].includes(id)){
        const paint=new Enamel();
        scene.traverse(o=>{if(o.isMesh&&o.geometry.attributes.color)o.material=paint;});
      }
      const nodes=new Map();
      let skinned=false;
      scene.traverse(o=>{if(o.name)nodes.set(o.name,o);if(o.isSkinnedMesh)skinned=true;});
      library.set(id,{root:scene,clips:animations,nodes,skinned});
    }catch(error){console.warn('Using original model for '+id,error);}
  }));
}

// The standalone turntable already decoded this pair of hands. Let the
// view model clone it without loading a body or changing the saved player.
export function withPreviewHands({scene,animations},guns,build){
  const id=handId(getCharacter()),previous=library.get(id),weapons=library.get('guns');
  library.set(id,{root:scene,clips:animations,skinned:true});
  if(guns)library.set('guns',{nodes:new Map(guns.scene.children.map(o=>[o.name,o]))});
  try{return build();}
  finally{
    if(previous)library.set(id,previous);else library.delete(id);
    if(weapons)library.set('guns',weapons);else library.delete('guns');
  }
}

// Read-only pose curves can be sampled by any camera or replica.
export function modelClips(id){return library.get(id)?.clips;}
export function hasModel(id){return library.has(id);}
export function instantiate(id){
  const asset=library.get(id);
  if(!asset)return null;
  const root=asset.skinned?skeletonClone(asset.root):asset.root.clone();
  if(member(id)){
    // The PMX meshes all use skin 0. Reuse one bone texture within each
    // clone, never between players. Animated bounds must not hide a sleeve.
    let shared;
    root.traverse(o=>{
      if(!o.isSkinnedMesh)return;
      o.frustumCulled=false;
      shared??=o.skeleton;
      if(o.skeleton.bones.length===shared.bones.length&&
         o.skeleton.bones.every((b,i)=>b===shared.bones[i]))o.skeleton=shared;
    });
  }
  return {root,clips:asset.clips};
}
export function part(id,name){
  return library.get(id)?.nodes.get(name)?.clone()??null;
}
export function geometry(id,name){
  return library.get(id)?.nodes.get(name)?.geometry;
}

// Preview offsets live on the root. The gameplay parent still owns its
// deck/hand origin and can be moved without overwriting these corrections.
export function portable(id){
  const model=part('items',id);
  if(!model)return null;
  const anchor=new Group();anchor.name=id==='knife'?'crew.knife':'item.'+id;
  anchor.add(model);
  model.position.set(0,0,0);
  if(id==='knife'){
    // Local -Z edge to +Y in the hand frame. Turn the broad side out.
    model.rotation.set(Math.PI/2,0,Math.PI/2);
  }else if(id==='canA'||id==='canB'){
    model.rotation.y=Math.PI;model.position.y=.2755;
    model.getObjectByName(id+'_cap').name='can.cap';
    anchor.userData.spout=[-.084,.279,0];
  }else model.position.y=id==='wrench'?.149:.194;
  return anchor;
}
