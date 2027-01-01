import test from 'node:test';
import assert from 'node:assert/strict';
import {createAudio} from './src/audio.js';

function rig(){
  const starts=[],buffers=[];
  const param=()=>({setValueAtTime(){},setTargetAtTime(v){assert.ok(Number.isFinite(v));this.target=v;},
    linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=()=>({connect(){},start(t){starts.push({node:this,t});},stop(){},
    frequency:param(),pan:{},gain:param(),Q:{},playbackRate:param(),
    threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});
  const ctx={currentTime:0,sampleRate:24000,createGain:node,createBiquadFilter:node,createStereoPanner:node,
    createBufferSource:node,createOscillator:node,createDynamicsCompressor:node,createWaveShaper:node,
    createBuffer(_,n){
      const data=new Float32Array(n);buffers.push(data);
      return {getChannelData(){return data;}};
    }};
  const prev=globalThis.window;
  globalThis.window={AudioContext:class{constructor(){return ctx;}}};
  const audio=createAudio();
  try{audio.wake();}finally{if(prev===undefined)delete globalThis.window;else globalThis.window=prev;}
  assert.ok(!audio.muted);
  const s={speed:0,time:0,rpm:650,engine:true,handling:{turnRate:0,yaw:{rate:0},pitch:{rate:0}}};
  function tick(dt,config={},paused=false){
    s.time+=dt;ctx.currentTime+=dt;Object.assign(s,config);audio.update(s,paused);
  }
  return {audio,ctx,starts,buffers,tick};
}

test('each tank shot uses one bounded, reusable buffer and a stalled frame keeps belt hits distinct',()=>{
  const {audio,starts,buffers}=rig();
  const count=buffers.length;
  starts.length=0;
  for(let i=0;i<3;i++)audio.play('mg');
  assert.equal(starts.length,3);
  assert.ok(starts[1].t>starts[0].t&&starts[2].t>starts[1].t&&starts[2].t<.14);
  assert.notEqual(starts[0].node.buffer,starts[1].node.buffer);
  audio.play('main');audio.play('main');
  assert.equal(starts.length,5);
  assert.equal(starts[3].node.buffer,starts[4].node.buffer);
  assert.equal(count,buffers.length);
  assert.ok(buffers.every(d=>d.every(v=>Math.abs(v)<=1)));
  const cannon=starts[3].node.buffer.getChannelData(0);
  assert.ok(cannon.length>24000&&cannon.slice(24000).some(v=>Math.abs(v)>.001));
});

test('drive sounds follow motion, hold gear over threshold jitter, and trigger brake friction once',()=>{
  const {starts,tick}=rig();
  tick(.1);tick(.2,{speed:1,throttle:1});
  starts.length=0;
  tick(.6,{speed:4});
  assert.ok(starts.length>0);
  starts.length=0;
  for(let i=0;i<100;i++)tick(1/60,{speed:4+.07*Math.sin(i)});
  assert.equal(starts.length,0);
  tick(.1,{brake:true,throttle:0});assert.ok(starts.length>0);
  starts.length=0;
  for(let i=0;i<16;i++)tick(1/60,{speed:3.8-i*.2});
  assert.equal(starts.length,0);
  tick(.1,{speed:0},true);tick(.1,{speed:7,brake:false});
  assert.equal(starts.length,0);
});

test('remote traverse follows wrapped angles and stops on pause without extra sound sources',()=>{
  const {starts,tick}=rig();
  const chain=starts.find(({node})=>node.loop&&node.playbackRate.target===undefined&&node.buffer?.getChannelData(0).length===24000).node;
  const motor=starts.find(({node})=>node.type==='triangle').node;
  const count=starts.length;
  tick(.1,{multiplayer:true,yaw:3.14,turret:3.14,pitch:0});
  assert.equal(motor.frequency.target,61);
  tick(.05,{yaw:-3.14,turret:-3.14,pitch:0});
  assert.ok(motor.frequency.target>61&&motor.frequency.target<70);
  assert.ok(chain.playbackRate.target>.52&&chain.playbackRate.target<1);
  tick(.016,{turret:0},true);
  assert.equal(motor.frequency.target,61);
  assert.equal(starts.length,count);
});
