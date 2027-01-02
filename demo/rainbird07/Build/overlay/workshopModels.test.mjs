import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadModels,instantiate,portable,geometry} from './src/models.js';
import {Workshop} from './src/toolFinish.js';
import {weaponModel} from './src/weaponModel.js';
import {refitCabin} from './src/refit.js';

const file=(pack,k)=>read('../../art/runtime/'+pack+'/'+k+'.glb.gz');
globalThis.__ASSETS__=Object.fromEntries(['guns','items','cabin'].map(k=>[k,
  file(k==='guns'?'frontline':'rainbird07',k).toString('base64')]));
await loadModels();

test('Forge uses authored finishes across four independent working rigs',()=>{
  const kinds=new Set();
  let n=0;
  for(const key of ['pistol','pistol2','rifle','smg']){
    const gun=weaponModel(key);
    assert.ok(gun,key);
    gun.traverse(o=>{
      if(!o.isMesh)return;
      const g=o.geometry,ids=g.getAttribute('_treatment');
      assert.equal(ids.count,g.getAttribute('position').count);
      assert.equal(o.material.defines.FORGE_TREATMENT,1);
      const ix=g.index.array;
      for(let i=0;i<ix.length;i+=3){
        const k=ids.getX(ix[i]);kinds.add(k);
        assert.equal(ids.getX(ix[i+1]),k);
        assert.equal(ids.getX(ix[i+2]),k);
      }
      n++;
    });
  }
  assert.equal(n,11);assert.deepEqual([...kinds].sort(),[0,1,2,3,4,5,6,7]);
});

test('case and cap share an uninterrupted profile with the right in-hand pivot',()=>{
  const parts={};
  for(const type of ['AP','HE']){
    const model=portable(type);
    model.updateMatrixWorld(true);
    const cell=model.getObjectByName(type+'_cell'),cap=model.getObjectByName(type+'_cap');
    const a=new T.Box3().setFromObject(cell,true),b=new T.Box3().setFromObject(cap,true);
    assert.equal(cell.material.mode,1);assert.equal(cap.material.mode,2);
    assert.ok(a.max.y+.00001>=b.min.y);
    assert.ok(Math.abs(a.min.y)<.00001&&Math.abs(b.max.y-.5)<.002);
    parts[type]=cap.geometry.getAttribute('color').array;
    const holder=new T.Group();
    holder.userData.interact='slot0';holder.add(model);
    refitCabin(holder);
    assert.equal(cell.geometry,geometry('items',type+'_cell'));
    assert.ok(cell.material instanceof Workshop);
    assert.equal(cell.material.clone().mode,1);
  }
  assert.notDeepEqual(parts.AP.slice(294,297),parts.HE.slice(294,297));
});

test('all 84 Unity equipment and station batches retain original local transforms and supported buffers',async()=>{
  let checked=0;
  for(const pack of ['items','cabin']){
    const raw=gunzipSync(file('frontline',pack));
    const doc=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)));
    for(const a of doc.accessors)assert.ok([5121,5123,5126].includes(a.componentType));
    const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),'');
    const source=instantiate(pack).root;
    scene.traverse(o=>{
      if(!o.isMesh)return;
      const original=source.getObjectByName(o.name);
      assert.ok(original&&o.matrix.equals(original.matrix),o.name);
      const g=o.geometry,positions=g.getAttribute('position');
      assert.equal(g.getAttribute('color').count,positions.count);
      assert.equal(g.getAttribute('normal').count,positions.count);
      assert.ok(g.index.array.every(i=>i<positions.count));
      assert.ok(positions.array.every(Number.isFinite));
      if(/^Station_slot[0-3]_[12]$/.test(o.name)){
        assert.ok(Math.abs(g.boundingBox.min.y-.23)<.0001&&g.boundingBox.max.y<.735);
      }else{
        original.geometry.computeBoundingBox();
        assert.ok(g.boundingBox.min.distanceTo(original.geometry.boundingBox.min)<.00001);
        assert.ok(g.boundingBox.max.distanceTo(original.geometry.boundingBox.max)<.00001);
      }
      checked++;
    });
  }
  assert.equal(checked,84);
});
