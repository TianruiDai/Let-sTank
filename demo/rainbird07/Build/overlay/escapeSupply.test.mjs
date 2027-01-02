import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {provision,initCrew,salvage,crisis,suppliesHint,survivalTick,stockLine} from './src/escapeSupply.js';
import {reserve} from './src/kit.js';

function game(){
  const sim=createSim(),s=sim.s;
  s.range={run:{},street:true,objects:[
    {kind:'tank',hp:0,index:0,x:21,z:0},
    {kind:'soldier',hp:0,index:1,x:31,z:0,role:'gunner'},
    {kind:'tank',hp:120,index:2,x:41,z:0}
  ],events:[],bullets:[],incoming:[]};
  provision(s);initCrew(s);
  return sim;
}
test('salvage only becomes crew stock after a return trip to the parked hull',()=>{
  const {s}=game(),m=s.range.run;
  const p=game().s;p.range=s.range;
  const fuel=s.fuel,meds=m.meds,parts=m.parts;
  s.external=p.external=true;
  s.outdoor.x=39;salvage(s);assert.equal(s.pack,null);
  s.outdoor.x=p.outdoor.x=19;assert.match(suppliesHint(s),/G/);
  salvage(s);salvage(p);
  assert.equal(s.pack,0);assert.equal(p.pack,null);assert.equal(s.fuel,fuel);
  assert.equal(m.meds,meds);assert.equal(m.parts,parts);
  s.outdoor.x=2;s.speed=5;salvage(s);assert.equal(s.pack,0);
  s.speed=0;salvage(s);assert.equal(s.pack,null);
  assert.ok(s.fuel>fuel&&m.meds>meds&&m.parts>parts);
  salvage(p);assert.equal(p.pack,null);assert.match(stockLine(s),/绷带/);
});
test('a fallen soldier can be searched once and no gun rack fabricates ammo',()=>{
  const sim=game(),s=sim.s,k=s.kit;
  k.loaded.pistol2=0;k.spares.smg=0;
  sim.kit.replenish();sim.kit.take('mag');
  assert.equal(k.loaded.pistol2,0);assert.equal(k.spares.smg,0);
  assert.ok(!k.slots.includes('mag'));
  s.external=true;s.outdoor.x=30;const before=reserve(k,'pistol');
  salvage(s);const smg=k.spares.smg;
  assert.ok(smg>0);assert.ok(reserve(k,'pistol')>before);
  salvage(s);assert.equal(k.spares.smg,smg);
  k.slots[0]='pistol2';k.active=0;
  const found=reserve(k,'pistol2');sim.kit.reload();sim.kit.step(2);
  assert.equal(k.loaded.pistol2,7);assert.equal(reserve(k,'pistol'),found-7);
});
test('a full-health rescuer can treat someone else only at close range and pay once',()=>{
  const a=game(),b=game(),s=a.s,p=b.s,m=s.range.run;
  p.range=s.range;s.crewActors=p.crewActors=[a,b];s.external=p.external=true;
  b.health.hurt(100);b.health.start();b.health.step(2);assert.equal(p.hp,0);
  const before=m.meds;
  p.outdoor.x=8;a.health.start();assert.equal(s.bandage,0);
  p.outdoor.x=1;a.health.start();a.health.step(1);
  p.outdoor.x=7;a.health.step(1);assert.equal(p.hp,0);assert.equal(m.meds,before);
  p.outdoor.x=1;a.health.start();a.health.step(2);
  assert.equal(p.hp,50);assert.equal(m.meds,before-1);
  m.meds=0;a.health.start();a.health.step(2);assert.equal(p.hp,50);
});
test('fuel, rack and belt do not refill for free, cancelled reload conserves stock',()=>{
  const sim=game(),s=sim.s,m=s.range.run;
  s.slots.fill(null);m.shells=[];sim.use('rack');sim.tick(2);assert.ok(s.slots.every(x=>x===null));
  s.cans.canA=0;sim.fuel.resupply();assert.equal(s.cans.canA,0);
  s.belt=0;m.mg=13;sim.seat(2);sim.use('belt');sim.seat(0);assert.equal(m.mg,13);
  sim.use('belt');sim.tick(2);assert.equal(s.belt,13);assert.equal(m.mg,0);
  s.belt=0;sim.use('belt');sim.tick(2);assert.equal(s.belt,0);
});
test('an engine fire harms the crew until extinguished, a broken lamp needs a spare',()=>{
  const sim=game(),s=sim.s,m=s.range.run;
  s.engine=true;s.speed=7;sim.hit('engine',100);
  assert.equal(s.engine,false);assert.equal(s.speed,0);assert.equal(m.fire,true);
  survivalTick(s,[s],5);assert.ok(s.hp<100);
  const ext=m.ext;s.external=true;crisis(s);assert.equal(m.fire,true);
  s.external=false;crisis(s);assert.equal(m.fire,false);assert.equal(m.ext,ext-1);
  sim.hit('armor',70);assert.equal(s.lights,false);assert.ok(m.lamp);
  sim.use('lamp');assert.equal(s.lights,false);
  const parts=m.parts;crisis(s);assert.equal(s.lights,true);assert.equal(m.parts,parts-1);
});
test('hits on each track accumulate independently and a disabled track stops the hull',()=>{
  const sim=game(),s=sim.s;
  s.engine=true;s.speed=7;
  sim.hit('left',25);assert.ok(!s.damage.left);
  sim.hit('right',25);assert.ok(!s.damage.right);
  sim.hit('left',25);assert.equal(s.speed,0);assert.ok(s.damage.left&&!s.damage.right);
});
test('outdoor repairs spend stock only at completion, never on a cancelled or invalid action',()=>{
  const sim=game(),s=sim.s,m=s.range.run;
  sim.maintenance('right');assert.equal(s.fault,false);
  sim.hit('right',100);s.external=true;s.holding='wrench';
  Object.assign(s.outdoor,{x:2.32,y:1.59,z:0,yaw:-Math.PI/2,pitch:-Math.PI/4});
  m.parts=0;assert.equal(sim.repair.begin(),false);
  m.parts=1;assert.ok(sim.repair.begin());
  sim.repair.step(1);sim.repair.cancel();assert.equal(m.parts,1);
  assert.ok(sim.repair.begin());sim.repair.step(3);
  assert.equal(m.parts,0);assert.equal(s.damage.right,false);
});
test('two rescuers never spend two dressings on one completed treatment',()=>{
  const a=game(),b=game(),c=game(),group=[a,b,c],r=a.s.range;
  for(const p of group){p.s.range=r;p.s.crewActors=group;}
  c.health.hurt(100);r.run.meds=2;
  a.health.start();b.health.start();a.health.step(2);b.health.step(2);
  assert.equal(c.s.hp,50);assert.equal(r.run.meds,1);
});
test('a downed runner releases the only crate; another player can bring it back',()=>{
  const a=game(),b=game(),s=a.s,p=b.s;
  p.range=s.range;p.external=s.external=true;p.outdoor.x=s.outdoor.x=19;
  salvage(s);assert.equal(s.pack,0);
  a.health.hurt(100);survivalTick(s,[s,p],1/60);
  assert.equal(s.pack,null);salvage(p);assert.equal(p.pack,0);
  p.outdoor.x=2;salvage(p);assert.equal(p.pack,null);
  const qty=p.slots.filter(Boolean).length+p.range.run.shells.length;
  assert.equal(qty,7);
});
test('the carried case follows both gloves, clears the sightline and disappears on delivery',async()=>{
  const {readFileSync}=await import('node:fs');
  const {Box3,Group,PerspectiveCamera,Vector3}=await import('three');
  const {loadModels}=await import('./src/models.js');
  const {buildArms}=await import('./src/arms.js');
  globalThis.__ASSETS__={hands:readFileSync(new URL('./src/ForgeHands.glb.gz',import.meta.url)).toString('base64')};
  await loadModels();
  const {s}=game(),camera=new PerspectiveCamera(76,16/9,.021,18);
  const hold=buildArms(camera,()=>new Group()),point=new Vector3();
  s.external=true;s.outdoor.x=19;
  salvage(s);
  for(const aspect of [16/9,4/3,1]) {
    camera.aspect=aspect;camera.updateProjectionMatrix();
    for(let i=0;i<23;i++)hold(s,1/60,s.outdoor,{stride:.19*i});
    camera.updateMatrixWorld(true);
    const box=camera.getObjectByName('crew.salvage');
    assert.ok(box.visible);
    const view=new Box3().setFromObject(box).applyMatrix4(camera.projectionMatrix);
    assert.ok(view.max.y<-.25&&view.max.y>-.8);
    const inverse=box.matrixWorld.clone().invert();
    for(const side of [-1,1]) {
      const hand=camera.getObjectByName(side<0?'Glove_L':'Glove_R');
      let near=Infinity;
      for(let i=0;i<hand.geometry.attributes.position.count;i++){
        hand.getVertexPosition(i,point).applyMatrix4(hand.matrixWorld).applyMatrix4(inverse);
        if(point.y>-.078&&point.y<.092)near=Math.min(near,Math.hypot(point.x-side*.277,point.z));
        assert.ok(Math.abs(point.x)>.217||Math.abs(point.y)>.086||Math.abs(point.z)>.127);
      }
      assert.ok(near>=.011&&near<.014);
    }
  }
  s.outdoor.x=2;salvage(s);hold(s,1/60,s.outdoor);
  assert.equal(camera.getObjectByName('crew.salvage').visible,false);
});
