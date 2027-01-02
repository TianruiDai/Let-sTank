import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,PerspectiveCamera,Vector3} from 'three';
import {buildArms} from '../src/arms.js';
import {makePistol} from '../src/pistol.js';
import {createSim,rad} from '../src/sim.js';
import {equipDrill} from '../src/drill.js';
import {magSize,weaponFov} from '../src/kit.js';
import {directDamage,handAxis} from '../src/weapons.js';

const near=(x,y,eps=1e-7)=>assert.ok(Math.abs(x-y)<eps,x+' != '+y);
function practice(finite=false){
  const sim=createSim();
  sim.reset(true,true,true);
  sim.s.combatLive=true;sim.s.range.ceasefire=true;
  assert.ok(equipDrill(sim,['pistol','smg','rifle','pistol2'],3));
  // The drill uses an infinite magazine. The finite variant keeps the
  // heavy slide and reserve interaction under test outside that mode.
  if(finite){
    sim.s.range=null;
    sim.s.kit.slots[1]='mag';sim.s.kit.rounds[1]=7;
  }
  return {...sim,frames(n){for(let i=0;i<n;i++)sim.tick(1/60);}};
}

test('fourth practice slot equips the heavy sidearm and survives a respawn',()=>{
  const {s,kit,health,frames}=practice(),d=s.range.drill;
  assert.equal(s.kit.slots[s.kit.active],'pistol2');
  assert.equal(magSize('pistol2'),7);
  assert.equal(directDamage('pistol2','soldier'),105);
  assert.equal(directDamage('pistol2','tank'),0);
  kit.trigger();
  assert.deepEqual([d.shots,d.hits,d.kills],[1,1,1]);
  assert.equal(s.kit.loaded.pistol,7);assert.equal(s.kit.ammo,7);
  kit.reload();assert.equal(s.kit.reload,0);
  frames(2);health.hurt(100);frames(148);
  assert.equal(s.hp,100);assert.equal(s.kit.active,3);
  assert.equal(s.kit.ammo,7);assert.equal(d.kills,1);
});

test('rapid clicks cannot bypass the heavy slide cycle or magazine exchange',()=>{
  const {s,kit,frames}=practice(true);
  kit.trigger();near(s.kit.delay,.43);
  frames(15);
  // The original pistol would already be ready here.
  kit.trigger();assert.equal(s.kit.ammo,6);
  kit.select(0);kit.select(3);kit.trigger();assert.equal(s.kit.ammo,6);
  frames(11);kit.trigger();assert.equal(s.kit.ammo,5);
  kit.reload();near(s.kit.reload,1.5);
  frames(89);kit.trigger();assert.equal(s.kit.ammo,4);
  assert.equal(s.kit.reload,0);
  frames(1);assert.equal(s.kit.ammo,4);
  kit.reload();frames(90);assert.equal(s.kit.ammo,7);
});

test('the Eagle kicks harder than the M1911, and a moving aimed shot follows the sight before recoil',()=>{
  const {s,kit,frames}=practice();
  // Bellfoundry's critical spring has its continuous peak at 1 / 15.2 s.
  // Verify each 60 Hz sample including the decay, not a legacy frame number.
  kit.trigger();
  let base=0;
  for(let frame=1;frame<=26;frame++){
    frames(1);
    const u=frame*15.2/60;
    near(s.kick.hand.pitch/rad,7.8*u*Math.exp(1-u),.002);
    base=Math.max(base,s.kick.hand.pitch);
  }
  near(base/rad,7.8,.04);
  assert.ok(s.kick.hand.pitch>0&&s.kick.hand.pitch<rad);
  frames(120);s.kit.aiming=true;frames(75);
  near(weaponFov(s.kit),54,.001);
  Object.assign(s.outdoor,{pitch:.15,yaw:.5,moveSpeed:3.5,stride:.8});
  const {pitch,yaw}=handAxis(s);
  kit.trigger();
  const end=s.field.effects.at(-1).b;
  near(Math.atan2(end.x,-end.z),s.outdoor.yaw+yaw);
  near(Math.atan2(end.y-s.outdoor.y,Math.hypot(end.x,end.z)),s.outdoor.pitch+pitch);
  frames(6);assert.ok(s.kick.hand.pitch<base);
  frames(130);kit.select(0);kit.trigger();frames(4);
  assert.ok(s.kick.hand.pitch<base*.45);
});

test('the Eagle has its own geometry and cycles an independent slide, large case and magazine',()=>{
  const {s,kit,frames}=practice(true);
  const service=makePistol(),rack=makePistol('pistol2');
  const extent=g=>new Box3().setFromObject(g).getSize(new Vector3());
  assert.ok(extent(rack).x>extent(service).x&&extent(rack).z>extent(service).z);
  const camera=new PerspectiveCamera(76,16/9,.021,18);
  const update=buildArms(camera,()=>new Group());
  const gun=camera.getObjectByName('sidearm.heavy');
  for(const name of ['sidearm.slide','sidearm.frame','sidearm.magazine']){
    const mesh=gun.getObjectByName(name),other=rack.getObjectByName(name);
    assert.notEqual(mesh,other);assert.equal(mesh.geometry,other.geometry);
    assert.notEqual(mesh.geometry,service.getObjectByName(name).geometry);
  }
  const draw=()=>update(s,1/60,s.outdoor);
  for(let i=0;i<20;i++)draw();
  assert.ok(gun.visible&&!camera.getObjectByName('sidearm').visible);
  s.kit.loaded.pistol2=1;
  kit.trigger();draw();
  const slide=gun.getObjectByName('sidearm.slide'),mag=gun.getObjectByName('sidearm.magazine');
  const spent=camera.getObjectsByProperty('name','ejected').find(e=>e.visible);
  assert.ok(spent.scale.x>1&&spent.scale.y>1);
  near(slide.position.z,.05);
  near(rack.getObjectByName('sidearm.slide').position.z,0);
  // The Forge slide has a render-clock pulse in addition to the empty lock.
  // Sample every presentation frame, as during actual play.
  const renderFrames=n=>{for(let i=0;i<n;i++){frames(1);draw();}};
  renderFrames(30);assert.ok(!spent.visible);
  near(slide.position.z,.05);
  near(s.kit.reload,1);renderFrames(15);assert.ok(mag.position.y<-.14);
  renderFrames(45);near(mag.position.y,0);near(slide.position.z,0);
  kit.select(0);draw();
  assert.ok(!gun.visible&&camera.getObjectByName('sidearm').visible);
});
