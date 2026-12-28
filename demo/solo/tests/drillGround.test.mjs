import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {drillLayout} from '../src/drillLayout.js';
import {buildDrillGround} from '../src/drillGround.js';
import {buildProp} from '../src/oasis.js';

test('practice cover leaves all three strafing lanes and both test targets unobstructed',()=>{
  const lanes=[10,22,44].map(d=>new Box3(new Vector3(-10.36,0,-d-2.86),new Vector3(10.36,2,-d+2.86)));
  const boards=[-6,6].map(x=>new Box3(new Vector3(x-1,0,-8),new Vector3(x+1,2.6,-6)));
  for(const [kind,x,z,yaw=0] of drillLayout){
    const prop=buildProp(kind);
    prop.rotation.y=yaw;
    prop.position.set(x,0,z);
    prop.updateMatrixWorld(true);
    const bounds=new Box3().setFromObject(prop.children[0],true);
    for(const zone of [...lanes,...boards])
      assert.ok(!bounds.intersectsBox(zone),kind+' at '+[x,z]);
  }
});

test('the firing line batches its markings without leaving solid decorations in the play area',()=>{
  const ground=buildDrillGround(),mesh=ground.getObjectByName('Firing line, flags and backstops');
  assert.ok(mesh?.isMesh&&!Array.isArray(mesh.material));
  const {position,color}=mesh.geometry.attributes;
  assert.ok(position.count>0&&position.count===color.count);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    assert.ok(Number.isFinite(x+y+z));
    if(Math.abs(x)<=17&&z>=-59&&z<=5)assert.ok(y<.03||y>3);
  }
});
