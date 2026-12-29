import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {Matrix4,PerspectiveCamera,Scene,Vector3} from 'three';
import {cast} from '../src/cast.js';
import {crewMates} from '../src/crewMates.js';
import {createPlayerPose} from '../src/playerPose.js';
import {loadModels,instantiate} from '../src/models.js';

const guns=['pistol','pistol2','smg','rifle'];
const poses=[
  {aim:1},{walk:1,run:1},{walk:1,crouch:1},{aim:1,kick:1},
  {walk:1,reload:.5},{aim:1,walk:1,reload:.23,kick:.4}
];
const close=(a,b)=>Math.abs(a-b)<1e-5;

// Sample the real instanced segments in the torso frame. The parent scales
// differ between standing and crouching, and should not scale the bone test.
test('classic crew keep fixed sleeve lengths and left grip on the support side',()=>{
  const scene=new Scene(),cam=new PerspectiveCamera(),draw=crewMates(scene,false);
  cam.position.set(0,1.4,3);
  const m={id:'test',name:'test',hp:100,seat:0,external:true,character:'crew',emote:'idle',
    outdoor:{x:0,y:1.59,z:0,yaw:0,pitch:0}};
  const s={time:0,x:0,z:0,yaw:0,external:true,seat:0,mates:[m]};
  const frame=()=>{s.time+=1/30;draw(s,1/30,cam);};
  frame();
  const batches=scene.getObjectByName('crew.mates').children.filter(o=>o.isInstancedMesh);
  const torso=batches.find(b=>b.count===1&&b.geometry.type!=='CircleGeometry');
  const inv=new Matrix4();
  for(const gun of guns)for(const p of poses)for(const pitch of [-1,0,1]){
    Object.assign(m,{gun,aim:p.aim||0,reload:p.reload||0,shot:!!p.kick,crouched:!!p.crouch});
    m.outdoor.pitch=pitch;
    frame();
    torso.getMatrixAt(0,inv);inv.invert();
    const hands=[];
    for(const i of [0,1]){
      const parts=batches.filter(b=>b.count===2).map(b=>{
        const mat=new Matrix4();b.getMatrixAt(i,mat);mat.premultiply(inv);
        return [new Vector3().setFromMatrixPosition(mat),new Vector3(0,1,0).applyMatrix4(mat)];
      });
      const [a,b]=parts.find(([start])=>close(start.y,.374)&&close(Math.abs(start.x),.286));
      const [,c]=parts.find(([start])=>start.distanceTo(b)<1e-5);
      assert.ok(close(a.distanceTo(b),.304)&&close(b.distanceTo(c),.342));
      assert.ok(a.distanceTo(c)<.602);
      hands.push(c);
    }
    assert.ok(hands[1].x>hands[0].x+.07);
  }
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
for(const {id} of cast)test(id+' keeps both elbows bent across all firearms',{skip:!assets[id]},()=>{
  const {root}=instantiate(id),pose=createPlayerPose(root);
  const at=i=>root.getObjectByName('B'+i).getWorldPosition(new Vector3());
  const arms=[74,122].map(i=>{
    const a=at(i),b=at(i+7),c=at(i+16);
    return {i,upper:a.distanceTo(b),lower:b.distanceTo(c)};
  });
  for(const held of guns)for(const state of poses)for(const pitch of [-1,-.35,0,.35,1]){
    pose({held,pitch,time:2,stride:1.2,...state});
    for(const {i,upper,lower} of arms){
      const a=at(i),b=at(i+7),c=at(i+16);
      assert.ok(close(a.distanceTo(b),upper)&&close(b.distanceTo(c),lower));
      assert.ok(a.distanceTo(c)<.93*(upper+lower),held+' elbow reserve');
    }
  }
});
