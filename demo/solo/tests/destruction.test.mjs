import assert from 'node:assert/strict';
import test from 'node:test';
import {Box3,Group,Vector3} from 'three';
import {buildProp} from '../src/oasis.js';
import {createRange,footClear,restoreScene,strike,traceRange} from '../src/range.js';
import {breachLayer} from '../src/breachMesh.js';

function scene(kind){
  const r=createRange(),o=r.objects.find(obj=>obj.kind===kind);
  const xyz=(x,y,z)=>({x:o.x+o.c*x+o.sn*z,y,z:o.z+o.c*z-o.sn*x});
  const ray=(x,y)=>traceRange(r,xyz(x,y,3.2),xyz(x,y,-3.2));
  const fire=(x,y,type)=>{
    const hit=ray(x,y);
    assert.equal(hit?.object,o);
    strike(r,hit,xyz(x,y,3.2-hit.t*6.4),type);
  };
  const walk=(x,z)=>{
    const p=xyz(x,0,z);
    return footClear({range:r,x:0,z:0,yaw:0},p.x,p.z);
  };
  return {r,o,xyz,ray,fire,walk};
}

test('an AP breach in a rotated wall opens to crew and shots but not through surviving edges',()=>{
  const {o,ray,fire,walk}=scene('wall');
  assert.equal(walk(0,0),false);
  fire(0,.97,'AP');
  assert.ok(o.hp>0&&o.hp<o.max);
  assert.equal(ray(0,1),null);
  assert.ok(walk(0,0));
  for(const side of [-1.33,1.33]){
    assert.equal(ray(side,1)?.object,o);
    assert.equal(walk(side,0),false);
  }
  fire(1.33,.6,'HE');
  assert.deepEqual([o.hp,o.boxes],[0,[]]);
  assert.equal(ray(-1.33,.5),null);
});

test('a second AP shell passes the first breach and breaks the opposite wall',()=>{
  const {o,ray,fire,walk}=scene('house');
  assert.ok(ray(0,1).t<.25);
  fire(0,1,'AP');
  assert.ok(o.breakage.roof);
  assert.ok(walk(0,2.2));
  assert.equal(walk(0,-2.2),false);
  assert.ok(ray(0,1).t>.75);
  fire(0,1,'AP');
  assert.equal(ray(0,1),null);
  assert.ok(walk(0,-2.2));
  assert.equal(o.breakage.roof,false);
  assert.ok(ray(2.55,1));
});

test('HE removes the roof and a wider frontage, blast also damages a neighbouring wall',()=>{
  const {o,fire,walk}=scene('house');
  fire(0,1,'HE');
  assert.equal(o.breakage.roof,false);
  assert.ok(walk(1.63,2.2));
  assert.ok(o.hp>0&&o.boxes.every(b=>b[2]===0));
  const wall=scene('wall');
  wall.fire(.3,.83,'HE');
  assert.equal(wall.o.hp,0);
  assert.ok(wall.r.objects.some(other=>other!==wall.o&&other.kind==='wall'&&other.hp<other.max));
  assert.ok(wall.r.events.some(e=>e.kind==='brick'));
});

test('ground scars are shell-only, coalesced, bounded, and removed on reset',()=>{
  const {r,fire}=scene('wall');
  const ground=(x,type)=>strike(r,null,{x,y:0,z:-5},type);
  ground(0,'mg');
  assert.equal(r.craters?.length||0,0);
  ground(0,'AP');
  const first=r.craters[0].size;
  ground(.16,'HE');
  assert.ok(r.craters[0].size>first);
  assert.equal(r.craters.length,1);
  for(let i=1;i<43;i++)ground(i,'HE');
  assert.equal(r.craters.length,24);
  fire(0,1,'AP');
  const s={range:r,x:0,z:0,yaw:0};
  assert.ok(restoreScene(s));
  assert.ok(!s.range.craters?.length&&!s.range.objects.some(o=>o.breakage));
});

test('damaged cover and shell scars reuse their geometry across restarts',()=>{
  const {r,fire,o}=scene('house'),root=new Group(),draw=breachLayer(root);
  const actors=r.objects.map(()=>({base:new Group()}));
  draw(r,actors);
  const [pieces,scars]=root.children;
  assert.ok(!pieces.visible&&!scars.visible);
  fire(.15,.96,'AP');
  strike(r,null,{x:10,z:2,y:0},'HE');
  draw(r,actors);
  assert.equal(actors[o.index].base.visible,false);
  assert.ok(pieces.visible&&pieces.count>0&&Number.isFinite(pieces.boundingSphere.radius));
  assert.equal(scars.count,1);
  const version=pieces.instanceMatrix.version;
  draw(r,actors);
  assert.equal(pieces.instanceMatrix.version,version);
  draw(createRange(),actors);
  assert.ok(!pieces.visible&&!scars.visible);
  assert.equal(root.children.length,2);
});

test('outpost props fit their gameplay bounds and share baked geometry',()=>{
  const {objects}=createRange();
  for(const kind of ['truck','flak','wire','cache']){
    const {w,h,d}=objects.find(o=>o.kind===kind);
    const prop=buildProp(kind),twin=buildProp(kind);
    assert.notEqual(prop,twin);
    assert.equal(prop.children.length,2);
    const body=prop.children[0];
    assert.equal(body.geometry,twin.children[0].geometry);
    const size=new Box3().setFromObject(body).getSize(new Vector3()).toArray();
    for(const [i,limit] of [w,h,d].entries()){
      assert.ok(size[i]<=limit&&size[i]>limit*.8,kind+' size '+size.join(' × '));
    }
  }
});
