import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameBudget} from './src/frameBudget.js';
import {drawCrew} from './src/crew.js';

function play(budget,hz,seconds,active=true){
  let scale;
  for(let i=0;i<Math.round(hz*seconds);i++)scale=budget.sample(1/hz,active);
  return scale;
}

test('clean frames and isolated stalls leave the full pixel budget untouched',()=>{
  const budget=createFrameBudget();
  for(const hz of [60,75,120,144,240]){
    for(let i=0;i<10;i++){
      assert.equal(play(budget,hz,1),1);
      assert.equal(budget.sample(.25,true),1);
    }
  }
  assert.equal(play(budget,30,.35),1);
  assert.equal(play(budget,60,3),1);
});

test('sustained missed frames step down in tiers and stop at a readable resolution',()=>{
  for(const hz of [8,24,30,40]){
    const budget=createFrameBudget();
    const first=play(budget,hz,2.5);
    assert.ok(first<1);
    const floor=play(budget,hz,10);
    assert.ok(floor>=.65&&floor<first);
    assert.equal(play(budget,50,10),floor);
    assert.equal(play(budget,60,1),floor);
    assert.equal(play(budget,60,20),1);
  }
});

test('alternating missed vsyncs count, inactive scenes cannot change the scale',()=>{
  const budget=createFrameBudget();
  assert.equal(play(budget,10,10,false),1);
  let scale;
  for(let i=0;i<80;i++)scale=budget.sample((1+i%2)/60,true);
  assert.ok(scale<1);
  assert.equal(play(budget,144,30,false),scale);
  for(let i=0;i<10;i++){
    assert.equal(play(budget,25,.4),scale);
    assert.equal(budget.sample(1/60,false),scale);
  }
  for(const dt of [NaN,-1,0,Infinity])assert.equal(budget.sample(dt,true),scale);
});

test('a failed attempt at full resolution backs off before another probe',()=>{
  const budget=createFrameBudget();
  let scale=1,changes=0;
  for(let seconds=0;seconds<24;){
    const dt=scale===1?1/35:1/60;
    const next=budget.sample(dt,true);
    if(next!==scale)changes++;
    scale=next;seconds+=dt;
  }
  assert.ok(changes>=3&&changes<=7);
});

test('vehicle badge redraws only on first load, damage change, resize or replacement',()=>{
  let badge={naturalWidth:0},draws=0,red=0;
  const ctx={clearRect(){},drawImage(){draws++;},fillRect(){red++;}};
  const canvas={width:300,height:296,getContext:()=>ctx};
  const previous=globalThis.document;
  globalThis.document={getElementById:()=>badge};
  try{
    drawCrew(canvas,{});assert.equal(draws,0);
    badge.naturalWidth=128;
    for(let i=0;i<120;i++)drawCrew(canvas,{yaw:i});
    assert.equal(draws,1);
    drawCrew(canvas,{fault:'track'});drawCrew(canvas,{fault:'engine'});
    assert.equal(red,1);
    drawCrew(canvas,{});assert.equal(draws,3);
    canvas.width*=2;drawCrew(canvas,{});assert.equal(draws,4);
    badge={naturalWidth:128};drawCrew(canvas,{});assert.equal(draws,5);
    drawCrew({...canvas},{});assert.equal(draws,6);
  }finally{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
});
