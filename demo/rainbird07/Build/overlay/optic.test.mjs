import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {createCrewHost} from './src/crewHost.js';
import {weaponFov,toggleOptic,opticPower} from './src/kit.js';
import {angularScale} from './src/response.js';
import {paintOptic} from './src/optic.js';

const tangent=f=>Math.tan(f*Math.PI/360);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
function load(t){
  const sim=createSim(),{s,kit}=sim;
  sim.reset(true,true,true);
  const k=s.kit;
  k.active=k.slots.indexOf(t);
  assert.ok(k.active>=0);
  return {s,k,kit,run(n){for(let i=0;i<n;i++)kit.step(1/60);}};
}
test('all six sights raise smoothly, scale input with the view and lower on interruption',()=>{
  for(const gun of ['pistol','pistol2','smg','rifle','r99','ak47']){
    const {s,k,run}=load(gun);
    assert.equal(weaponFov(k),76);
    assert.equal(opticPower(k),gun==='rifle'?8:1);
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
    if(['pistol','pistol2','r99','ak47'].includes(gun))assert.equal(toggleOptic(s),false);
    else assert.equal(toggleOptic(s),true);
    if(gun==='rifle')close(tangent(76)/tangent(previous),8);
    if(gun==='r99'||gun==='ak47')close(previous,61);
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

test('R-99 raises its fixed red-dot window, while the AK-47 keeps the glass layer off for its laser',()=>{
  const {s,k,run}=load('r99');
  const span={},el={dataset:{},style:{setProperty(n,v){this[n]=v;}},querySelector:()=>span,setAttribute(){}};
  k.aiming=true;run(22);paintOptic(el,s);
  assert.equal(el.hidden,false);assert.equal(el.dataset.mode,'carbine');
  assert.equal(el.style['--tube'],'0.000');assert.equal(span.textContent,'1×');
  s.outdoor.lean=-1;paintOptic(el,s);assert.equal(el.style['--roll'],'-8.00deg');
  k.active=k.slots.indexOf('ak47');k.aim=1;paintOptic(el,s);
  assert.equal(el.hidden,true);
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
