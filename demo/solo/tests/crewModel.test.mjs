import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene} from 'three';
import {loadModels,instantiate} from '../src/models.js';
import {createPerformer} from '../src/gestures.js';
import {expressions} from '../src/expressions.js';

test('the bundled crewman animates each Q gesture independently of the portrait',async()=>{
  const bytes=await readFile(new URL('../../../art/runtime/crew.glb.gz',import.meta.url));
  globalThis.__ASSETS__={crew:bytes.toString('base64')};
  try{await loadModels();}finally{delete globalThis.__ASSETS__;}
  const {clips}=instantiate('crew');
  assert.deepEqual(clips.map(c=>c.name).sort(),expressions.map(([name])=>name).sort());
  const actor=createPerformer(new Scene()),portrait=createPerformer(new Scene());
  const skin=actor.root.getObjectByProperty('isSkinnedMesh',true);
  const preview=portrait.root.getObjectByProperty('isSkinnedMesh',true);
  assert.ok(skin&&preview);
  assert.notEqual(skin.skeleton,preview.skeleton);
  const pose=(mesh,filter)=>mesh.skeleton.bones.filter(b=>filter.test(b.name))
    .flatMap(b=>[...b.position,...b.quaternion,...b.scale]).map(x=>Math.round(x*1e4)).join();
  const faces=new Set(),arms=new Set();
  portrait('wink',1);
  const held=pose(preview,/./),rest=pose(skin,/./);
  for(const clip of clips){
    assert.ok(clip.validate()&&Math.abs(clip.duration-3)<.001);
    actor(clip.name,0);
    assert.equal(pose(skin,/./),rest,clip.name+" should start at rest");
    for(let frame=0;frame<=12;frame++){
      actor(clip.name,frame/4);
      actor.root.updateMatrixWorld(true);
      skin.computeBoundingBox();
      const {min,max}=skin.boundingBox;
      assert.ok(Math.abs(min.y)<.01&&max.y>1.7&&max.y<2.1,clip.name+' must keep a foot on the ground');
      assert.ok(min.x>-.91&&max.x<.91&&min.z>-1&&max.z<1);
      if(frame===4){
        faces.add(pose(skin,/^(Eye|Lid|Tear|Brow|Pout|Jaw|Gasp|Smile)/));
        arms.add(pose(skin,/^(Sleeve|Glove|Fingers|Thumb)/));
      }
    }
    assert.equal(pose(skin,/./),rest,clip.name+' should settle back to rest');
    assert.equal(pose(preview,/./),held,'playing a gesture must leave the wheel preview alone');
  }
  assert.equal(faces.size,expressions.length);
  assert.equal(arms.size,expressions.length);
});
