import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {assets,edit,check,preset} from '../map-api.mjs';
const file=p=>fileURLToPath(new URL('../'+p,import.meta.url));
const example=p=>JSON.parse(readFileSync(file('maps/'+p+'.json')));
test('recipe replay is deterministic and leaves source unchanged',()=>{
 const base=edit(preset(),example('base'));
 const m=edit(base,example('ridges'));
 assert.notDeepEqual(base.terrain,m.terrain);
 assert.deepEqual(edit(base,example('ridges')),m);
 assert.ok(check(m).ok);assert.equal(check(m).roads[0].lengthM,1800);
 assert.equal(m.props.length,12);
});
test('invalid operations and map versions rejected, warnings independent',()=>{
 const m=preset();
 assert.throws(()=>edit(m,[['remove',-1]]));
 assert.throws(()=>edit(m,[['brush','level',0,10,-1,1]]));
 assert.throws(()=>edit(m,[['add',['jet',0,0]]]));
 assert.equal(check({version:2}).ok,false);
 m.roads[0][1]=null;
 assert.ok(check(m).errors[0].includes('roads[0][1]'));
 const n=preset();n.props.push(n.props[0]);assert.equal(check(n).warnings.length,1);
});
test('catalog measures all eight models',()=>{
 const items=assets();assert.equal(items.length,8);
 assert.ok(items.every(a=>a.sizeXYZ.every(x=>x>0)));
});
test('CLI rejects unknown command with a JSON error',()=>{
 const res=spawnSync(process.execPath,[file('map.mjs'),'unknown'],{encoding:'utf8'});
 assert.equal(res.status,1);assert.equal(JSON.parse(res.stdout).ok,false);
});
