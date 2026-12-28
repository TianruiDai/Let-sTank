import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from '../src/sim.js';
import {traceRange,touches} from '../src/range.js';

// Set one infantryman and a short barricade in an empty corner of the
// existing battle map. Run the real AI, shot timing and hit tests.
function scene(role='rifle'){
  const sim=createSim();sim.reset(true,true);
  const {s}=sim,r=s.range;
  s.combatLive=s.external=true;
  const target={x:48,y:1.05,z:9};
  Object.assign(s.outdoor,{x:target.x,z:target.z});
  const o=r.objects.find(b=>b.role===role);
  const [wall,other]=r.objects.filter(b=>b.kind==='wall');
  for(const b of r.objects)if(b!==o)b.ai=null;
  Object.assign(o,{x:48,z:32,yaw:Math.PI,c:-1,sn:0});
  Object.assign(o.ai,{homeX:o.x,homeZ:o.z,delay:6});
  Object.assign(wall,{x:48,z:28,yaw:0,c:1,sn:0});
  function run(seconds,observe=()=>{}){
    for(let i=0;i<Math.round(seconds*60);i++){
      const {x,z}=o;
      sim.tick(1/60);
      assert.ok(Math.hypot(o.x-x,o.z-z)<.06,'no teleport during a change of plan');
      assert.ok(!touches(wall,o,.36)&&!touches(other,o,.36));
      observe();
    }
  }
  const cover=()=>traceRange(r,{x:o.x,z:o.z,y:1.15},target,o)?.object;
  return {s,r,o,wall,other,run,cover};
}

test('rifleman physically steps out from cover to shoot and returns behind intact masonry',()=>{
  const {o,wall,run,cover}=scene();
  run(2.5);
  assert.equal(cover(),wall);assert.equal(o.ai.shots,0);
  const x=o.x;
  run(3);
  assert.equal(cover(),undefined);assert.ok(o.aim>0);
  assert.ok(Math.abs(o.x-x)>.7&&Math.abs(o.x-x)<1.5);
  run(1.5);
  assert.equal(o.ai.shots,1);assert.equal(cover(),wall);
});

test('specialists preserve the full sniper warning and the whole burst before withdrawing',()=>{
  for(const role of ['sniper','gunner']){
    const {o,wall,run,cover,r}=scene(role);
    let glint=0;
    run(5.6,()=>{if(o.glint>0)glint+=1/60;});
    assert.equal(o.ai.shots,0);
    if(role==='sniper'){
      assert.match(r.warning,/狙击/);
      assert.ok(glint>1.8&&o.glint>.75);
    }
    run(2.4);
    assert.equal(o.ai.shots,role==='gunner'?6:1);
    assert.equal(cover(),wall);assert.equal(o.glint,0);
  }
});

test('a broken barricade invalidates cover and sends its occupant to another usable corner',()=>{
  const {o,wall,other,run,cover}=scene();
  run(2.5);assert.equal(cover(),wall);
  wall.hp=0;
  Object.assign(other,{x:44,z:28,yaw:.17,c:Math.cos(.17),sn:Math.sin(.17)});
  run(1.5);
  assert.equal(o.ai.cover.id,other.index);assert.equal(cover(),other);
  run(3);assert.equal(o.ai.shots,1);
});

test('an infantryman in the open changes lateral direction, then plants his feet to fire',()=>{
  const {o,wall,run}=scene('gunner');
  wall.hp=0;
  const xs=[];
  run(4,()=>xs.push(o.x));
  assert.ok(Math.max(...xs)-Math.min(...xs)>.7);
  assert.ok(xs.some((x,i)=>x-xs[i-1]>.01)&&xs.some((x,i)=>x-xs[i-1]<-.01));
  run(1.5);const planted=o.x;
  run(1.2);assert.equal(o.x,planted);assert.equal(o.ai.shots,5);
  run(.1);assert.equal(o.ai.shots,6);
});

test('a soldier approaching from the exposed side rounds a corner without clipping the wall',()=>{
  const {o,run,cover,wall}=scene();
  o.z=26;
  run(3);
  assert.equal(cover(),wall);assert.ok(o.z>wall.z);
});
