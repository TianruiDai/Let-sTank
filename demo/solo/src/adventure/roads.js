import {cols,rows,elevation} from './terrain.js';
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
export function upgrade(m){
  if(m.version===1){m.version=2;m.curves=m.roads.map(()=>false);}
  return m;
}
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
function join(m,p){
  let best=12,hit=null;
  for(const r of m.roads)for(const q of r)if(length(p,q)<=best){best=length(p,q);hit=q;}
  if(hit)return [...hit];
  m.roads.forEach((r,k)=>path(r,m.curves[k],(a,b,i)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1];
    const t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy),0,1);
    const q=[a[0]+dx*t,a[1]+dy*t].map(v=>Math.round(v*100)/100);
    if(length(p,q)<=best){best=length(p,q);hit={r,i,q};}
  }));
  if(!hit)return p;
  hit.r.splice(hit.i,0,hit.q);return [...hit.q];
}
export function roadAction(m,[op,i,value]){
  upgrade(m);
  if(op==='road-add'){
    if(typeof value!=='boolean'||!Array.isArray(i)||i.length<2||i.length>64||
       !i.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=550&&p[1]>=0&&p[1]<=1800))throw Error('Invalid new road');
    const road=structuredClone(i);
    road[0]=join(m,road[0]);road[road.length-1]=join(m,road.at(-1));
    m.roads.push(road);m.curves.push(value);return;
  }
  if(!Number.isInteger(i)||!m.roads[i])throw Error('Unknown road');
  if(op==='road-remove'&&i){m.roads.splice(i,1);m.curves.splice(i,1);}
  else if(op==='road-curve'&&typeof value==='boolean')m.curves[i]=value;
  else if(op==='road-grade')grade(m,i);
  else throw Error('Invalid road operation');
}
function grade(m,i){
  // Sample a moving average along the centerline and feather into the shoulders.
  const pts=roadPath(m,i),samples=[];
  for(let j=1;j<pts.length;j++){
    const a=pts[j-1],b=pts[j],steps=Math.ceil(length(a,b)/4);
    for(let k=0;k<steps;k++)samples.push(a.map((v,l)=>v+(b[l]-v)*k/steps));
  }
  samples.push(pts.at(-1));
  const heights=samples.map(([x,y])=>elevation(m,x,y)*10);
  const nearest=new Map();
  samples.forEach(([x,y],k)=>{
    const col=(x+600)/10,row=(1900-y)/10;
    const window=heights.slice(Math.max(0,k-7),k+8);
    const avg=window.reduce((a,b)=>a+b,0)/window.length;
    for(let a=Math.max(0,Math.floor(col)-2);a<=Math.min(cols-1,col+3);a++)
    for(let b=Math.max(0,Math.floor(row)-2);b<=Math.min(rows-1,row+3);b++){
      const d=Math.hypot(a-col,b-row),id=b*cols+a;
      if(d<2.5&&d<(nearest.get(id)?.d??Infinity))nearest.set(id,{avg,d});
    }
  });
  if(m.terrain)for(const [id,{avg,d}] of nearest){
    m.terrain[id]+=Math.round((avg-m.terrain[id])*Math.min(1,(2.5-d)/1.7));
  }
}
