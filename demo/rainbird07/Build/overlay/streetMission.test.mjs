import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterBellfoundry,moveRange,restoreScene,advanceRange,launch,strike} from './src/range.js';
import {tickStreetMission,unlocked,missionHint} from './src/streetMission.js';

function party(){
  const sim=createSim();sim.reset(true,true,false);
  const ship=sim.s;enterBellfoundry(ship);
  Object.assign(ship,{x:5.5,z:-13,yaw:Math.PI/2});
  const team=[1,2,3,0].map(seat=>({seat,hp:100,external:!seat,outdoor:{x:0,z:16.1}}));
  const run=(sec=1,actors=team)=>{
    for(let i=0;i<Math.round(sec*60);i++)tickStreetMission(ship,actors,1/60);
    return ship.range.mission;
  };
  return {ship,team,run};
}
test('driving through a destroyed barrier without powering the locks never wins',()=>{
  const {ship}=party();ship.x=40;ship.z=-56;
  moveRange(ship,{...ship});assert.equal(ship.range.gate.open,false);
  ship.range.gate.hp=0;ship.z=-68;moveRange(ship,{...ship});
  assert.equal(ship.range.goalReached,false);
});
test('4 crew need separate live stations, nearby parked vehicle, dismounted operator and uninterrupted time',()=>{
  const {ship,team,run}=party();
  for(const p of team){
    p.hp=0;assert.equal(run().a,0);p.hp=100;
    if(p.seat){const n=p.seat;p.seat=4;assert.equal(run().a,0);p.seat=n;}
  }
  ship.speed=2;assert.equal(run().a,0);ship.speed=0;
  ship.x+=10;team[3].outdoor.z+=10;assert.equal(run().a,0);
  ship.x-=10;team[3].outdoor.z-=10;
  const m=run(2);assert.ok(Math.abs(m.a-.5)<1e-6);
  team[3].climb=true;run(1);assert.ok(Math.abs(m.a-.38)<1e-6);
  team[3].climb=false;run(3);assert.equal(m.a,1);assert.equal(unlocked(ship.range),false);
  Object.assign(ship,{x:22,z:-23.5});
  team[3].outdoor.z=-7.5;run(5.9);assert.ok(m.b<1);run(.2);
  assert.ok(unlocked(ship.range));assert.match(missionHint(ship),/海关/);
  Object.assign(ship,{x:40,z:-56});moveRange(ship,{...ship});assert.equal(ship.range.gate.open,true);
  ship.z=-68;moveRange(ship,{...ship});assert.equal(ship.range.goalReached,true);
});
test('solo, duo and trio can start at B, but skipping the required station stalls progress',()=>{
  for(const seats of [[0],[1,0],[1,3,0]]){
    const {team,ship,run}=party();
    const actors=team.filter(p=>seats.includes(p.seat));
    Object.assign(ship,{x:22,z:-23.5});
    team[3].outdoor.z=-7.5;
    if(seats.length>1){actors[0].seat=2;assert.equal(run(2,actors).b,0);actors[0].seat=1;}
    let m=run(6,actors);assert.equal(m.b,1);assert.equal(m.a,0);
    Object.assign(ship,{x:5.5,z:-13});team[3].outdoor.z=16.1;run(4,actors);
    assert.equal(m.a,1);assert.ok(unlocked(ship.range));
    Object.assign(ship,{x:-32,z:30});assert.ok(restoreScene(ship));assert.ok(!unlocked(ship.range));
  }
});

test('the boiler bypass stops a fast hull until the gunner clears the central wall',()=>{
  const {ship:s}=party(),r=s.range;
  const wall=r.objects.find(o=>o.kind==='wall'&&o.x===13.5&&o.z===-24);
  const drive=()=>{
    Object.assign(s,{x:5.5,z:-23.6,yaw:Math.PI/2,speed:6});
    for(let i=0;i<160&&s.speed;i++){
      const prev={x:s.x,z:s.z,yaw:s.yaw};s.x+=.1;
      moveRange(s,prev,()=>{});
    }
    return s.x;
  };
  assert.ok(drive()<13.5,'bricks must stop a full-speed ram');
  for(let i=0;i<100;i++)strike(r,{object:wall},{x:13.25,y:.8,z:-24},'mg');
  assert.equal(wall.hp,wall.max,'small arms must not clear the shortcut');
  Object.assign(s,{x:5.5,z:-23.6,yaw:Math.PI/2,pitch:-.13,turret:0,round:'HE'});
  launch(s,'main',()=>{});
  for(let i=0;i<60;i++)advanceRange(r,1/60,()=>{});
  assert.equal(wall.hp,0);
  assert.ok(drive()>21,'the destroyed wall should not leave an invisible collider');
});
