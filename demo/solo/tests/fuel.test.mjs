import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {onRack,visibleFuel,tankCapacity,canCapacity} from '../src/fuel.js';

function rig(){
  const sim=createSim();
  function advance(seconds){
    for(let i=0;i<Math.round(seconds*60);i++)sim.tick(1/60);
  }
  function take(id){
    sim.use(id);advance(.5);
    assert.equal(sim.s.holding,id);
    assert.equal(onRack(sim.s,id),false);
  }
  return {...sim,advance,take};
}
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected);
const total=s=>s.fuel+s.cans.canA+s.cans.canB;

test('only the driver sees tank contents, including the zero reading',()=>{
  const {s,seat}=rig();
  assert.equal(s.fuel,60);
  assert.deepEqual(s.cans,{canA:20,canB:20});
  for(const amount of [60,0]){
    s.fuel=amount;
    for(const n of [1,2,3,4,0]){
      seat(n);
      assert.equal(visibleFuel(s),n===1?amount:null);
    }
    seat(1);s.climb={};assert.equal(visibleFuel(s),null);
    s.climb=null;s.external=true;assert.equal(visibleFuel(s),null);
    s.external=false;
  }
});

test('stopped engine costs nothing, unattended idle burns less than driving or steering',()=>{
  const {s,advance,reset,seat,press}=rig();
  advance(10);assert.equal(s.fuel,60);
  seat(1);press('KeyE');seat(0);advance(10);
  const idle=s.fuel;
  assert.ok(s.engine&&idle<60);
  for(const key of ['KeyW','KeyS','KeyA','KeyD']){
    reset();seat(1);press(key);advance(10);
    assert.ok(s.fuel<idle,key);
  }
});

test('only the parked driver can start the low-fuel drill from the menu, never with F',()=>{
  const {s,seat,press,release,advance,fuel}=rig();
  for(const n of [0,2,3,4]){seat(n);assert.equal(fuel.drill(),false);}
  seat(1);press('KeyF');advance(2);release('KeyF');
  assert.equal(s.fuel,60);
  press('KeyW');advance(1);
  assert.equal(fuel.drill(),false);
  assert.ok(s.fuel>50);
  seat(0);seat(1);
  if(s.engine)press('KeyE');
  assert.equal(fuel.drill(),true);assert.equal(s.fuel,1);
  s.fuel=.15;fuel.drill();assert.equal(s.fuel,.15);
  s.fuel=0;fuel.drill();assert.equal(s.fuel,0);
});

test('running dry cuts power and prevents restarting or steering until a manual pour',()=>{
  const {s,seat,press,release,use,take,advance}=rig();
  seat(1);s.fuel=.5;press('KeyW');advance(10);
  assert.deepEqual([s.fuel,s.engine,s.speed,s.brake],[0,false,0,true]);
  release('KeyW');
  const stopped=[s.x,s.z,s.yaw];
  for(const key of ['KeyE','KeyW','KeyA','KeyS','KeyD']){
    press(key);advance(.5);release(key);
    assert.equal(s.engine,false);
    assert.deepEqual([s.x,s.z,s.yaw],stopped);
  }
  seat(0);use('ignition');assert.equal(s.engine,false);
  take('canA');use('filler');advance(4);
  close(s.fuel,canCapacity);close(s.cans.canA,0);
  assert.deepEqual([s.engine,s.holding,s.work],[false,'canA','']);
  use('filler');assert.equal(s.work,'');
  use('canRack');advance(.5);seat(1);
  assert.equal(s.engine,false);
  press('KeyW');advance(1);
  assert.ok(s.engine&&s.speed>0&&s.fuel<canCapacity);
});

test('a partial pour is conserved after releasing the control and after focus loss',()=>{
  const {s,use,take,advance,fuel,clear,kit}=rig();
  use('ignition');take('canB');
  const before=total(s),initial=s.fuel;
  for(const stop of [()=>fuel.cancel(),clear]){
    const previous=s.fuel;
    use('filler');advance(.1);
    assert.equal(s.work,'refuel');assert.equal(s.engine,false);
    close(s.fuel,previous);
    kit.select(0);use('canRack');advance(.9);
    assert.ok(s.fuel>previous&&s.fuel<initial+canCapacity);
    assert.equal(s.holding,'canB');
    stop();const once=s.fuel;
    advance(4);close(s.fuel,once);close(total(s),before);
    assert.equal(s.work,'');
  }
  use('filler');advance(4);
  close(s.fuel,initial+canCapacity);close(total(s),before);
  close(s.cans.canB,0);assert.equal(s.cans.canA,canCapacity);
});

test('a nearly full tank stops the transfer without losing the can remainder',()=>{
  const {s,take,use,advance}=rig();
  s.fuel=tankCapacity-1.25;
  take('canA');use('filler');advance(4);
  close(s.fuel,tankCapacity);close(s.cans.canA,canCapacity-1.25);
  assert.equal(s.work,'');
  use('filler');assert.equal(s.work,'');
  use('canRack');advance(.5);take('canA');
  close(s.cans.canA,canCapacity-1.25);
});

test('only a held can at a stationary interior filler transfers fuel',()=>{
  const {s,take,use,advance}=rig();
  use('filler');assert.equal(s.work,'');
  take('wrench');use('filler');assert.equal(s.work,'');
  use('tools');advance(.5);take('canA');
  for(const [key,val] of Object.entries({external:true,climb:{},seat:1,speed:2,hp:0,bandage:1})){
    const old=s[key];s[key]=val;
    use('filler');assert.equal(s.work,'',key);
    s[key]=old;
  }
  assert.equal(s.fuel,60);assert.equal(s.cans.canA,canCapacity);
});

test('rack resupply excludes pocket and floor cans, preserving ownership and partial contents',()=>{
  const {s,kit,use,hands,take,advance,clear}=rig();
  take('canB');use('filler');advance(4);kit.select(3);
  use('canB');assert.equal(s.holding,null);
  take('canA');kit.select(3);
  assert.equal(s.holding,'canA');assert.equal(s.kit.slots[3],'canB');
  use('filler');advance(1);clear();
  const tank=s.fuel,remainder=s.cans.canA;
  assert.ok(remainder>0&&remainder<canCapacity);
  hands.drop({x:.2,y:.05,z:.5});advance(.5);
  assert.ok(!onRack(s,'canA')&&!onRack(s,'canB'));
  use('canA');assert.equal(s.holding,null);
  use('resupply');advance(2);close(s.cans.canA,remainder);close(s.cans.canB,0);
  use(s.loose[0].id);advance(.5);use('canRack');advance(.5);
  assert.ok(onRack(s,'canA')&&!onRack(s,'canB'));
  use('resupply');advance(2);
  close(s.cans.canA,canCapacity);close(s.cans.canB,0);close(s.fuel,tank);
});

test('fuel and engine health remain independent and a reset clears in-flight transfers',()=>{
  const {s,take,use,advance,maintenance,seat,press,reset}=rig();
  maintenance('engine');s.fuel=0;
  take('canA');use('filler');advance(4);use('canRack');advance(.5);
  close(s.fuel,canCapacity);assert.ok(s.damage.engine);
  seat(1);press('KeyW');advance(1);assert.ok(!s.engine&&!s.speed);
  seat(0);take('canB');use('filler');advance(1);assert.equal(s.work,'refuel');
  reset();advance(4);
  assert.deepEqual([s.fuel,s.holding,s.work,s.cans],[60,null,'',{canA:20,canB:20}]);
  assert.ok(onRack(s,'canA')&&onRack(s,'canB'));
});
