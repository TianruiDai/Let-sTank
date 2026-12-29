import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {loadModels,instantiate} from '../src/models.js';
import {createPlayerPose} from '../src/playerPose.js';

// Only the original user's local build includes the converted characters.
const profiles={ceobe:[777,40],tide:[777,40],kokoro:[876,20],miyabi:[446,19]};
const assets={};
for(const id in profiles){
  const file=new URL('../../../art/local/'+id+'.glb.gz',import.meta.url);
  if(existsSync(file))assets[id]=readFileSync(file).toString('base64');
}
if(Object.keys(assets).length){
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  globalThis.__ASSETS__=assets;
  await loadModels();
  delete globalThis.__ASSETS__;
}
for(const [character,[bones,targets]] of Object.entries(profiles)){
  const skip=!assets[character];
  test(character+' keeps the PMX joints, skin weights and facial targets after simplification',{skip},()=>{
    const {root}=instantiate(character);
    const rig=root.getObjectByName('Face').skeleton;
    assert.equal(rig.bones.length,bones);
    assert.equal(new Set(rig.bones.map(b=>b.userData.pmx)).size,bones);
    for(const [i,label] of [[17,'頭'],[90,'左手首'],[103,'左中指１'],[138,'右手首'],[151,'右中指１']]){
      assert.equal(rig.bones[i].userData.label,label);
      assert.equal(rig.bones[i].name,'B'+i);
    }
    const morphs=new Set();
    let count=0;
    root.traverse(o=>{
      if(!o.isSkinnedMesh)return;
      assert.equal(o.skeleton,rig);
      assert.ok(o.material.map);
      for(const name in o.morphTargetDictionary)morphs.add(name);
      const {skinWeight,skinIndex,position}=o.geometry.attributes;
      count+=o.geometry.index.count/3;
      assert.ok(o.geometry.index.array.every(i=>i<position.count));
      assert.ok(skinIndex.array.every(i=>i<rig.bones.length));
      for(let i=0;i<position.count;i++){
        const total=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i);
        assert.ok(Math.abs(1-total)<1e-5);
      }
    });
    assert.ok(count>0&&count<110000,'expected the simplified in-game body');
    assert.equal(morphs.size,targets);
  });

  test(character+' players can gesture and move independently',{skip},()=>{
    const a=instantiate(character).root,b=instantiate(character).root;
    const act=createPlayerPose(a),move=createPlayerPose(b);
    const point=(root,i)=>root.getObjectByName('B'+i).getWorldPosition(new Vector3());
    const weight=(root,i)=>{
      const face=root.getObjectByName('Face');
      return face.morphTargetInfluences[face.morphTargetDictionary['M'+i]];
    };
    move();
    const standing=point(b,17),feet=point(b,65);
    for(const [mood,id] of Object.entries({happy:1,salute:33,angry:36,shock:7,sad:34,wink:2})){
      act({mood,time:1,elapsed:1});
      assert.ok(weight(a,id)>.45&&weight(b,id)===0);
      if(mood==='salute')assert.ok(point(a,138).y>standing.y-.05);
    }
    for(const state of [{seat:1},{crouch:1}]){
      move(state);
      assert.ok(point(b,17).y<standing.y-.3);
      assert.ok(Math.abs(point(b,65).y-feet.y)<.07);
    }
    move({walk:1,stride:1,held:'rifle'});
    assert.ok(point(b,69).z-point(b,65).z>.4);
    assert.ok(point(b,90).z-point(b,138).z>.13);
    assert.equal(weight(a,2),1);
  });
}
