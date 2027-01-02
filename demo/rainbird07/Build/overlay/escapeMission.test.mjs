import {test} from 'node:test';
import assert from 'node:assert/strict';
import {atlas,heightAt} from './src/escapeMap.js';
import {createSim} from './src/sim.js';
import {enterEscape,moveRange,traceRange,strike,touches} from './src/range.js';
import {transmit,tickRun,signalAt} from './src/escapeMission.js';

function play(){
 const a=createSim();a.reset(true,true);enterEscape(a.s);a.seat(1);return a;
}
test('no reinforcement, no intel out of coverage, unique shared windows at all six relays',()=>{
 const a=play(),{s}=a,r=s.range;
 assert.equal(signalAt(s),-1);
 transmit(s);a.use('power');a.use('mic');
 for(let j=0;j<120;j++)a.tick(1/60);
 assert.deepEqual(r.run.known,[]);assert.equal(s.field.escort.length,0);
 for(const [i,p] of atlas.signals.entries()){
   s.x=p.x;s.z=p.z;s.time+=8;transmit(s);
   s.time+=8;transmit(s);
   assert.equal(r.run.known.length,i+1);
   assert.equal(r.run.report,i);
   assert.ok(!s.intel.support);
 }
});
test('reaching B on foot, abandoning a scout, casualties and engine loss cannot win',()=>{
 const a=play(),{s}=a,r=s.range,crew=[s,{external:true,hp:100,seat:0}];
 s.x=atlas.goal.x;s.z=atlas.goal.z;
 tickRun(s,crew,.02);assert.ok(!r.goalReached);
 crew[1].external=false;crew[1].hp=0;tickRun(s,crew,.02);assert.ok(!r.goalReached);
 crew[1].hp=50;s.engine=false;tickRun(s,crew,.02);assert.ok(!r.goalReached);
 s.engine=true;s.seat=0;tickRun(s,crew,.02);assert.ok(!r.goalReached);
 s.seat=1;tickRun(s,crew,.02);assert.ok(r.goalReached);assert.equal(r.run.known.length,0);
 const before=[s.x,s.z,s.yaw,s.fuel,s.time];
 a.press('KeyE');a.press('KeyW');a.tick(.1);
 assert.ok(!s.engine&&s.brake);assert.deepEqual([s.x,s.z,s.yaw,s.fuel,s.time],before);
});
test('all crew down ends the run, including solo',()=>{
 const {s}=play();s.hp=0;tickRun(s,[s],.02);
 assert.ok(s.range.run.failed);assert.ok(!s.range.goalReached);
});
test('bullets and overrun leave scenery intact, HE clears a real lane with ballistic cover',()=>{
 const {s}=play(),r=s.range;
 for(const kind of ['crate','drum','sandbags','wire','tower','truck','wall','house','tent','flak']){
   const o=r.objects.find(o=>o.kind===kind);
   if(!o)continue;
   for(const type of ['pistol','pistol2','smg','rifle','mg','knife'])for(let n=0;n<25;n++)strike(r,{object:o},o,type);
   assert.equal(o.hp,o.max,kind);assert.ok(!o.breakage);
 }
 const q=atlas.barriers[0],line=r.objects.filter(o=>o.role==='barrier'&&o.z===q.z);
 assert.equal(line.length,3);
 const center=line.find(o=>o.x===q.x);
 const prev={x:q.x,z:q.z+5,yaw:0};Object.assign(s,prev,{z:q.z+2,speed:8});moveRange(s,prev);
 assert.equal(s.z,prev.z);assert.ok(!center.breakage);
 strike(r,{object:center},{x:q.x,y:center.y+.8,z:q.z+.25},'HE');
 assert.equal(center.hp,0);
 for(const o of line){
   assert.ok(!touches(o,q,1.75),'solid road centre');
   if(o===center)continue;
   const x=o.x+Math.sign(o.x-q.x)*1.2,y=heightAt(x,o.z)+.7;
   assert.equal(traceRange(r,{x,y,z:o.z+2},{x,y,z:o.z-2})?.object?.index,o.index,'remaining side cover');
 }
 for(let z=q.z+5;z>=q.z-5;z-=.15){
   const old={x:s.x,z:s.z,yaw:0};s.z=z;moveRange(s,old);
   assert.equal(s.z,z);
 }
});
