import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {actionText} from './src/panel.js';
import {gunTypes,rackGuns} from './src/kit.js';
import {createLocker} from './src/locker.js';
import {approachPoint,cabinTarget} from './src/walk.js';

test('Tab can only bring up a workshop, never a weapons menu',()=>{
  const {s}=createSim();
  assert.equal(actionText('armory',s,true),'');
  const stub={hidden:true,dataset:{},addEventListener(){}};
  const old=globalThis.document;
  try{
    globalThis.document={getElementById:()=>stub};
    const locker=createLocker({s},{play(){}});
    locker.open('armory',true);
    assert.equal(locker.active,false);assert.equal(stub.hidden,true);
  }finally{globalThis.document=old;}
});
test('each reachable rifle or handgun has one cue and leaves the rack on first click',()=>{
  const sim=createSim(),{s}=sim;sim.reset(true,true);sim.seat(0);
  const pos=approachPoint('armory',null);
  assert.deepEqual(rackGuns,['pistol','r99','ak47','rifle']);
  for(const id of gunTypes.filter(id=>!rackGuns.includes(id))){
    assert.equal(actionText(id,s,true),'');
    assert.equal(cabinTarget(s,pos,{id,near:true}),false);
    sim.use(id);assert.ok(s.kit.slots.every(t=>t===null));
  }
  for(const id of rackGuns){
    assert.match(actionText(id,s,true),/^左键 · [^·]+$/);
    assert.equal(cabinTarget(s,pos,{id,near:true}),true);
    assert.equal(cabinTarget(s,pos,{id,near:false}),false);
    assert.equal(actionText(id,s,false),'');
    sim.use(id);
    assert.equal(s.kit.slots[s.kit.active],id);
    assert.equal(actionText(id,s,true),'');
    assert.equal(cabinTarget(s,pos,{id,near:true}),false);
  }
  assert.deepEqual(s.kit.slots,rackGuns);
  sim.kit.putAway();
  assert.equal(s.kit.slots.filter(Boolean).length,3);
});
test('a gun held by a crewmate and empty mount hardware are never valid targets',()=>{
  const {s}=createSim(),p=approachPoint('armory',null);
  s.claimed=['r99'];
  assert.equal(actionText('r99',s,true),'');
  assert.equal(cabinTarget(s,p,{id:'r99',near:true}),false);
  assert.equal(cabinTarget(s,p,{id:'rifle',near:true,obj:{userData:{rackFixture:true}}}),false);
});

import {ShaderChunk} from 'three';
import {FOG_NEAR,FOG_FAR,FOG_SIGHT,radialFog} from './src/northWeather.js';
test('a distant flank silhouette fades by radial distance just like a centred one',()=>{
  const chunks={...ShaderChunk};
  radialFog(chunks);const once={...chunks};radialFog(chunks);
  assert.deepEqual(chunks,once);
  assert.match(chunks.fog_vertex,/vMistVector = mvPosition.xyz/);
  assert.match(chunks.fog_fragment,/length\(vMistVector\)/);
  assert.match(chunks.fog_fragment,/fogDensity/);
  assert.ok(FOG_NEAR<FOG_SIGHT&&FOG_SIGHT<FOG_FAR);
});

test('the actual four mounted models sit on distinct trays and clear when taken',async t=>{
  const {buildEquipment}=await import('./src/equipment.js');
  const {Group,Box3}=await import('three');
  const ctx=new Proxy({},{get:(o,k)=>o[k]??(()=>ctx)});
  const original=globalThis.document;
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  const tower=new Group(),models=new Map(),supplies=[];
  const update=buildEquipment(tower,(id,o)=>{
    o.userData.interact=id;
    if(id==='mag'||id==='ammo')supplies.push(o);
    if(gunTypes.includes(id)){
      if(!models.has(id))models.set(id,[]);
      models.get(id).push(o);
    }
  });
  assert.deepEqual([...models.keys()],rackGuns);
  const {s}=createSim();
  s.range={run:{known:[],trail:[]}};s.seat=1;update(s,0);tower.updateMatrixWorld(true);
  const boxes=[];
  for(const [id,pair] of models){
    assert.equal(pair.length,2,id);
    const [fixture,gun]=pair;
    assert.ok(fixture.userData.rackFixture&&!gun.userData.rackFixture);
    assert.ok(gun.visible&&gun.parent===fixture);
    const box=new Box3().setFromObject(gun,true);
    assert.ok(!box.isEmpty()&&boxes.every(other=>!other.intersectsBox(box)),id);
    boxes.push(box);
  }
  assert.ok(supplies.length===2&&supplies.every(o=>!o.visible));
  s.kit.slots[0]=rackGuns[0];s.claimed=rackGuns.slice(1);update(s,0);
  for(const [fixture,gun] of models.values())assert.ok(!gun.visible&&fixture.visible);
  s.claimed=[];s.kit.slots[0]=null;update(s,0);
  for(const [,gun] of models.values())assert.ok(gun.visible);
});
