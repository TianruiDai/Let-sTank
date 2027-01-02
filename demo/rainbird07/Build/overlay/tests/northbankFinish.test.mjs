import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLongArm} from '../src/longarm.js';

for (const [id, finish, axis] of [['r99','tide',.088],['ak47','falcon',.116]]) {
  test(id+' keeps its finish on the independent magazine and bolt, with a seated optic', () => {
    const a=makeLongArm(id), b=makeLongArm(id);
    assert.equal(a.userData.finish,finish);
    assert.equal(a.children.length,3);
    let triangles=0;
    const surface=new Set();
    for(const part of a.children) {
      const other=b.getObjectByName(part.name);
      assert.equal(part.geometry,other.geometry);
      assert.notEqual(part,other);
      assert.equal(part.material.defines.NORTHBANK_INLAY,1);
      assert.equal(part.material.clone().defines.NORTHBANK_INLAY,1);
      const {position,normal,color,_treatment}=part.geometry.attributes;
      for(const attr of [position,normal,color,_treatment]){
        assert.equal(attr.count,position.count);
        assert.ok(attr.array.every(Number.isFinite));
      }
      triangles+=position.count/3;
      for(let i=0;i<_treatment.count;i+=3){
        const k=_treatment.getX(i);
        assert.equal(_treatment.getX(i+1),k);
        assert.equal(_treatment.getX(i+2),k);
        surface.add(k);
      }
    }
    assert.ok(triangles<45000,triangles);
    for(const k of [8,9,10])assert.ok(surface.has(k));
    const {position,_treatment}=a.getObjectByName(id+'.body').geometry.attributes;
    const lens=[];
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      if(id==='ak47'&&_treatment.getX(i)===11&&z>.06)lens.push(y);
      if(id==='r99'&&z<-.02&&z>-.06&&Math.abs(x)<.010)
        assert.ok(Math.abs(y-axis)>.003,'R-99 clear aperture');
    }
    if(id==='ak47'){
      assert.ok(lens.length>20);
      assert.ok(Math.abs((Math.min(...lens)+Math.max(...lens))*.5-axis)<1e-6);
    }
    b.getObjectByName(id+'.bolt').position.z=.030;
    assert.equal(a.getObjectByName(id+'.bolt').position.z,0);
  });
}
