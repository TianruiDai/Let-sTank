import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {cast} from '../src/cast.js';
import {cryTiming} from '../src/cry.js';
import {createPlayerPose} from '../src/playerPose.js';
import {instantiate,loadModels} from '../src/models.js';

test('the three sobs sit within the grounded part of the gesture and fade out before standing',()=>{
  for(const t of [0,.05,3]){
    for(const value of Object.values(cryTiming(t)))assert.ok(Math.abs(value)<1e-7);
  }
  for(const t of [.92,1.33,1.84]){
    const {cry,gasp,seat}=cryTiming(t);
    assert.equal(seat,1);assert.equal(cry,1);assert.ok(gasp>.75);
  }
  assert.equal(cryTiming(2.4).cry,0);
});

const assets={};
for(const {id} of cast){
  const path=new URL('../../../art/local/'+id+'.glb.gz',import.meta.url);
  if(existsSync(path))assets[id]=readFileSync(path).toString('base64');
}
if(Object.keys(assets).length){
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  globalThis.__ASSETS__=assets;
  await loadModels();
  delete globalThis.__ASSETS__;
}

for(const {id} of cast)test(id+' folds both legs, sobs and rises without snapping or leaving drops behind',
  {skip:!assets[id]},()=>{
  const {root,clips}=instantiate(id),pose=createPlayerPose(root);
  const tracked=[2,17,24,34,39,44,54,59,90,105,138,153];
  const nodes=new Map(tracked.map(i=>[i,root.getObjectByName('B'+i)]));
  const point=i=>nodes.get(i).getWorldPosition(new Vector3());
  const sample=t=>{
    pose({mood:'sad',elapsed:t,time:t});
    return new Map(tracked.map(i=>[i,point(i)]));
  };
  const middle=sample(1.5);
  const tears=root.getObjectByName('crew.tears');
  assert.ok(tears?.visible);
  assert.equal(tears.children.length,10);
  assert.ok(middle.get(17).y<.8);
  for(const [a,e,w,s] of [[24,34,39,1],[44,54,59,-1]]){
    const hip=middle.get(a),knee=middle.get(e),ankle=middle.get(w);
    assert.ok(hip.y<.16&&knee.y<.1&&ankle.y<.1);
    assert.ok(knee.z-hip.z>.34&&knee.z-ankle.z>.32);
    assert.ok(s*(ankle.x-knee.x)>.17);
  }
  for(const w of [90,138])assert.ok(middle.get(w).distanceTo(middle.get(17))<.225);
  const sad=clips.find(c=>c.name==='sad');
  const rootMotion=sad.tracks.find(t=>t.name==='B2.position');
  assert.ok(rootMotion&&rootMotion.values[1]-rootMotion.values[3*30+1]>.8,'editable copy sits too');
  let previous=sample(0);
  assert.equal(tears.visible,false);
  for(let frame=1;frame<=180;frame++){
    const current=sample(frame/60);
    for(const i of tracked){
      const step=previous.get(i).distanceTo(current.get(i));
      assert.ok(step<(i===2?.055:.085),'B'+i+' moved '+step+'m on frame '+frame);
      if(frame===90)assert.ok(middle.get(i).distanceTo(current.get(i))<1e-6,'late join');
    }
    previous=current;
  }
  assert.equal(tears.visible,false);
  pose({time:3});
  for(const i of tracked)assert.ok(point(i).distanceTo(previous.get(i))<1e-6,'returns to rest');
  sample(1.2);
  pose({time:1.21,held:'rifle'});
  assert.equal(tears.visible,false);
});
