// Run beside the merged desktop build. Exercise the production compressed
// parts, without needing a WebGL context or optional local character packs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Scene,PerspectiveCamera,Vector3,Raycaster,Matrix4} from 'three';
import {loadModels,geometry} from './src/models.js';
import {createBody} from './src/body.js';
import {crewMates} from './src/crewMates.js';
import {createKit} from './src/kit.js';
import {buildAxis} from './src/axis.js';
import {poseAxis} from './src/axisMotion.js';
import {createPerformer} from './src/gestures.js';
import {fieldDetail} from './src/fieldDetail.js';
import {fieldCrew} from './src/fieldCrew.js';
import {makeBird} from './src/bird.js';

globalThis.__ASSETS__={crew:readFileSync(new URL('./src/fieldCrew.glb.gz',import.meta.url)).toString('base64')};
await loadModels();
const check=root=>{
  root.updateMatrixWorld(true);
  root.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name));
};
const size=root=>new Box3().setFromObject(root,true).getSize(new Vector3());
const close=(a,b)=>assert.ok(Math.abs(a-b)<.002,a+' vs '+b);
const pose={x:0,z:0,yaw:0,hp:100};
test('the playable crew wear the new adult-scale rig, carried items, boots and helmets',()=>{
  for(const inside of [false,true]){
    const root=new Scene(),draw=createBody(root,inside);
    const p={x:0,y:inside?1.36:1.59,z:0,yaw:0,pitch:0,moveSpeed:0};
    const s={...pose,time:1,external:!inside,range:{drill:true},kit:createKit(),outdoor:p};
    draw(s,1/60,true,p);check(root);
    const actor=root.getObjectByName('crew.rainbird'),head=actor.getObjectByName('crew.head');
    assert.equal(head.geometry,geometry('crew','patrolHead'));
    if(!inside){
      const bodyHeight=size(actor).y;
      assert.ok(bodyHeight>1.7&&bodyHeight<1.83);
      assert.ok(size(head).y/bodyHeight<.2);
      close(new Box3().setFromObject(actor,true).min.y,0);
    }
    for(const id of ['wrench','canA','canB','AP','HE',null]){
      s.holding=id;p.x+=.013;p.moveSpeed=1;
      draw(s,1/60,true,p);check(root);
    }
    const ray=new Raycaster(new Vector3(0,.92,2),new Vector3(0,0,-1));
    assert.equal(ray.intersectObject(actor).length,0);
    s.seat=1;draw(s,1/60,true,p);
    assert.equal(root.getObjectByName('crew.local').visible,false);
  }
});

test('three network peers share only geometry and keep independent seats, poses and tools',()=>{
  for(const inside of [true,false]){
    const scene=new Scene(),draw=crewMates(scene,inside),cam=new PerspectiveCamera();
    cam.position.set(0,1.5,3);
    const mates=[0,1,2].map(i=>({...pose,id:'operator'+i,color:i,emote:'idle',character:'crew',
      seat:inside?i+1:0,external:!inside,gun:['rifle','smg','pistol'][i],
      outdoor:{x:2+i,y:1.59,z:0,yaw:0,pitch:0},view:{x:0,y:1.36,z:0,yaw:0,pitch:0}}));
    const s={...pose,mates,time:1,seat:0,hatch:true,external:!inside,turret:.21};
    draw(s,1/60,cam);check(scene);
    const heads=scene.getObjectsByProperty('name','crew.head');
    assert.equal(heads.length,3);
    assert.equal(heads[0].geometry,heads[1].geometry);
    assert.notEqual(heads[0].parent,heads[1].parent);
    mates[1].hp=0;mates[2].holding='wrench';draw(s,1/60,cam);check(scene);
  }
});

test('the local gesture performer keeps the same uniform and moves the right wrist',()=>{
  const actor=createPerformer(new Scene()),hand=actor.root.getObjectByName('crew.glove-1');
  actor('idle',0);const rest=hand.position.clone();
  actor('salute',1);check(actor.root);
  assert.ok(hand.position.distanceTo(rest)>.18);
});

test('all enemy weapon muzzles coincide with the simulation, retaining glints and level of detail',()=>{
  for(const [role,z] of [['rifle',1.13],['gunner',1.31],['sniper',1.51]]){
    const g=buildAxis('soldier',role),body=g.children[0],gun=g.getObjectByName('axis.rifle');
    assert.equal(g.getObjectByName('axis.head').geometry,makeBird({},true).head.geometry);
    poseAxis(g,{...pose,aim:1,glint:1},2);check(g);
    const muzzle=gun.children.find(o=>o.isMesh);
    const tip=muzzle.getWorldPosition(new Vector3());
    close(tip.x,-.23);close(tip.y,1.08);close(tip.z,z);
    const lens=g.getObjectByName('axis.lens');
    if(role==='sniper')assert.ok(lens.children[0].visible);else assert.equal(lens,undefined);
    const full=body.geometry,detail=fieldDetail(body);
    detail(45);assert.ok(body.geometry.index.count<full.index.count);
    detail(2);assert.equal(body.geometry,full);
    poseAxis(g,{...pose,hp:0,fall:1},2);check(g);
    if(lens)assert.equal(lens.children[0].visible,false);
  }
});

const position=(root,name)=>root.getObjectByName(name).getWorldPosition(new Vector3());
test('stance boots stay planted in world space and the swing leg clears the street in every direction',()=>{
  const actor=fieldCrew(new Scene());
  const root=actor.avatar;
  for(const [forward,strafe,run,duck] of [[1,0,0,0],[-1,0,0,0],[0,1,0,0],[0,-1,0,0],[1,0,1,0],[1,0,0,1]]){
    const length=2*Math.PI/(4.8+2*duck-1.25*run)/(1+.56*Math.abs(strafe));
    let planted,previous,highest=0;
    for(let frame=0;frame<=96;frame++){
      const t=frame/96;
      root.position.set(-strafe*t*length,0,forward*t*length);
      actor.pose(t,t*2*Math.PI,1,run,duck,false,null,0,null,{forward,strafe});
      const boot=position(root,'crew.rightBoot'),knee=position(root,'crew.rightShin'),hip=position(root,'crew.right');
      close(hip.distanceTo(knee),.414);close(knee.distanceTo(boot),.392);
      highest=Math.max(highest,boot.y);
      if(t>=.12&&t<=.24){
        planted??=boot;
        close(boot.distanceTo(planted),0);
        close(boot.y,.1005);
      }
      assert.ok(boot.y>.098);
      if(previous)assert.ok(boot.distanceTo(previous)<.086,'ankle discontinuity');
      previous=boot;
    }
    assert.ok(highest>(run?.37:.18));
  }
  actor.dispose();
});

test('jump tuck, landing compression and motion reset remain local to one replica',()=>{
  const jumper=fieldCrew(new Scene()),standing=fieldCrew(new Scene());
  const slot={fall:0,stride:0,walk:0,run:0,lookYaw:0,forward:1,strafe:0};
  function draw(actor,lift,fresh=false){
    slot.jump=Math.min(1,lift/.53);slot.lift=lift;
    actor.draw(slot,{hp:100},0,lift,0,0,0,false,null,1,0,1/60,fresh);
    return position(actor.avatar,'crew.body').y;
  }
  const rest=draw(jumper,0,true);
  draw(jumper,.53);
  assert.ok(position(jumper.avatar,'crew.leftBoot').y>.72);
  draw(jumper,.11);
  const landing=draw(jumper,0);
  assert.ok(landing<rest-.03);
  close(draw(standing,0,true),rest);
  close(draw(jumper,0,true),rest);
});

test('hands stay on animated weapon sockets throughout a turn, crouch and recoil',()=>{
  const actor=fieldCrew(new Scene());
  const grip={right:new Vector3(-.18,.32,.26),left:new Vector3(.11,.31,.41),body:new Matrix4()};
  const enemy=buildAxis('soldier','rifle'),gun=enemy.getObjectByName('axis.rifle');
  let before;
  for(let i=0;i<32;i++){
    const t=i/32,kick=i===16?1:0;
    grip.right.z=.26-.04*kick;grip.left.z=.41-.04*kick;
    actor.pose(t,2*Math.PI*t,1,0,t,false,grip,0,null,{kick,brace:1,aim:t,strafe:.6,forward:.8});
    poseAxis(enemy,{...pose,aim:1,flash:kick*.18},t);
    for(const [side,name] of [[-1,'right'],[1,'left']]){
      const expected=grip[name].clone().applyMatrix4(grip.body);
      close(position(actor.avatar,'crew.glove'+side).distanceTo(expected),0);
      const socket=gun.localToWorld(new Vector3(0,-.012,side<0?0:.302));
      close(position(enemy,'axis.glove'+side).distanceTo(socket),0);
    }
    const stock=gun.getWorldPosition(new Vector3());
    if(kick)assert.ok(stock.z<before.z-.06);
    before=stock;
  }
});
