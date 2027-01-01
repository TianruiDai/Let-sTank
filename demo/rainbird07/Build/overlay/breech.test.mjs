import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3,Group,Raycaster,Box3} from 'three';
import {loadModels} from './src/models.js';
import {buildRack,makeItem} from './src/rack.js';
import {refitCabin} from './src/refit.js';
import {mouth} from './src/cargo.js';
import {interior} from './src/interior.js';
import {approachPoint} from './src/walk.js';
import {roundPose,strokeState,strokeTravel} from './src/loadingStroke.js';
import {createSim} from './src/sim.js';

globalThis.__ASSETS__=Object.fromEntries(['items','cabin'].map(k=>[k,
  readFileSync('../../art/runtime/rainbird07/'+k+'.glb.gz').toString('base64')]));
__ASSETS__.hands=readFileSync('./src/ForgeHands.glb.gz').toString('base64');
__ASSETS__.crew=readFileSync('./src/fieldCrew.glb.gz').toString('base64');
__ASSETS__.guns=readFileSync('../../art/runtime/frontline/guns.glb.gz').toString('base64');
await loadModels();
const ctx=new Proxy({measureText:s=>({width:s.length*12})},{get:(o,k)=>o[k]??(()=>ctx)});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.Path2D=class{moveTo(){}lineTo(){}closePath(){}};
const origin=new Vector3().copy(mouth),nose=new Vector3(0,0,-1),up=new Vector3(0,1,0);
function setup(){
  const tower=new Group(),sim=createSim(),s=sim.s;
  sim.reset(true,true,false);Object.assign(s,{seat:0,external:false,loaded:false,round:null,recoil:0});
  const draw=buildRack(tower,(k,obj)=>obj.userData.interact=k);
  refitCabin(tower);
  const frame=(dt=1/60)=>{draw(s,dt);tower.rotation.y=-s.turret;tower.updateMatrixWorld(true);};
  frame();
  return {tower,s,sim,frame};
}
function trace(tower,from,dir=nose,limit=1){
  return new Raycaster(from,dir,0,limit).intersectObject(tower,true)
    .filter(h=>{for(let o=h.object;o;o=o.parent)if(!o.visible)return false;return h.object.material.colorWrite;});
}
test('the shipped cabin has negative space all the way through the casting and fixed cradle',()=>{
  const {tower}=setup();
  for(const radius of [0,.055,.07])for(let i=0;i<16;i++){
    const start=origin.clone().add(new Vector3(radius*Math.cos(i*Math.PI/8),radius*Math.sin(i*Math.PI/8),.22));
    const hits=trace(tower,start,nose,.22+.628);
    assert.equal(hits.length,0,'metal at z='+hits[0]?.point.z+' blocks the loading axis');
  }
  assert.ok(trace(tower,origin.clone().add(new Vector3(.12,0,.2)),nose,.24).length,'missing rim');
  assert.ok(trace(tower,origin.clone().add(new Vector3(0,0,-.18)),new Vector3(1,0,0),.11).length,'missing inner wall');
});

test('real AP and HE models enter tip first, clear the rim at full scale and stay seated until lock',()=>{
  const {tower,frame,s}=setup();
  const slide=tower.getObjectByName('breech.slide');
  for(const id of ['AP','HE']){
    const round=makeItem(id);
    const box=new Box3().setFromObject(round,true);
    assert.ok(box.max.y>=.498&&box.max.y<=.501);
    const v=new Vector3();
    round.traverse(n=>{
      if(!n.geometry)return;
      const attr=n.geometry.attributes.position;
      for(let i=0;i<attr.count;i++){
        v.fromBufferAttribute(attr,i).applyMatrix4(n.matrixWorld);
        assert.ok(Math.hypot(v.x,v.z)<.07);
      }
    });
    const base=new Vector3(),dir=new Vector3();
    for(const angle of [0,.5,-1.15,2.92]){
      let last=Infinity;
      Object.assign(s,{turret:angle,holding:id,work:'load',loaded:false,round:null});
      for(let i=32;i<=100;i++){
        s.progress=i/100;s.recoil=Math.max(0,(50-i)/18);frame();
        const {blend}=roundPose(s.progress,s.turret,s.recoil,base,dir);
        assert.equal(blend,1);
        const p=tower.worldToLocal(base.clone()).sub(origin);
        const q=p.z-strokeTravel(s.recoil);
        assert.ok(Math.abs(p.x)+Math.abs(p.y)<1e-6);
        assert.ok(dir.clone().applyAxisAngle(up,angle).distanceTo(nose)<1e-6);
        assert.ok(q<=last+1e-6);last=q;
        if(i<=38)assert.ok(q>box.max.y+.1);
        assert.ok(slide.position.y<-.20);
      }
      Object.assign(s,{loaded:true,round:id,holding:null,work:''});frame();
      const shell=tower.getObjectByName('chamber.'+id);
      assert.ok(shell.visible);
      assert.ok(shell.getWorldPosition(v).distanceTo(base)<1e-6);
      assert.ok(slide.position.y<-.19);
      frame(.25);assert.equal(Math.abs(slide.position.y),0);
      assert.ok(trace(tower,new Vector3(0,1.24,.44).applyAxisAngle(up,-angle),
        nose.clone().applyAxisAngle(up,-angle),.34).some(h=>h.object.name==='Station_breech_2'));
      // Extraction starts by opening, without pulling the rim through the block.
      Object.assign(s,{loaded:false,round:null,holding:id,motion:{type:id,anchor:{...mouth,bore:true},duration:.36,elapsed:0}});
      for(let i=0;i<36;i++){
        s.motion.elapsed=i*.01;frame();
        const {progress}=strokeState(s);
        if(slide.position.y>-.19)assert.equal(progress,1);
        assert.ok(!shell.visible);
      }
      s.motion=null;
    }
  }
});

test('first-person production shell stays coaxial from alignment to seating and on a cancelled push',()=>{
  const {s,sim}=setup(),room=interior(),base=new Vector3(),dir=new Vector3();
  const renderer={clearDepth(){},render(scene,camera){scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);}};
  for(const [i,id] of ['AP','HE'].entries()){
    sim.reset(true,true,false);
    Object.assign(s,{external:false,atTitle:false,seat:0,loaded:false,round:null,holding:id,turret:i?-1.5:.86});
    const view={...approachPoint('breech',null,s.turret),y:1.36,fov:71,aspect:i?4/3:16/9};
    const draw=()=>room.render(renderer,s,1/60,view,0);
    draw();
    // Check the complete cabin too: a shifted station index can move a
    // distant bulkhead onto the gun even with a correct isolated casting.
    const centre=origin.clone().add(new Vector3(0,0,.11)).applyAxisAngle(up,-s.turret);
    const through=nose.clone().applyAxisAngle(up,-s.turret);
    const root=room.camera.parent.getObjectByName('gun.mount').parent.parent;
    const hit=trace(root,centre,through,.74);
    assert.equal(hit.length,0,'unexpected occluder at '+hit[0]?.object.name);
    const picked=room.pick(0,0);
    assert.equal(picked?.id,'breech');assert.ok(picked.near);
    room.highlight(picked.obj);sim.breech();
    assert.equal(s.work,'load');
    const shell=room.camera.getObjectByName('item.'+id);
    function check(){
      draw();
      const {progress}=strokeState(s);
      roundPose(progress,s.turret,s.recoil,base,dir);
      assert.ok(shell.visible);
      assert.ok(shell.getWorldPosition(new Vector3()).distanceTo(base)<.00001);
      assert.ok(shell.localToWorld(new Vector3(0,.5,0)).distanceTo(base.addScaledVector(dir,.5))<.00001);
    }
    for(let j=32;j<=86;j+=2){s.progress=j/100;check();}
    sim.hands.cancel();check();
    for(let j=1;j<=17;j++){
      s.motion.elapsed=.30*j/30;
      check();
    }
    assert.equal(s.holding,id);
    assert.equal(s.loaded,false);
    room.highlight(null);
  }
});

test('a remote loader opens the slide before the round emerges and resetting restores an empty port',()=>{
  const {tower,s,frame}=setup();
  Object.assign(s,{round:'HE',loaded:true});frame(.3);
  Object.assign(s,{loaded:false,round:null,mates:[{holding:'HE',feed:1,opening:.1}]});frame();
  const slide=tower.getObjectByName('breech.slide');
  assert.ok(slide.position.y>-.05);
  s.mates[0].opening=1;frame();
  assert.ok(slide.position.y<-.2);
  s.mates=[];s.time=0;frame();
  assert.ok(!tower.getObjectByName('chamber.HE').visible);
  assert.equal(trace(tower,origin.clone().add(new Vector3(0,0,.1)),nose,.7).length,0);
});
