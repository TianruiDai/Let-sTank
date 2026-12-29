// Geometry is bundled with the page so local HTML and the WebView never need a file server.
// Keep the parametric version as a fallback for unavailable features or corrupt files.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as skeletonClone} from 'three/addons/utils/SkeletonUtils.js';
const library=new Map(),loader=new GLTFLoader();

export async function loadModels(){
  if(typeof __ASSETS__==='undefined')return;
  await Promise.all(Object.entries(__ASSETS__).map(async ([id,data])=>{
    try{
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const {scene,animations}=await loader.parseAsync(raw,'');
      const nodes=new Map();
      let skinned=false;
      scene.traverse(o=>{if(o.name)nodes.set(o.name,o);if(o.isSkinnedMesh)skinned=true;});
      library.set(id,{root:scene,clips:animations,nodes,skinned});
    }catch(error){console.warn('Using original model for '+id,error);}
  }));
}

export function instantiate(id){
  const asset=library.get(id);
  if(!asset)return null;
  return {root:asset.skinned?skeletonClone(asset.root):asset.root.clone(),clips:asset.clips};
}
export function part(id,name){
  return library.get(id)?.nodes.get(name)?.clone()??null;
}
export function geometry(id,name){
  return library.get(id)?.nodes.get(name)?.geometry;
}
