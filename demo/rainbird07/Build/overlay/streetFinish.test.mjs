import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Matrix4,Vector3,Group,ShaderLib,Texture,Raycaster} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {cutFacade} from './src/facadeCut.js';
import {loadModels,geometry} from './src/models.js';
import {buildProp} from './src/oasis.js';
import {masonryDebris} from './src/collapse.js';
import {createRange,strike} from './src/range.js';

test('real cover retains Blender buffers, per-actor damage tint and distinct cloth / wood / steel finishes',async()=>{
  globalThis.__ASSETS__={oasis:readFileSync('../../art/runtime/rainbird07/oasis.glb.gz').toString('base64')};
  try{await loadModels();}finally{delete globalThis.__ASSETS__;}
  const keys=new Set();
  for(const kind of ['sandbags','crate','drum']){
    const body=buildProp(kind).children[0],instance=buildProp(kind).children[0];
    assert.equal(body.geometry,geometry('oasis',kind));
    assert.equal(instance.geometry,body.geometry);
    const m=instance.material.clone(),shader={...ShaderLib.standard,uniforms:{}};
    m.color.setScalar(.43);
    assert.notEqual(m.color.r,body.material.color.r);
    m.onBeforeCompile(shader);
    assert.ok(shader.uniforms.weatherTile?.value.isTexture);
    assert.equal(m.customProgramCacheKey(),body.material.customProgramCacheKey());
    keys.add(m.customProgramCacheKey());
  }
  assert.equal(keys.size,3);
});

test('the lowest broken edge of every resting fragment contacts the street',()=>{
  const root=new Group(),draw=masonryDebris(root);
  const range=createRange(true,false,true),o=range.objects.find(x=>x.kind==='house');
  strike(range,{object:o},{x:o.x+o.sn*o.d/2,y:.83,z:o.z+o.c*o.d/2},'HE');
  draw.break(o,range.events,.1);draw.step(8);
  const mesh=root.getObjectByName('masonry.debris'),p=mesh.geometry.attributes.position;
  assert.ok(mesh.count>0);
  const matrix=new Matrix4(),v=new Vector3();
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);
    let min=Infinity;
    for(let j=0;j<p.count;j++)min=Math.min(min,v.fromBufferAttribute(p,j).applyMatrix4(matrix).y);
    assert.ok(min>=-.007&&min<.005,'resting height '+min);
  }
});

test('a shell cuts the inset door pull with the door, leaving neighbouring copies untouched',async()=>{
  const bytes=readFileSync(new URL('./src/FrontRuins.glb',import.meta.url));
  const loader=new GLTFLoader().register(()=>({
    name:'skip-atlas',loadTexture:()=>Promise.resolve(new Texture())
  }));
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  for(const [name,x] of [['ruin_a',-2+.068*1.03],['ruin_b',1.5+.068*1.56],
    ['ruin_c',2+.068*1.14],['ruin_d',-2+.068*.9]]){
    const house=scene.getObjectByName(name),body=house.clone(),base=new Group();
    base.add(body);
    assert.equal(body.children.length,0);
    const probe=()=>new Raycaster(new Vector3(x,1.04,4),new Vector3(0,0,-1),0,2)
      .intersectObject(body).some(hit=>Math.abs(hit.point.z-2.449)<.002);
    const r=createRange(true,false,true),o=r.objects.find(x=>x.kind==='house');
    assert.ok(probe(),name+' pull is missing');
    const point={x:o.x+o.c*x+o.sn*o.d/2,y:1.04,z:o.z-o.sn*x+o.c*o.d/2};
    strike(r,{object:o},point,'HE');
    cutFacade({body,base},o);
    assert.ok(o.hp>0&&o.breakage);
    assert.equal(probe(),false,name+' pull stayed in the breach');
    assert.notEqual(body.geometry,house.geometry);
    cutFacade({body,base},{...o,breakage:null});
    assert.equal(body.geometry,house.geometry);
    assert.ok(probe(),name+' pull not restored');
  }
});
