import * as T from './node_modules/three/build/three.module.js';
import {loadModels} from './src/models.js';
import {readFileSync as read} from 'node:fs';
import {battlefield} from './src/battlefield.js';
import {createRange} from './src/range.js';
import assert from 'node:assert/strict';
const ctx=new Proxy({measureText:s=>({width:s.length*12})},{get:(o,k)=>o[k]??(()=>ctx)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.Path2D=class{moveTo(){}lineTo(){}closePath(){}};
globalThis.__ASSETS__=Object.fromEntries(['oasis','opposition'].map(k=>[k,read('../../art/runtime/rainbird07/'+k+'.glb.gz').toString('base64')]));
for(const [id,name] of [['crew','fieldCrew'],['opposition','FieldEnemy']])
  __ASSETS__[id]=read('./src/'+name+'.glb.gz').toString('base64');
__ASSETS__.guns=read('../../art/runtime/frontline/guns.glb.gz').toString('base64');
await loadModels();
for(const drill of [true,false]){
 const world=new T.Scene(),battle=battlefield(world),range=createRange(true,drill),s={time:1,range};
 const cam=new T.PerspectiveCamera(drill?76:71,16/9,.035,635);
 cam.position.set(0,1.59,0);cam.updateMatrixWorld(true);const frustum=new T.Frustum().setFromProjectionMatrix(cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse));
 const count=()=>{
  world.updateMatrixWorld(true);let all=0,framed=0,bank=0,framedBank=0;
  world.traverseVisible(o=>{
    if(!o.isMesh)return;
    const count=((o.geometry.index?.count??o.geometry.attributes.position.count)/3)*(o.isInstancedMesh?o.count:1);
    assert(Number.isFinite(count));
    const inside=frustum.intersectsObject(o);
    all+=count;if(inside)framed+=count;
    // Count the actual soldier subtrees across material and shader revisions.
    let owner=o;
    while(owner&&owner.name!=='axis.soldier')owner=owner.parent;
    if(owner&&o.geometry.hasAttribute('color')){
      bank+=count;if(inside)framedBank+=count;
      const g=o.geometry;
      assert(g.attributes.color.count===g.attributes.position.count);
      for(const att of Object.values(g.attributes)){assert(!att.isInterleavedBufferAttribute);}
    }
  });
  return {all,framed,bank,framedBank};
 };
 battle(s);
 const full=count();console.time('first LOD');battle(s,cam);console.timeEnd('first LOD');
 const reduced=count();console.log(drill?'practice':'africa',full,reduced,'bank ratio',reduced.bank/full.bank);
 assert(full.bank>0&&reduced.bank>0&&reduced.bank<full.bank);
 const all=world.children[0],pick=all.getObjectByName('axis.soldier').children.find(o=>o.isMesh&&o.name!=='axis.shadow');
 cam.position.copy(pick.parent.position);cam.position.y=1.59;battle(s,cam);const restored=pick.geometry;
 cam.position.z+=42;battle(s,cam);assert(pick.geometry!==restored);
 s.kit={aiming:true};battle(s,cam);assert(pick.geometry===restored);console.log('full detail regained in focus');
}
