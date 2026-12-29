import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {glovePair} from '../src/riggedHands.js';

test('exported hand rigs close around objects and articulate the trigger separately',async()=>{
  const buffer=gunzipSync(readFileSync(new URL('../../../art/runtime/hands.glb.gz',import.meta.url)));
  const bytes=buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength);
  const model=await new GLTFLoader().parseAsync(bytes,'');
  const [left,right]=glovePair({root:model.scene,clips:model.animations});
  for(const [hand,side] of [[left,'L'],[right,'R']]){
    const skin=hand.skin.getObjectByName('Glove_'+side);
    assert.equal(skin.skeleton.bones.length,16);
    const reach=(grip,radius)=>{
      hand.bend(grip,radius,0,0,0,0,0);
      hand.skin.updateMatrixWorld(true);
      skin.computeBoundingBox();
      return -skin.boundingBox.min.z;
    };
    const free=reach(0,.07),shell=reach(1,.069),tool=reach(1,.017);
    assert.ok(free>shell+.01&&shell>tool+.01);
    assert.equal(reach(0,.07),free);
  }
  const checkFlex=(pose,bone)=>{
    const q=right.skin.getObjectByName(bone+'_R').quaternion;
    right.bend(1,.019,0,pose,0,0,0);
    const rest=q.clone();
    right.bend(1,.019,0,pose,1,0,0);
    assert.ok(q.angleTo(rest)>.03);
    right.bend(1,.019,0,pose,0,0,0);
    assert.ok(q.angleTo(rest)<1e-6);
  };
  checkFlex('pistol','Index3');
  checkFlex('rifle','Index3');
  checkFlex('button','Thumb3');
});
