// Execute the public v0.22 rules in demo/solo, not a second copy of the formulas.
// Run from any directory with Node 22. --check is read-only.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createRange, advanceRange, traceRange, strike } from '../../demo/solo/src/range.js';
import { stations, createIntel, radioNet } from '../../demo/solo/src/intel.js';
import { gunTypes, magSize, reloadPeriod } from '../../demo/solo/src/kit.js';
import { weapons } from '../../demo/solo/src/weapons.js';

const source = new URL('../../demo/solo/package.json', import.meta.url);
const target = new URL('../../Unity/Assets/LetsTank/Tests/EditMode/Fixtures/v022.json', import.meta.url);
const {version} = JSON.parse(await readFile(source, 'utf8'));
assert.equal(version, '0.22.0', 'This exporter requires the frozen demo/solo tree');
const dt = 1/60;
const noop = () => {};
const modules = ['left', 'right', 'engine', 'armor', 'barrel', 'mg', 'turret'];

function layout(drill) {
  const {objects} = createRange(false, drill);
  const actors = objects.filter(o => ['tank','plane','soldier'].includes(o.kind));
  return {
    hp: objects.map(o => o.hp),
    x: actors.map(o => o.x),
    z: actors.map(o => -o.z)
  };
}

function radio(u) {
  const s = {x:0, z:0, time:0, channel:u.id, radio:true, intel:createIntel()};
  const device = radioNet(s, noop, noop);
  device.tune();
  const listen = s.intel.listen;
  device.step(listen);
  assert.deepEqual(s.intel.known, [u.id]);
  device.call();
  device.step(s.echo);
  return {name:u.name, x:u.x, z:-u.z, radius:u.radius, listen, travel:s.intel.support.duration};
}

function hit(weapon, index, x, height, distance, expectedPart) {
  const range = createRange();
  const o = range.objects[index];
  // Leave the real layout in place, but square the tank to the firing line.
  if (o.modules) { o.yaw = 0; o.c = 1; o.sn = 0; }
  const p = {x:o.x+x, y:height, z:o.z+distance};
  const dz = -Math.sign(distance);
  const contact = traceRange(range,p,{...p,z:o.z});
  assert.equal(contact?.object.index,index,'Blocked probe line for '+weapon);
  if (expectedPart) assert.equal(contact.id,expectedPart);
  let ticks=0;
  if (weapons[weapon].speed) {
    range.bullets.push({type:weapon,p:{...p},v:{x:0,y:0,z:dz*weapons[weapon].speed},age:0});
    while (range.bullets.length && ticks<120) { advanceRange(range,dt,noop); ticks++; }
    assert.equal(range.bullets.length,0);
  } else {
    strike(range,contact,{...p,z:p.z-distance*contact.t},weapon,noop);
  }
  return {
    weapon, index, x:p.x, y:p.y, z:-p.z, direction:-dz, ticks, hp:o.hp,
    parts:o.modules ? modules.map(id=>o.modules[id].hp) : []
  };
}

const shots=[];
for (const type of [...gunTypes,'knife','mg','AP','HE']) {
  shots.push(hit(type,4,0,1.2,1)); // infantry
  shots.push(hit(type,11,0,.63,1)); // supply crate
}
for (const type of ['AP','HE']) {
  shots.push(hit(type,0,-1.25,.68,5.3,'left'), hit(type,0,1.25,.68,5.3,'right'),
    hit(type,0,0,.98,-5.3,'engine'), hit(type,0,-.55,1.02,5.3,'armor'),
    hit(type,0,0,2.08,5.3,'barrel'), hit(type,0,.63,1.48,5.3,'mg'),
    hit(type,0,.46,2.05,5.3,'turret'));
}

const fixture = {
  version, africa:layout(false), range:layout(true),
  guns:gunTypes.map(name=>({name, capacity:magSize(name), reload:reloadPeriod({slots:[name],active:0})})),
  radio:stations.map(radio), shots
};
// One record per line for review. Use a fixed decimal precision across hosts.
const json = x => JSON.stringify(x, (_,v) => typeof v==='number'?+v.toFixed(6):v);
const output = '{\n'+Object.entries(fixture).map(([key,value]) => {
  const text=Array.isArray(value)?'[\n    '+value.map(json).join(',\n    ')+'\n  ]':json(value);
  return '  '+json(key)+': '+text;
}).join(',\n')+'\n}\n';
if (process.argv.includes('--check')) {
  if ((await readFile(target,'utf8')).replaceAll('\r\n','\n')!==output) {
    throw new Error('v0.22 fixture drift. Inspect the baseline and exporter before regenerating.');
  }
} else await writeFile(target,output);
console.log('v'+version+' / '+shots.length+' shots, '+stations.length+' radio channels, '+
  gunTypes.length+' firearms, '+(fixture.africa.hp.length+fixture.range.hp.length)+' map entries');
