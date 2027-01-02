import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {battleBank} from './src/battleAudio.js';

test('embedded reports decode once, play without a fetch, pan, and leave space for the owner',async()=>{
  const wave=await readFile(new URL('src/ordnance05.wav',import.meta.url));
  assert.equal(wave.toString('ascii',0,4),'RIFF');assert.equal(wave.readUInt32LE(24),24000);
  assert.equal(wave.readUInt16LE(22),1);assert.equal(wave.readUInt16LE(34),16);
  const buffers=[],voices=[],pans=[],levels=[];
  const node=()=>({frequency:{},Q:{},gain:{},playbackRate:{},pan:{},connect(){},disconnect(){},start(at){this.at=at;voices.push(this);}});
  const ctx={createBiquadFilter:node,createBufferSource:node,currentTime:0,
    createStereoPanner(){const p=node();pans.push(p.pan);return p;},
    createGain(){const g=node();levels.push(g.gain);return g;},
    createBuffer(_,n,rate){
      assert.equal(rate,24000);const data=new Float32Array(n);buffers.push(data);
      return {getChannelData:()=>data};
    }};
  const report=battleBank(ctx,{},wave.subarray(44).toString('base64'));
  assert.deepEqual(buffers.map(a=>a.length),[38400,30720,8880,18720,11520]);
  for(const a of buffers)assert.ok(a.some(x=>Math.abs(x)>.12));
  const state={external:true,x:0,z:0,yaw:0,outdoor:{x:0,z:0,yaw:0}};
  report('enemyRifle',{x:8,z:0},state);report('enemyRifle',{x:-56,z:0},state);
  assert.ok(pans[0].value>.9&&pans[1].value<-.9&&levels[0].value>levels[1].value);
  assert.ok(voices[0].at<voices[1].at);
  for(let i=0;i<100;i++)report('enemyBurst',{x:i,z:0},state);
  assert.ok(voices.length<=7);
  report('main',null,state);assert.equal(voices.at(-1).at,0);
  assert.equal(buffers.length,5);voices.forEach(v=>v.onended());
});
