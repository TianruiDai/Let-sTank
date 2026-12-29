import {roadAction,roadPath} from './src/adventure/roads.js';
export {roadPath};
import {Box3,Vector3} from 'three';
import {buildProp} from './src/oasis.js';
import {preset,errors,kinds} from './src/adventure/layout.js';
import {dunes,sculpt,elevation} from './src/adventure/terrain.js';
export {preset,elevation};
export {buildRoute} from './src/adventure/route.js';
export const apiVersion='0.5.0';
export const maxBytes=512000;
const round=n=>Math.round(n*1000)/1000;
export function assets(){
  return Object.entries(kinds).map(([kind,name])=>{
    const box=new Box3().setFromObject(buildProp(kind),true);
    return {kind,name,sizeXYZ:box.getSize(new Vector3()).toArray().map(round),
      min:box.min.toArray().map(round),max:box.max.toArray().map(round)};
  });
}
export function check(m){
  const issues=errors(m),warnings=[];
  if(issues.length)return {ok:false,errors:issues,warnings};
  const bytes=Buffer.byteLength(JSON.stringify(m));
  if(bytes>maxBytes)issues.push('JSON exceeds editor size limit');
  const points=new Map();
  m.props.forEach(([,x,n],i)=>{
    const k=[x,n].join();
    if(points.has(k))warnings.push('props['+i+'] shares center with props['+points.get(k)+']');
    points.set(k,i);
  });
  if(Math.hypot(...m.sites[0].map((v,i)=>v-m.sites[1][i]))<=10)warnings.push('site interaction radii overlap');
  const roads=m.roads.map((_,i)=>{
    const r=roadPath(m,i);
    let length=0,grade=0;
    for(let j=1;j<r.length;j++){
      const [x,n]=r[j-1],dx=r[j][0]-x,dn=r[j][1]-n;
      const d=Math.hypot(dx,dn),steps=Math.ceil(d/5);
      length+=d;
      let h=elevation(m,x,n);
      for(let k=1;k<=steps;k++){
        const next=elevation(m,x+dx*k/steps,n+dn*k/steps);
        grade=Math.max(grade,Math.abs(next-h)*steps/d);h=next;
      }
    }
    if(grade>.35)warnings.push('roads['+i+'] sampled grade exceeds 35%');
    if(i)for(const p of [r[0],r.at(-1)])if(!m.roads.some((other,j)=>j!==i&&other.some(q=>p[0]===q[0]&&p[1]===q[1])))
      warnings.push('roads['+i+'] endpoint '+p.join()+' does not share a junction');
    return {lengthM:round(length),peakGradePercent:round(grade*100)};
  });
  return {ok:!issues.length,errors:issues,warnings,bytes,roads,props:m.props.length,sites:m.sites.length};
}
function requireValid(m){
  const report=check(m);
  if(!report.ok)throw Object.assign(new Error('Invalid map'),{report});
}
export function edit(base,actions){
  requireValid(base);
  if(!Array.isArray(actions))throw Error('Expected an array of actions');
  const m=structuredClone(base);
  for(const [index,a] of actions.entries()){
    const fail=()=>{throw Error('Invalid action['+index+']');};
    if(!Array.isArray(a))fail();
    const [op,i,v]=a;
    const at=list=>Number.isInteger(i)&&i>=0&&i<list.length;
    if(['road-add','road-curve','road-remove','road-grade'].includes(op)){
      if(a.length!==(['road-add','road-curve'].includes(op)?3:2)||errors(m).length)fail();
      roadAction(m,a);
    }
    else if(op==='add'&&a.length===2)m.props.push(structuredClone(i));
    else if(op==='remove'&&a.length===2&&at(m.props))m.props.splice(i,1);
    else if(['roads','sites','props'].includes(op)&&a.length===3&&at(m[op]))m[op][i]=structuredClone(v);
    else if(op==='dunes'&&a.length===1)dunes(m);
    else if(op==='flat'&&a.length===1)delete m.terrain;
    else if(op==='brush'){
      const [,mode,e,n,radius,power,target=0]=a;
      if(!['raise','lower','level','smooth'].includes(mode)||a.length<6||a.length>7||
         ![e,n,radius,power,target].every(Number.isFinite)||Math.abs(e)>600||n< -100||n>1900||
         radius<20||radius>200||power<1||power>10||target< -40||target>120)fail();
      sculpt(m,e,n,{mode,radius,power,target});
    }else fail();
  }
  requireValid(m);return m;
}
