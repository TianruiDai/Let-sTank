import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Vector3} from 'three';
import {glovePair} from '../src/riggedHands.js';

// Compare matching cut edges in world space after skinning. An identical
// rest mesh alone does not detect a detached sleeve when the wrist turns.
function ring(mesh){
  const points=new Map(),position=mesh.geometry.attributes.position;
  for(let i=0;i<position.count;i++){
    const p=new Vector3().fromBufferAttribute(position,i);
    if(Math.abs(p.clone().applyQuaternion(mesh.parent.quaternion).z)<.00001){
      points.set(p.toArray().join(),i);
    }
  }
  return points;
}
function world(mesh,i){
  return mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld);
}

for(const name of ['hands','ceobeHands','tideHands','kokoroHands','miyabiHands']){
  const file=new URL('../../../art/local/'+name+'.glb.gz',import.meta.url);
  test(name+' keeps both wrist seams closed and fingertips around the cartridge',{skip:!existsSync(file)},async()=>{
    globalThis.self=globalThis;
    globalThis.createImageBitmap=async()=>({width:1,height:1});
    const data=gunzipSync(readFileSync(file));
    const {scene:root,animations:clips}=await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
    const pair=glovePair({root,clips});
    for(const [index,hand] of pair.entries()){
      const side=index?'R':'L';
      const a=hand.skin.getObjectByName('Glove_'+side);
      const b=hand.sleeve.getObjectByName('Forearm_'+side);
      const skin=ring(a),sleeve=ring(b);
      const points=[...skin].filter(([id])=>sleeve.has(id));
      assert.ok(points.length>35,side+' wrist lacks a continuous edge');
      // In the unscaled wrist frame, measure the minor and major
      // diameters independently. Equal circumferences can hide a pinch.
      const bounds=new Box3(),glove=a.geometry.attributes,arm=b.geometry.attributes;
      for(const [id,ia] of points){
        bounds.expandByPoint(new Vector3().fromBufferAttribute(glove.position,ia)
          .applyQuaternion(a.parent.quaternion));
        const tint=new Vector3().fromBufferAttribute(glove.color,ia);
        const cuff=arm.color?new Vector3().fromBufferAttribute(arm.color,sleeve.get(id)):new Vector3(1,1,1);
        assert.ok(tint.distanceTo(cuff)<.001,side+' visible color break at the seam');
      }
      const size=bounds.getSize(new Vector3());
      assert.ok(size.x>.029&&size.x<.044&&size.y>.039&&size.y<.062,side+' wrist size out of range');
      const colors=glove.color.array;
      assert.ok(colors.every(v=>v>.4&&v<=1),side+' invalid skin gradients');
      assert.ok(colors.some(v=>v<.92),side+' missing knuckle shading');
      hand.sleeve.position.set(0,-.010,.067);
      const poses=[[1,.069],[1,.019,0,'rifle',1],[0,.07,1],[1,.024,0,'drive',.3],[0,.04,0,0,0,-.09]];
      for(const [i,pose] of poses.entries()){
        hand.bend(...pose);
        hand.fit(new Vector3(.5,-1,i%2?-.35:.75),i%2?2.3:1);
        root.updateMatrixWorld(true);
        for(const [id,ia] of points){
          const gap=world(a,ia).distanceTo(world(b,sleeve.get(id)));
          assert.ok(gap<.000025,side+' pose '+i+' wrist gap '+gap);
        }
      }
      // In the local item frame the shell runs along +Y. The case radius
      // tapers from 66 mm to 59 mm, with a 69 mm flange.
      hand.bend(1,.069);
      hand.skin.position.set((index?1:-1)*.088,0,hand.skin.userData.shellInset);
      root.updateMatrixWorld(true);
      for(const tip of [8,12,16,20,24]){
        const bone=hand.skin.getObjectByName('B'+((index?138:90)+tip));
        const p=bone.getWorldPosition(new Vector3());
        const distance=Math.hypot(p.x,p.z);
        assert.ok(distance>.064&&distance<.077,side+' fingertip '+tip+' radius '+distance);
      }
    }
  });
}
