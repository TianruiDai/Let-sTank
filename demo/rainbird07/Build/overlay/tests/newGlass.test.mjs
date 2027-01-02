import test from 'node:test';
import assert from 'node:assert/strict';
import {createKit,kitActions,opticPower,stepSight,toggleOptic,weaponFov} from '../src/kit.js';
import {paintOptic} from '../src/optic.js';

function setup(gun){
  const kit=createKit();
  kit.slots[0]=gun;kit.active=0;kit.aiming=true;kit.aim=1;
  const state={kit,external:true,range:{drill:{}},outdoor:{lean:0}};
  let mounts=0;
  const caption={},count={};
  const el={
    dataset:{},style:{setProperty(n,v){this[n]=v;}},setAttribute(){},
    set innerHTML(value){this.markup=value;mounts++;},
    querySelector:selector=>selector==='.nbCount'?count:caption
  };
  const draw=()=>paintOptic(el,state);
  return {state,kit,el,caption,count,draw,mounts:()=>mounts};
}

test('the R-99 window uses the range supply and switches back to finite ammo outside',()=>{
  const {state,kit,el,count,draw}=setup('r99');
  kit.loaded.r99=4;draw();
  assert.equal(count.textContent,'∞');assert.equal(el.dataset.low,'no');
  assert.equal(parseFloat(el.style['--spent']),0);
  state.range.drill=null;draw();
  assert.equal(count.textContent,'04');assert.equal(el.dataset.low,'yes');
  assert.ok(parseFloat(el.style['--spent'])>86);
});

for(const [id,lo,hi] of [['pulse',1,2],['forge',1,1],['halo',3,6]]){
  test(id+' has a single collimated zero throughout switch, recoil, lean and inspection',()=>{
    const {state,kit,el,caption,draw,mounts}=setup(id);
    draw();
    assert.equal(el.hidden,false);assert.equal(el.dataset.lens,id);
    assert.equal((el.markup.match(/class="nbPoint"/g)||[]).length,1);
    assert.equal(paintedPower(),lo);const start=weaponFov(kit);
    assert.ok(toggleOptic(state));draw();assert.equal(weaponFov(kit),start);
    stepSight(kit,.06);draw();
    const mid=+el.style['--mix'];assert.ok(mid>0&&mid<1);
    kit.kick=1;state.outdoor.lean=1;
    stepSight(kit,.25);draw();
    assert.equal(paintedPower(),hi);assert.notEqual(start,weaponFov(kit));
    assert.ok(parseFloat(el.style['--lift'])<0);
    assert.equal(el.style['--roll'],'-8.00deg');
    assert.equal(+el.style['--mix'],1);
    state.inspection={};draw();assert.ok(el.hidden);
    state.inspection=null;kit.aim=.1;draw();assert.ok(el.hidden);
    kit.aim=1;draw();assert.equal(el.hidden,false);
    assert.equal(mounts(),1);
    function paintedPower(){
      const n=opticPower(kit);
      assert.equal(caption.textContent,n+'×');
      return n;
    }
  });
}

test('L-27 traces follow all three impulses and relight on readiness, independent of unlimited ammo',()=>{
  const {state,el,draw}=setup('pulse');
  const actions=kitActions(state,()=>{},()=>{},()=>{});
  const read=()=>{draw();return el.dataset.volley;};
  assert.equal(read(),'3');
  actions.trigger();assert.equal(read(),'2');
  actions.step(.068);assert.equal(read(),'1');
  actions.step(.068);assert.equal(read(),'0');
  actions.step(.26);assert.equal(read(),'3');
});

test('K-8 ring diameter tracks the angular spread while raising and switching',()=>{
  const {kit,draw,el}=setup('forge');
  for(const [aim,mix] of [[.45,0],[.8,.3],[1,0],[1,.7]]){
    kit.aim=aim;kit.opticBlend=mix;draw();
    const diameter=parseFloat(el.style['--pattern']);
    const fov=weaponFov(kit)*Math.PI/180;
    const radius=Math.atan(diameter/100*Math.tan(fov/2));
    assert.ok(Math.abs(radius-(.054-.022*aim))<1e-5);
  }
});
