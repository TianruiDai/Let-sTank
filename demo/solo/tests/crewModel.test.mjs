import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Scene,Vector3} from 'three';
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
  const bone=name=>skin.skeleton.getBoneByName(name).getWorldPosition(new Vector3());
  const faces=new Set(),arms=new Set();
  portrait('wink',1);
  const held=pose(preview,/./),rest=pose(skin,/./);
  for(const clip of clips){
    assert.ok(clip.validate()&&Math.abs(clip.duration-3)<.001);
    actor(clip.name,0);
    assert.equal(pose(skin,/./),rest,clip.name+" should start at rest");
    const sad=clip.name==='sad',fps=sad?36:4;
    for(let frame=0;frame<=3*fps;frame++){
      const t=frame/fps;
      actor(clip.name,t);
      actor.root.updateMatrixWorld(true);
      skin.computeBoundingBox();
      const {min,max}=skin.boundingBox;
      assert.ok(Math.abs(min.y)<.01,clip.name+' ground contact at '+t+'s was '+min.y);
      assert.ok(max.y>(sad?1.48:1.7)&&max.y<2.1);
      if(sad&&t>=.75&&t<=2.33){
        const hip=bone('Pelvis');
        assert.ok(hip.y<.19&&max.y<1.65,'sad must sit on the ground');
        for(const side of ['L','R']){
          const thigh=bone('Thigh'+side),knee=bone('Shin'+side),boot=bone('Boot'+side);
          assert.ok(knee.z>hip.z+.18&&boot.z<knee.z-.09,'shins fold behind the knees');
          assert.ok(Math.abs(boot.x)>Math.abs(knee.x)+.14,'boots stay outside');
          assert.ok(Math.abs(knee.distanceTo(thigh)-.2204)<.001);
          assert.ok(Math.abs(boot.distanceTo(knee)-.2254)<.001);
          if(t>=.95&&t<=2){
            assert.ok(bone('Glove'+side).distanceTo(bone('Eye'+side))<.35,'both palms reach the face');
          }
        }
      }
      assert.ok(min.x>-.91&&max.x<.91&&min.z>-1&&max.z<1);
      if(t===1){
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
