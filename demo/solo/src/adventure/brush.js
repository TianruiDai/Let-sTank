import {cols,rows,sculpt,elevation} from './terrain.js';

// The two editors share a stroke sampler so pointer frequency cannot change brush strength.
export function stroke(m,point,settings){
  const spacing=Math.max(5,settings.radius*.24);
  let from=point;
  const dab=p=>sculpt(m,p.y,p.x,settings);
  dab(point);
  return p=>{
    const x=p.x-from.x,y=p.y-from.y,len=Math.hypot(x,y);
    if(len<spacing)return false;
    const steps=Math.floor(len/spacing),dx=x*spacing/len,dy=y*spacing/len;
    for(let i=0;i<steps;i++){from={x:from.x+dx,y:from.y+dy};dab(from);}
    return true;
  };
}
export function relief(canvas,m,view){
  canvas.hidden=!m.terrain;
  if(!m.terrain)return;
  const ctx=canvas.getContext('2d'),t=m.terrain;
  const img=ctx.createImageData(rows,cols);
  for(let i=0;i<t.length;i++){
    const e=i%cols,n=rows-1-Math.floor(i/cols);
    const k=(e*rows+n)*4;
    const h=t[i]/10;
    const light=Math.max(-42,Math.min(35,((e?t[i-1]:t[i])-(e<cols-1?t[i+1]:t[i]))*.45+
       ((i>=cols?t[i-cols]:t[i])-(i<t.length-cols?t[i+cols]:t[i]))*.38));
    img.data.set([225+light+Math.min(0,2*h),199+light-Math.abs(h),147+light-h*.65,255],k);
  }
  const tmp=document.createElement('canvas');tmp.width=rows;tmp.height=cols;
  tmp.getContext('2d').putImageData(img,0,0);
  ctx.drawImage(tmp,(view.x+105)/10,(view.y+605)/10,200/view.z,120/view.z,0,0,canvas.width,canvas.height);
}
export function readout(m,p){
  return '东 '+Math.round(p.y)+'　北 '+Math.round(p.x)+'　高 '+elevation(m,p.y,p.x).toFixed(1)+' m';
}
