import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3,Box3} from 'three';
import {loadModels} from './src/models.js';
import {buildAxis} from './src/axis.js';
import {poseAxis} from './src/axisMotion.js';
import {createSim} from './src/sim.js';
import {enterEscape,touches,traceRange} from './src/range.js';
import {startOpposition,stepOpposition} from './src/opposition.js';
import {applyRange,captureRange} from './src/crewRange.js';
import {heightAt} from './src/escapeMap.js';

globalThis.__ASSETS__={crew:readFileSync(new URL('./src/fieldCrew.glb.gz',import.meta.url)).toString('base64')};
await loadModels();
function lane(...props){
  const sim=createSim();sim.reset(true,true);const {s}=sim;enterEscape(s);
  const r=s.range;
  r.objects=[['rifle',0,0],...props].map(([k,x,d],index)=>{
    const o=r.objects.find(o=>o.kind===k||o.role===k),z=365+d;
    return {...o,x,z,y:heightAt(x,z),yaw:0,c:1,sn:0,index};
  });
  Object.assign(s,{x:0,z:393,hp:100,yaw:0});
  startOpposition(r);
  return {s,r,o:r.objects[0],tick:()=>stepOpposition(s,1/60,{sound(){},hit(){},hurt(){}})};
}
const beam=(r,o,y)=>traceRange(r,{x:o.x-1,y:o.y+y,z:o.z},{x:o.x+1,y:o.y+y,z:o.z})?.object;
test('riflemen duck on the blind side, peek and brace to fire, and strafe while watching the target',()=>{
  const wall=['wall',2.7,4];
  const {r,o,tick}=lane(wall),guest=lane(wall);
  let duck=false,peek=false,fired=0;
  for(let i=0;i<660;i++){
    tick();
    assert.ok(!touches(r.objects[1],o,.36));
    if(o.duck>.95&&!duck){
      duck=true;
      assert.equal(beam(r,o,1.56),undefined);
      assert.equal(beam(r,o,.81),o);
      const packet=JSON.parse(JSON.stringify(captureRange({range:r,field:guest.s.field})));
      assert.ok(applyRange(guest.s,packet));
      assert.ok(Math.abs(guest.o.duck-o.duck)<.0001);
      assert.equal(beam(guest.r,guest.o,1.56),undefined);
    }
    if(o.ai.shots>fired){fired=o.ai.shots;assert.ok(o.duck<.05);}
    if(duck&&o.speed>1&&o.ai.cover?.phase==='out'&&Math.abs(o.yaw)<.3)peek=true;
  }
  assert.ok(duck&&peek&&fired>=2);
});
test('attacking infantry cross a low parapet in one measured jump and stay grounded around tall obstacles',()=>{
  const prop=['sandbags',0,3],{s,r,o,tick}=lane(prop),guest=lane(prop);
  let peak=0,starts=0,air=false,shots=0;
  for(let i=0;i<720;i++){
    const {x,y,z}=o;
    tick();
    assert.ok(Math.hypot(o.x-x,o.z-z)<.07&&Math.abs(o.y-y)<.1);
    if(o.vault>0){
      if(!air){starts++;air=true;shots=o.ai.shots;}
      assert.equal(o.ai.shots,shots);
      if(o.vault>.99&&!peak){
        peak=o.y-heightAt(o.x,o.z);
        assert.ok(peak>1);
        assert.ok(applyRange(guest.s,JSON.parse(JSON.stringify(captureRange(s)))));
        assert.ok(Math.abs(guest.o.vault-o.vault)<.0001);
        assert.equal(beam(r,o,1.2),o);
      }
    }else{
      air=false;assert.ok(!touches(r.objects[1],o,.36));
    }
  }
  assert.equal(starts,1);assert.ok(peak&&o.ai.shots>shots);
  const blocked=lane(prop,['wall',0,4.8]);
  for(let i=0;i<540;i++){blocked.tick();assert.ok(!blocked.o.vault);}
});

test('the field rig clears a wall on both sides of the peek and tucks its boots above the parapet',()=>{
  const figure=buildAxis('soldier','rifle'),get=id=>figure.getObjectByName('axis.'+id);
  const rifle=get('rifle'),vertices=rifle.geometry.getAttribute('position'),p=new Vector3();
  for(const obstacle of [['wall',2.7,4],['sandbags',0,3]]){
    const {s,r,o,tick}=lane(obstacle),b=r.objects[1];
    const block=new Box3(new Vector3(b.x-b.w/2,b.y,b.z-b.d/2),new Vector3(b.x+b.w/2,b.y+b.h,b.z+b.d/2));
    let high=0,low=2,clearance=Infinity;
    for(let i=0;i<300;i++){
      tick();poseAxis(figure,o,(i+1)/60);figure.updateMatrixWorld(true);
      if(i%3)continue;
      const crown=new Box3().setFromObject(get('head'),true).max.y;
      if(o.duck>.95)low=Math.min(low,crown-o.y);
      if(o.aim>.99)high=Math.max(high,crown-o.y);
      for(let j=0;j<vertices.count;j+=13){
        p.fromBufferAttribute(vertices,j).applyMatrix4(rifle.matrixWorld);
        assert.ok(!block.containsPoint(p),'weapon intersects cover at frame '+i);
      }
      if(!o.vault)continue;
      const shadow=get('shadow').getWorldPosition(p);
      assert.ok(Math.abs(shadow.y-heightAt(o.x,o.z))<.01);
      for(const key of ['leftBoot','rightBoot']){
        const boot=new Box3().setFromObject(get(key),true);
        if(boot.max.z>block.min.z&&boot.min.z<block.max.z)
          clearance=Math.min(clearance,boot.min.y-block.max.y);
      }
    }
    assert.ok(low<1.27&&high>1.36);
    if(b.kind==='sandbags')assert.ok(clearance>.02&&clearance<.4);
  }
});
