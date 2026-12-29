import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {glovePair,bindFingerPoses} from '../src/riggedHands.js';

for(const id of ['hands','ceobeHands','tideHands','kokoroHands','miyabiHands']){
  const file=new URL('../../../art/local/'+id+'.glb.gz',import.meta.url);
  test(id+' relaxed fan, tool wrap and finger spacing',{skip:!existsSync(file)},async()=>{
    globalThis.self=globalThis;
    globalThis.createImageBitmap=async()=>({width:1,height:1});
    const data=gunzipSync(readFileSync(file));
    const {scene:root,animations:clips}=await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
    const fingers=bindFingerPoses(root,clips);
    assert.ok(fingers);
    for(const [i,{skin,bend}] of glovePair({root,clips}).entries()){
      const bone=k=>skin.getObjectByName('B'+((i?138:90)+k));
      const point=k=>bone(k).getWorldPosition(new Vector3());
      // The full-body driver follows breath and gait without disturbing
      // wrist IK or changing a weapon grip.
      const wrist=bone(0).quaternion.clone();
      fingers('',0,0,.85);
      const idle=bone(10).quaternion.clone();
      fingers('',0,0,2.1);
      assert.ok(bone(10).quaternion.angleTo(idle)>.01,'breathing');
      fingers('',0,0,.85,{walk:1,run:1,stride:1});
      assert.ok(bone(10).quaternion.angleTo(idle)>.03,'running');
      assert.ok(wrist.angleTo(bone(0).quaternion)<.001);
      fingers('rifle',0,0,1);
      const gun=bone(10).quaternion.clone();
      fingers('rifle',0,0,2,{walk:1,run:1,stride:2});
      assert.ok(gun.angleTo(bone(10).quaternion)<.001);
      const reach=[];
      for(const flex of [-.09,0,.09]){
        bend(0,.069,0,0,0,flex);
        root.updateMatrixWorld(true);
        const tips=[12,16,20,24].map(point);
        // Project along the thumb axis. Crossing or widely spread fingers
        // make a relaxed palm read as a claw in the first-person camera.
        if(!flex)for(let j=1;j<tips.length;j++){
          const gap=tips[j-1].y-tips[j].y;
          assert.ok(gap>.010&&gap<.024,'idle gap '+gap);
        }
        reach.push(tips.map(p=>p.distanceTo(point(0))));
      }
      for(let j=0;j<4;j++){
        assert.ok(reach[0][j]>reach[1][j]&&reach[1][j]>reach[2][j],'open / rest / curl');
      }
      for(const radius of [.017,.021]){
        bend(1,radius);
        skin.position.set((i?1:-1)*(radius+.019),0,skin.userData.shellInset+.009);
        root.updateMatrixWorld(true);
        for(const index of [12,16,20,24]){
          const p=point(index),gap=Math.hypot(p.x,p.z)-radius;
          assert.ok(gap>.002&&gap<.014,'handle clearance '+index+' '+gap);
        }
      }
    }
  });
}
