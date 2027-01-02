import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {createRange} from './src/range.js';
import {heightAt,passable} from './src/escapeMap.js';
import {startOpposition,stepOpposition} from './src/opposition.js';
import {sendAir,flyPass} from './src/airRelief.js';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const dt=1/60;
function setup(role){
  const {s}=createSim(),r=s.range=createRange(true);
  const air=role==='plane',o=r.objects.find(q=>q.kind===(air?'plane':'tank'));
  Object.assign(s,{x:0,z:air?255:291,hp:100,yaw:0});
  Object.assign(o,{role,index:0,x:0,z:255,y:heightAt(0,255),yaw:0,c:1,sn:0});
  Object.assign(r,{street:true,run:{},objects:[o]});
  startOpposition(r);
  const actions={hit(){},hurt(){},sound(){}};
  const tick=()=>stepOpposition(s,dt,actions);
  return {s,r,o,tick};
}

test('open terrain: armour changes its firing angle on tracks while reloading',()=>{
  const shifts=[];
  for(const role of ['light','medium','heavy']){
    const {o,tick}=setup(role),salvos=[];
    for(let i=0;i<60*23&&salvos.length<3;i++){
      const {x,z,yaw}=o,shots=o.ai.shots;
      tick();
      assert.ok(gap(o,{x,z})<=o.ai.profile.pace*dt+.001);
      if(o.ai.screen?.phase==='bound'){
        assert.ok(Math.abs((o.x-x)*Math.cos(yaw)-(o.z-z)*Math.sin(yaw))<.0001);
        assert.ok(passable(o.x,o.z,1.51));
        assert.equal(o.y,heightAt(o.x,o.z));
      }
      if(shots!==o.ai.shots)salvos.push(o.x);
    }
    assert.equal(salvos.length,3,role);
    const [a,b,c]=salvos;
    assert.ok((b-a)*(c-b)<-1,role);
    shifts.push(Math.abs(b-a));
  }
  assert.ok(shifts[0]>shifts[1]&&shifts[1]>shifts[2]);
});

test('a destroyed track cancels an unfinished move, with no drift',()=>{
  const {o,tick}=setup('medium');
  for(let i=0;i<240;i++)tick();
  assert.ok(o.ai.screen?.phase==='bound'&&o.speed>0);
  o.modules.right.hp=0;
  const before=[o.x,o.z,o.yaw];
  for(let i=0;i<240;i++)tick();
  assert.deepEqual([o.x,o.z,o.yaw],before);
  assert.equal(o.speed,0);
});

test('relief planes roll onto the target and bank away in opposite directions',()=>{
  const {s,o}=setup('plane'),planes=[o,structuredClone(o)];
  sendAir(s,planes,s,0,[s],6);
  for(const [index,p] of planes.entries()){
    let level=false,approach=false,depart=false;
    for(let i=0;i<60*13;i++){
      const {x,z}=p;
      const d=flyPass(p,dt);
      assert.ok(Math.abs(gap(p,{x,z})-33*dt)<.009);
      assert.ok(p.y>heightAt(p.x,p.z)+16);
      assert.ok(Math.abs((p.x-x)*p.c-(p.z-z)*p.sn)<.012);
      const side=index?s.z-p.z:p.x-s.x;
      if(d< -45&&Math.abs(p.roll)>.2)approach=true;
      if(d>=-36&&d<=-14){
        assert.ok(Math.abs(side)<.01&&Math.abs(p.roll)<.001);level=true;
      }
      if(d>10&&d<50&&Math.abs(p.roll)>.2&&side*(index?-1:1)>8)depart=true;
    }
    assert.ok(level&&approach&&depart);
  }
});

test('patrol fighters reorient the next approach outside the firing window',()=>{
  const {o,tick}=setup('plane');
  const angles=[];
  for(let i=0;i<60*30;i++){
    const angle=o.ai.angle,last=o.ai.shots;
    tick();
    if(Math.abs(Math.sin(o.ai.phase))<.49)assert.equal(o.ai.angle,angle);
    if(o.ai.shots>last&&angles.at(-1)!==o.ai.angle)angles.push(o.ai.angle);
  }
  assert.ok(angles.length>=2);
  assert.ok(Math.abs(angles[0]-angles[1])>.25);
});
