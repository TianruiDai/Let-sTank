import test from 'node:test';
import assert from 'node:assert/strict';
import {createBindings} from './src/controls.js';
import {createKit,weaponFov} from './src/kit.js';
import {handAxis,createKick} from './src/weapons.js';
import {createSim,wrap} from './src/sim.js';
import {traveler} from './src/walk.js';
import {hatchRoute,turnOutside} from './src/hatch.js';
import {angularScale,weaponWheel,seatHistory,adjustPort} from './src/response.js';
const near=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
const play=()=>({seat:0,external:true,kit:createKit(),outdoor:{},kick:createKick()});
const tangent=angle=>Math.tan(angle*Math.PI/360);

test('mouse displacement integrates once, independent of event rate or monitor',()=>{
  const prefs=createBindings(),s=play();
  for(const hz of [30,60,144,500,1000]){
    let yaw=0;
    for(let i=0;i<hz;i++)yaw+=angularScale(s,prefs)*800/hz;
    near(yaw,2.4);
  }
  s.external=false;near(angularScale(s,prefs),.003);
  s.seat=1;near(angularScale(s,prefs),.00105);
});
test('on-screen travel follows the optical projection through the entire ADS transition',()=>{
  const prefs=createBindings(),s=play(),k=s.kit;k.active=0;
  prefs.setSensitivity(.65,.75);
  for(const gun of ['smg','pistol','pistol2','rifle'])for(const a of [0,.05,.33,.55,.89,1]){
    k.slots[0]=gun;k.aim=a;
    near(angularScale(s,prefs)/tangent(weaponFov(k)),.003*.65*(1-.25*a)/tangent(76));
  }
  for(const [seat,wide,zoom] of [[2,68,28],[3,34,13],[4,62,28]]){
    Object.assign(s,{external:false,seat,zoom:false});
    const wideScale=angularScale(s,prefs);
    s.zoom=true;near(angularScale(s,prefs)/wideScale,tangent(zoom)/tangent(wide)*(seat===4?.75:1));
  }
});
test('wheel skips cargo and empty slots, does not holster, handles fine and coarse devices',()=>{
  const roll=weaponWheel(),s=play(),k=s.kit;
  k.slots=['mag','smg',null,'rifle'];k.active=1;
  assert.equal(roll(s,100,0,0),3);k.active=3;
  assert.equal(roll(s,100,0,7),-1);
  assert.equal(roll(s,100,0,130),1);
  assert.equal(roll(s,-3,1,145),1);
  k.active=-1;assert.equal(roll(s,-100,0,325),3);
  k.active=1;k.slots[3]='wrench';assert.equal(roll(s,-100,0,490),-1);
  k.slots[3]='rifle';assert.equal(roll(s,2,0,730),-1);
  assert.equal(roll(s,12,0,736),-1);assert.equal(roll(s,30,0,742),3);
  for(const state of [{external:false},{holding:'wrench'},{work:'load'},{climb:{}},{bandage:1},{hp:0},{melee:{}}]){
    assert.equal(roll({...s,...state},100,0,900),-1);
  }
});
test('field movement does not rock a settled sight or erase genuine recoil',()=>{
  const s=play();Object.assign(s.outdoor,{stride:.55,moveSpeed:4.75});
  assert.ok(Math.abs(handAxis(s).pitch)<.004);
  s.kit.aim=1;s.kick.hand.pitch=.017;s.kick.hand.yaw=-.003;
  near(handAxis(s).pitch,.017);near(handAxis(s).yaw,-.003);
});
test('driver head position stays in the port through normal small corrections',()=>{
  near(adjustPort({z:-1.573,pitch:-.065,yaw:0}),.695);
  near(adjustPort({z:-1.573,pitch:-.15,yaw:.25}),.695);
  near(adjustPort({z:-1.573,pitch:-.8,yaw:0}),0);
  near(adjustPort({z:-1.573,pitch:0,yaw:1}),0);
  near(adjustPort({z:-.85,pitch:0,yaw:0}),0);
});
test('driver & bow gun replay only unacknowledged turns, never a seat change',()=>{
  for(const seat of [1,2]){
    const h=seatHistory(),sim=createSim();sim.seat(seat);
    h.sent(1,seat,.15,.1);h.sent(2,seat,-.03,.02);
    Object.assign(sim.s,{lookX:.15,lookY:.1});
    h.replay(1,sim.s,.01,0);near(sim.s.lookX,.13);near(sim.s.lookY,.12);
    if(seat===2)near(sim.s.bowYaw,.13);
    Object.assign(sim.s,{lookX:.12,lookY:.12});h.replay(2,sim.s,0,0);near(sim.s.lookX,.12);
    h.sent(3,seat,.02,-.01);h.clear();h.replay(2,sim.s,0,0);near(sim.s.lookX,.12);
    h.sent(4,seat,.4,.1);sim.seat(3);h.replay(3,sim.s,0,0);near(sim.s.lookX,0);
  }
});
test('small turret corrections settle within 110 ms without overshoot',()=>{
  const sim=createSim();sim.seat(3);
  const y=sim.s.pitch;sim.aim(.006,.003);
  for(let i=0;i<13;i++)sim.tick(1/120);
  near(sim.s.turret,.006,1.7e-5);near(sim.s.pitch,y+.003,1.7e-5);
});

test('arrow keys turn through both seams in the range and cabin, then stop immediately',()=>{
  for(const outside of [true,false])for(const sign of [1,-1]){
    const sim=createSim(),walk=traveler(sim),hatch=hatchRoute(sim,walk);
    sim.reset(true,false,outside);walk.reset();
    const p=outside?sim.s.outdoor:walk.p;
    assert.equal(!!sim.s.external,outside);
    const code=sign>0?'ArrowRight':'ArrowLeft';
    walk.press(code);let sum=0;
    for(let i=0;i<480;i++){
      const a=p.yaw;hatch.step(1/60);sum+=wrap(p.yaw-a);
    }
    assert.ok(sum*sign>Math.PI*4,'expected two complete turns, got '+sum);
    walk.release(code);const a=p.yaw;
    for(let i=0;i<60;i++)hatch.step(1/60);
    near(p.yaw,a);
  }
});

test('foot turn preserves signed displacement across seams, pitch has its own stop, touch retains screen scale', ()=>{
  const prefs=createBindings(),s=play(),p=s.outdoor;
  for(const w of [800,1280,1920,3840])near(angularScale(s,prefs,w)*w,3.85);
  for(const hz of [30,60,144,500,1000])for(const dir of [-1,1]){
    Object.assign(p,{yaw:dir*3.11,pitch:0});
    let total=0;
    for(let i=0;i<hz;i++){
      const before=p.yaw;
      turnOutside(p,dir*angularScale(s,prefs)*5400/hz,dir);
      total+=wrap(p.yaw-before);
      assert.ok(Math.abs(p.yaw)<=Math.PI);
    }
    near(total,dir*16.2);near(p.pitch,dir*1.46);
  }
});
