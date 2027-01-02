import test from 'node:test';
import assert from 'node:assert/strict';
import {sendAir} from './src/airRelief.js';
import {stepOpposition,startOpposition} from './src/opposition.js';
import {heightAt} from './src/escapeMap.js';
import {createSim} from './src/sim.js';
import {advanceRange,createRange,strike} from './src/range.js';
import {FOG_SIGHT} from './src/northWeather.js';

function squad(n=1){
  const {s}=createSim();
  const r=s.range=createRange(true);
  Object.assign(s,{x:0,z:240,hp:100});
  const planes=r.objects.filter(o=>o.kind==='plane').slice(0,n);
  planes.forEach((o,index)=>Object.assign(o,{terrain:true,reserve:true,hp:0,fall:1,index}));
  Object.assign(r,{street:true,run:{},objects:planes.slice()});
  startOpposition(r);
  r.opposition.time=241;
  const sounds=[],actions={sound:sound=>sounds.push(sound),hit(){},hurt(){}};
  function tick(seconds,check=()=>{}){
    for(let i=0;i<Math.round(seconds*60);i++){
      advanceRange(r,1/60,actions.sound);
      stepOpposition(s,1/60,actions);
      check(i/60);
    }
  }
  return {s,r,planes,tick,sounds};
}

test('two planes cross at different times, fire only inside the fog, then leave the play area',()=>{
  const {s,r,planes,tick,sounds}=squad(2);
  const crew=[s,{x:s.x,z:s.z-103}];
  assert.equal(sendAir(s,planes,s,0,crew,6).length,2);
  for(const p of planes){
    assert.equal(p.hp,p.max);assert.equal(p.ai.wave,6);
    assert.ok(crew.every(q=>Math.hypot(p.x-q.x,p.z-q.z)>=88));
  }
  const fired=[],seen=new Map(),prev=planes.map(p=>({...p}));
  tick(50,t=>{
    for(const p of planes){
      const last=prev[p.index];
      if(p.hp){
        assert.ok(Math.hypot(p.x-last.x,p.z-last.z)<.7);
        assert.ok(p.y>heightAt(p.x,p.z)+16);
      }
      Object.assign(last,p);
      if(p.ai.shots>(seen.get(p)||0)){
        assert.ok(Math.hypot(p.x-s.x,p.z-s.z,p.y-heightAt(s.x,s.z))<FOG_SIGHT);
        if(!seen.has(p))fired.push(t);
        seen.set(p,p.ai.shots);
      }
    }
  });
  assert.equal(fired.length,2);
  assert.ok(fired[1]-fired[0]>1.5);
  assert.equal(sounds.filter(k=>k==='flyby').length,2);
  assert.equal(sounds.includes('blast'),false);
  assert.ok(planes.every(p=>p.ai.sortieDone&&!p.hp&&p.ai.shots<=6));
  assert.equal(r.incoming.length,0);
});

test('a fixed attack course cannot follow a player through fog and does not fire through cover or during ceasefire',()=>{
  for(const cover of [false,true]){
    const {s,r,planes,tick,sounds}=squad();
    const [p]=sendAir(s,planes,s,0,[s],4);
    const start=p.z;r.ceasefire=true;tick(5);assert.equal(p.z,start);
    r.ceasefire=false;
    if(cover)r.objects.push({index:1,kind:'house',x:0,z:s.z-6,y:0,sn:0,c:1,hp:100,radius:10,boxes:[[-6,6,-2,25,-1,1]]});
    else s.x+=90;
    tick(10);
    assert.equal(p.ai.shots,0);assert.ok(!sounds.includes('enemyBurst'));
    assert.ok(p.z>s.z&&Math.abs(p.x)<.01);
  }
});

test('a downed reinforcement crashes once at surveyed height and can return on a later wave',()=>{
  const {s,r,planes,tick,sounds}=squad();
  const [p]=sendAir(s,planes,s,0,[s],4);
  tick(2.3);
  strike(r,{object:p,part:'机身'},p,'AP');
  assert.equal(p.hp,0);tick(8);
  assert.ok(p.ai.landed);assert.equal(p.speed,0);assert.equal(p.y,heightAt(p.x,p.z));
  const at=[p.x,p.z];tick(2);
  assert.deepEqual([p.x,p.z],at);
  assert.equal(sounds.filter(k=>k==='blast').length,1);
  s.x+=160;
  sendAir(s,planes,s,0,[s],7);
  assert.equal(p.hp,p.max);assert.equal(p.ai.landed,undefined);assert.equal(p.ai.wave,7);
  r.run.failed=true;const last=p.z;tick(5);assert.equal(p.z,last);assert.equal(p.ai.shots,0);
});
