// One row runs west to east. The first row is the northern map limit.
// Decimetres keep saves deterministic and compact.
export const cols=121,rows=201,count=cols*rows;
const clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
export function validTerrain(t){
  return t===undefined||Array.isArray(t)&&t.length===count&&t.every(v=>Number.isInteger(v)&&v>=-400&&v<=1200);
}
export function elevation(m,e,n){
  const t=m?.terrain;
  if(!t)return 0;
  const u=clamp((e+600)/10,0,120),v=clamp((1900-n)/10,0,200);
  const i=Math.min(119,Math.floor(u)),j=Math.min(199,Math.floor(v)),a=u-i,b=v-j,k=j*cols+i;
  // Same diagonal as PlaneGeometry, including on the boundary.
  return (a+b<=1?t[k]*(1-a-b)+t[k+1]*a+t[k+cols]*b:
    t[k+cols+1]*(a+b-1)+t[k+1]*(1-b)+t[k+cols]*(1-a))/10;
}
export function sculpt(m,e,n,{mode,radius,power,target}){
  const t=m.terrain??=Array(count).fill(0);
  const old=mode==='smooth'?t.slice():t;
  const u=(e+600)/10,v=(1900-n)/10,r=radius/10;
  for(let j=Math.max(0,Math.ceil(v-r));j<=Math.min(rows-1,v+r);j++){
    for(let i=Math.max(0,Math.ceil(u-r));i<=Math.min(cols-1,u+r);i++){
      const f=Math.max(0,1-((u-i)**2+(v-j)**2)/(r*r))**2;
      if(!f)continue;
      const k=j*cols+i;
      let delta=(mode==='lower'?-1:1)*power*10;
      if(mode==='level')delta=clamp(target*10-t[k],-power*10,power*10);
      if(mode==='smooth'){
        let sum=0;
        for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)
          sum+=old[clamp(j+a,0,rows-1)*cols+clamp(i+b,0,cols-1)];
        delta=(sum/9-old[k])*Math.min(1,power/4);
      }
      t[k]=clamp(Math.round(t[k]+f*delta),-400,1200);
    }
  }
}
export function dunes(m){
  m.terrain=Array.from({length:count},(_,k)=>{
    const e=k%cols*10-600,n=1900-Math.floor(k/cols)*10;
    const edge=Math.max(0,Math.min(1,(n-70)/220,(1730-n)/220));
    const h=11*Math.sin(n/91+e/166)+6*Math.cos(e/53-n/89)+3*Math.sin(e/32+n/47);
    return Math.round(10*edge*(h+26*Math.exp(-((e+310)**2+(n-1100)**2)/35000)));
  });
}
