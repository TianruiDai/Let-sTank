import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {createCrewHost} from './src/crewHost.js';
import {equipDrill,starterKit} from './src/drill.js';
import {weaponFov,toggleOptic,opticPower,gunTypes,rackGuns} from './src/kit.js';
import {angularScale} from './src/response.js';
import {paintOptic} from './src/optic.js';

const tangent=f=>Math.tan(f*Math.PI/360);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
function load(t,{fromRack=false}={}){
  const sim=createSim(),{s,kit}=sim;
  if(fromRack){
    assert.equal(s.range,null);
    for(const gun of rackGuns)sim.use(gun);
    s.external=true;
    kit.select(s.kit.slots.indexOf(t));
  }else{
    sim.reset(true,true,true);
    const classic=['pistol','smg','rifle','pistol2'];
    const loadout=classic.includes(t)?classic:rackGuns.includes(t)?rackGuns:starterKit;
    assert.ok(equipDrill(sim,loadout,loadout.indexOf(t)));
  }
  const k=s.kit;
  assert.equal(k.slots.length,4);assert.equal(k.slots[k.active],t);
  return {s,k,kit,run(n){for(let i=0;i<n;i++)kit.step(1/60);}};
}
test('all nine sights raise smoothly, scale input with the view and lower on interruption',()=>{
  for(const gun of gunTypes){
    const {s,k,run}=load(gun);
    assert.equal(weaponFov(k),76);
    assert.equal(opticPower(k),gun==='rifle'?8:gun==='ak47'?2:gun==='halo'?3:1);
    k.aiming=true;
    let previous=76;
    for(let i=0;i<28;i++){
      run(1);
      const fov=weaponFov(k);
      assert.ok(fov<=previous&&previous-fov<14);
      close(angularScale(s,{gain:()=>1}),.003*tangent(fov)/tangent(76));
      previous=fov;
    }
    assert.equal(k.aim,1);
    if(['pistol','pistol2'].includes(gun))assert.equal(toggleOptic(s),false);
    else assert.equal(toggleOptic(s),true);
    if(gun==='rifle')close(tangent(76)/tangent(previous),8);
    if(gun==='r99'||gun==='pulse')close(previous,61);
    if(gun==='forge')close(previous,65);
    if(gun==='halo')close(tangent(76)/tangent(previous),3);
    if(gun==='ak47')close(tangent(76)/tangent(previous),2);
    k.aiming=false;run(11);assert.equal(weaponFov(k),76);
  }
});
test('optic selection is reversible during ADS, survives swaps, and replicates without refilling ammo',()=>{
  const {s,k,run,kit}=load('smg');
  k.aiming=true;run(18);
  const a=weaponFov(k);
  assert.ok(toggleOptic(s));assert.equal(a,weaponFov(k));
  run(4);const partial=weaponFov(k);assert.ok(partial<a);
  assert.ok(toggleOptic(s));assert.equal(partial,weaponFov(k));
  run(12);close(weaponFov(k),a);
  assert.ok(toggleOptic(s));run(13);close(tangent(76)/tangent(weaponFov(k)),2);
  kit.select(k.slots.indexOf('rifle'));assert.equal(opticPower(k),8);
  assert.ok(toggleOptic(s));k.aiming=true;run(30);
  close(tangent(76)/tangent(weaponFov(k)),16);
  kit.select(k.slots.indexOf('smg'));assert.equal(opticPower(k),2);
  const h=createCrewHost('escape');h.join('host','owner');const p=h.join('guest','guest');
  p.s.external=true;p.s.kit.slots[0]='rifle';p.s.kit.active=0;
  const before=p.s.kit.ammo;
  h.input('guest',{ops:[['optic']],seq:1});
  const m=JSON.parse(JSON.stringify(h.snapshot()('guest')));
  assert.equal(opticPower(m.me.kit),16);assert.equal(before,p.s.kit.ammo);
});
test('optic rolls about the centre, displays the selected power and closes during a climb',()=>{
  const {s,k,run}=load('rifle'),span={};
  const el={dataset:{},style:{setProperty(n,v){this[n]=v;}},querySelector:()=>span,setAttribute(){}};
  k.aiming=true;run(24);s.outdoor.lean=-1;paintOptic(el,s);
  assert.equal(el.hidden,false);assert.equal(span.textContent,'8×');
  assert.equal(el.style['--roll'],'-8.00deg');
  toggleOptic(s);run(14);s.outdoor.lean=1;paintOptic(el,s);
  assert.equal(span.textContent,'16×');assert.equal(el.style['--roll'],'8.00deg');
  s.climb=true;paintOptic(el,s);assert.equal(el.hidden,true);
});

test('switching to either pistol leaves only its physical irons throughout the raise',()=>{
  const {s,k}=load('smg');
  const el={dataset:{},style:{setProperty(n,v){this[n]=v;}},querySelector:()=>({}),setAttribute(){}};
  k.aim=1;paintOptic(el,s);
  assert.equal(el.hidden,false);
  for(const gun of ['pistol','pistol2']){
    k.active=k.slots.indexOf(gun);
    for(const aim of [0,.2,.5,.85,1]){
      k.aim=aim;paintOptic(el,s);assert.equal(el.hidden,true);
    }
  }
  k.active=k.slots.indexOf('smg');paintOptic(el,s);
  assert.equal(el.hidden,false);assert.equal(el.style['--tube'],'0.000');
  k.opticBlend=1;paintOptic(el,s);assert.equal(el.style['--tube'],'1.000');
});

test('R-99 and AK-47 each use their own collimated lens with no shared reticle',()=>{
  const {s,k,run}=load('r99');
  const span={},el={dataset:{},style:{setProperty(n,v){this[n]=v;}},querySelector:()=>span,setAttribute(){}};
  k.aiming=true;run(22);paintOptic(el,s);
  assert.equal(el.hidden,false);assert.equal(el.dataset.mode,'holo');
  assert.equal(el.style['--tube'],'0.000');assert.equal(span.textContent,'1×');
  s.outdoor.lean=-1;paintOptic(el,s);assert.equal(el.style['--roll'],'8.00deg');
  k.active=k.slots.indexOf('ak47');k.aim=1;paintOptic(el,s);
  assert.equal(el.hidden,false);assert.equal(el.dataset.mode,'falcon');assert.equal(span.textContent,'2×');
});

test('the live rear notch and front blade line up with the barrel ray while leaning',async()=>{
  const {readFileSync}=await import('node:fs');
  const {loadModels}=await import('./src/models.js');
  const {buildArms}=await import('./src/arms.js');
  const {Box3,Group,PerspectiveCamera,Vector3}=await import('three');
  globalThis.__ASSETS__={guns:readFileSync(new URL('../../art/runtime/frontline/guns.glb.gz',import.meta.url)).toString('base64')};
  try{await loadModels();}finally{delete globalThis.__ASSETS__;}
  const camera=new PerspectiveCamera(76,16/9,.021,18),draw=buildArms(camera,()=>new Group());
  // Measure actual top faces in model space. A sight edited in Blender
  // should fail this check even if the pose constants stay unchanged.
  for(const [id,model] of [['pistol','sidearm'],['pistol2','sidearm.heavy']]){
    const {s,k}=load(id);
    k.aim=1;k.aiming=true;
    const gun=camera.getObjectByName(model),p=new Vector3();
    const front=new Box3(),left=new Box3(),right=new Box3();
    gun.traverse(o=>{
      if(!o.isMesh)return;
      const positions=o.geometry.attributes.position;
      for(let i=0;i<positions.count;i++){
        p.fromBufferAttribute(positions,i).applyMatrix4(o.matrix);
        const face=p.z<-.1?front:p.x<0?left:right;
        if(p.y>face.max.y+1e-7)face.makeEmpty();
        if(p.y>=face.max.y-1e-7)face.expandByPoint(p);
      }
    });
    assert.ok(left.max.x<front.min.x&&right.min.x>front.max.x);
    const notch=left.union(right).getCenter(new Vector3()),blade=front.getCenter(new Vector3());
    for(const lean of [-1,0,1]){
      s.outdoor.lean=lean;s.time+=.4;draw(s,.4,s.outdoor);camera.updateMatrixWorld(true);
      assert.ok(gun.visible);
      for(const point of [notch,blade]){
        const aim=gun.localToWorld(point.clone()).project(camera);
        close(aim.x,0);close(aim.y,0);
      }
    }
  }
});

test('new reticles switch without an FOV jump or an ammo change, stay independent and return after reload',()=>{
  const {s,k,kit,run}=load('r99',{fromRack:true});
  const el={dataset:{},style:{setProperty(n,v){this[n]=v;}},querySelector:()=>({}),setAttribute(){}};
  k.aiming=true;run(10);close(k.aim,1);
  const show=()=>{paintOptic(el,s);assert.ok(!el.hidden);return el.dataset.mode;};
  assert.equal(show(),'holo');assert.equal(opticPower(k),1);
  const start=weaponFov(k);
  assert.ok(toggleOptic(s));close(weaponFov(k),start);run(9);
  assert.equal(show(),'reflex');assert.equal(opticPower(k),1);
  assert.ok(weaponFov(k)>start);
  kit.select(k.slots.indexOf('ak47'));k.aiming=true;run(15);
  assert.equal(opticPower(k),2);close(tangent(76)/tangent(weaponFov(k)),2);
  assert.equal(show(),'falcon');const low=weaponFov(k);
  assert.ok(toggleOptic(s));close(weaponFov(k),low);run(4);
  const mid=weaponFov(k);assert.ok(mid<low);
  assert.ok(toggleOptic(s));close(weaponFov(k),mid);run(5);close(weaponFov(k),low);
  toggleOptic(s);run(15);close(tangent(76)/tangent(weaponFov(k)),3);
  assert.equal(opticPower(k),3);assert.equal(k.ammo,30);
  kit.trigger();assert.equal(k.ammo,29);kit.reload();assert.ok(k.reload>0);run(13);paintOptic(el,s);assert.ok(el.hidden);
  assert.equal(toggleOptic(s),false);run(145);assert.equal(show(),'falcon');
  assert.equal(k.ammo,30);assert.equal(k.spares.ak47,59);close(tangent(76)/tangent(weaponFov(k)),3);
  kit.select(k.slots.indexOf('r99'));k.aiming=true;run(16);assert.equal(show(),'reflex');
  kit.select(k.slots.indexOf('pistol'));assert.equal(opticPower(k),1);
  kit.select(k.slots.indexOf('ak47'));assert.equal(opticPower(k),3);
  s.inspection={};paintOptic(el,s);assert.equal(el.hidden,true);
});
test('new sight choices survive the actual crew snapshot and can be toggled independently',()=>{
  const host=createCrewHost('escape');host.join('host','owner');const p=host.join('guest','guest');
  p.s.external=true;const k=p.s.kit;k.slots[0]='r99';k.slots[1]='ak47';k.active=0;
  for(let i=0;i<2;i++){
    k.active=i;host.input('guest',{ops:[['optic']],seq:i+1});
    const kit=JSON.parse(JSON.stringify(host.snapshot()('guest'))).me.kit;
    assert.equal(kit.r99Dot,true);
    assert.equal(opticPower(kit),i===0?1:3);
    assert.equal(kit.loaded[kit.slots[i]],30);
  }
});

test('the AK laser is on the hip ray only, and disappears on ADS, stowing or leaving the hands view',async()=>{
  const {buildArms}=await import('./src/arms.js');
  const {Group,PerspectiveCamera}=await import('three');
  const camera=new PerspectiveCamera(76),render=buildArms(camera,()=>new Group());
  const {s,k,kit}=load('ak47');
  const laser=camera.getObjectByName('ak47.laser.dot'),beam=camera.getObjectByName('ak47.laser.beam');
  function frame(on){
    s.time+=.4;render(s,.4,s.outdoor);
    assert.equal(laser.visible,on);assert.equal(beam.visible,on);
    if(on)close(Math.hypot(laser.position.x,laser.position.y),0);
  }
  frame(true);
  k.aim=1;frame(false);
  toggleOptic(s);frame(false);
  k.aim=0;frame(true);
  s.inspection={elapsed:.3,item:'ak47'};frame(false);s.inspection=null;
  k.reload=1;frame(false);k.reload=0;frame(true);
  s.seat=1;frame(false);s.seat=0;
  kit.select(k.slots.indexOf('r99'));frame(false);
});

test('short aimed bursts settle quickly and independent of render frequency, long bursts still climb',async()=>{
  const {createKick,kick,settleHand}=await import('./src/weapons.js');
  for(const [type,period] of [['r99',.064],['ak47',.096]]){
    let reference;
    for(const hz of [30,60,120]){
      const s={kit:{aim:1,opticBlend:0},outdoor:{y:1.6},kick:createKick()};
      const advance=dt=>{while(dt>1e-10){const step=Math.min(dt,1/hz);settleHand(s.kick,step);dt-=step;}};
      const shot=()=>{const h=s.kick.hand,pre=h.vp;kick(s,type);const impulse=h.vp-pre;advance(period);return impulse;};
      const impulses=Array.from({length:10},shot);
      assert.ok(impulses[2]<impulses[0]*1.05);
      assert.ok(impulses[9]>impulses[0]*1.7);
      const height=s.kick.hand.pitch;
      if(reference)close(height,reference);
      reference=height;
      advance(.3-period);
      assert.ok(s.kick.hand.pitch<.05*Math.PI/180);
      advance(.45);close(shot(),impulses[0]);
    }
  }
});
