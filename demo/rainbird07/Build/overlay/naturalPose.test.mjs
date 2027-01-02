import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Scene,Vector3,PerspectiveCamera,Quaternion} from 'three';
import {armMotion} from './src/armMotion.js';
import {loadModels} from './src/models.js';
import {fieldCrew} from './src/fieldCrew.js';

globalThis.__ASSETS__={crew:readFileSync('./src/fieldCrew.glb.gz').toString('base64')};
await loadModels();
test('unarmed hands settle low, rise only on the forward swing, and follow a downward glance',()=>{
  const cam=new PerspectiveCamera(76,1.78,.021,15);
  const m=armMotion(),p=new Vector3(),q=new Quaternion(),v={pitch:0},pose={stride:0},s={external:true,time:0};
  function frame(speed){
    s.time+=1/60;pose.stride+=speed*4/60;
    m.update(s,v,pose,1/60);
    return [-1,1].map(side=>{
      m.free(side,p,q,s,cam,0,0,0);
      return new Vector3(.039*side,-.01,.067).applyQuaternion(q).add(p).project(cam).y;
    });
  }
  for(const speed of [0,2.6,4.8]){
    for(let j=0;j<48;j++)frame(speed);
    let highest=-10;
    for(let j=0;j<98;j++){
      const a=frame(speed);
      highest=Math.max(highest,...a);
      assert.ok(Math.min(...a)<-1.12,'both hands simultaneously raised');
    }
    assert.ok(highest<(speed>3?-.76:-1.12),'arms too high '+highest);
    if(speed>3)assert.ok(highest>-1.09);
  }
  for(let i=0;i<72;i++)frame(0);
  const rest=frame(0);
  v.pitch=-1.24;
  for(let i=0;i<48;i++)frame(0);
  assert.ok(frame(0)[1]>rest[1]+.24);
});
test('empty arms swing opposite the stepping foot with constant upper and lower arm lengths',()=>{
  const actor=fieldCrew(new Scene());
  for(const run of [0,1])for(const [forward,strafe] of [[1,0],[-1,0],[0,1]]){
    for(let frame=0;frame<48;frame++){
      const t=frame/48;
      actor.pose(t,t*Math.PI*2,1,run,0,0,null,0,null,{forward,strafe});
      const find=name=>actor.avatar.getObjectByName('crew.'+name);
      for(const side of [-1,1]){
        const a=find('upper'+side),b=find('lower'+side),w=find('glove'+side);
        assert.ok(Math.abs(a.scale.y-.308)<.001);
        assert.ok(Math.abs(b.scale.y-.304)<.001);
        assert.ok(w.position.x*side>.127,'wrist across chest');
        if(!run)assert.ok(w.position.y<.035,'walk should not lift the fist to the ribs');
      }
      if(!frame&&forward)assert.ok((find('glove-1').position.z-find('glove1').position.z)*forward>.2);
    }
  }
  actor.dispose();
});

import {heightAt} from './src/escapeMap.js';
import {moveRange} from './src/range.js';
test('two boots follow the slope independently of heading while standing',()=>{
  const scene=new Scene(),actor=fieldCrew(scene),v=new Vector3();
  const s={fall:0,stride:0,walk:0,run:0,lookYaw:0,forward:1,strafe:0,jump:0,lift:0,grounded:true};
  const m={hp:100},x=-304,z=-389;
  for(const a of [0,1,2,3,4,5]){
    actor.draw(s,m,x,heightAt(x,z),z,a,0,false,null,1,0,1/60,true);
    scene.updateMatrixWorld(true);
    for(const name of ['crew.leftBoot','crew.rightBoot']){
      const boot=scene.getObjectByName(name);
      boot.localToWorld(v.set(0,-.1005,0));
      assert.ok(Math.abs(v.y-heightAt(v.x,v.z))<.005,'heel floats or sinks');
    }
  }
  actor.dispose();
});
test('Northbank driver cannot drive through someone working alongside the tracks',()=>{
  const s={x:.32,z:430,yaw:0,speed:3,range:{run:{},objects:[],street:true},
    crewActors:[{s:{external:true,outdoor:{x:2.02,z:.9}}}]};
  moveRange(s,{x:0,z:430,yaw:0});
  assert.equal(s.x,0);assert.equal(s.speed,0);
  s.x=-.1;moveRange(s,{x:0,z:430,yaw:0});assert.equal(s.x,-.1);
});

import {traceRange} from './src/range.js';
import {riverZ} from './src/escapeMap.js';
test('camera and rounds cannot clip through a bridge beam, openings stay clear',()=>{
  const scene={run:{},objects:[]},z=riverZ(0)+2.42;
  const ray=y=>traceRange(scene,{x:4,y,z},{x:8,y,z},null,true);
  assert.ok(ray(2.64)?.t<.6);assert.ok(!ray(3.22));
});
import {routeHint} from './src/escapeMission.js';
import {createSim} from './src/sim.js';
import {enterEscape} from './src/range.js';
test('Northbank hides command lists in transit and offers a single relevant relay action',()=>{
  const sim=createSim(),s=sim.s;sim.reset(true,true);enterEscape(s);sim.seat(1);
  assert.match(routeHint(s),/^北岸\s+\d+ m$/);
  s.external=true;s.seat=0;s.outdoor.x=3;s.outdoor.z=0;
  assert.equal(routeHint(s),'');
  s.external=false;s.x=-14;s.z=375;
  assert.match(routeHint(s),/B 收报/);
});

import {traveler,approachPoint} from './src/walk.js';
import {hatchRoute} from './src/hatch.js';
import {atDesk} from './src/panel.js';
test('Northbank E does not act as a radio power key on the commander seat',()=>{
  const sim=createSim();sim.reset(true,true);enterEscape(sim.s);sim.seat(4);
  Object.assign(sim.s,{x:-14,z:375});sim.press('KeyE');sim.release('KeyE');
  assert.deepEqual(sim.s.range.run.known,[]);assert.equal(sim.s.range.run.report,-1);
});
test('the hatch request beside the armory crosses both ways without taking a gun',()=>{
  const sim=createSim(),s=sim.s;sim.reset(true,true);enterEscape(s);s.range.ceasefire=true;
  const walk=traveler(sim),hatch=hatchRoute(sim,walk);
  Object.assign(walk.p,approachPoint('armory',null));Object.assign(walk.view,walk.p);
  assert.equal(atDesk(walk,s),'armory');
  const kit=structuredClone(s.kit.slots),run=n=>{
    for(let i=0;i<n;i++){sim.tick(1/60);hatch.step(1/60);}
  };
  assert.ok(hatch.request());run(460);
  assert.ok(s.external&&!s.climb);assert.deepEqual(s.kit.slots,kit);
  assert.ok(hatch.request());run(160);
  assert.ok(!s.external&&!s.climb);assert.deepEqual(s.kit.slots,kit);
});
