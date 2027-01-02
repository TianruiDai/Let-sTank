import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {atlas,passable,trunkHit,heightAt} from './src/escapeMap.js';
import {forest} from './src/escapeForest.js';
import {thickets,woodland} from './src/woodland.js';

function laneSegments(roads){
  return roads.flatMap(({points,width})=>points.slice(1).map(([x,z],i)=>{
    const dx=points[i][0]-x,dz=points[i][1]-z,inv=1/(dx*dx+dz*dz);
    return p=>{
      const u=p.x-x,v=p.z-z,t=Math.min(1,Math.max(0,(u*dx+v*dz)*inv));
      return Math.hypot(u-dx*t,v-dz*t)-width*.5;
    };
  }));
}
test('Northbank forest grows around the original approaches, respecting footpaths and chassis clearance',t=>{
  const trees=[],roads=[];
  forest({road:(width,points)=>roads.push({width,points}),tree:(x,z,height)=>trees.push({x,z,height}),
    site(){},place(){},signal(){},detail(){},hill(){},barrier(){}});
  assert.ok(trees.length>=1788*2);
  assert.deepEqual(atlas.trees.filter(p=>Math.abs(p.z)<150),trees);
  const lanes=laneSegments(roads);
  for(const p of trees){
    assert.ok(lanes.every(clearance=>clearance(p)>=1));
    assert.equal(passable(p.x,p.z,.28),false);
  }
  for(let i=0;i<trees.length;i+=19){
    const {x,z}=trees[i],y=heightAt(x,z)+1.25;
    assert.ok(trunkHit({x:x-1,y,z},{x:x+1,y,z})<1);
  }
  t.diagnostic(trees.length+' collision-enabled forest trees');
});

test('bramble patches stay short, off roads, out of the river and clear of radio stations',t=>{
  const plants=thickets(atlas);
  assert.deepEqual(thickets(atlas),plants);
  assert.ok(plants.filter(p=>Math.abs(p.z)<150).length>5000);
  const lanes=laneSegments(atlas.roads.filter(r=>r.points.some(([x,z])=>Math.abs(z)<151)));
  for(const p of plants){
    assert.ok(p.height>0&&p.height<1.4);
    assert.ok(Math.abs(p.z+275)>=28);
    assert.ok(atlas.signals.every(s=>Math.hypot(s.x-p.x,s.z-p.z)>=9));
    if(Math.abs(p.z)<150)assert.ok(lanes.every(clearance=>clearance(p)>=.8));
  }
  t.diagnostic(plants.length+' low shrub clumps across Northbank');
});

test('one instanced crown per physical tree, shared cutout material, roots anchored on grade',t=>{
  // Exercise the runtime geometry and world transforms without a graphics driver.
  const ctx=new Proxy({},{get:()=>()=>{}});
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  try{
    const plants=thickets(atlas),geometries=new Set(),materials=new Set(),p=new Vector3();
    let trees=0,scrub=0;
    woodland(atlas,plants,(id,geometry,material,matrix)=>{
      const tree=id.startsWith('fir/');
      const point=tree?atlas.trees[trees++]:plants[scrub++];
      p.setFromMatrixPosition(matrix);
      assert.ok(Math.hypot(p.x-point.x,p.z-point.z)<1e-6);
      assert.ok(Math.abs(p.y-heightAt(point.x,point.z))<.1);
      materials.add(material);geometries.add(geometry);
    },()=>0);
    assert.equal(trees,atlas.trees.length);assert.equal(scrub,plants.length);
    assert.equal(materials.size,1);assert.ok([...materials][0].alphaTest>0);
    assert.ok(geometries.size<=4);
    for(const g of geometries){
      assert.ok(g.index.count<=3*520);
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
      for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
      assert.ok(g.attributes.uv.array.every(v=>v>=0&&v<=1));
    }
  }finally{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
});
