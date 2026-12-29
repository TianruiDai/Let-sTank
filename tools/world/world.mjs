import {inspect} from './format.mjs';
const groups=['assets','objects','roads','areas','triggers','tasks'];
const key=p=>p.join(',');
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

// Same diagonal as the v0.5 height field.
export function height({grid:g},[x,n]){
  const u=(x-g.northWest[0])/g.step,v=(g.northWest[1]-n)/g.step;
  if(!(u>=0&&v>=0&&u<=g.cols-1&&v<=g.rows-1))throw RangeError('outside grid');
  const i=Math.min(g.cols-2,Math.floor(u)),j=Math.min(g.rows-2,Math.floor(v));
  const a=u-i,b=v-j,c=g.cols,k=j*c+i,t=g.heightsDm;
  return (a+b<=1?t[k]*(1-a-b)+t[k+1]*a+t[k+c]*b:
    t[k+c+1]*(a+b-1)+t[k+1]*(1-b)+t[k+c]*(1-a))/10;
}
export const unityPoint=(m,p)=>[p[0],height(m,p),p[1]];

export function check(m){
  const errors=inspect(m),warnings=[];
  const result=()=>({ok:!errors.length,errors,warnings});
  if(errors.length)return result();
  const g=m.grid;
  if(g.heightsDm.length!==g.cols*g.rows)errors.push('grid: height count mismatch');
  const ids=new Set(),assets=new Set(m.assets.map(o=>o.id));
  const triggers=new Map(m.triggers.map(t=>[t.id,t]));
  const fail=s=>{if(errors.length<32)errors.push(s)};
  function inside(p,name){
    try{height(m,p)}catch{fail(name+' outside grid')}
  }
  inside(m.spawn.at,'spawn');inside(m.exit,'exit');
  for(const group of groups)for(const o of m[group]){
    if(ids.has(o.id))fail('duplicate id '+o.id);
    ids.add(o.id);
    if(o.at)inside(o.at,o.id);
    if(o.asset&&!assets.has(o.asset))fail(o.id+' missing asset '+o.asset);
    if(o.trigger&&!triggers.has(o.trigger))fail(o.id+' missing trigger '+o.trigger);
  }
  if(!m.tasks.some(t=>{
    const z=triggers.get(t.trigger);
    return !t.optional&&z?.event==='park'&&dist(z.at,m.exit)<=z.radius;
  }))fail('required park task must cover exit');
  const graph=new Map();
  function edge(a,b){
    if(!graph.has(a))graph.set(a,new Set());
    graph.get(a).add(b);
  }
  for(const road of m.roads){
    road.points.forEach((p,i)=>{
      inside(p,road.id+'['+i+']');
      if(!i)return;
      const q=road.points[i-1];
      if(dist(p,q)<1e-6)fail(road.id+' zero segment');
      edge(key(p),key(q));edge(key(q),key(p));
    });
  }
  if(errors.length)return result();
  const seen=new Set([key(m.spawn.at)]);
  for(const p of seen)for(const q of graph.get(p)||[])seen.add(q);
  if(!graph.has(key(m.spawn.at))||!seen.has(key(m.exit))||!dist(m.spawn.at,m.exit))
    fail('spawn and exit need distinct, connected road vertices');
  for(const r of m.roads)if(!seen.has(key(r.points[0])))warnings.push(r.id+' disconnected');
  const roads=m.roads.map(r=>{
    let length=0,peak=0;
    for(let i=1;i<r.points.length;i++){
      const p=r.points[i-1],q=r.points[i],d=dist(p,q);
      length+=d;
      const steps=Math.ceil(d/Math.min(5,g.step));
      if(length>100000){fail(r.id+' exceeds 100 km');break}
      let h=height(m,p);
      for(let j=1;j<=steps;j++){
        const y=height(m,j===steps?q:p.map((x,k)=>x+(q[k]-x)*j/steps));
        peak=Math.max(peak,Math.abs(y-h)*steps/d);h=y;
      }
    }
    if(peak>.35)warnings.push(r.id+' sampled grade exceeds 35%');
    return {id:r.id,lengthM:+length.toFixed(2),peakGradePercent:+(100*peak).toFixed(3)};
  });
  return {...result(),roads,objects:m.objects.length};
}
export function validated(m){
  const r=check(m);
  if(!r.ok)throw Error(r.errors.join('; '));
  return m;
}
export function edit(base,commands){
  const m=structuredClone(validated(base));
  if(!Array.isArray(commands))throw Error('array expected');
  for(const [index,c] of commands.entries()){
    const fail=()=>{throw Error('invalid action '+index)};
    if(!Array.isArray(c)||c.length!==3)fail();
    const [op,group,v]=c;
    if(op==='set'&&['title','grid','spawn','exit'].includes(group)){
      m[group]=structuredClone(v);continue;
    }
    if(!groups.includes(group))fail();
    const items=m[group],i=items.findIndex(o=>o.id===(op==='remove'?v:v?.id));
    if(op==='remove'&&i>=0)items.splice(i,1);
    else if(op==='add'&&i<0&&v?.id)items.push(structuredClone(v));
    else if(op==='replace'&&i>=0)items[i]=structuredClone(v);
    else fail();
  }
  return validated(m);
}
