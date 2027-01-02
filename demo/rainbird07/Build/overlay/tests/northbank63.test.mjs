import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import * as kit from '../src/kit.js';
import * as range from '../src/range.js';
import * as drill from '../src/drill.js';
function play(){
  const sim=createSim();sim.reset(true,true,true);
  sim.s.combatLive=true;sim.s.range.ceasefire=true;
  return sim;
}
test('four personal slots, four shared hooks, nine distinct practice weapons',()=>{
  const sim=createSim(),{s}=sim;
  assert.equal(s.kit.slots.length,4);assert.equal(s.kit.rounds.length,4);
  assert.equal(new Set(kit.rackGuns).size,4);assert.equal(new Set(kit.gunTypes).size,9);
  for(const id of kit.gunTypes.filter(x=>!kit.rackGuns.includes(x))){
    sim.use(id);assert.ok(!kit.gunOnRack(s,id));assert.ok(!s.kit.slots.includes(id));
  }
  for(const id of kit.rackGuns)sim.use(id);
  assert.deepEqual(s.kit.slots,kit.rackGuns);sim.kit.select(4);assert.equal(s.kit.active,3);
  assert.equal(drill.equipDrill(sim,kit.rackGuns,0),false);
});
test('bench validates four different guns, only within reach, and remembers on respawn',()=>{
  const sim=play(),{s}=sim,old=s.kit.slots.slice();
  for(const list of [[],old.slice(1),[...old,'ak47'],[...old.slice(1),'mag'],[...old.slice(1),old[1]]]){
    assert.equal(drill.equipDrill(sim,list,0),false);assert.deepEqual(s.kit.slots,old);
  }
  const chosen=['r99','ak47','forge','pulse'];
  s.outdoor.x=9;assert.equal(drill.equipDrill(sim,chosen,0),false);
  s.outdoor.x=0;assert.ok(drill.equipDrill(sim,chosen,1));kit.toggleOptic(s);drill.resetShooter(s,1);
  assert.deepEqual(s.kit.slots,chosen);assert.equal(kit.opticPower(s.kit),3);
  const bench=drill.benchPose;
  assert.equal(range.footClear(s,bench.x,bench.z-s.z),false);
});
test('the bench leaves both scoring targets visible from the firing line',()=>{
  const {s}=play(),r=s.range;
  const sheets=r.objects.filter(o=>o.kind==='paper');
  assert.equal(sheets.length,2);
  for(const paper of sheets)for(const dx of [-.55,0,.55]){
    const dest={x:paper.x+dx*paper.c,y:1.46,z:paper.z-dx*paper.sn};
    assert.equal(range.traceRange(r,{x:0,y:1.59,z:0},dest)?.object?.index,paper.index);
  }
});
test('every gun can fire beyond two magazines without reloading in practice',()=>{
 for(const gun of kit.gunTypes){
   const sim=play(),{s}=sim,k=s.kit;
   const list=[gun,...kit.gunTypes.filter(x=>x!==gun).slice(0,3)];
   assert.ok(drill.equipDrill(sim,list,0));
   const n=kit.magSize(gun)*2+1;
   for(let i=0;i<n;i++){
     sim.kit.trigger();sim.kit.reload();
     for(let j=0;j<80;j++)sim.kit.step(1/60);
     assert.equal(k.reload,0);assert.equal(k.ammo,kit.magSize(gun));
   }
   assert.equal(s.range.drill.shots,gun==='pulse'?3*n:n);
 }
});
test('burst is three timed shots, swapping aborts it, scatter scores once per shell',()=>{
 const sim=play(),{s}=sim;
 drill.equipDrill(sim,['pulse','forge','halo','ak47'],0);
 sim.kit.trigger();assert.equal(s.range.drill.shots,1);
 for(let i=0;i<18;i++)sim.kit.step(1/60);
 assert.equal(s.range.drill.shots,3);
 sim.kit.step(.2);sim.kit.trigger();sim.kit.select(1);sim.kit.step(.25);
 assert.equal(s.range.drill.shots,4);
 sim.kit.trigger();assert.equal(s.range.drill.shots,5);
 assert.ok(s.range.drill.hits<=5);
 assert.equal(s.field.effects.length,8);
});
test('all three new sights interpolate on the same input axis',()=>{
 const sim=play(),{s}=sim,k=s.kit;
 drill.equipDrill(sim,['pulse','forge','halo','ak47'],0);
 for(const [i,low,high] of [[0,1,2],[1,1,1],[2,3,6]]){
   k.active=i;k.aiming=true;sim.kit.step(.4);
   assert.equal(kit.opticPower(k),low);const f=kit.weaponFov(k);
   assert.ok(kit.toggleOptic(s));assert.equal(kit.weaponFov(k),f);sim.kit.step(.4);
   assert.equal(kit.opticPower(k),high);assert.notEqual(kit.weaponFov(k),f);
   assert.ok(Math.abs(Math.tan(76*Math.PI/360)/Math.tan(kit.weaponFov(k)*Math.PI/360)-high)<1e-6);
 }
});
test('moving drill profiles jump, crouch and slide, ray tests follow their visible height',()=>{
 const {s,tick}=play(),r=s.range,actors=r.objects.filter(o=>o.kind==='soldier');
 assert.ok(actors.length>=10);
 let jump=0,crouch=0,slide=0;
 for(let n=0;n<60*18;n++){
   tick(1/60);
   for(const o of actors){
     const touches=y=>range.traceRange(r,{x:o.x,y,z:o.z+.7},{x:o.x,y,z:o.z-.7})?.object===o;
     if(o.y>.5){jump++;assert.equal(touches(.3),false);assert.ok(touches(1.9));}
     if(o.duck>.93){crouch++;assert.equal(touches(1.54),false);assert.ok(touches(.68));}
     if(o.slide>.85&&o.speed>3){slide++;assert.equal(touches(1.42),false);}
   }
 }
 assert.ok(jump&&crouch&&slide);assert.ok(actors.every(o=>o.stride>1));assert.equal(s.hp,100);
});
test('all nine arsenal names retain the original model and selection ID',()=>{
  const labels={
    pistol:'M1911 墨锋',pistol2:'沙漠之鹰 惊雷',smg:'汤普森 回声',rifle:'M1903A4 霜隼',
    r99:'R-99 掠影',ak47:'AK-47 烬牙',pulse:'L-27 岚脉',forge:'K-8 熔炉',halo:'H-6 霁光'
  };
  assert.deepEqual([...kit.gunTypes].sort(),Object.keys(labels).sort());
  assert.equal(new Set(kit.gunTypes.map(id=>kit.kitNames[id])).size,9);
  for(const [id,full] of Object.entries(labels)){
    assert.equal(kit.kitNames[id],full);
    assert.equal(kit.gunModels[id]+' '+kit.gunTitles[id],full);
  }
});
