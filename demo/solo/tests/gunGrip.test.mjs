import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3,Quaternion,Group,PerspectiveCamera} from 'three';
import {withPreviewHands} from '../src/models.js';
import {buildArms} from '../src/arms.js';
import {createKit,reloadPeriod} from '../src/kit.js';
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
          const [front,rear]=type==='rifle'?[-.239,-.193]:[-.287,-.260];
          assert.ok(knuckle.y<-.025&&knuckle.z>front&&knuckle.z<rear);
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

// Exercise the shipping crew even without the optional avatar bundle.
// All distances are in the unscaled first-person frame.
for(const file of ['runtime/hands','local/hands','local/miyabiHands','local/kokoroHands','local/tideHands','local/ceobeHands']){
  const source=new URL('../../../art/'+file+'.glb.gz',import.meta.url);
  test(file+' maintains bent elbows during draw, reload, aim and swapping guns',
    {skip:file.startsWith('local/')&&!existsSync(source)},async()=>{
      globalThis.self=globalThis;
      globalThis.createImageBitmap=async()=>({width:1,height:1});
      const data=gunzipSync(readFileSync(source));
      const asset=await new GLTFLoader().parseAsync(
        data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
      const camera=new PerspectiveCamera(76,1.78,.021,20);
      const draw=withPreviewHands(asset,null,()=>buildArms(camera,()=>new Group()));
      const k=createKit(),s={external:true,time:0,hp:100,seat:0,kit:k,
        kick:{hand:{count:0,pitch:0,yaw:0}},outdoor:{x:0,y:1.59,z:0,yaw:0,pitch:0}};
      k.active=0;
      const wrists=['L','R'].map(id=>camera.getObjectByName('Sleeve_'+id).position);
      const shoulder=[new Vector3(),new Vector3(.181,-.192,.039)];
      for(const aspect of [1.78,.72])for(const item of ['smg','pistol','rifle','pistol2']){
        const long=item==='smg'||item==='rifle';
        shoulder[0].set(-.129,-.167,long?-.099:-.026);
        camera.aspect=aspect;k.slots[0]=item;
        const before=wrists.map(w=>w.clone());
        for(let n=0;n<38;n++){
          k.aim=n<19?0:n<25?(n-19)/6*(item==='rifle'?.7:1):0;
          k.reload=n<26?0:(37-n)/11*reloadPeriod(k);
          s.time+=1/60;draw(s,1/60,s.outdoor);
          if(!n&&before[0].length()){
            for(let j=0;j<2;j++)assert.ok(before[j].distanceTo(wrists[j])<.043,'first swap step');
          }
          for(let j=0;j<2;j++){
            const span=wrists[j].distanceTo(shoulder[j]);
            assert.ok(span<.54,item+' reach '+span+' frame '+n);
          }
          if(long&&n===18)assert.ok(wrists[0].z>-.58,'support wrist stays behind fore-end');
        }
      }
    });
}
