// All gun assemblies share one Blender library. Strip each preview offset,
// keep the local grip anchor and preserve the animator's component names.
// GLTFLoader owns the geometry. The clones only own their local transforms.
import {part} from './models.js';

const rigs={
  pistol:['M1911','sidearm','frame','slide','magazine'],
  pistol2:['Eagle','sidearm.heavy','frame','slide','magazine'],
  smg:['Thompson','smg','body','magazine'],
  rifle:['Scout','rifle','body','bolt']
};

export function weaponModel(type){
  const rig=rigs[type];
  if(!Array.isArray(rig))return null;
  const [node,name,...pieces]=rig,root=part('guns',node);
  if(!root)return null;
  root.name=name;
  root.position.set(0,0,0);
  for(const id of pieces){
    const mesh=root.getObjectByName(node+'_'+id);
    if(!mesh?.isMesh)return null;
    mesh.name=name.split('.')[0]+'.'+id;
  }
  return root;
}
