import test from 'node:test';
import assert from 'node:assert/strict';
import {createSim} from './src/sim.js';
import {enterEscape,traceRange,touches} from './src/range.js';
import {atlas,heightAt,passable} from './src/escapeMap.js';
import {stepOpposition} from './src/opposition.js';

import {Box3} from 'three';
import {buildProp} from './src/oasis.js';
import {dressWire} from './src/wireDress.js';

function onRoad(o){
  return atlas.roads.some(({points,width})=>points.slice(1).some(([x,z],i)=>{
    const [a,b]=points[i],dx=x-a,dz=z-b,u=o.x-a,v=o.z-b;
    const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz)));
    return Math.hypot(u-dx*t,v-dz*t)<width/2+.35;
  }));
}

function scenario(id){
  const sim=createSim();sim.reset(true,true);const {s}=sim;enterEscape(s);
  const r=s.range,gates=r.objects.filter(o=>o.fence===id),gate=gates[1];
  assert.equal(gates.length,3);
  Object.assign(s,{x:gate.x+gate.sn*7,z:gate.z+gate.c*7,seat:0,external:true});
  Object.assign(s.outdoor,{x:-gate.sn*5.7,z:-gate.c*5.7,y:1.59});
  const watcher={x:gate.x+gate.sn*1.3,z:gate.z+gate.c*1.3};
  watcher.y=heightAt(watcher.x,watcher.z)+1.59;
  return {s,r,watcher,team:r.objects.filter(o=>o.guard===id)};
}
test('all five gates are guarded at spawn with cover and clear fields of fire',()=>{
  for(let i=1;i<=5;i++){
    const {r,watcher,team}=scenario(i);
    assert.equal(team.length,7);
    assert.deepEqual(team.map(o=>o.role).sort(),['gunner','gunner','rifle','rifle','rifle','rifle','sniper']);
    for(const o of team){
      assert.ok(o.hp>0&&!o.reserve);
      assert.ok(passable(o.x,o.z,.5)&&!onRoad(o));
      assert.equal(o.y,heightAt(o.x,o.z));
      assert.ok(!r.objects.some(b=>b!==o&&touches(b,o,.36)));
      assert.ok(r.objects.some(b=>['wall','house','truck','tower','sandbags'].includes(b.kind)&&touches(b,o,3)));
      assert.ok(!traceRange(r,{x:o.x,y:o.y+1.2,z:o.z},watcher,o,true),'blocked line of sight at '+o.x+','+o.z);
    }
  }
});
test('foundry garrison opens fire before the crew touches the wire',()=>{
  const {s,team,r}=scenario(1);
  const actions={sound(){},hit(){},hurt(){}};
  for(let i=0;i<60*6;i++)stepOpposition(s,1/60,actions);
  assert.ok(team.some(o=>o.ai.shots>0));
  assert.equal(r.opposition.relief.wave,0);
  assert.ok(r.wires.every(w=>w.hp>0));
});

test('cut wire swings about the stakes, settles within boot height, and resets intact',()=>{
  const root=buildProp('wire'),stake=root.children[0],update=dressWire(root,1);
  const marker=stake.parent.children[1];
  assert.ok(marker.geometry.attributes.position.count>48);
  update({hp:28,fall:0});
  const height=()=>new Box3().setFromObject(stake.parent).max.y;
  const before=height();assert.ok(before>1);
  update({hp:0,fall:.53});assert.ok(height()<before&&height()>.4);
  update({hp:0,fall:1});assert.ok(height()<.2&&height()>.08);
  update({hp:28,fall:0});assert.equal(height(),before);
});
