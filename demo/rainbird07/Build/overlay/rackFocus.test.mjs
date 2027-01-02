import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {actionText} from './src/panel.js';
import {gunTypes} from './src/kit.js';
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
  for(const id of gunTypes){
    assert.match(actionText(id,s,true),/^左键 · [^·]+$/);
    assert.equal(cabinTarget(s,pos,{id,near:true}),true);
    assert.equal(cabinTarget(s,pos,{id,near:false}),false);
    assert.equal(actionText(id,s,false),'');
    sim.use(id);
    assert.equal(s.kit.slots[s.kit.active],id);
    assert.equal(actionText(id,s,true),'');
    assert.equal(cabinTarget(s,pos,{id,near:true}),false);
  }
  assert.deepEqual(s.kit.slots,gunTypes);
  sim.kit.putAway();
  assert.equal(s.kit.slots.filter(Boolean).length,3);
});
test('a gun held by a crewmate and empty mount hardware are never valid targets',()=>{
  const {s}=createSim(),p=approachPoint('armory',null);
  s.claimed=['smg'];
  assert.equal(actionText('smg',s,true),'');
  assert.equal(cabinTarget(s,p,{id:'smg',near:true}),false);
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
