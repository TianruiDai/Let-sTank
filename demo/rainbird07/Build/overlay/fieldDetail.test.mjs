import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,BufferAttribute,Mesh,InterleavedBuffer,InterleavedBufferAttribute} from 'three';
import {fieldDetail} from './src/fieldDetail.js';

// The first triangle fits in one cell. The two remaining faces straddle
// a hard, textured seam with the same position and different attributes.
function sample(base=0){
  const g=new BufferGeometry();
  const p=new Float32Array((base+6)*3);
  p.set([0,0,0, .002,0,0, .002,.003,0, .4,0,0, 0,.4,0, 0,0,.4],base*3);
  g.setAttribute('position',new BufferAttribute(p,3));
  g.setAttribute('normal',new BufferAttribute(new Float32Array(p.length),3));
  g.setAttribute('color',new BufferAttribute(new Uint8Array((base+6)*4),4,true));
  const index=[];
  for(const face of [[0,1,2],[0,3,4],[1,4,5]]){
    for(let i=0;i<100;i++)for(const v of face)index.push(base+v);
  }
  g.setIndex(index);
  return g;
}

test('large rigs do not wrap vertex IDs at 65536 and restore the original near mesh',()=>{
  const g=sample(65536),m=new Mesh(g),detail=fieldDetail(m);
  detail(68);
  assert.equal(m.geometry.index.count,600);
  assert.deepEqual([...m.geometry.attributes.position.array],[0,0,0, .4,0,0, 0,.4,0, 0,0,0, 0,0,.4].map(Math.fround));
  detail(5);assert.equal(m.geometry,g);
});

test('textured meshes preserve UV seams, packed attributes, material groups and draw range',()=>{
  const g=sample();g.deleteAttribute('color');
  const data=new InterleavedBuffer(new Float32Array([
    0,0,0, 0,0,  .002,0,0, 1,1,  .002,.003,0, 0,0,
    .4,0,0, 1,0,  0,.4,0, 0,1,  0,0,.4, .5,.5]),5);
  g.setAttribute('position',new InterleavedBufferAttribute(data,3,0));
  g.setAttribute('uv',new InterleavedBufferAttribute(data,2,3));
  g.setAttribute('uv1',new BufferAttribute(new Uint16Array([0,1,2,3,4,5,6,7,8,9,10,11]),2,true));
  g.setAttribute('tangent',new BufferAttribute(new Int8Array(24).fill(-127),4,true));
  g.addGroup(0,600,1);g.addGroup(600,300,0);
  g.setDrawRange(150,600);
  const m=new Mesh(g);fieldDetail(m)(35);
  const lod=m.geometry;
  assert.equal(lod.index.count,600);
  assert.deepEqual(lod.groups,[{start:0,count:300,materialIndex:1},{start:300,count:300,materialIndex:0}]);
  assert.deepEqual(lod.drawRange,{start:0,count:450});
  assert.deepEqual([...lod.attributes.uv.array],[0,0,1,0,0,1,1,1,.5,.5]);
  assert.deepEqual(lod.attributes.uv1.array,new Uint16Array([0,1,6,7,8,9,2,3,10,11]));
  assert.equal(lod.attributes.uv1.normalized,true);
  assert.equal(lod.attributes.tangent.getW(0),-1);
  assert.equal(lod.attributes.position.getX(1),Math.fround(.4));
  assert.equal(g.attributes.position.getX(1),Math.fround(.002));
});

test('shared LOD preserves vertex paint, joint influences and morph targets',()=>{
  const g=sample();
  g.attributes.color.setW(1,1);
  g.setAttribute('skinIndex',new BufferAttribute(new Uint16Array(24).fill(21),4));
  g.setAttribute('skinWeight',new BufferAttribute(new Uint8Array(24).fill(63),4,true));
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[new BufferAttribute(new Float32Array(18).fill(.125),3)];
  const a=new Mesh(g),b=new Mesh(g);
  fieldDetail(a)(68);fieldDetail(b)(68);
  assert.equal(a.geometry,b.geometry);
  const lod=a.geometry;
  assert.equal(lod.attributes.color.getW(3),1);
  assert.equal(lod.attributes.skinIndex.getX(2),21);
  assert.equal(lod.attributes.skinWeight.getX(1),63/255);
  assert.equal(lod.morphTargetsRelative,true);
  assert.equal(lod.morphAttributes.position[0].count,lod.attributes.position.count);
  assert.equal(lod.morphAttributes.position[0].getX(2),.125);
});
