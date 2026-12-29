// V0.5 validation and spline sampler from 1b0cb0d.
import {validated} from './world.mjs';
export const cols=121,rows=201,count=cols*rows;
export function validTerrain(t){
  return t===undefined||Array.isArray(t)&&t.length===count&&t.every(v=>Number.isInteger(v)&&v>=-400&&v<=1200);
}
export const kinds={truck:'卡车',tent:'帐篷',tower:'哨塔',palm:'棕榈树',house:'房屋',crate:'木箱',drum:'油桶',wall:'土墙'};
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=550&&p[1]>=0&&p[1]<=1800;
export function errors(m){
  if(!m||![1,2].includes(m.version))return ['version: expected 1 or 2'];
  const free=m.version===2;
  const issues=[];
  if(!validTerrain(m.terrain))issues.push('terrain: expected 24321 integers in [-400,1200]');
  if(!Array.isArray(m.roads)||(free?m.roads.length<1||m.roads.length>32:m.roads.length!==3))issues.push('roads: invalid count');
  else m.roads.forEach((road,r)=>{
    if(!Array.isArray(road)||road.length<2||road.length>(free?64:18)){
      issues.push('roads['+r+']: invalid point count');return;
    }
    road.forEach((p,i)=>{
      const path='roads['+r+']['+i+']';
      if(!point(p))issues.push(path+': invalid [east,north]');
      else if(free&&i&&point(road[i-1])){if(Math.hypot(p[0]-road[i-1][0],p[1]-road[i-1][1])<2)issues.push(path+': points closer than 2 m');}
      else if(i&&point(road[i-1])&&p[1]<road[i-1][1]+30)issues.push(path+': north spacing below 30 m');
    });
    if(!r&&(!point(road[0])||!point(road.at(-1))||road[0].join()!=='0,0'||road.at(-1).join()!=='0,1800'))
      issues.push('roads[0]: endpoints must be [0,0] and [0,1800]');
  });
  if(free&&(!Array.isArray(m.curves)||m.curves.length!==m.roads?.length||!m.curves.every(x=>typeof x==='boolean')))issues.push('curves: expected a boolean per road');
  if(!Array.isArray(m.sites)||m.sites.length!==2)issues.push('sites: expected 2 points');
  else m.sites.forEach((p,i)=>{if(!point(p))issues.push('sites['+i+']: invalid [east,north]');});
  if(!Array.isArray(m.props)||m.props.length>80)issues.push('props: expected up to 80 entries');
  else m.props.forEach((p,i)=>{
    if(!Array.isArray(p)||typeof p[0]!=='string'||!Object.hasOwn(kinds,p[0])||!point(p.slice(1,3))||
       !(p.length===3||p.length===4&&Number.isFinite(p[3])&&p[3]>=0&&p[3]<360))
      issues.push('props['+i+']: expected [kind,east,north,optional degrees 0..<360]');
  });
  return issues;
}
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
// Interpolate through junctions. Limit overshoot to the editable rectangle.
export function path(road,curve=false,visit=null){
  if(!curve&&!visit)return road;
  const out=[road[0]];
  for(let i=1;i<road.length;i++){
    const b=road[i-1],c=road[i],a=road[i-2]||b,d=road[i+1]||c;
    const steps=curve?clamp(Math.ceil(length(b,c)/9),6,96):1;
    for(let j=1;j<=steps;j++){
      const t=j/steps,u=1-t;
      const p=j===steps?c:b.map((v,k)=>clamp(
        v*u*u*(1+2*t)+c[k]*t*t*(1+2*u)+.5*t*u*((c[k]-a[k])*u-(d[k]-v)*t),k?0:-550,k?1800:550));
      if(length(out.at(-1),p)<1e-6)continue;
      visit?.(out.at(-1),p,i);out.push(p);
    }
  }
  return out;
}
export const roadPath=(m,i)=>path(m.roads[i],m.version===2&&m.curves[i]);

export function migrate(input,id='legacy'){
  const issues=errors(input);
  if(issues.length)throw Error(issues.join('; '));
  const m=structuredClone(input),exit=[0,1800];
  const assets=[...new Set(m.props.map(p=>p[0]))].map(id=>({
    id,kind:id==='truck'?'vehicle':id==='palm'?'vegetation':
      ['tent','house','tower','wall'].includes(id)?'building':'prop'
  }));
  return validated({
    version:3,id,title:id,grid:{northWest:[-600,1900],step:10,cols,rows,
      heightsDm:m.terrain??Array(count).fill(0)},
    spawn:{at:[0,0],yaw:0},exit,assets,
    objects:m.props.map(([asset,x,n,yaw=0],i)=>({id:'prop-'+i,asset,at:[x,n],yaw})),
    roads:m.roads.map((_,i)=>({id:'road-'+i,width:i?10:13,points:roadPath(m,i)})),
    areas:[],
    triggers:[...m.sites.map((at,i)=>({id:'site-'+i,event:'interact',at,radius:5,once:true})),
      {id:'finish',event:'park',at:[...exit],radius:18,once:true}],
    tasks:[...['车队记录','秘密档案'].map((title,i)=>({id:'record-'+i,title,trigger:'site-'+i,optional:true})),
      {id:'arrive',title:'抵达绿洲镇',trigger:'finish',optional:false}]
  });
}
