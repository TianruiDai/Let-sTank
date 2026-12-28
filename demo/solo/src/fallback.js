// Software-only horizon for browsers without WebGL 2.  Keep the same camera,
// controls and vehicle state.  External orbit needs the actual mesh renderer.
const TAU=2*Math.PI;
const width=768,height=432;
const mix=(a,b,u)=>a+(b-a)*u;
const sat=x=>Math.max(0,Math.min(x,1));
function field(){
  let seed=3928;
  const r=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  const v=Float32Array.from({length:256*256},r);
  const at=(i,j)=>v[(i&255)+(j&255)*256];
  function noise(u,w){
    const i=Math.floor(u),j=Math.floor(w),a=u-i,b=w-j;
    return mix(mix(at(i,j),at(i+1,j),a),mix(at(i,j+1),at(i+1,j+1),a),b);
  }
  const n=new Uint8Array(512*512);
  for(let j=0;j<512;j++)for(let i=0;i<512;i++)
    n[i+j*512]=Math.floor(255*(noise(i/64,j/64)*.43+noise(i/16,j/16)*.22+noise(i/4,j/4)*.18+r()*.17));
  return n;
}
function panorama(){
  const el=document.createElement('canvas');el.width=2048;el.height=384;
  const ctx=el.getContext('2d'),grad=ctx.createLinearGradient(0,0,0,384);
  grad.addColorStop(0,'#096bcf');grad.addColorStop(.82,'#47bdec');grad.addColorStop(1,'#fff0be');
  ctx.fillStyle=grad;ctx.fillRect(0,0,2048,384);
  for(let i=0;i<17;i++){
    const x=60+i*120,y=341-Math.round(32*Math.sin(i*5.1)),w=43+17*Math.sin(i*37.1);
    ctx.fillStyle='#c9e0db';
    ctx.beginPath();
    for(const [u,v] of [[-1,0],[-.8,-.17],[-.42,-.2],[-.31,-.39],[.1,-.47],[.29,-.34],[.42,-.18],[.85,-.13],[1,0],[.81,.06],[-.84,.06]])ctx.lineTo(x+w*u,y+w*v);
    ctx.fill();
    ctx.fillStyle='#fff8df';ctx.beginPath();
    for(const [u,v] of [[-1,0],[-.8,-.17],[-.42,-.2],[-.31,-.39],[.1,-.47],[.29,-.34],[.42,-.18],[.85,-.13],[1,0],[.41,-.08],[.04,-.17],[-.14,-.04]])ctx.lineTo(x+w*u,y+w*v);
    ctx.fill();
  }
  return el;
}
export function createFallback(canvas){
  const ctx=canvas.getContext('2d',{alpha:false});
  const layer=document.createElement('canvas');layer.width=width;layer.height=height;
  const p=layer.getContext('2d',{alpha:false}),pixels=p.createImageData(width,height);
  const n=field(),sky=panorama(),shots=[];
  let last='';
  function resize(w,h,dpr=1){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(canvas.width/1536,0,0,canvas.height/864,0,0);
  }
  function shoot(s,kind){
    const main=kind==='main',az=s.yaw+(main?s.turret:s.lookX),angle=main?s.pitch:s.lookY;
    shots.push({x:s.x,z:s.z,main,az,angle,he:main&&s.round==='HE',t:0});
  }
  function render(s,dt){
    const g=s.seat===3,a=s.yaw+(g||s.seat===4?s.turret:0)+(g?0:s.lookX);
    const tilt=g?s.pitch:s.lookY;
    const f=height*.5/Math.tan((g?(s.zoom?12:32):s.zoom?26:64)*Math.PI/360);
    const horizon=175+Math.tan(tilt)*f;
    const eye=[0,1.92,1.417,2.17,3.06,2.17][s.seat];
    const cos=Math.cos(a),sin=Math.sin(a);
    const key=[a,tilt,f,s.seat,s.x,s.z].join('/');
    if(last!==key){
      last=key;
      p.fillStyle='#498dbb';p.fillRect(0,0,width,height);
      const sw=f*TAU,start=width*.5-((a/TAU+3.5)%1)*sw;
      for(let i=-1;i<=1;i++)p.drawImage(sky,start+i*sw,horizon-f*1.08,sw,f*1.08+2);
      const first=Math.max(0,Math.ceil(horizon));
      for(let y=first;y<height;y++){
        const d=eye*f/(.001+y-horizon),step=d/f;
        const fade=Math.exp(-.018*d);
        let x=s.x+sin*d-cos*step*width*.5,z=s.z-cos*d-sin*step*width*.5;
        for(let i=0;i<width;i++,x+=cos*step,z+=sin*step){
          const j=(i+y*width)*4;
          const coarse=n[(Math.floor(x*4)&511)+(Math.floor(z*4)&511)*512];
          const fine=n[(Math.floor(x*31)&511)+(Math.floor(z*31)&511)*512];
          const m=Math.round((coarse-127)*.051)*6+(fine-127)*.06;
          pixels.data[j]=mix(255,237+m,fade);
          pixels.data[j+1]=mix(236,174+m,fade);
          pixels.data[j+2]=mix(173,93+m,fade);
          pixels.data[j+3]=255;
        }
      }
      if(first<height)p.putImageData(pixels,0,0,0,first,width,height-first);
    }
    ctx.drawImage(layer,0,0,1536,864);
    if(s.seat===1){
      const y=2*horizon+f*.35;
      ctx.fillStyle='#424832';ctx.fillRect(0,y,1536,480);
      ctx.fillStyle='#66684e';ctx.fillRect(0,y+14,1536,480);
      ctx.strokeStyle='#3b3c2d';ctx.lineWidth=14;
      const eyeX=417-s.lookX*f*2;
      ctx.fillRect(eyeX-141,y-18,122,24);
      ctx.beginPath();ctx.ellipse(eyeX,y,28,51,0,Math.PI,TAU);ctx.stroke();
    }
    function glow(x,y,size,color,opacity){
      ctx.globalAlpha=sat(opacity);
      const grad=ctx.createRadialGradient(x,y,0,x,y,size);
      grad.addColorStop(0,color);grad.addColorStop(1,color+'00');
      ctx.fillStyle=grad;ctx.fillRect(x-size,y-size,2*size,2*size);
    }
    for(let i=shots.length-1;i>=0;i--){
      const b=shots[i];b.t+=dt;
      const velocity=b.main?145:104,h=b.main?2.17:1.417;
      const vy=velocity*Math.sin(b.angle);
      const hit=(vy+Math.sqrt(vy*vy+19.6*h))/9.8;
      const t=Math.min(hit,b.t),fall=b.t-hit;
      if(fall>1.22||b.t>2.3){shots.splice(i,1);continue;}
      const dist=(b.main?3.38:.8)+velocity*t;
      const x=b.x-s.x+dist*Math.sin(b.az),z=b.z-s.z-dist*Math.cos(b.az);
      const ahead=x*sin-z*cos;
      if(ahead<=0)continue;
      const scale=2*f/ahead,X=768+(x*cos+z*sin)*scale,Y=2*horizon+(eye-h-vy*t+4.9*t*t)*scale;
      if(b.t<.14)glow(X,Y,b.main?262:113,'#ffce77',1-b.t/.14);
      if(fall<0)glow(X,Y,Math.min(32,5+scale*.034),'#fff9ae',.96);
      else {
        const size=(b.main?1.75:1.29)*scale*(.69+fall);
        glow(X,Y,.91*size,'#4c311f',1-fall);
        glow(X,Y-fall*size,size,'#b18654',.91-fall*.81);
        glow(X+size*.19,Y-size*.36,size*.45,'#f3da9d',.84-fall);
        if(b.he&&fall<.28)glow(X,Y-size*.46,size*1.32,'#ffac41',1-fall/.28);
      }
    }
    ctx.globalAlpha=1;
  }
  return {render,resize,shoot,reset(){shots.length=0;last='';}};
}
