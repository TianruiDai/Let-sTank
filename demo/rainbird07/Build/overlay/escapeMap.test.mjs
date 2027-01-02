import test from 'node:test';
import assert from 'node:assert/strict';
import {atlas,heightAt,riverZ,crossings,passable,groundHit} from './src/escapeMap.js';
test('50x area, river and elevations are gameplay constraints',()=>{
 assert.equal(atlas.width*atlas.length,128*116*50);
 assert.ok(!passable(402,0,.3)&&!passable(0,465,.3));
 for(const x of crossings)for(let z=-305;z<-245;z+=.5)assert.ok(passable(x,z,1.8));
 for(const x of [-355,-170,135,346])assert.ok(!passable(x,riverZ(x),.25));
 const y=heightAt(0,0);
 assert.ok(Math.abs(groundHit({x:0,y:y+2,z:0},{x:0,y:y-2,z:0})-.5)<.002);
 assert.ok(atlas.signals.length>=6);
 const samples=[];for(let z=-450;z<=450;z+=20)for(let x=-390;x<=390;x+=20)samples.push(heightAt(x,z));
 assert.ok(Math.max(...samples)-Math.min(...samples)>20);
});
