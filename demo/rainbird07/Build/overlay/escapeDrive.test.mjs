// Exercise all three crossings through real drivetrain, hatch, walking, G, B
// and mission code. Disable gunfire to isolate traversal from combat balance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim,wrap} from './src/sim.js';
import {enterEscape,footPosition} from './src/range.js';
import {atlas,passable} from './src/escapeMap.js';
import {tickRun,transmit,signalAt} from './src/escapeMission.js';
import {salvage} from './src/escapeSupply.js';
import {traveler} from './src/walk.js';
import {hatchRoute,bySide,turnOutside} from './src/hatch.js';
import {tankCapacity} from './src/fuel.js';

for(const [name,crossing] of [['mill bridge',-248],['highway bridge',0],['east ford',240]]){
  test('drive A to B via '+name+' with two salvage stops and no shell or capture',t=>driveRoute(t,crossing));
}
function driveRoute(t,crossing){
  const sim=createSim(),{s}=sim;
  sim.reset(true,true,false);enterEscape(s);
  const walk=traveler(sim),hatch=hatchRoute(sim,walk);
  const r=s.range,dt=1/60;
  r.ceasefire=true;
  let metres=0,crossed=false;
  const topSpeed=s.drive.forward;
  const describe=()=>JSON.stringify({x:s.x,z:s.z,fuel:s.fuel,seat:s.seat,engine:s.engine,speed:s.speed,msg:r.feedback});
  function step(n=1){
    for(let i=0;i<n;i++){
      const {x,z}=s;
      sim.tick(dt);hatch.step(dt);tickRun(s,[s],dt);
      const d=Math.hypot(s.x-x,s.z-z);
      assert.ok(d<=topSpeed*dt+.0001,'discontinuous hull motion');
      metres+=d;
      if(!(s.fuel>0&&s.fuel<=tankCapacity))assert.fail(describe());
      assert.ok(passable(s.x,s.z,1.75));
      if(s.z< -265&&s.z> -280){assert.ok(Math.abs(s.x-crossing)<4);crossed=true;}
      if(!r.run.known.length&&signalAt(s)>=0)transmit(s);
    }
  }
  function key(code,on){if(on)sim.press(code);else sim.release(code);}
  function drive(points,park=true){
    for(const [x,z] of points){
      let ticks=0;
      const last=park&&x===points.at(-1)[0]&&z===points.at(-1)[1];
      while(!r.goalReached){
        const d=Math.hypot(x-s.x,z-s.z);
        if(d<(last ? .62 : 2.7))break;
        if(++ticks>=4200)assert.fail('blocked approaching '+[x,z]+' '+describe());
        const a=wrap(Math.atan2(x-s.x,s.z-z)-s.yaw),turn=s.handling.turnRate;
        const control=a-turn*Math.abs(turn)/18;
        key('KeyA',control<-.018);key('KeyD',control>.018);
        const speed=Math.abs(a)>.4?0:Math.min(10.5,Math.sqrt((last?0:14)+8*d));
        key('Space',s.speed>speed+1.15);key('KeyW',s.speed<speed);
        step();
      }
    }
    sim.clear();
    if(park){sim.press('Space');step(90);sim.release('Space');}
  }
  function walkTo(x,z){
    for(let i=0;i<600;i++){
      const p=footPosition(s);
      if(Math.hypot(x-p.x,z-p.z)<.26){walk.release('KeyW');step(8);return;}
      turnOutside(s.outdoor,wrap(Math.atan2(x-p.x,p.z-z)-s.yaw-s.outdoor.yaw),0);
      walk.press('KeyW');step();
    }
    assert.fail('walk blocked toward '+[x,z]+' from '+JSON.stringify(footPosition(s)));
  }
  function board(){
    walk.press('ControlLeft',s.time*1000);walk.go('drive');step(240);
    walk.release('ControlLeft',s.time*1000);
    assert.ok(walk.enter(1),'cannot enter driver seat');
  }
  function load(path){
    assert.equal(s.speed,0);sim.press('KeyR');sim.release('KeyR');
    assert.ok(!s.engine);
    assert.ok(hatch.request());step(420);
    assert.ok(s.external&&!s.climb);
    const home=footPosition(s);
    for(const q of path)walkTo(...q);
    const before=s.fuel;
    salvage(s);
    const id=s.pack;
    assert.equal(r.objects[id]?.role,'wreck');
    assert.equal(s.fuel,before);
    salvage(s);assert.equal(s.pack,id,'distant G must not unload');
    for(const q of path.slice(0,-1).reverse())walkTo(...q);
    walkTo(home.x,home.z);
    assert.ok(bySide(s.outdoor));
    salvage(s);
    assert.equal(s.pack,null);assert.equal(r.run.looted[id],true);
    assert.equal(s.fuel,before+24);
    assert.ok(hatch.request());step(150);assert.ok(!s.external&&!s.climb);
    board();
  }
  board();transmit(s);assert.deepEqual(r.run.known,[]);
  // The west route deliberately finishes without a radio contact.
  if(crossing===240){
    drive([[58,430],[103,394],[164,394]]);
    load([[164,404.3]]);
    drive([[171,394],[198,381],[231,333],[231,282],[246,256],[264,242],[264,216],[240,179],
      [240,150],[240,131],[256,109],[273,90],[275,67],[261,33],[219,11],
      [204,-23],[220,-56],[257,-80],[259,-106],[240,-133],[240,-150],[240,-221]]);
    assert.equal(r.run.known.length,1);
    load([[244,-215],[236,-215],[221,-221]]);
    drive([[240,-240],[240,-310],[240,-318],[270,-348],[275,-373],[252,-396],
      [214,-405],[178,-422],[141,-432],[80,-430]],false);
  }else{
    drive([[0,394]]);
    load([[4,400],[-22,400],[-24.3,402.1]]);
    if(crossing===0){
      // Take the actual wrench off its rack. The central road is wired.
      drive([[0,360]]);
      assert.equal(s.speed,0);walk.leave();step(30);
      sim.use('wrench');step(30);assert.equal(s.holding,'wrench');
      sim.kit.select(0);step(10);assert.equal(s.kit.slots[0],'wrench');
      assert.ok(hatch.request());step(420);
      const home=footPosition(s);
      walkTo(home.x,351.6);sim.kit.select(0);step(24);
      turnOutside(s.outdoor,wrap(-s.yaw-s.outdoor.yaw),-.5-s.outdoor.pitch);
      assert.ok(sim.repair.begin(),JSON.stringify(footPosition(s)));
      step(245);assert.equal(s.work,'');assert.equal(s.holding,'wrench');
      assert.ok(r.wires.filter(o=>o.fence===1).every(o=>o.hp===0));
      sim.kit.select(0);step(8);walkTo(home.x,home.z);
      assert.ok(hatch.request());step(150);board();
      drive([[0,330],[0,309],[56,309],[84,287],[84,253],[47,218],[0,203],[0,150],[0,132],[-12,108],[-28,82],[-31,53],[-12,30],[22,15],[40,-13],
        [27,-32],[-1,-53],[-34,-76],[-26,-103],[-5,-122],[0,-134],[0,-150],[0,-215]]);
      assert.equal(r.run.known.length,1);
      load([[10,-215]]);
      drive([[0,-240],[0,-310],[0,-322],[-35,-336],[-59,-362],[-59,-393],[-42,-428],[50,-430],[80,-430]],false);
    }else{
      drive([[-94,392],[-144,367],[-191,367],[-226,336],[-226,303],[-261,270],[-291,235],[-291,210],[-248,173],[-248,150],[-248,132],[-257,114],[-278,95],[-288,68],[-267,38],[-236,17],
        [-223,-19],[-236,-49],[-276,-81],[-274,-98],[-255,-119],[-248,-134],[-248,-150],[-248,-190]]);
      assert.equal(r.run.known.length,0);
      load([[-245,-184],[-253,-184],[-253,-190],[-259,-190]]);
      drive([[-248,-240],[-248,-310],[-248,-322],[-231,-347],[-198,-371],[-162,-387],[-118,-417],[-91,-427],[-42,-428],[50,-430],[80,-430]],false);
    }
  }
  assert.ok(crossed&&r.goalReached&&!r.run.failed,describe());
  assert.ok(Math.hypot(s.x-atlas.goal.x,s.z-atlas.goal.z)<=atlas.goal.radius);
  assert.ok(!s.engine&&!s.speed&&s.hp>0);
  assert.equal(Object.keys(r.run.looted).length,2);
  assert.ok(metres>1100&&s.fuel<48);
  assert.ok(r.objects.filter(o=>o.role==='barrier').every(o=>o.hp===o.max));
  t.diagnostic(metres.toFixed(1)+' m, '+r.run.clock.toFixed(1)+' s, '+s.fuel.toFixed(2)+' L left');
}
