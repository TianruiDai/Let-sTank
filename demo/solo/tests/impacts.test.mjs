import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim,rad} from '../src/sim.js';
import {hullScale} from '../src/scale.js';
import {parts,trackHit} from '../src/repair.js';
import {traceVehicle} from '../src/impacts.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`);

// Fire across the vehicle from a known point in the model. The public impact
// interface expects metres in the map, independent of the crew's local view.
function world(s,x,y,z){
  const c=Math.cos(s.yaw),d=Math.sin(s.yaw);
  return {x:s.x+(c*x-d*z)*hullScale,y:y*hullScale,z:s.z+(c*z+d*x)*hullScale};
}
function parked(){
  const sim=createSim();
  Object.assign(sim.s,{x:74.3,z:-102.7,yaw:1.137});
  return sim;
}

test('both upgrades work while worn, with separate recoil and cycling penalties',()=>{
  const {s,fit,hit,seat,press,tick,release}=createSim();
  const stock={...s.weapons};
  assert.ok(fit('barrel','plus'));
  assert.ok(fit('mg','plus'));
  const fresh={...s.weapons};
  assert.ok(fresh.recoil<stock.recoil&&fresh.interval<stock.interval);
  assert.ok(fresh.extension>0);
  assert.ok(hit('barrel',75));
  assert.ok(s.weapons.recoil>fresh.recoil);
  assert.equal(s.weapons.interval,fresh.interval);
  const wornRecoil=s.weapons.recoil;
  assert.ok(hit('mg',75));
  assert.equal(s.weapons.recoil,wornRecoil);
  assert.ok(s.weapons.interval>fresh.interval);
  assert.deepEqual([s.modules.barrel.hp,s.modules.mg.hp,s.hullHP],[75,75,100]);
  seat(2);press('Space');
  tick(fresh.interval);
  assert.equal(s.belt,99);
  tick(s.weapons.interval-fresh.interval);release('Space');
  assert.equal(s.belt,98);
  seat(3);s.loaded=true;s.round='HE';press('Space');
  assert.deepEqual([s.loaded,s.round,s.recoil],[false,null,1]);
});

test('breaking either weapon preserves its ammunition and leaves the other gun and engine operational',()=>{
  for(const broken of ['barrel','mg']){
    const fired=[];
    const {s,hit,seat,press,release,tick,use}=createSim(undefined,undefined,(_,kind)=>fired.push(kind));
    assert.ok(hit(broken,100));
    s.loaded=true;s.round='AP';
    seat(3);press('Space');release('Space');
    seat(2);press('Space');tick(.02);release('Space');
    const mainDown=broken==='barrel';
    assert.deepEqual(fired,[mainDown?'mg':'main']);
    assert.deepEqual([s.loaded,s.round,s.belt],mainDown?[true,'AP',99]:[false,null,100]);
    if(!mainDown){
      s.belt=0;use('belt');tick(2);
      assert.deepEqual([s.belt,s.mgReload],[0,0]);
    }
    seat(1);press('KeyW');tick(.3);
    assert.ok(s.engine&&s.speed>0);
    assert.equal(s.hullHP,100);
  }
});

test('bow direction follows the sight, survives leaving it and only recenters at the bow',()=>{
  const {s,seat,aim,tick,press}=createSim();
  seat(2);aim(3,-2);
  assert.deepEqual([s.bowYaw,s.bowPitch],[65*rad,-28*rad]);
  aim(-.51,.19);
  const expected=[s.lookX,s.lookY];
  seat(0);tick(.2);
  seat(4);aim(-.76,.12);press('KeyC');
  seat(3);aim(1.7,.25);press('KeyC');
  assert.deepEqual([s.bowYaw,s.bowPitch],expected);
  seat(2);
  assert.deepEqual([s.lookX,s.lookY],expected);
  press('KeyC');seat(0);
  assert.deepEqual([s.bowYaw,s.bowPitch],[0,0]);
});

test('three fixed front wrench points remain distinct with all six modules broken and guns turned',()=>{
  const {s,seat,aim,fit,hit,repair,tick}=parked();
  for(const id of ['barrel','mg'])assert.ok(fit(id,'plus'));
  seat(3);aim(-1.55,.28);seat(2);aim(.88,-.22);seat(0);
  s.external=true;
  for(const id of Object.keys(parts))assert.ok(hit(id,200));
  assert.equal(s.hullHP,0);
  for(const id of ['mg','barrel','armor']){
    const t=parts[id],distance=.96;
    Object.assign(s.outdoor,{x:t.x,z:t.z-distance,yaw:Math.PI,pitch:Math.atan2(t.y-s.outdoor.y,distance)});
    const target=trackHit(s);
    assert.deepEqual([target.id,target.near,target.aimed],[id,true,true]);
    s.holding=null;
    assert.equal(repair.begin(),false);
    s.holding='wrench';
    assert.ok(repair.begin());
    assert.equal(s.repairId,id);
    tick(3);
    assert.equal(s.modules[id].hp,id==='armor'?100:150);
    assert.equal(s.damage[id],false);
    assert.ok(s.damage.engine&&s.damage.left&&s.damage.right);
  }
  assert.equal(s.hullHP,25);
});

test('segments hit the first surface of a translated and rotated hull and stop at unassigned steel',()=>{
  const {s,impact}=parked();
  for(const [id,x,z,bound] of [['left',-5,0,1.48],['right',5,0,1.48],['engine',0,5,2.85],['armor',0,-5,2.96]]){
    const a=world(s,x,.83,z),b=world(s,-x,.83,-z);
    const hit=traceVehicle(s,a,b);
    assert.equal(hit.id,id);
    close(hit.t,(5-bound)/10);
    assert.equal(impact(a,b,37),id);
    assert.equal(s.modules[id].hp,63);
  }
  assert.equal(s.hullHP,63);
  const a=world(s,-4,1.43,2.31),b=world(s,4,1.43,2.31);
  assert.equal(traceVehicle(s,a,b).id,null);
  assert.equal(impact(a,b,100),null);
  assert.equal(s.modules.engine.hp,63);
  assert.equal(traceVehicle(s,a,a),null);
  assert.equal(traceVehicle(s,a,{...b,y:NaN}),null);
  assert.equal(impact(a,world(s,-2,1.43,2.31),100),null);
});

test('a crosswise segment finds the elevated long muzzle after turret rotation and recoil',()=>{
  const {s,seat,aim,fit,impact,tick}=parked();
  const slew=(dx,dy)=>{
    seat(3);
    for(let i=0;i<120;i++){aim(dx/120,dy/120);tick(1/60);}
    tick(.6);seat(0);
  };
  slew(-1.17,.38);
  close(s.turret,-1.17);close(s.pitch,.38-2*rad);
  // Locate the last ten centimetres of the long barrel at full extension.
  const across=x=>{
    const c=Math.cos(s.turret),d=Math.sin(s.turret);
    const reach=.88+Math.cos(s.pitch)*2.93;
    return world(s,x*c+reach*d,2.17+Math.sin(s.pitch)*2.93,-.29+x*d-reach*c);
  };
  const a=across(-.8),b=across(.8);
  assert.equal(traceVehicle(s,a,b),null);
  assert.ok(fit('barrel','plus'));
  s.recoil=1;
  assert.equal(traceVehicle(s,a,b),null);
  s.recoil=0;
  const hit=traceVehicle(s,a,b);
  assert.equal(hit.id,'barrel');
  close(hit.t,(.8-.18)/1.6);
  assert.equal(impact(a,b,42),'barrel');
  assert.equal(s.modules.barrel.hp,108);
  slew(1.2,0);close(s.turret,.03);
  assert.equal(traceVehicle(s,a,b),null);
});

test('the angled bow tube can be hit away from the hull after dismount',()=>{
  const {s,seat,aim,impact,press}=parked();
  seat(2);aim(.84,.47);seat(0);
  const d=.702*Math.cos(.47),x=.54+d*Math.sin(.84),z=-2.457-d*Math.cos(.84);
  const a=world(s,x,2.32,z),b=world(s,x,1.605,z);
  assert.equal(traceVehicle(s,a,b).id,'mg');
  assert.equal(impact(a,b,31),'mg');
  assert.equal(s.modules.mg.hp,69);
  seat(2);press('KeyC');seat(0);
  assert.equal(traceVehicle(s,a,b),null);
});

test('exterior practice fire damages only the first module when deliberately enabled',()=>{
  for(const [id,x,z,yaw,y,distance] of [
    ['left',-3.5,0,Math.PI/2,.72,2.02],['mg',.54,-4.7,Math.PI,1.399,1.44],
    ['barrel',0,-5.5,Math.PI,2.17,1.79],['armor',0,-4.6,Math.PI,.85,1.64]
  ]){
    const {s,kit,tick,reset}=parked();
    kit.take('pistol');
    s.pitch=0;s.external=true;
    const pitch=Math.atan2(y*hullScale-s.outdoor.y,distance*hullScale);
    Object.assign(s.outdoor,{x:x*hullScale,z:z*hullScale,yaw,pitch});
    assert.equal(s.testFire,false);
    kit.trigger();
    assert.equal(s.field.effects.at(-1).impact,'metal');
    assert.equal(s.modules[id].hp,100);
    tick(.25);s.testFire=true;
    kit.trigger();
    for(const [key,module] of Object.entries(s.modules))assert.equal(module.hp,key===id?50:100,id+' -> '+key);
    assert.equal(s.kit.ammo,5);
    reset();assert.equal(s.testFire,false);
  }
});

test('an in-progress belt change stops on a breaking hit to the machine gun',()=>{
  const {s,seat,hit,tick,use}=createSim();
  seat(2);s.belt=3;use('belt');tick(.14);
  assert.ok(s.mgReload>0);
  hit('mg',100);tick(1.28);
  assert.equal(s.damage.mg,true);
  assert.deepEqual([s.mgReload,s.belt],[0,3]);
});

test('a fresh impact interrupts wrench work only at the module being serviced',()=>{
  const {s,hit,repair,tick}=createSim();
  s.external=true;s.holding='wrench';
  const t=parts.barrel;
  Object.assign(s.outdoor,{x:t.x,z:t.z-.95,yaw:Math.PI,pitch:Math.atan2(t.y-s.outdoor.y,.95)});
  hit('barrel',10);
  assert.ok(repair.begin());
  tick(.85);hit('mg',10);
  assert.equal(s.repairId,'barrel');
  assert.ok(s.progress>0);
  hit('barrel',10);tick(3);
  assert.deepEqual([s.work,s.repairId,s.modules.barrel.hp],['',null,80]);
});
