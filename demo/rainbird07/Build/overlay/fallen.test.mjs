// Exercise the production rig at every ground contact, not a stand-in box.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3,Box3} from 'three';
import {loadModels} from './src/models.js';
import {buildAxis} from './src/axis.js';
import {poseAxis} from './src/axisMotion.js';

globalThis.__ASSETS__={crew:readFileSync(new URL('./src/fieldCrew.glb.gz',import.meta.url)).toString('base64')};
await loadModels();
const point=(root,id)=>root.getObjectByName('axis.'+id).getWorldPosition(new Vector3());
function bounds(mesh){
  const position=mesh.geometry.getAttribute('position'),p=new Vector3(),box=new Box3();
  for(let i=0;i<position.count;i++)box.expandByPoint(p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
  return box;
}
const live={x:2,z:-4,hp:100,yaw:.613,aim:.95,glint:1,flash:.15,speed:1.5,stride:.45};
const fall=(g,death,t)=>{poseAxis(g,{...live,hp:0,fall:t,death},20+t);g.updateMatrixWorld(true);};

test('rifle, sniper and gunner fold at the knees, fall along the world hit and drop the gun',()=>{
  for(const [i,role] of ['rifle','sniper','gunner'].entries()){
    const g=buildAxis('soldier',role);
    poseAxis(g,live,20);g.updateMatrixWorld(true);
    const gun=g.getObjectByName('axis.rifle'),heldBy=gun.parent;
    const muzzle=gun.children.find(v=>v.isMesh),head=point(g,'head');
    let last=head;
    const death={dx:Math.sin(i*2),dz:Math.cos(i*2),seed:.21+.27*i,force:.44};
    for(let n=0;n<=30;n++){
      fall(g,death,n/30);
      const p=point(g,'head');
      assert.ok(p.distanceTo(last)<.34,'head popped '+n);
      assert.ok(Math.abs(point(g,'left').distanceTo(point(g,'leftShin'))-.414)<.0001);
      assert.ok(Math.abs(point(g,'leftShin').distanceTo(point(g,'leftBoot'))-.392)<.0001);
      assert.ok(!muzzle.visible);
      last=p;
    }
    assert.ok(last.clone().sub(head).dot(new Vector3(death.dx,0,death.dz))>.69);
    assert.notEqual(gun.parent,heldBy);
    assert.ok(Math.abs(bounds(gun).min.y)<.019);
    const rest=gun.matrixWorld.clone(),body=g.getObjectByName('axis.body').matrixWorld.clone();
    poseAxis(g,{...live,hp:0,fall:1,death:{...death}},200);g.updateMatrixWorld(true);
    assert.ok(rest.equals(gun.matrixWorld)&&body.equals(g.getObjectByName('axis.body').matrixWorld));
    poseAxis(g,live,201);g.updateMatrixWorld(true);
    assert.equal(gun.parent,heldBy);assert.ok(muzzle.visible&&point(g,'head').y>1);
  }
});

test('settled helmet, boots, sleeves, torso and weapon stay on the street across directions',()=>{
  const g=buildAxis('soldier','sniper');
  for(let n=0;n<12;n++){
    const a=n*Math.PI/6;
    poseAxis(g,live,20);
    fall(g,{dx:Math.sin(a),dz:Math.cos(a),seed:n/12,force:(n%5)/4},1);
    const box=new Box3();
    g.traverseVisible(m=>{
      if(!m.isMesh||m.name==='axis.shadow')return;
      const b=bounds(m);box.union(b);
      assert.ok(b.min.y>-.004&&b.max.y<.75,m.name+' '+b.min.y+' to '+b.max.y);
    });
    assert.ok(box.min.y<.018);
    assert.ok(bounds(g.getObjectByName('axis.jacket')).min.y<.05);
    assert.ok(point(g,'head').distanceTo(point(g,'body'))>.55);
    assert.ok(point(g,'glove1').distanceTo(point(g,'rifle'))>.25);
  }
});

test('a late snapshot replaces a cached casualty even at the same fall time',()=>{
  const g=buildAxis('soldier','rifle');
  const a={dx:0,dz:1,force:.4,seed:.52},b={...a,dz:-1,seed:.25};
  fall(g,a,1);
  const original=point(g,'head');
  fall(g,b,1);
  const reverse=point(g,'head');
  assert.ok(original.z>live.z+.72&&reverse.z<live.z-.72);
  const peer=buildAxis('soldier','rifle');
  poseAxis(peer,live,19);
  fall(peer,b,1);
  for(const id of ['body','head','glove1','rifle','leftBoot']){
    assert.ok(point(g,id).distanceTo(point(peer,id))<.001,id);
  }
});
