import {market} from './demo.mjs';
import {migrate} from './legacy.mjs';
import {edit,check,height,unityPoint} from './world.mjs';

function expect(value,name){
  if(!value)throw Error(name);
}
const base=market();
expect(check(base).ok,'demo');
expect(JSON.stringify(market())===JSON.stringify(base),'deterministic');
expect(unityPoint(base,base.exit).join()==='0,0,1100','north');
const grid={northWest:[0,1],step:1,cols:2,rows:2,heightsDm:[0,10,20,40]};
expect(height({grid},[.25,.75])===.75,'upper triangle');
expect(height({grid},[.75,.25])===2.75,'lower triangle');
expect(height({grid},[1,0])===4,'last vertex');
const add=['add','objects',{id:'test-box',at:[5,5],asset:'crate',yaw:90}];
const more=edit(base,[add]);
expect(more.objects.length===49&&base.objects.length===48,'immutable');
expect(edit(more,[['remove','objects','test-box']]).objects.length===48,'remove');
for(const mutate of [
  m=>m.version=4,m=>m.grid.heightsDm.pop(),m=>m.objects[0].at=[999,0],
  m=>m.assets.pop(),m=>m.tasks[0].trigger='unknown',m=>m.tasks.pop(),
  m=>m.areas[0].id=m.tasks[0].id,m=>m.roads[0].points.pop(),
  m=>m.objects[0].yaw=360,m=>m.spawn.at=[1,0],m=>m.extra=true
]){
  const m=market();mutate(m);expect(!check(m).ok,'invalid '+mutate);
}
const old={version:1,roads:[[[0,0],[0,1800]],[[0,0],[10,300]],[[0,0],[-10,300]]],
  props:[['crate',10,10,270]],sites:[[10,300],[-10,300]]};
expect(migrate(old).objects[0].yaw===270,'legacy angle');
const curved={...old,version:2,curves:[false,true,false]};
expect(migrate(curved).roads[1].points.length>2,'legacy curve');
for(const fn of [()=>edit(base,[add,add]),()=>migrate({...old,roads:[]}),
  ()=>migrate({...curved,curves:[]}),()=>height(base,[0,9999])]){
  let threw=false;
  try{fn()}catch{threw=true}
  expect(threw,'expected failure '+fn);
}
console.log('world checks passed');
