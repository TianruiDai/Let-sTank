// Isolate small street groups while retaining real collision, weapons and movement.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterBellfoundry,touches,traceRange} from './src/range.js';
import {startOpposition,stepOpposition} from './src/opposition.js';

function scene(...units){
  const sim=createSim();sim.reset(true,true);const {s}=sim;
  enterBellfoundry(s);s.x=s.z=s.yaw=0;
  const r=s.range;
  r.objects=units.map(([type,x,z],index)=>{
    const m=r.objects.find(b=>b.kind===type||b.role===type);
    return {...m,x,z,index,yaw:0,c:1,sn:0};
  });
  startOpposition(r);
  const actions={sound(){},hit(){},hurt(){}};
  function run(seconds,observe=()=>{}){
    for(let i=0;i<Math.round(60*seconds);i++){
      stepOpposition(s,1/60,actions);
      observe();
    }
  }
  return {s,r,run,units:r.objects};
}

test('a gun team anchors its lane while a rifleman displaces to crossfire, then both fire',()=>{
  const {units:[mg,rifle],run}=scene(['gunner',-2,-24],['rifle',2,-22]);
  let spread=0,previous={...rifle};
  run(10,()=>{
    spread=Math.max(spread,rifle.x-mg.x);
    assert.ok(Math.hypot(rifle.x-previous.x,rifle.z-previous.z)<.06);
    assert.ok(Math.hypot(rifle.x-2,rifle.z+22)<=10);
    previous={x:rifle.x,z:rifle.z};
  });
  assert.ok(mg.stride<.5,'a deployed gun should not constantly shuffle');
  assert.ok(spread>7,'support creates a wider angle');
  assert.ok(mg.ai.shots>=4&&rifle.ai.shots>=1);
});

test('a blocked rifleman uses a nearby report to find a lane without shooting through the obstacle',()=>{
  const {r,units:[mg,rifle,wall],run}=scene(['gunner',-6,-22],['rifle',0,-22],['wall',0,-17]);
  const clear=()=>!traceRange(r,{x:rifle.x,y:1.15,z:rifle.z},{x:0,y:1.16,z:0},rifle);
  assert.ok(!clear());let count=0;
  run(10,()=>{
    assert.ok(!touches(wall,rifle,.36));
    if(count!==rifle.ai.shots){assert.ok(clear());count=rifle.ai.shots;}
  });
  assert.ok(mg.ai.shots&&count,'a report should wake the hidden rifleman');
});

test('a post cannot track invisible movement behind a wall, and forgets an old sighting',()=>{
  const {s,units:[tank,house],run}=scene(['tank',0,-28],['house',0,-12]);
  house.hp=0;run(.5);house.hp=house.max;run(.25);
  s.x=4;run(1);
  assert.ok(Math.abs(tank.turret)<.001);
  run(7);assert.equal(tank.ai.shots,0);assert.equal(tank.ai.engaged,false);
});

test('a nearby loss interrupts the burst once and provokes a change of position',()=>{
  const {units:[mg,friend],run}=scene(['gunner',0,-22],['sniper',3,-22]);
  for(let i=0;i<360&&!mg.ai.burst;i++)run(1/60);
  assert.ok(mg.ai.burst);const count=mg.ai.shots,x=mg.x;
  friend.hp=0;run(.6);
  assert.equal(mg.ai.shots,count);assert.equal(mg.ai.burst,0);
  run(1.4);assert.ok(Math.abs(mg.x-x)>1);
  run(4);assert.ok(mg.ai.shots>count,'do not react to the same casualty indefinitely');
});

test('a wounded rifleman breaks contact and returns fire only after moving',()=>{
  const {units:[rifle],run}=scene(['rifle',0,-20]);
  run(3.9);const x=rifle.x,z=rifle.z;rifle.hp-=30;run(.6);
  assert.equal(rifle.ai.shots,0);assert.ok(Math.hypot(rifle.x-x,rifle.z-z)>.55);
  run(5);assert.ok(rifle.ai.shots);
});

test('a working tank sight allows limited lead only on a visible, steadily moving target',()=>{
  const {s,units:[tank],run}=scene(['tank',0,-28]);
  run(1,()=>{s.x+=4/60;});
  assert.ok(tank.turret>Math.atan2(s.x+1,28));
  assert.ok(tank.turret<Math.atan2(s.x+3,28));
  run(1);assert.ok(Math.abs(tank.turret-Math.atan2(s.x,28))<.002);
});

test('an infantryman can escape an encroaching hull without entering its footprint',()=>{
  const {s,units:[rifle],run}=scene(['rifle',0,-20]);
  s.x=3.1;s.z=-20;
  const start=Math.hypot(s.x-rifle.x,s.z-rifle.z);
  run(1.25,()=>assert.ok(rifle.x<=.001,'must move away from the approaching flank'));
  assert.ok(Math.hypot(s.x-rifle.x,s.z-rifle.z)>start+1.5);
});

test('a spotter report does not propagate through another unseen unit to a whole block',()=>{
  const {units:[spot,second,third],run}=scene(['gunner',-11,-22],['rifle',0,-22],['rifle',12,-22],
    ['house',0,-15],['house',8,-15]);
  run(.4);
  assert.equal(spot.ai.seen,true);assert.equal(second.ai.engaged,true);
  assert.equal(second.ai.seen,false);assert.ok(!third.ai.engaged);
});

test('a hidden operator cannot be tracked between two optical samples',()=>{
  const {s,units:[tank,house],run}=scene(['tank',0,-28],['house',0,-12]);
  house.hp=0;run(1/60);house.hp=house.max;s.x=4;run(.083);
  assert.ok(Math.abs(tank.turret)<.001);
});

test('an uncovered sniper relocates during reload, not during the warning glint',()=>{
  const {units:[sniper],run}=scene(['sniper',0,-28]);
  let glint=0;
  run(8,()=>{
    if(sniper.glint>0){glint+=1/60;assert.ok(sniper.speed===0);}
  });
  assert.ok(glint>2);assert.equal(sniper.ai.shots,1);
  run(3);assert.ok(Math.abs(sniper.x)>1);
  assert.equal(sniper.ai.shots,1);
});
