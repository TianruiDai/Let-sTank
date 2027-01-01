// Exercise the real production prop and uniform in both crew render paths.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Scene,PerspectiveCamera,Vector3} from 'three';
import {createCrewHost} from './src/crewHost.js';
import {propMotion} from './src/propMotion.js';
import {createBody} from './src/body.js';
import {crewMates} from './src/crewMates.js';
import {loadModels} from './src/models.js';
import {approachPoint} from './src/walk.js';

const asset=path=>readFileSync(new URL(path,import.meta.url)).toString('base64');
globalThis.__ASSETS__={crew:asset('./src/fieldCrew.glb.gz'),items:asset('../../art/runtime/rainbird07/items.glb.gz')};
await loadModels();
const V=(...p)=>new Vector3(...p),eye=turret=>({...approachPoint('breech',null,turret),y:1.36});
const near=(a,b,limit=.0001)=>assert.ok(a.distanceTo(b)<limit,a.toArray()+' vs '+b.toArray());
function visible(root){
  const list=[];
  root.traverseVisible(o=>{if(/^item\.(AP|HE)$/.test(o.name))list.push(o)});
  return list;
}
function check(scene,id,angle){
  scene.updateMatrixWorld(true);
  const props=visible(scene);
  assert.equal(props.length,1);
  const shell=props[0];
  assert.equal(shell.name,'item.'+id);
  const base=shell.getWorldPosition(V()),tip=shell.localToWorld(V(0,.5,0));
  const axis=V(0,0,-1).applyAxisAngle(V(0,1,0),-angle);
  near(tip.clone().sub(base),axis.multiplyScalar(.5));
  const wrist=scene.getObjectByName('crew.glove-1').getWorldPosition(V());
  assert.ok(wrist.distanceTo(base)<.15,'pushing hand should stay at the case head');
  assert.equal(shell.userData.nonBlocking,true);
  return [base,tip];
}
for(const [slot,id] of ['AP','HE'].entries()){
  test(id+' follows the same axis for local third person and another player as the turret turns',()=>{
    const observer=new Scene(),local=new Scene(),cam=new PerspectiveCamera();
    const draw=crewMates(observer,true),body=createBody(local,true);
    cam.position.set(0,1.43,2.3);
    const host=createCrewHost('empty');
    host.join('host','Commander');
    const member=host.join('loader','Loader'),s=member.s;
    const send=(...ops)=>host.input('loader',{seq:member.seq+1,v:eye(s.turret),ops});
    const tick=n=>{for(let i=0;i<n;i++)host.tick(1/60);};
    const receive=()=>{
      const packet=JSON.parse(JSON.stringify(host.snapshot()('host')));
      const mate=packet.roster.find(m=>m.id==='loader');
      draw({...packet.world,mates:[mate]},1/60,cam);
      body(s,1/60,true,eye(s.turret));
      return mate;
    };
    send(['use','slot'+slot]);tick(24);
    assert.equal(receive().feed,undefined);
    send(['use','breech']);tick(46);
    for(const angle of [0,.57,-1.2,2.4]){
      s.turret=angle;send();
      const mate=receive();
      assert.equal(mate.holding,id);
      assert.equal(mate.feed,s.progress);
      assert.equal(mate.opening,1);
      const [base,tip]=check(local,id,angle),[b,t]=check(observer,id,angle);
      near(base,b);near(tip,t);
    }
    tick(28);
    assert.equal(s.loaded,true);assert.equal(receive().feed,undefined);
    assert.equal(visible(observer).length+visible(local).length,0);
    send(['use','breech']);
    const extraction=receive();
    assert.equal(extraction.feed,1);
    assert.equal(extraction.opening,0);
    tick(24);assert.equal(receive().feed,undefined);
    assert.equal(visible(observer).length,1);
  });
}
test('a cancelled stroke withdraws once and the reused actor retains no feed on the next pickup',()=>{
  const s={holding:'HE',work:'load',progress:.52};
  const a=propMotion(s);
  assert.equal(a.feed,.52);
  s.work='';s.motion={type:'HE',elapsed:.15,duration:.30,anchor:{bore:true,withdraw:.52}};
  propMotion(s,a);assert.ok(a.feed>0&&a.feed<.52);
  s.motion=null;propMotion(s,a);
  assert.equal(a.feed,undefined);assert.equal(a.opening,undefined);
  assert.equal(Object.hasOwn(JSON.parse(JSON.stringify(a)),'feed'),false);
});
test('hiding a loader very close to the camera still shows their round in the chamber',()=>{
  const scene=new Scene(),cam=new PerspectiveCamera(),view=eye(.42);
  cam.position.copy(view);
  const m={id:'loader',holding:'AP',feed:.92,hp:1,view,character:'crew'};
  const s={mates:[m],time:1,turret:.42,seat:0,yaw:0};
  crewMates(scene,true)(s,1/60,cam);scene.updateMatrixWorld(true);
  const rounds=visible(scene);
  assert.equal(rounds.length,1);
  const axis=V(0,0,-1).applyAxisAngle(V(0,1,0),-s.turret);
  near(V(0,1,0).transformDirection(rounds[0].matrixWorld),axis);
});
