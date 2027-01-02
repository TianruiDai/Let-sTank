import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,PerspectiveCamera,Vector3} from 'three';
import {loadModels} from './src/models.js';
import {buildArms} from './src/arms.js';
import {createSim} from './src/sim.js';
import {roundPose} from './src/loadingStroke.js';

globalThis.__ASSETS__={hands:readFileSync(new URL('./src/ForgeHands.glb.gz',import.meta.url)).toString('base64')};
await loadModels();
test('loader releases the cup, seats the round and pulls clear before the slide rises',()=>{
  const sim=createSim();sim.reset(true,true,false);
  const s=sim.s,camera=new PerspectiveCamera(88,16/9,.021,18);
  const hold=buildArms(camera,()=>new Group()),hand=camera.getObjectByName('Glove_R');
  const base=new Vector3(),dir=new Vector3(),point=new Vector3();
  for(const [type,yaw] of [['AP',.41],['HE',-.38]]){
    const v={x:-.71*Math.tan(yaw),y:1.36,z:.8,yaw,pitch:-.17};
    Object.assign(s,{work:'load',seat:0,holding:type,external:false});
    camera.position.copy(v);camera.rotation.set(v.pitch,-yaw,0,'YXZ');
    const inverse=camera.quaternion.clone().invert();
    for(const progress of [.38,.48,.54,.68,.8,.92,.97]){
      s.progress=progress;
      const {blend,push}=roundPose(progress,0,0,base,dir),primer=base.z;
      base.sub(camera.position).applyQuaternion(inverse);dir.applyQuaternion(inverse);
      hold(s,1/60,v,{item:type,base,dir,blend,push});camera.updateMatrixWorld(true);
      let nearest=Infinity,radius=Infinity,minZ=Infinity;
      for(let i=0;i<hand.geometry.attributes.position.count;i++){
        hand.getVertexPosition(i,point).applyMatrix4(hand.matrixWorld);
        const r=Math.hypot(point.x,point.y-1.24);
        minZ=Math.min(minZ,point.z);
        if(point.z<primer-.002)radius=Math.min(radius,r);
        if(r<.06)nearest=Math.min(nearest,point.z-primer);
      }
      assert.ok(radius>.063,'glove intersects casing at '+progress+' radius '+radius);
      if(push>=.2&&push<.90)assert.ok(nearest>-.002&&nearest<.005,'palm gap '+nearest);
      if(push===1)assert.ok(minZ>.19,'glove inside slide on release '+minZ);
    }
  }
});
