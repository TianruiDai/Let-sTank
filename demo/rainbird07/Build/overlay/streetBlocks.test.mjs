import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterEscape,strike} from './src/range.js';
import {atlas} from './src/escapeMap.js';
import {captureRange,applyRange} from './src/crewRange.js';

function start(){
  const sim=createSim();
  sim.reset(true,true,false);
  enterEscape(sim.s);
  return sim.s;
}

test('the first block has staggered cover on both shoulders and a wide central lane',()=>{
  const posts=atlas.sites.filter(p=>p.z>384&&p.z<426&&Math.abs(p.x)<8);
  for(const side of [-1,1]){
    const shoulder=posts.filter(p=>Math.sign(p.x)===side);
    assert.ok(shoulder.some(p=>p.kind==='wall'));
    assert.ok(shoulder.some(p=>p.kind==='sandbags'||p.kind==='truck'));
  }
  for(const o of start().range.objects){
    if(o.z<=384||o.z>=426||!['house','wall','tower','truck','sandbags','crate'].includes(o.kind))continue;
    assert.ok(Math.abs(o.x)-.5*(Math.abs(o.c)*o.w+Math.abs(o.sn)*o.d)>=3.65,JSON.stringify([o.kind,o.x,o.z]));
  }
  assert.ok(atlas.sites.filter(p=>p.kind==='house').length>=250);
  assert.ok(atlas.sites.filter(p=>p.kind==='wall').length>=80);
});

test('a damaged district transmits whole brick courses losslessly and rejects invalid heights',()=>{
  const host=start(),guest=start();
  const masonry=host.range.objects.filter(o=>o.kind==='wall'||o.kind==='house');
  for(const [i,o] of masonry.entries()){
    strike(host.range,{object:o},{x:o.x,y:o.y+1+(i%5)*.37,z:o.z+1},i%3?'AP':'HE');
  }
  const snapshot=JSON.parse(JSON.stringify(captureRange(host)));
  assert.ok(applyRange(guest,snapshot));
  for(const o of masonry)assert.deepEqual(guest.range.objects[o.index].boxes,o.boxes);
  const damaged=snapshot.damage.filter(row=>row[5]!==null);
  assert.ok(damaged.length>=masonry.length);
  assert.ok(damaged.every(row=>typeof row[5]==='string'));
  const roof=damaged.find(row=>row[5].length===35);
  const original=roof[5];
  for(const invalid of [original.slice(1),original.slice(0,-1)+'1','?'+original.slice(1)]){
    roof[5]=invalid;
    assert.equal(applyRange(guest,snapshot),false);
  }
  const wall=damaged.find(row=>row[5].length===7);
  roof[5]=original;
  wall[5]='8888888';
  assert.equal(applyRange(guest,snapshot),false);
});
