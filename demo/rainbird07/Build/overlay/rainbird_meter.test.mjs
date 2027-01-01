import test from 'node:test';
import assert from 'node:assert/strict';
import {aimRadius} from './src/instruments.js';
import {shotDirection,mgSpread} from './src/weapons.js';
test('projected reticle tracks the game spread across zoom and resolution',()=>{
 for(const height of [450,720,1080,2160])for(const zoom of [true,false]){
   let last=0;
   for(const heat of [0,.25,.6,1]){
     const r=aimRadius(height,zoom,heat);
     assert.ok(r>last&&r<height*.08);
     assert.ok(Math.abs(Math.atan(r*2/height*Math.tan((zoom?28:68)*Math.PI/360))-mgSpread(heat))<1e-8);
     last=r;
     for(let count=0;count<40;count++){
       const angle=shotDirection({kick:{mg:{count,yaw:0,pitch:0},heat},yaw:0,bowYaw:0,bowPitch:0},'mg');
       assert.ok(Math.hypot(angle.yaw,angle.pitch)<=mgSpread(heat));
     }
   }
 }
});
