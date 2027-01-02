import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,PerspectiveCamera,Vector3} from 'three';
import {loadModels} from './src/models.js';
import {createSim} from './src/sim.js';
import {buildArms} from './src/arms.js';
import {buildGloves} from './src/gloves.js';
import {equipDrill} from './src/drill.js';
import {gunTypes,reloadPeriod} from './src/kit.js';
import {birdColors,setBird,getBird} from './src/profile.js';

globalThis.__ASSETS__={hands:readFileSync(new URL('./src/ForgeHands.glb.gz',import.meta.url)).toString('base64')};
await loadModels();

function feathers(root,count){
  const tips=[];
  root.updateMatrixWorld(true);
  root.traverseVisible(mesh=>{
    assert.ok(!mesh.isSkinnedMesh&&!/^Glove_|^Bracelet_/.test(mesh.name));
    if(!mesh.userData.feathers)return;
    assert.ok(mesh.matrixWorld.elements.every(Number.isFinite));
    assert.equal(mesh.material.color.getHex(),birdColors[getBird().color]);
    if(mesh.name.endsWith('.tips'))tips.push(mesh);
  });
  assert.equal(tips.length,count);
  return tips;
}

test('both wings keep the sight line clear, change colour, reload and follow carried items',()=>{
  const sim=createSim();sim.reset(true,true,true);
  const {s}=sim,k=s.kit,camera=new PerspectiveCamera(76,16/9,.021,18);
  const draw=buildArms(camera,()=>new Group());
  function pose(count=2){
    s.time+=.3;draw(s,.3,s.outdoor);
    return feathers(camera,count);
  }
  for(const [i,type] of gunTypes.entries()){
    assert.ok(equipDrill(sim,[type,...gunTypes.filter(t=>t!==type).slice(0,3)],0));
    setBird({color:(i+2)%birdColors.length});
    for(const aim of [0,.45,1]){
      k.aim=aim;s.outdoor.lean=aim;k.opticBlend=aim;
      const tips=pose(type==='rifle'&&aim===1?0:2);
      for(const t of tips){
        const p=t.getWorldPosition(new Vector3()).project(camera);
        assert.ok(p.y<-.065,type+' wing over reticle '+p.y);
      }
    }
    k.aim=0;s.outdoor.lean=0;
    const p=pose()[0].getWorldPosition(new Vector3());
    k.reload=.5*reloadPeriod(k);
    const q=pose()[0].getWorldPosition(new Vector3());
    assert.ok(p.distanceTo(q)>.033,type+' support wing must follow reload');
    k.reload=0;
  }
  s.melee={elapsed:.19};pose();assert.ok(camera.getObjectByName('crew.slash').visible);
  s.melee=null;k.active=-1;pose();
  for(const item of ['canA','canB','AP','HE','wrench']){
    s.holding=item;pose();
    if(item==='wrench'){s.work='repair';s.progress=.6;pose();s.work=null;}
  }
  s.holding=null;s.pack=1;pose();assert.ok(camera.getObjectByName('crew.salvage').visible);
  s.climb={};pose(0);
});

test('front compartment wing tips stay with moving control pivots and hide on exit',()=>{
  const root=new Group();
  for(const id of ['left','right','trigger']){
    const pivot=new Group();pivot.name='front.'+id;root.add(pivot);
  }
  const draw=buildGloves(root),s={time:2,seat:1};
  setBird({color:6});draw(s);
  const start=feathers(root,2)[0].getWorldPosition(new Vector3());
  root.getObjectByName('front.left').rotation.x=.2;
  setBird({color:9});draw(s);
  const end=feathers(root,2)[0].getWorldPosition(new Vector3());
  assert.ok(start.distanceTo(end)>.1);
  s.seat=2;draw(s);assert.equal(feathers(root,1)[0].name,'wing.right.tips');
  s.external=true;draw(s);feathers(root,0);
});
