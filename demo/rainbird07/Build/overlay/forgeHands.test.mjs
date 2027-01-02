// Run in the assembled desktop project, beside makeForgeHands.mjs.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {glovePair} from './src/riggedHands.js';
import {finishGloves} from './src/forgeLeather.js';

function unpack(path){
  const raw=gunzipSync(readFileSync(new URL(path,import.meta.url)));
  const end=20+raw.readUInt32LE(12);
  const gltf=JSON.parse(raw.subarray(20,end));
  const bytes=id=>{
    const a=gltf.accessors[id];
    const {byteOffset=0,byteLength}=gltf.bufferViews[a.bufferView];
    return raw.subarray(end+8+byteOffset,end+8+byteOffset+byteLength);
  };
  return {raw,gltf,bytes};
}
const original=unpack('../../art/runtime/rainbird07/hands.glb.gz');
const forge=unpack('./src/ForgeHands.glb.gz');
test('first-person glove replacement keeps every source pivot and pose sample intact',()=>{
  for(const key of ['nodes','scenes','skins','animations']){
    assert.deepEqual(forge.gltf[key],original.gltf[key]);
  }
  const data=[];
  for(const skin of original.gltf.skins)data.push(skin.inverseBindMatrices);
  for(const clip of original.gltf.animations)for(const s of clip.samplers)data.push(s.input,s.output);
  for(const id of new Set(data))assert.deepEqual(forge.bytes(id),original.bytes(id));
});

test('six glove primitives load with complete normals, colours and valid skin weights',async()=>{
  const {raw}=forge;
  const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
  assert.equal(scene.getObjectByName('Glove_R').material.name,'Forge field gloves');
  finishGloves(scene);
  const materials=new Set();
  let vertices=0,meshes=0,skinned=0;
  scene.traverse(o=>{
    if(!o.isMesh)return;
    const {position,normal,color,skinIndex,skinWeight}=o.geometry.attributes;
    meshes++;vertices+=position.count;
    materials.add(o.material);
    assert.equal(normal.count,position.count);
    assert.equal(color.count,position.count);
    assert.equal(color.itemSize,4);
    assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite));
    assert.ok(o.geometry.index.array.every(i=>i<position.count));
    if(!o.isSkinnedMesh)return;
    skinned++;
    assert.equal(skinWeight.count,position.count);
    assert.equal(skinIndex.count,position.count);
    assert.ok(skinIndex.array.every(i=>i<o.skeleton.bones.length));
    for(let i=0;i<position.count;i++){
      const sum=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i);
      assert.ok(Math.abs(1-sum)<.00001);
    }
  });
  assert.equal(meshes,6);
  assert.equal(skinned,4);
  assert.equal(materials.size,1);
  assert.ok(vertices<64000);
});

test('the leather fingertip moves with the trigger and the supporting hand stays planted',async()=>{
  const {raw}=forge;
  const {scene,animations}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
  const [left,right]=glovePair({root:scene,clips:animations});
  for(const [hand,suffix] of [[left,'L'],[right,'R']]){
    const glove=hand.skin.getObjectByName('Glove_'+suffix);
    const {skinIndex,skinWeight}=glove.geometry.attributes;
    const finger=glove.skeleton.bones.findIndex(b=>b.name==='Index3_'+suffix);
    const tips=[];
    for(let v=0;v<skinIndex.count;v++){
      if((skinIndex.getX(v)===finger&&skinWeight.getX(v)>.98)||
         (skinIndex.getY(v)===finger&&skinWeight.getY(v)>.98))tips.push(v);
    }
    assert.ok(tips.length>20);
    for(const hold of ['pistol','rifle']){
      function pose(pull){
        hand.bend(1,.019,0,hold,pull);
        hand.skin.updateMatrixWorld(true);
        return tips.map(v=>glove.getVertexPosition(v,new Vector3()));
      }
      const released=pose(0);
      const travel=pull=>Math.max(...pose(pull).map((p,i)=>p.distanceTo(released[i])));
      assert.ok(hand===right?travel(1)>.001:travel(1)<1e-6);
      assert.ok(travel(0)<1e-6);
    }
  }
});

test('both gloves retain opaque knuckle shells and inset webbing at the wrist',async()=>{
  const {raw}=forge;
  const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
  finishGloves(scene);
  for(const side of ['L','R']){
    for(const [part,code] of [['Glove',8],['Strap',7],['Sleeve',7]]){
      const mesh=scene.getObjectByName(part+'_'+side);
      const {color,position}=mesh.geometry.attributes;
      assert.equal(mesh.material.transparent,false);
      const samples=[];
      for(let i=0;i<color.count;i++)if(Math.round(32*(1-color.getW(i)))===code)samples.push(i);
      assert.ok(samples.length>100,part+' '+side);
      const depth=samples.map(i=>position.getZ(i));
      assert.ok(Math.max(...depth)-Math.min(...depth)>.01);
    }
  }
});
