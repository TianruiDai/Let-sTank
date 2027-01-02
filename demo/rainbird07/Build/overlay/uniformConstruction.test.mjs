// Exercise the *shipped* parts, including the alpha-coded material surfaces.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

async function load(name){
  const raw=gunzipSync(readFileSync(new URL('./src/'+name+'.glb.gz',import.meta.url)));
  const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
  return scene;
}
const crew=await load('fieldCrew'),hands=await load('ForgeHands');
function extent(scene,name,code,axis){
  const {color,position}=scene.getObjectByName(name).geometry.attributes;
  const values=[];
  for(let i=0;i<color.count;i++)if(Math.round(32*(1-color.getW(i)))===code)
    values.push(position.getComponent(i,axis));
  assert.ok(values.length,name+' has no surface '+code);
  return Math.max(...values)-Math.min(...values);
}

test('both uniforms carry the fitted rain cover and folded field roll on the existing joints',()=>{
  for(const team of ['patrol','sentinel']){
    assert.ok(extent(crew,team+'Head',9,1)>.07);
    assert.ok(extent(crew,team+'Jacket',9,0)>.26);
    assert.ok(extent(crew,team+'Cuff',3,2)>.12);
  }
});
test('the two first-person wrist keepers span the strap, fixed to the hand',()=>{
  for(const side of ['L','R']){
    const part='Strap_'+side;
    assert.ok(extent(hands,part,2,2)>.027);
    const {skinIndex,skinWeight}=hands.getObjectByName(part).geometry.attributes;
    for(let i=0;i<skinIndex.count;i++){
      assert.equal(skinIndex.getX(i),0);
      assert.equal(skinWeight.getX(i),1);
    }
  }
});
test('keep the current draw count and full-detail geometry budgets',()=>{
  for(const [scene,parts,limit] of [[crew,18,204122],[hands,6,64000]]){
    let count=0,vertices=0;
    scene.traverse(o=>{
      if(!o.isMesh)return;
      count++;
      vertices+=o.geometry.attributes.position.count;
      assert.ok(!o.geometry.groups.length);
    });
    assert.equal(count,parts);
    assert.ok(vertices<=limit,vertices+' vertices, budget '+limit);
  }
});
