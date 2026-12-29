import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3,Quaternion} from 'three';
import {glovePair} from '../src/riggedHands.js';
import {gunGrip} from '../src/gunGrip.js';

for(const id of ['hands','ceobeHands','tideHands','kokoroHands','miyabiHands']){
  const file=new URL('../../../art/local/'+id+'.glb.gz',import.meta.url);
  test(id+' places both hands in receiver space and isolates the trigger finger',{skip:!existsSync(file)},async()=>{
    globalThis.self=globalThis;
    globalThis.createImageBitmap=async()=>({width:1,height:1});
    const data=gunzipSync(readFileSync(file));
    const {scene:root,animations:clips}=await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
    const pair=glovePair({root,clips}),grips=gunGrip(pair);
    for(const type of ['pistol','pistol2','smg','rifle']){
      for(const [i,hand] of pair.entries()){
        const q=new Quaternion(),p=new Vector3();
        const long=type==='smg'||type==='rifle';
        const radius=(i?.019:.031)+(type==='pistol2'?.004:0);
        grips.mount(type,i,p,q,1);
        hand.skin.position.set((i?1:-1)*(.019+radius),0,0);
        const point=joint=>hand.skin.getObjectByName('B'+((i?138:90)+joint))
          .getWorldPosition(new Vector3()).applyQuaternion(q).add(p);
        const pose=kick=>{
          hand.bend(1,radius,0,type,kick);
          grips.curl(type,i,1,kick);
          root.updateMatrixWorld(true);
        };
        pose(0);
        const knuckle=point(13),index=point(11),ring=point(20);
        assert.ok(Number.isFinite(knuckle.length()));
        if(i){
          assert.ok(knuckle.x>.023&&knuckle.x<.039);
          assert.ok(index.y>-.037&&index.y<-.008,type+' index height '+index.y);
          assert.ok(index.z<-.027&&index.z>-.072,type+' index depth '+index.z);
        }else if(long){
          assert.ok(knuckle.y<-.025&&knuckle.z<-.26);
          assert.ok(point(8).x<-.026&&point(15).x>.026);
        }else{
          assert.ok(knuckle.x<-.032&&point(16).x>.019);
        }
        pose(1);
        assert.ok(point(20).distanceTo(ring)<1e-6);
        if(i)assert.ok(point(11).distanceTo(index)>.001);
        else assert.ok(point(11).distanceTo(index)<1e-6);
      }
    }
  });
}
