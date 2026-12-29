import {validated} from './world.mjs';

// A short test loop through a postwar roadside market.
export function market(){
  const cols=41,rows=61;
  const objects=[];
  function put(asset,x,n,yaw=0){
    objects.push({id:'item-'+objects.length,asset,at:[x,n],yaw});
  }
  for(const side of [-1,1]){
    for(let i=0;i<5;i++)put('house',side*38,360+i*34,side===1?270:90);
    for(let i=0;i<14;i++)put('palm',side*(88+(i%3)*12),300+i*22);
    put('tent',side*24,52);put('tower',side*24,1120);
  }
  put('truck',-218,548,80);put('crate',-211,535);
  put('tent',-226,516);put('crate',22,441);
  put('drum',30,442);put('truck',28,1090);
  const points=[[0,0],[0,240],[0,450],[0,810],[0,1100]];
  return validated({
    version:3,id:'sunday-market',title:'星期天还开集吗？',
    grid:{northWest:[-400,1150],cols,rows,step:20,
      heightsDm:Array.from({length:cols*rows},(_,i)=>{
        const x=i%cols*20-400,n=1150-Math.floor(i/cols)*20;
        return Math.round(Math.max(0,Math.abs(x)-120)*.55*(1+Math.cos((n-560)/180)));
      })},
    spawn:{at:[0,0],yaw:0},exit:[0,1100],
    assets:Object.entries({house:'building',palm:'vegetation',tent:'building',
      tower:'building',truck:'vehicle',crate:'prop',drum:'prop'}).map(([id,kind])=>({id,kind})),
    objects,roads:[{id:'highway',width:12,points},
      {id:'old-road',width:8,points:[[0,240],[-145,355],[-195,535],[-130,735],[0,810]]}],
    areas:[{id:'market',at:[0,430],radius:105,kind:'village'},
      {id:'garage',at:[-215,535],radius:45,kind:'depot'}],
    triggers:[{id:'welcome',event:'enter',at:[0,430],radius:75,once:true},
      {id:'retrieve',event:'interact',at:[-211,535],radius:5,once:true},
      {id:'park',event:'park',at:[0,1100],radius:18,once:true}],
    tasks:[{id:'visit',title:'路过集市，看看今天谁在摆摊',trigger:'welcome',optional:true},
      {id:'radio',title:'下车取回修好的收音机',trigger:'retrieve',optional:true},
      {id:'home',title:'在北站停车交货',trigger:'park',optional:false}]
  });
}
