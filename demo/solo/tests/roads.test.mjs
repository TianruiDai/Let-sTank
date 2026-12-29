import test from 'node:test';
import assert from 'node:assert/strict';
import {preset,check,edit,roadPath,buildRoute} from '../map-api.mjs';
import {move} from '../src/adventure/tools.js';

const add=['road-add',[[4,450],[130,450],[165,390],[200,790]],true];
test('curved hairpin, lateral segment and shared junction survive JSON',()=>{
  const base=preset(),m=JSON.parse(JSON.stringify(edit(base,[add])));
  assert.deepEqual(base,preset());
  assert.equal(m.version,2);
  assert.deepEqual(m.roads[0][2],[0,450]);
  assert.deepEqual(m.roads[3][0],[0,450]);
  assert.equal(check(m).warnings.length,0);
  move(m,'r3-0',-60,460);
  assert.deepEqual(m.roads[0][2],[-60,460]);
  const pts=roadPath(m,3);
  assert.ok(pts.length>4);
  for(const p of m.roads[3])assert.ok(pts.includes(p));
  assert.ok(buildRoute(m));
  assert.deepEqual(roadPath(edit(m,[['road-curve',3,false]]),3),m.roads[3]);
});
test('road deletion, shape and spacing constraints',()=>{
  const m=edit(preset(),[add,['road-remove',1]]);
  assert.deepEqual(m.curves,[false,false,true]);
  assert.equal(check({...m,curves:[]}).ok,false);
  for(const a of [['road-remove',0],['road-add',[[400,400],[401,400]],true],
    ['road-add',[[0,0],[551,500]],false],['road-grade',5],['road-curve',0,1]])
    assert.throws(()=>edit(m,[a]));
  assert.throws(()=>edit(m,[['roads',0,[[0,0],[1e180,600],[0,1800]]],['road-grade',0]]));
});
test('grading smooths an isolated bump and leaves distant terrain alone',()=>{
  const m=preset(),center=100*121+60;
  m.terrain=Array(24321).fill(0);
  m.terrain[center]=m.terrain[center+3]=200;
  const graded=edit(m,[['road-grade',0]]);
  assert.ok(graded.terrain[center]<200);
  assert.equal(graded.terrain[center+3],200);
  assert.ok(check(graded).roads[0].peakGradePercent<check(m).roads[0].peakGradePercent);
});
