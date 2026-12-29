import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {cast} from '../src/cast.js';
import {loadModels,instantiate} from '../src/models.js';
import {createPlayerPose,weaponPitch} from '../src/playerPose.js';

const assets={};
for(const {id} of cast){
  const file=new URL('../../../art/local/'+id+'.glb.gz',import.meta.url);
  if(existsSync(file))assets[id]=readFileSync(file).toString('base64');
}
if(Object.keys(assets).length){
  globalThis.self=globalThis;
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  globalThis.__ASSETS__=assets;
  await loadModels();
  delete globalThis.__ASSETS__;
}
const axis=new Vector3(1,0,0);
const grips={rifle:[.039,.016,.257],smg:[.039,.04,.244],pistol:[.058,-.01,.029],pistol2:[.058,-.01,.029]};
const states=[[1,0],[0,1],[-.8,-.6],[-1,0]];
test('bracing stabilises the gun while reload and recoil stay continuous',()=>{
  assert.equal(weaponPitch(.24,1,0,1,0),.24);
  assert.ok(weaponPitch(.24,1,1)>.24);
  assert.ok(weaponPitch(.24,0,0,1)<weaponPitch(.24,0));
  assert.ok(Math.abs(weaponPitch(0,1,0,0,1))<1e-8);
});
for(const {id} of cast){
  const skip=!assets[id];
  function actor(){
    const {root}=instantiate(id),pose=createPlayerPose(root);
    const bones={};
    root.traverse(o=>{if(o.isBone)bones[o.name.slice(1)]=o;});
    const at=i=>bones[i].getWorldPosition(new Vector3());
    const palm=i=>at(i).lerp(at(i+13),.84);
    return {pose,at,palm};
  }
  test(id+' empty wrists settle beside the hips and follow breathing',{skip},()=>{
    const {pose,at}=actor();
    const wrists=time=>{
      pose({time});
      return [at(90).sub(at(74)),at(138).sub(at(122))];
    };
    const [a,b]=wrists(.85);
    for(const p of [a,b]){
      assert.ok(Math.abs(p.x)>.075&&Math.abs(p.x)<.122);
      assert.ok(p.y<-.41&&Math.abs(p.z)<.105);
    }
    assert.ok(Math.abs(a.y-b.y)>.006);
    const [c,d]=wrists(2.1);
    assert.ok(Math.abs(a.z-c.z)>.006&&Math.abs(b.z-d.z)>.006);
    pose({crouch:1,time:.85});
    assert.ok(Math.abs(at(90).z-at(138).z)>.034);
    pose({held:'rifle',aim:1,time:3});
    assert.ok(wrists(.85)[0].distanceTo(a)<1e-6);
  });
  test(id+' planted feet follow the deck through a full directional gait and crouch',{skip},()=>{
    const {pose,at}=actor();
    const l=at(65).y,r=at(69).y;
    for(const [forward,strafe] of states)for(const [walk,run,crouch] of [[1,0,0],[1,1,0],[1,0,1],[.4,0,.5]]){
      for(let i=0;i<16;i++){
        pose({walk,run,crouch,forward,strafe,stride:i*Math.PI/8});
        const a=at(65),b=at(69);
        assert.ok(Math.abs(Math.min(a.y-l,b.y-r))<1e-4,'planted ankle');
        assert.ok(a.distanceTo(b)>.135&&at(34).distanceTo(at(54))>.12,'separate legs');
        assert.ok(at(39).distanceTo(a)<.001&&at(59).distanceTo(b)<.001,'proxy follows deform chain');
      }
    }
    pose({walk:1,stride:Math.PI/2});
    const walk=at(69).z-at(65).z;
    pose({walk:1,stride:Math.PI/2,run:1});
    assert.ok(at(69).z-at(65).z>walk+.12);
    assert.ok(at(90).z>at(138).z+.24,'counter-swing of the arms');
    pose({jump:1});
    assert.ok(at(65).y>l+.05&&at(69).y>r+.1);
  });
  test(id+' off-hand returns to its own socket through pitch, stride and recoil',{skip},()=>{
    const {pose,palm}=actor();
    for(const [held,grip] of Object.entries(grips)){
      const offset=new Vector3(...grip);
      for(const [aim,kick,run,crouch] of [[0,0,1,0],[1,1,0,0],[1,0,0,1]])for(const pitch of [-1,-.25,0,.5,1]){
        pose({held,pitch,aim,kick,run,crouch,walk:1,stride:1.2});
        const actual=palm(90).sub(palm(138)).applyAxisAngle(axis,weaponPitch(pitch,aim,kick,run));
        assert.ok(actual.distanceTo(offset)<.001,held+' grip');
      }
      pose({held,reload:.5});
      assert.ok(palm(90).y<palm(138).y-.085);
      pose({held,reload:1});
      const restored=palm(90).sub(palm(138)).applyAxisAngle(axis,weaponPitch(0,0));
      assert.ok(restored.distanceTo(offset)<.001);
    }
  });
}
