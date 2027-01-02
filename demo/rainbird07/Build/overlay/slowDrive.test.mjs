import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandling,driveHull} from './src/handling.js';
import {heightAt} from './src/escapeMap.js';

const driver=()=>({...createHandling(),x:0,z:430,speed:0,yaw:0,range:{run:{}},seat:1,steer:0,throttle:1,
  drive:{forward:11,reverse:4,accel:3.3,turn:1}});
test('Northbank pulls in low gear, stops predictably and shifts to slow reverse',()=>{
  const s=driver();
  driveHull(s,1);
  assert.ok(s.speed>1&&s.speed<1.8);
  driveHull(s,6);assert.ok(s.speed>5&&s.speed<=5.5);
  s.brake=true;
  const z=s.z;
  driveHull(s,1);
  assert.equal(s.speed,0);assert.ok(z-s.z>2&&z-s.z<2.6);
  s.brake=false;s.throttle=-1;driveHull(s,4);
  assert.ok(s.speed>=-2.1&&s.speed< -1.8);
  s.throttle=1;driveHull(s,.42);assert.equal(s.speed,0);
  driveHull(s,.5);assert.ok(s.speed>0);
});
test('steering scrubs speed, slow turns are tighter, and uphill pulls harder than downhill',()=>{
  const a=driver(),b=driver();
  a.speed=5.4;a.steer=b.steer=1;b.throttle=0;
  driveHull(a,1);driveHull(b,1);
  assert.ok(a.speed<4.6&&a.yaw>0&&b.yaw>a.yaw);
  for(let z=100;z>-200;z--){
    if(heightAt(0,z-2)-heightAt(0,z+2)<.22)continue;
    const up=driver(),down=driver();
    up.z=down.z=z;down.yaw=Math.PI;
    driveHull(up,.5);driveHull(down,.5);
    assert.ok(up.speed<down.speed*.94);return;
  }
  assert.fail('no grade');
});
