import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {advanceRange,createRange,enterBellfoundry,traceRange,touches,strike} from './src/range.js';
import {captureRange,applyRange} from './src/crewRange.js';
import {shootField} from './src/field.js';
const near=(a,b,delta=.0002)=>assert.ok(Math.abs(a-b)<delta,a+' vs '+b);
const shot=(r,o,x,z,type='rifle')=>strike(r,{object:o},{x:o.x,y:1.24,z:o.z},type,()=>{},{x,z});
const isolated=()=>{
  const r=createRange(),g=r.objects.find(o=>o.kind==='soldier');
  Object.assign(g,{x:0,z:0,yaw:0,c:1,sn:0});r.objects=[g];
  return [r,g];
};
function street(){
  const sim=createSim();sim.reset(true,true);enterBellfoundry(sim.s);return sim.s;
}
test('kill carries the final shot direction, settles once and remains visible without blocking shots or walking',()=>{
  const [r,g]=isolated();
  shot(r,g,3,-4);
  assert.equal(g.hp,0);near(g.death.dx,.6);near(g.death.dz,-.8);
  assert.ok(!r.events.some(e=>e.kind==='spark'));
  const death=g.death;
  advanceRange(r,.2);advanceRange(r,.4);
  assert.ok(g.fall>.4&&g.fall<.7);
  assert.equal(touches(g,g,.2),false);
  assert.equal(traceRange(r,{x:0,z:2,y:.6},{x:0,z:-2,y:.6}),null);
  advanceRange(r,1);
  assert.equal(g.fall,1);shot(r,g,-1,1);advanceRange(r,20);
  assert.equal(g.death,death);assert.equal(g.fall,1);
});
test('fall chooses an open side next to cover, including rotated geometry',()=>{
  const [r,g]=isolated();
  const wall=createRange().objects.find(o=>o.kind==='wall');
  Object.assign(wall,{x:.1,z:1,yaw:.13,c:Math.cos(.13),sn:Math.sin(.13)});
  r.objects.push(wall);shot(r,g,0,1);
  for(let l=.46;l<=1.4;l+=.15)
    assert.ok(!touches(wall,{x:g.death.dx*l,z:g.death.dz*l},.22));
});
test('same rifle ray drives both hit marker and direction, with drill revival clearing death state',()=>{
  const sim=createSim();sim.reset(true,true,true);sim.s.combatLive=true;sim.s.range.ceasefire=true;
  const s=sim.s,r=s.range,g=r.objects[0];
  shootField(s,'rifle');assert.equal(g.hp,0);assert.ok(s.kit.lethal);
  near(g.death.dx,0);near(g.death.dz,-1);
  assert.notEqual(s.field.effects.at(-1).impact,'metal');
  for(let i=0;i<260;i++)sim.tick(1/60);
  assert.ok(g.hp);assert.equal(g.fall,0);assert.equal(g.death,undefined);
});
test('late join and reset carry the final impulse, with malformed impulse rows rejected atomically',()=>{
  const s=street(),peer=street(),g=s.range.objects.find(o=>o.kind==='soldier'),i=g.index;
  shot(s.range,g,-1,.2);advanceRange(s.range,.37);
  const p=JSON.parse(JSON.stringify(captureRange(s)));
  const target=peer.range.objects[i];
  for(const bad of [[i,0,1,2,0],[i,0,0,.1,.2],[-1,0,1,.55,.3],[i,.3,NaN,.5,.4]]){
    assert.equal(applyRange(peer,{...p,impulses:[bad]}),false);
    assert.equal(target.hp,target.max);
  }
  assert.ok(applyRange(peer,p));near(target.fall,g.fall);
  for(const key of ['dx','dz','force','seed'])near(target.death[key],g.death[key]);
  assert.deepEqual(JSON.parse(JSON.stringify(captureRange(peer))),p);
  const first=target.death;
  assert.ok(applyRange(peer,p));assert.equal(target.death,first);
  assert.ok(applyRange(peer,captureRange(street())));assert.equal(target.death,undefined);
  assert.equal(target.hp,target.max);
});
test('light objects keep material-specific motion after their collision proxy is removed',()=>{
  for(const kind of ['tower','crate','truck','sandbags','drum']){
    const o=createRange(true,false,true).objects.find(o=>o.kind===kind);
    const r={street:true,objects:[o],events:[],bullets:[],timeout:0};
    shot(r,o,-1,0,'HE');
    assert.equal(o.hp,0);assert.ok(o.death);near(o.death.dx,-1);
    assert.ok(!touches(o,o,.3));
    advanceRange(r,.61);assert.ok(o.fall>0&&o.fall<1);
    advanceRange(r,3);assert.equal(o.fall,1);
  }
});

test('debris flight is deterministic, stays above grade, settles and uses material shapes',async()=>{
  const {drawWreck}=await import('./src/propDamage.js');
  const shapes=new Set();
  for(const kind of ['tower','crate','truck','sandbags','drum']){
    const o=createRange(true,false,true).objects.find(o=>o.kind===kind);
    shot({street:true,objects:[o],events:[]},o,1,.5,'HE');
    function frame(t){
      const items=[];
      const emit=(...a)=>{assert.ok(a.every(Number.isFinite));assert.ok(a[2]>=0);items.push(a);};
      const shape=k=>(...a)=>{shapes.add(k);emit(...a);};
      o.fall=t;drawWreck(o,shape('block'),shape('bag'),shape('disc'));
      return items;
    }
    const mid=frame(.35),end=frame(1);
    assert.ok(end.length>=6&&end.length<=64);assert.notDeepEqual(mid,end);
    assert.deepEqual(frame(.35),mid);
    assert.deepEqual(frame(.99999),end,'debris still moves when clock ends: '+kind);
    assert.ok(end.every(x=>x[2]<.5),'rubble must stay low after clearing a path');
  }
  assert.equal(shapes.size,3);
});

test('a four-seat snapshot fits CrewLink after sustained damage across the entire street',async()=>{
  const {createCrewHost}=await import('./src/crewHost.js');
  const host=createCrewHost('street'),r=host.tank.s.range;
  for(const name of ['host','streetguest001','streetguest002','streetguest003'])
    assert.ok(host.join(name,name));
  for(const o of r.objects){
    if(o.kind==='gate')continue;
    for(let i=0;o.hp&&i<8;i++)shot(r,o,-.85,.67,'HE');
  }
  advanceRange(r,.4);
  const raw=JSON.stringify(host.snapshot()('streetguest001')),p=JSON.parse(raw);
  assert.ok(raw.length<65536,'growth beyond the CrewLink frame limit');
  assert.ok(p.range.damage.length>200&&p.range.impulses.length>100);
  const peer=street();
  assert.ok(applyRange(peer,p.range));
  for(const o of r.objects)if(o.death)assert.equal(peer.range.objects[o.index].death.seed,o.death.seed);
});
