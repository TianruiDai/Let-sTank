// Exercise the expedition logic with real metre-scale props, collision and
// ballistics. Only the street layout is replaced so other patrols cannot help.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterEscape,traceRange,touches} from './src/range.js';
import {heightAt,passable} from './src/escapeMap.js';
import {startOpposition,stepOpposition} from './src/opposition.js';

function lane(role,d,walker=false,props=[]){
  const sim=createSim();sim.reset(true,true);const {s}=sim;enterEscape(s);
  const r=s.range;
  const seed=r.objects;
  const objects=[[role,0,0],...props].map(([k,x,z],index)=>{
    const model=seed.find(q=>q.role===k||q.kind===k);
    z+=365;
    return {...model,index,x,z,y:heightAt(x,z),c:1,sn:0,yaw:0};
  });
  Object.assign(s,{x:walker?16:0,z:365+d,yaw:0,external:walker,hp:100});
  Object.assign(s.outdoor,{x:-16,y:1.59,z:0});
  r.objects=objects;startOpposition(r);
  const [enemy]=objects,events=[],hits=[],wounds=[];
  const actions={sound:(name)=>events.push(name),hit:(id,n)=>hits.push(n),hurt:n=>wounds.push(n)};
  const tick=(seconds,after=()=>{})=>{
    for(let i=0;i<Math.round(seconds*60);i++){
      stepOpposition(s,1/60,actions);
      after(i);
    }
  };
  return {s,r,enemy,objects,tick,events,hits,wounds};
}

test('a patrol reacts promptly, locks on to a crossing scout and breaks lock in cover',()=>{
  const {s,enemy,tick,wounds,objects:[,house]}=lane('rifle',36,true,[['house',0,22]]);
  house.hp=0;tick(.25);assert.ok(enemy.ai.seen);
  tick(1.7,()=>{s.outdoor.x+=2/60;});
  assert.ok(enemy.ai.shots>0,'a new contact triggers aimed fire before walking past');
  house.x=enemy.x+(s.x+s.outdoor.x-enemy.x)*.61;house.hp=house.max;
  tick(.05);assert.equal(enemy.ai.seen,false);
  const n=enemy.ai.shots;tick(.18);assert.equal(enemy.ai.shots,n);
  house.hp=0;s.outdoor.x=-23;
  tick(6,()=>{s.outdoor.x+=2.4/60;});
  assert.ok(wounds.length>0&&wounds.every(n=>n>=16),'accurate lead with increased damage');
});

test('automatic fire cannot acquire a scout behind a building, an unoccupied hull or at extreme range',()=>{
  const {s,tick,enemy,objects:[,house]}=lane('gunner',35,true,[['house',0,17]]);
  tick(5);assert.equal(enemy.ai.shots,0);
  house.hp=0;s.x=0;s.z=384;s.outdoor.x=0;s.outdoor.z=16;
  tick(5);assert.equal(enemy.ai.shots,0);
  s.outdoor.z=140;tick(5);assert.equal(enemy.ai.shots,0);
  // A lamp standard at (7.5,381) intercepts the ray at z=381.
  s.outdoor.x=7.5*21/16;s.outdoor.z=2;tick(2);assert.equal(enemy.ai.shots,0);
  s.outdoor.x=13;tick(3);
  assert.ok(enemy.ai.shots>=3);
});

test('infantry work a protected corner repeatedly, including a long sniper reload',()=>{
  for(const role of ['rifle','gunner','sniper']){
    const {r,s,tick,enemy:o,objects:[,wall]}=lane(role,28,false,[['wall',2.7,4]]);
    let fired=0,sheltered=false;
    tick(20,()=>{
      assert.ok(!touches(wall,o,.36));
      const hidden=traceRange(r,{x:o.x,y:o.y+1.15,z:o.z},{x:s.x,y:heightAt(s.x,s.z)+1.16,z:s.z},o);
      if(o.ai.shots>fired){
        assert.ok(!hidden);fired=o.ai.shots;
      }
      if(fired&&hidden?.object===wall)sheltered=true;
    });
    assert.ok(fired>=2&&sheltered,role+' should fire and resume after sheltering');
  }
});

test('armour backs into real cover after firing then peeks out for another aimed shell',()=>{
  const {r,s,tick,enemy:o,objects:[,house],hits,events}=lane('medium',42,false,[['house',6,9]]);
  let wasCovered=false,returnedFire=false,fired=0,previous={...o};
  tick(24,()=>{
    assert.ok(Math.hypot(o.x-previous.x,o.z-previous.z)<.07);
    previous={x:o.x,z:o.z};
    assert.ok(passable(o.x,o.z,1.51));
    for(const offset of [-1.44,0,1.44]){
      assert.ok(!touches(house,{x:o.x+offset*o.sn,z:o.z+offset*o.c},1.51));
    }
    const hidden=traceRange(r,{x:o.x,y:o.y+2.08,z:o.z},{x:s.x,y:heightAt(s.x,s.z)+1.16,z:s.z},o);
    if(o.ai.shots>fired){
      assert.ok(!hidden);fired=o.ai.shots;
      if(wasCovered)returnedFire=true;
    }
    if(fired&&hidden?.object===house)wasCovered=true;
  });
  assert.ok(wasCovered&&returnedFire);
  assert.ok(events.includes('enemyGun')&&hits.some(h=>h>26));
  o.modules.engine.hp=0;const parked=[o.x,o.z,o.yaw];tick(3);
  assert.deepEqual([o.x,o.z,o.yaw],parked);
});

test('a moving hull can be locked, but a broken turret and barrel cannot fire',()=>{
  const {s,tick,enemy,events,hits}=lane('heavy',48);
  s.x=-12;tick(5.5,()=>{s.x+=4/60;});
  assert.ok(events.includes('enemyGun')&&hits.some(h=>h>33));
  const n=enemy.ai.shots;enemy.modules.turret.hp=0;
  tick(12);assert.equal(enemy.ai.shots,n);
  enemy.modules.turret.hp=1;enemy.modules.barrel.hp=0;
  tick(4);assert.equal(enemy.ai.shots,n);
});

test('the spawn stays safe, but the north highway picket fires, hides behind masonry and returns',()=>{
  const sim=createSim();sim.reset(true,true);const {s}=sim;enterEscape(s);
  const r=s.range,post=r.objects.find(o=>o.kind==='tank'&&o.role==='heavy'&&o.z< -310);
  const audio=[],actions={sound:id=>audio.push(id),hit(){},hurt(){}};
  for(let i=0;i<8*60;i++)stepOpposition(s,1/60,actions);
  assert.ok(r.objects.every(o=>!o.ai?.shots));assert.deepEqual(audio,[]);
  s.x=0;s.z=-305;
  let shot=0,safe=false,out=false;
  for(let i=0;i<24*60;i++){
    stepOpposition(s,1/60,actions);
    const c=post.ai.screen;
    if(c?.phase==='hold'){
      const wall=r.objects[c.id];
      assert.equal(wall.kind,'house');
      assert.equal(traceRange(r,{x:post.x,y:post.y+1.12,z:post.z},
        {x:s.x,y:heightAt(s.x,s.z)+1.16,z:s.z},post,true)?.object,wall);
      safe=true;
    }
    if(post.ai.shots>shot){
      if(safe)out=true;
      shot=post.ai.shots;
    }
  }
  assert.ok(out&&audio.filter(e=>e==='enemyGun').length>=2);
});

test('heavy tanks, snipers and machine guns lose contact at the fog limit, even between scans',()=>{
  for(const role of ['heavy','sniper','gunner']){
    const {s,tick,enemy}=lane(role,64);
    tick(5);assert.ok(!enemy.ai.seen);assert.equal(enemy.ai.shots,0);
    s.z=410;tick(.4);assert.ok(enemy.ai.seen,role);
    s.z=435;tick(1/60);assert.equal(enemy.ai.seen,false);assert.equal(enemy.ai.shots,0);
    tick(6);assert.equal(enemy.ai.shots,0);
  }
});
