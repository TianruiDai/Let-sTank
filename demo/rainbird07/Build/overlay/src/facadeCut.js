// Clip the actual street mesh, including window frames and trim. Geometry
// shared by undamaged copies is read-only. This also opens the shadow mesh.
import * as T from 'three';

const sources=new WeakMap();
const templates=new WeakMap();
const limit=20;

// The authored models are flat GLBs. Read each vertex once per template;
// interpolate every exported attribute (including UVs and baked soot).
function template(g){
  if(templates.has(g))return templates.get(g);
  const attributes=[['position',g.attributes.position],...Object.entries(g.attributes).filter(([name])=>name!=='position')];
  const vertices=Array.from({length:g.attributes.position.count},()=>[]);
  for(const [,a] of attributes){
    for(let i=0;i<vertices.length;i++){
      const vertex=vertices[i];
      for(let n=0;n<a.itemSize;n++)vertex.push(a.getComponent(i,n));
    }
  }
  const tris=[];
  const v=i=>vertices[g.index?g.index.getX(i):i];
  for(let i=0;i<(g.index?.count??vertices.length);i+=3){
    const a=v(i),b=v(i+1),c=v(i+2);
    tris.push({poly:[a,b,c],l:Math.min(a[0],b[0],c[0]),r:Math.max(a[0],b[0],c[0]),
      f:Math.min(a[2],b[2],c[2]),k:Math.max(a[2],b[2],c[2]),y:Math.min(a[1],b[1],c[1]),top:Math.max(a[1],b[1],c[1])});
  }
  const result={tris,attributes};
  templates.set(g,result);return result;
}

function clip(poly,axis,bound,greater){
  const out=[];
  let prev=poly.at(-1),inside=(prev[axis]>=bound)===greater;
  for(const v of poly){
    const keep=(v[axis]>=bound)===greater;
    if(inside!==keep){
      const t=(bound-prev[axis])/(v[axis]-prev[axis]);
      const edge=[];
      for(let j=0;j<v.length;j++)edge.push(prev[j]+t*(v[j]-prev[j]));
      out.push(edge);
    }
    if(keep)out.push(v);
    prev=v;inside=keep;
  }
  return out;
}

// Extrude the collision strips out to the visible edge of the original
// cladding. Coalesce intact neighbours to avoid extra seams and triangles.
function panels(o,flip){
  const faces=new Map(),house=o.kind==='house';
  for(const [left,right,b,h,front,back] of o.boxes){
    const side=house&&right-left<back-front;
    const id=b?'roof':side?left<0?'west':'east':!house?'wall':front<0?'north':'south';
    const spans=faces.get(id)||[];
    let l=left,r=right,f=front,k=back;
    if(b){l=-2.59;r=2.59;f=-1.96;k=1.96;}
    else if(side){if(l<0)l=-limit;else r=limit;}
    else{
      if(!house||f<0)f=-limit;
      if(!house||k>0)k=limit;
      if(l<=-o.w*.5+.08)l=-limit;
      if(r>=o.w*.5-.08)r=limit;
    }
    const top=house&&o.breakage.roof?Math.min(h,3.47):h>=(house?3.47:1.6)?limit:h;
    const prev=spans.at(-1);
    if(prev&&prev.h===top&&Math.abs(side?prev.k-f:prev.r-l)<1e-5){
      prev.r=r;prev.k=k;
    }else spans.push({l,r,f,k,h:top});
    faces.set(id,spans);
  }
  const all=Array.from(faces.values()).flat();
  // An intact ceiling still bridges a narrow puncture. Keep the actual
  // upper floor until its supports or the ceiling have also failed.
  if(house&&o.breakage.roof)all.push({l:-limit,r:limit,f:-limit,k:limit,h:limit,base:3.47});
  if(flip)for(const span of all){
    const {l,r,f,k}=span;Object.assign(span,{l:-r,r:-l,f:-k,k:-f});
  }
  return all;
}

function slice(g,o,flip){
  const {tris,attributes}=template(g),parts=panels(o,flip),out=[];
  for(const tri of tris)for(const {l,r,f,k,h,base=0} of parts){
    if(tri.l>=r||tri.r<l||tri.k<f||tri.f>=k||tri.y>=h||tri.top<base)continue;
    let poly=tri.poly;
    if(tri.l<l)poly=clip(poly,0,l,true);
    if(poly.length&&tri.r>=r)poly=clip(poly,0,r,false);
    if(poly.length&&tri.f<f)poly=clip(poly,2,f,true);
    if(poly.length&&tri.k>=k)poly=clip(poly,2,k,false);
    if(poly.length&&tri.top>=h)poly=clip(poly,1,h,false);
    if(poly.length&&tri.y<base)poly=clip(poly,1,base,true);
    for(let i=2;i<poly.length;i++)out.push(poly[0],poly[i-1],poly[i]);
  }
  const cut=new T.BufferGeometry();
  let start=0;
  for(const [name,a] of attributes){
    const data=new Float32Array(out.length*a.itemSize);
    let n=0;
    for(const v of out)for(let j=0;j<a.itemSize;j++)data[n++]=v[start+j];
    cut.setAttribute(name,new T.BufferAttribute(data,a.itemSize));start+=a.itemSize;
  }
  cut.computeBoundingSphere();
  return cut;
}

export function cutFacade(actor,o){
  const {base,body}=actor;
  if(!body?.isMesh){base.visible=!o.breakage;return;}
  const original=sources.get(body)||body.geometry;
  if(!sources.has(body))sources.set(body,original);
  if(body.geometry!==original){body.geometry.dispose();body.geometry=original;}
  body.position.y=body.rotation.x=body.rotation.z=0;
  base.visible=!!o.hp;
  if(o.hp&&o.breakage)body.geometry=slice(original,o,Math.cos(body.rotation.y)<0);
}
