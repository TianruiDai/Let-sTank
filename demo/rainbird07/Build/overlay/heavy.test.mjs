import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {createRide,gunStatus} from './src/vehicleFeel.js';
import {trainingActions} from './src/pause.js';
import {shotDirection,gunAxis,mgSpread} from './src/weapons.js';
const near=(a,b,d=1e-8)=>assert.ok(Math.abs(a-b)<d,a+' != '+b);
const init=seat=>{const sim=createSim();sim.reset(true);sim.seat(seat);return sim;};
test('recoil seats hard, runs out smoothly and settles on the original aim',()=>{
 for(const hz of [30,60,120]){
  let line;
  const sim=createSim(undefined,undefined,(_,kind,l)=>line=l),s=sim.s;
  sim.reset(true);sim.seat(3);s.round='AP';s.loaded=true;
  const aim=gunAxis(s);sim.use('fire');assert.deepEqual(line,aim);
  assert.equal(s.recoil,1);
  let prev=1;
  for(let i=1;i<=hz;i++){
   sim.tick(1/hz);assert.ok(s.recoil<=prev&&s.recoil>=0);prev=s.recoil;
   if(i===hz/15)assert.ok(s.recoil>.95);
   if(i===.3*hz)assert.ok(s.recoil<.18&&s.recoil>0);
   if(i===.4*hz)assert.equal(s.recoil,0);
   if(i===.2*hz)assert.ok(s.kick.main.pitch>.07);
   assert.deepEqual(shotDirection(s,'main'),gunAxis(s));
  }
  assert.ok(s.kick.main.pitch<.001);
  sim.tick(.6);assert.deepEqual(gunAxis(s),aim);
 }
});
test('burst cone is controlled at the start and punishes a long hold, never changes barrel zero',()=>{
 const sim=init(2),s=sim.s;
 sim.aim(.12,.04);sim.press('Space');assert.equal(s.belt,99);
 assert.ok(mgSpread(s.kick.heat)<.006);
 for(let i=0;i<88;i++)sim.tick(1/120);
 assert.ok(mgSpread(s.kick.heat)>.022);
 sim.release('Space');const left=s.belt;
 for(let i=0;i<160;i++)sim.tick(1/120);
 assert.equal(s.belt,left);assert.equal(s.kick.heat,0);near(s.lookX,.12);near(s.lookY,.04);
 near(s.kick.mg.yaw,0);near(s.kick.mg.pitch,0);
});
test('driver pitch and roll are damped, speed driven, reset on seat change and cannot steer',()=>{
 const r=createRide(),s={seat:1,speed:0,yaw:0,time:0},v={yaw:.3,pitch:-.09};
 const step=()=>{s.time+=1/60;r(s,1/60,v);};
 step();for(let i=0;i<60;i++){s.speed+=.05;s.yaw+=.005;step();}
 assert.ok(v.ridePitch>0&&v.ridePitch<.022&&Math.abs(v.rideRoll)>.001);
 for(let i=0;i<15;i++){s.speed=Math.max(0,s.speed-.2);step();}
 assert.ok(v.ridePitch<0&&v.ridePitch>-.025);
 for(let i=0;i<60;i++)step();
 near(v.ridePitch,0,.0001);near(v.rideRoll,0,.0001);near(v.pitch,-.09);near(v.yaw,.3);
 s.seat=3;step();assert.equal(v.ridePitch,0);assert.equal(v.rideRoll,0);
});
test('training seat links only work in a stationary, unoccupied solo context',()=>{
 const sim=init(1),s=sim.s;s.range.street=true;
 const modes=(more={},shared=false)=>trainingActions({...s,...more},shared,true,false).filter(x=>x[0].startsWith('testSeat')&&!x[3]);
 assert.deepEqual(modes().map(x=>x[0]).sort(),['testSeat2','testSeat3']);
 for(const more of [{speed:1},{climb:true},{external:true},{holding:'HE'},{hp:0},{work:'refuel'},{range:{drill:{}}}])assert.deepEqual(modes(more),[]);
 assert.deepEqual(modes({},true),[]);
});
test('ammo and readiness indicators mirror the real chamber and lockout',()=>{
 const sim=init(3),s=sim.s;s.loaded=true;s.round='HE';s.gunDelay=0;
 assert.match(gunStatus(s),/榴弹.*就绪/);
 sim.use('fire');assert.match(gunStatus(s),/空膛/);
 sim.press('KeyR');assert.match(gunStatus(s),/穿甲弹.*闭锁/);
 sim.tick(.65);assert.match(gunStatus(s),/穿甲弹.*就绪/);
});
