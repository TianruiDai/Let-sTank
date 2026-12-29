import {validTerrain} from './terrain.js';
export const kinds={truck:'卡车',tent:'帐篷',tower:'哨塔',palm:'棕榈树',house:'房屋',crate:'木箱',drum:'油桶',wall:'土墙'};
export function preset(){
  return {version:1,roads:[
    [[0,0],[0,300],[0,600],[0,930],[0,1250],[0,1540],[0,1800]],
    [[0,300],[-175,550],[-235,850],[-140,1170],[0,1250]],
    [[0,600],[200,790],[270,1050],[155,1370],[0,1540]]],
    sites:[[-216,850],[244,1050]],
    props:[['tower',24,730],['truck',18,718],['tent',-25,1210],['palm',-16,1204],['crate',-18,1213]]};
}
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
export const valid=m=>errors(m).length===0;
export const embedded=typeof __ROUTE_DATA__!=='undefined'?__ROUTE_DATA__:null;
export const storageKey=embedded?'swift.route.preview.'+__ROUTE_ID__:'swift.route.1';
export function saved(){
  try{const m=JSON.parse(localStorage.getItem(storageKey));if(valid(m))return m;}catch{}
  return embedded?structuredClone(embedded):preset();
}
