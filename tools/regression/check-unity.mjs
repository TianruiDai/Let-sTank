// Run from any directory on Node.js 22. Ignore only files Unity generates locally.
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
const root=fileURLToPath(new URL('../../',import.meta.url));
const read=p=>readFileSync(join(root,p),'utf8');
const guids=new Map();
function visit(path) {
  for(const entry of readdirSync(join(root,path),{withFileTypes:true})) {
    const p=path+'/'+entry.name;
    if(entry.name.startsWith('.') || /^Unity\/Assets\/(?:LocalOnly|LetsTank\/Generated)(?:\.meta)?$/.test(p))continue;
    if(p.endsWith('.meta')) {
      assert(existsSync(join(root,p.slice(0,-5))),p+' has no asset');
      continue;
    }
    assert(!entry.isSymbolicLink(),p);
    const meta=read(p+'.meta').match(/^guid: ([0-9a-f]{32})\r?$/m);
    assert(meta,'No Unity GUID: '+p);
    assert(!guids.has(meta[1]),'GUID collision: '+p+' and '+guids.get(meta[1]));
    guids.set(meta[1],p);
    if(entry.isDirectory())visit(p);
    else if(/\.(asmdef|json)$/.test(p))JSON.parse(read(p));
  }
}
visit('Unity/Assets');
for(const path of ['Unity/Assets/LetsTank/Scenes/Hangar.unity','Unity/ProjectSettings/EditorBuildSettings.asset']) {
  const refs=[...read(path).matchAll(/guid: ([0-9a-f]{32})/g)].map(m=>guids.get(m[1]));
  assert(refs.includes(path.endsWith('.unity')?'Unity/Assets/LetsTank/Runtime/TankGame.cs':'Unity/Assets/LetsTank/Scenes/Hangar.unity'),path);
}
const source=read('Unity/Assets/LetsTank/Editor/StockArtImporter.cs');
const packs=['cabin','sherman','hands','crew','guns','oasis','opposition','items'];
const setup=read('Unity/Assets/LetsTank/Editor/ProjectSetup.cs');
const declared=setup.match(/string\[\] Packs\s*=\s*\{([^}]+)\}/)[1].match(/\w+/g);
assert.deepEqual(declared.sort(),[...packs].sort(),'Unity stock pack list');
for(const pack of packs) {
  const data=gunzipSync(readFileSync(join(root,'art/runtime/rainbird07/'+pack+'.glb.gz')));
  assert.equal(data.subarray(0,4).toString(),'glTF');
  assert.equal(data.readUInt32LE(8),data.length);
  const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());
  const names=gltf.nodes.map(n=>n.name);
  const roots=gltf.scenes[gltf.scene??0].nodes.map(i=>names[i]);
  for(const mesh of gltf.meshes) {
    assert.equal(mesh.primitives.length,1,pack+' '+mesh.name);
    const primitive=mesh.primitives[0];
    assert.equal(primitive.mode??4,4);
    for(const attr of ['POSITION','NORMAL','COLOR_0'])
      assert(gltf.accessors[primitive.attributes[attr]],pack+' '+mesh.name+' '+attr);
    if(primitive.indices!=null)
      assert([5121,5123].includes(gltf.accessors[primitive.indices].componentType),pack+' index width');
  }
  if(pack==='cabin')for (const key of source.match(/var mounts=new\[\]\{([^}]+)\}/)[1].match(/\w+/g))
    assert(names.includes('Station_'+key+'_0'),'Cabin mount '+key);
  if(pack==='cabin'){
    for(let slot=0;slot<4;slot++)for(let variant=0;variant<3;variant++)
      assert(roots.includes('Station_slot'+slot+'_'+variant),'shell rack / AP / HE');
    const liner=JSON.parse(read('art/rainbird07/liner.json'));
    for(const key of ['Hulldriversandenginebulkhead','Castturretringandrevolvingplatform']){
      assert(roots.includes('Station_'+key+'_0'),key);
      assert(liner[key].length>0 && liner[key].length<=16000);
      for(const p of liner[key])assert(p.length===13 && /^[a-f0-9]{6}$/.test(p[0]) && p.slice(1).every(Number.isFinite));
    }
  }
  if(pack==='sherman')for (const key of ['Hull','BowGun','HeavyMG','Mantlet','Turret','Cannon','LongGun'])
    assert(names.includes(key),key);
  if(pack==='guns')for (const key of ['M1911','Thompson','Scout','Eagle']) assert(names.includes(key),key);
  if(pack==='items')for(const key of ['knife','wrench','AP','HE','canA','canB']) assert(roots.includes(key),key);
  if(pack==='oasis') {
    for(const key of ['house','tower','wall','tent','drum','cache','crate','sandbags','gate','truck','paper','palm','flak','wire'])
      assert(roots.includes(key),key);
    const gate=gltf.nodes[names.indexOf('gate')],pivot=gate.children.map(i=>gltf.nodes[i]).find(n=>n.name==='Pivot');
    assert(pivot?.mesh!=null && Math.abs(pivot.translation[0]-2.92)<.001 && Math.abs(pivot.translation[1]-1.14)<.001,'gate hinge');
  }
  if(pack==='sherman')assert.equal(names.filter(n=>n.startsWith('Link')).length,168);
  if(pack==='opposition')for(const role of ['rifle','sniper','gunner','tank','plane'])
    assert(roots.includes('Axis_'+role+'_body'),role);
  if(pack==='crew')assert.deepEqual(gltf.animations.map(a=>a.name).sort(),['angry','happy','sad','salute','shock','wink']);
  if(pack==='hands')assert.deepEqual(gltf.animations.map(a=>a.name).sort(),['Gauntlet_L','Gauntlet_R']);
}
console.log(guids.size+' stable asset GUIDs, scene bindings, '+packs.length+' source packs and cabin mounts OK');

// The map kernel is an import boundary, not a second copy of the simulation.
const game='Unity/Assets/LetsTank/';
const maps=game+'Runtime/Maps/';
const assembly=JSON.parse(read(maps+'LetsTank.Maps.asmdef'));
assert.equal(assembly.name,'LetsTank.Maps');
assert.deepEqual(assembly.references,[]);
assert.equal(assembly.autoReferenced,false);
for (const def of ['Runtime/LetsTank.Runtime','Editor/LetsTank.Editor','Tests/EditMode/LetsTank.Tests','Tests/PlayMode/LetsTank.PlayMode']) {
  const config=JSON.parse(read(game+def+'.asmdef'));
  assert(config.references.includes(assembly.name),def+' must reference the map kernel');
}
for (const file of readdirSync(join(root,maps)).filter(f=>f.endsWith('.cs'))) {
  assert(!/\b(UnityEditor|WorldState|MonoBehaviour|GameObject|Resources|MapLibrary|SceneView)\b/.test(read(maps+file)),
    file+' must not reach into the Unity host or runtime');
}
console.log('Map assembly boundaries OK');
