import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim,rad} from '../src/sim.js';
import {strike,traceRange} from '../src/range.js';
import {directDamage,weapons,createKick,settleKick,kick,gunAxis,shotDirection} from '../src/weapons.js';

function range(shot){
  const sim=createSim(undefined,undefined,shot);
  sim.reset(true);
  return {...sim,find:kind=>sim.s.range.objects.find(o=>o.kind===kind),
    run(n){for(let i=0;i<n;i++)sim.tick(1/60);}};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);

test('infantry hit counts, light weapons blocked by heavy armor',()=>{
  for(const [kind,count] of Object.entries({knife:1,pistol:2,pistol2:1,smg:4,rifle:1,mg:7})){
    const {s,find}=range(),inf=find('soldier'),armor=find('tank');
    assert.equal(inf.hp,100);
    for(let i=0;i<count;i++){
      assert.ok(inf.hp>0);
      strike(s.range,{object:inf},inf,kind);
      strike(s.range,{object:armor},armor,kind);
    }
    assert.equal(inf.hp,0,kind);
    assert.equal(armor.hp,160,kind);
  }
});

test('chamber selects the projectile, recoil and hit even after a different round is loaded',()=>{
  for(const [type,n] of [['AP',110],['HE',40]]){
    const {s,seat,press,release,run,find}=range();
    seat(3);s.loaded=true;s.round=type;
    press('Space');release('Space');
    const b=s.range.bullets[0];
    assert.equal(b.type,type);
    near(Math.hypot(b.v.x,b.v.y,b.v.z),weapons[type].speed);
    assert.equal(s.round,null);
    press('Space');release('Space'); // empty
    assert.equal(s.kick.main.count,1);
    press(type==='AP'?'KeyF':'KeyR');
    assert.notEqual(s.round,type);assert.ok(s.loaded);
    run(5);
    assert.ok(s.kick.main.pitch>rad);
    run(15);
    assert.equal(find('tank').hp,160-n);
    run(110);assert.equal(s.kick.main.pitch,0);
  }
  assert.ok(directDamage('HE','house')>directDamage('AP','house'));
});

test('HE fragments escape the exposed face of the struck hull, stop behind armor, and fade with distance',()=>{
  const {s,find}=range(),hull=find('tank');
  Object.assign(hull,{x:0,z:0,sn:0,c:1});
  const target=(x,z)=>({...find('soldier'),x,z});
  const nearSide=target(2.6,1),farSide=target(-2.6,0),fringe=target(6.5,0),outside=target(8.1,0);
  const r=s.range;
  r.objects=[hull,nearSide,farSide,fringe,outside];
  const a={x:4,y:1.25,z:0},b={...a,x:0};
  const hit=traceRange(r,a,b);
  assert.equal(hit.object,hull);
  strike(r,hit,{...a,x:a.x*(1-hit.t)},'HE');
  assert.equal(nearSide.hp,0);
  assert.equal(farSide.hp,100);
  assert.ok(fringe.hp>0&&fringe.hp<100);
  assert.equal(outside.hp,100);
  assert.equal(hull.hp,120);
});

test('MG shares its tracer and ballistic ray, widens during a burst and settles without changing aim',()=>{
  const shots=[];
  const {s,press,release,seat,aim,run}=range((s,id,line)=>{
    assert.equal(id,'mg');
    const dx=(line.yaw-s.yaw-s.bowYaw-s.kick.mg.yaw)*Math.cos(s.bowPitch+s.kick.mg.pitch);
    const dy=line.pitch-s.bowPitch-s.kick.mg.pitch;
    shots.push({...line,spread:Math.hypot(dx,dy)/rad,heat:s.kick.heat});
  });
  seat(2);aim(.3,.15);press('Space');
  const b=s.range.bullets[0];
  near(Math.atan2(b.v.x,-b.v.z),shots[0].yaw);
  near(Math.asin(b.v.y/weapons.mg.speed),shots[0].pitch);
  run(90);release('Space');
  assert.ok(shots.length>=12);
  assert.ok(shots[0].spread<.16&&shots.some(o=>o.spread>1.3));
  assert.ok(shots.every(o=>o.spread<=.16+1.96*o.heat+1e-6));
  assert.ok(s.kick.mg.pitch>0&&s.kick.heat>.8);
  run(90);
  assert.deepEqual([s.kick.heat,s.kick.mg.yaw,s.kick.mg.pitch,s.bowYaw,s.bowPitch],[0,0,0,.3,.15]);
  press('Space');assert.ok(shots.at(-1).spread<=.16);
});

test('handheld kick changes the follow-up ray and only actual shots add impulse',()=>{
  const {s,kit,run}=range();
  // This recoil fixture deliberately uses a finite Thompson outside the range.
  // Rack availability is tested independently of how a held weapon recoils.
  s.kit.slots[0]='smg';s.external=true;s.range=null;kit.select(0);
  assert.equal(s.kit.active,0);
  Object.assign(s.outdoor,{x:5,z:0,y:1.5,yaw:0,pitch:0});
  kit.trigger();kit.trigger();
  const k=s.kick.hand;
  assert.equal(k.count,1);
  near(s.field.effects[0].b.y,1.5);
  run(6);
  assert.ok(k.pitch>0);
  kit.trigger();
  const p=s.field.effects.at(-1).b;
  near(Math.atan2(p.y-1.5,Math.hypot(p.x-5,p.z)),k.pitch);
  near(Math.atan2(p.x-5,-p.z),k.yaw);
  assert.equal(k.count,2);
  run(100);
  assert.equal(k.pitch,0);
  s.kit.loaded.smg=0;kit.trigger();
  assert.equal(k.count,2);
});

test('weapon feel and stabilization survive different frame rates and barrel variants',()=>{
  function peak(type,aim=0,scale=1,steps=1){
    const s={kick:createKick(),kit:{aim},weapons:{recoil:scale}};
    kick(s,type);
    const k=type==='AP'||type==='HE'?s.kick.main:s.kick.hand;
    for(let i=0;i<steps;i++)settleKick(s.kick,1/(steps*k.w));
    return k.pitch;
  }
  assert.ok(peak('rifle')>peak('pistol')&&peak('pistol')>peak('smg'));
  near(peak('pistol2'),7.8*rad);
  near(peak('rifle',1),peak('rifle')*.64);
  near(peak('AP',0,1,15),peak('AP'));
  assert.ok(peak('AP')>peak('HE'));
  const {s,fit,hit}=range();
  fit('barrel','plus');
  near(peak('AP',0,s.weapons.recoil),peak('AP')*.65);
  hit('barrel',50);
  assert.ok(peak('AP',0,s.weapons.recoil)>peak('AP')*.65);
});

test('main gun lurches after discharge and takes time to settle, moving optics and ballistics agree',()=>{
  const {s}=range();
  const bore=gunAxis(s);
  kick(s,'AP');
  assert.deepEqual(shotDirection(s,'main'),bore);
  settleKick(s.kick,1/5.25);
  near(gunAxis(s).pitch-bore.pitch,4.75*rad);
  assert.ok(Math.abs(gunAxis(s).yaw-bore.yaw)>rad);
  settleKick(s.kick,.6-1/5.25);
  assert.ok(gunAxis(s).pitch-bore.pitch>1.5*rad);
  settleKick(s.kick,2);
  assert.deepEqual(gunAxis(s),bore);
  s.speed=8;s.time=.25;
  assert.notDeepEqual(gunAxis(s),bore);
  assert.deepEqual(shotDirection(s,'main'),gunAxis(s));
});

test('sustained SMG fire climbs, resting clears buildup, bracing helps',()=>{
  const {s}=range();
  s.outdoor.y=1.59;
  kick(s,'smg');const first=s.kick.hand.vp;
  for(let i=0;i<7;i++){settleKick(s.kick,.1);kick(s,'smg');}
  settleKick(s.kick,.1);
  const recovery=s.kick.hand.vp;
  kick(s,'smg');
  assert.ok(s.kick.hand.vp-recovery>first*1.5);
  settleKick(s.kick,2);assert.equal(s.kick.burst,0);
  s.outdoor.y=1.05;kick(s,'smg');
  near(s.kick.hand.vp,first*.82);
});
