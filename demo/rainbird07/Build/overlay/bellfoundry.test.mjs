// Run from the merged solo + Rainbird staging tree with node --test bellfoundry.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import map from './src/bellfoundry-front.json' with {type:'json'};
import {createSim,wrap} from './src/sim.js';
import {sightLine} from './src/field.js';
import {enterBellfoundry,footClear,restoreScene,strike,touches,traceRange} from './src/range.js';

function street(){
  const sounds=[];
  const sim=createSim(()=>{},id=>sounds.push(id));
  sim.reset(true,true,false);
  enterBellfoundry(sim.s);
  sim.seat(1);
  return {...sim,sounds,run(frames){
    for(let i=0;i<frames;i++)sim.tick(1/60);
  }};
}

test('Workbench coordinates and roles load once, with a safe spawn and a round from the rack',()=>{
  const {s,run,press}=street(),r=s.range;
  assert.ok(r.street&&r.combat&&s.combatLive&&s.engine);
  assert.equal(r.goalReached,false);
  assert.deepEqual([s.x,s.z,s.yaw],[map.spawnX,map.spawnZ,map.spawnYaw*Math.PI/180]);
  assert.equal(r.objects.length,map.sites.length);
  for(const o of r.objects){
    const site=map.sites[o.index];
    assert.deepEqual([o.kind,o.x,o.z,o.yaw,o.role||''],[site.kind,site.x,site.z,site.angle*Math.PI/180,site.role]);
  }
  assert.deepEqual([s.round,...s.slots],['AP',null,'HE','AP','HE']);
  run(300);
  assert.equal(s.hullHP,100);
  press('KeyW');run(180);
  assert.ok(s.z<map.spawnZ-10);
  run(300);
  assert.ok(s.z>0&&s.speed===0,'the first corner stops a driver who does not turn');
  assert.equal(footClear(s,0,-7),false);
});

test('driver reaches customs on the main road after both switches are powered',()=>{
  const {s,press,release,tick}=street(),r=s.range;
  const key=(code,on)=>on?press(code):release(code);
  // Power negotiation is covered separately in streetMission.test.mjs.
  Object.assign(r.mission,{a:1,b:1});
  let opened=false;
  // Follow the workbench road. Pass the defending tank on the north side
  // of the last east-west section instead of ramming it on the centreline.
  for(const point of map.roads[0].points.slice(1)){
    const {x}=point,z=x===30&&point.z===-38?-40.25:point.z;
    let frames=0;
    while(Math.hypot(x-s.x,z-s.z)>2.25){
      assert.ok(++frames<=720,'could not reach '+[x,z]);
      const a=wrap(Math.atan2(x-s.x,s.z-z)-s.yaw);
      const turn=s.handling.turnRate;
      // Account for 9 rad/s² of steering brake and roll through intermediate
      // junctions. The same road, hostile fire, gate and time limits apply.
      const drift=turn*Math.abs(turn)/18;
      key('KeyA',a-drift<-.04);
      key('KeyD',a-drift>.04);
      const remaining=Math.hypot(x-s.x,z-s.z)-2.25;
      const speed=Math.abs(a)>.4?0:Math.min(7,Math.hypot(3.8,Math.sqrt(6*remaining)));
      key('Space',s.speed>speed+1.25);
      key('KeyW',s.speed<speed);
      tick(1/60);
      if(r.gate.open&&r.gate.lift>.75)opened=true;
      if(!r.goalReached)assert.ok(Math.hypot(s.x-map.goalX,s.z-map.goalZ)>map.goalRadius);
    }
  }
  assert.ok(opened);
  assert.equal(r.gate.hp,r.gate.max);
  assert.ok(r.goalReached&&s.hp>0&&s.hullHP>0);
  assert.ok(Math.hypot(s.x-map.goalX,s.z-map.goalZ)<=map.goalRadius);
});

test('AP hits armour and the opposing tank and infantry shoot back',()=>{
  const {s,sounds,seat,press,run}=street();
  Object.assign(s,{x:16,z:-38,yaw:Math.PI/2});
  const enemy=s.range.objects.find(o=>o.kind==='tank');
  seat(3);press('Space');run(60);
  assert.ok(enemy.hp>0&&enemy.hp<enemy.max);
  assert.ok(!s.loaded);
  run(720);
  assert.ok(sounds.includes('enemyGun')&&sounds.includes('enemyRifle'));
  assert.ok(s.hullHP<100);
});

test('a dismounted rifleman can hit an enemy and raise the gate while the tank stays parked',()=>{
  const {s,seat,use,kit,run}=street();
  seat(0);use('rifle');
  Object.assign(s,{x:19.5,z:-38,external:true});
  s.outdoor.z=-4;
  assert.ok(footClear(s,0,-4));
  const target=sightLine(s,'rifle').collision.object;
  assert.equal(target.kind,'soldier');
  kit.trigger();
  assert.equal(target.hp,0);
  Object.assign(s,{x:40,z:-50});
  Object.assign(s.range.mission,{a:1,b:1});
  s.outdoor.z=-8;
  run(30);
  assert.equal(s.range.gate.lift,1);
  s.outdoor.z=-18;
  run(30);
  assert.equal(s.range.gate.lift,0);
  assert.equal(s.range.goalReached,false,'only the vehicle can finish');
});

test('HE opens a traversable breach, restore rebuilds the street and the range mode stays separate',()=>{
  const {s,reset}=street(),r=s.range;
  const hit={x:-10,y:1,z:7.5},start={...hit,z:4},end={...hit,z:8};
  const contact=traceRange(r,start,end),house=contact.object;
  assert.equal(house.kind,'house');
  assert.ok(touches(house,hit,.25));
  strike(r,contact,hit,'HE');
  assert.ok(house.breakage&&house.hp>0);
  assert.equal(touches(house,hit,.25),false);
  assert.equal(traceRange(r,start,end),null);
  assert.ok(restoreScene(s)&&s.range.street);
  assert.equal(traceRange(s.range,start,end).object.hp,house.max);
  reset(true,true,true);
  assert.ok(!s.range.street&&s.range.drill&&s.external);
  assert.deepEqual(s.kit.slots,['pistol','smg','rifle','pistol2','r99','ak47']);
  reset(true,true,false);enterBellfoundry(s);
  assert.ok(s.range.street&&!s.range.goalReached&&!s.range.drill&&!s.external);
  assert.equal(s.range.gate.lift,0);
});

test('title keeps three navigation choices, wardrobe and exit',async()=>{
  const {readFile}=await import('node:fs/promises');
  const html=await readFile(new URL('src/index.html',import.meta.url),'utf8');
  const [hangar]=html.match(/<section id="hangar".*?<\/section>/s);
  const buttons=Array.from(hangar.matchAll(/<button id="(\w+)".*?<\/svg>([^<]+)/gs),m=>m.slice(1));
  assert.deepEqual(buttons,[['combat','国王大道试玩'],['practice','射击场'],['titleSettings','设置'],['titleExit','退出游戏']]);
  assert.equal((hangar.match(/<nav .*?<\/nav>/s)[0].match(/<button\b/g)||[]).length,3);
  assert.match(hangar,/id="birdOpen"/);
  assert.match(hangar, /id="titleSettings" data-settings/);
  const {fieldNotes}=await import('./src/pause.js');
  assert.equal(fieldNotes(street().s).id,'combatMap');
  assert.equal(fieldNotes({range:{drill:{}},external:true}).id,'practiceMap');
});

test('city chart uses the same vehicle coordinates and no desert radio stations',async()=>{
  const {survey}=await import('./src/chart.js');
  const {s}=street();
  const city=survey(s);
  assert.deepEqual(city.player,{x:map.spawnX,z:map.spawnZ,yaw:0});
  assert.deepEqual(city.units,[]);
  assert.equal(city.support,null);
});
