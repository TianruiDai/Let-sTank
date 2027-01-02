import {placeWire} from './wirePosts.js';
import {placePatrols} from './patrols.js';
// A single metre frame for all three districts. The game and map use -Z north.
import {city} from './escapeCity.js';
import {forest} from './escapeForest.js';
import {river} from './escapeRiver.js';
export const crossings=[-248,0,240];
export const riverZ=x=>-275+5*Math.sin(x*.032);
export const atlas={
 width:800,length:928,spawn:{x:0,z:430},goal:{x:80,z:-430,radius:12},
 roads:[],hills:[],places:[],signals:[],trees:[],details:[],sites:[],barriers:[]
};
const b={
 road:(width,points)=>atlas.roads.push({width,points}),
 place:(x,z,name)=>atlas.places.push({x,z,name}),
 site:(kind,x,z,angle=0,role='')=>atlas.sites.push({kind,x,z,angle,role}),
 signal:(x,z,name,intel,radius)=>atlas.signals.push({x,z,name,intel,radius}),
 tree:(x,z,height=11)=>atlas.trees.push({x,z,height}),
 detail:(model,x,z,angle=0,scale=1)=>atlas.details.push({model,x,z,angle,scale}),
 hill:(x,z,rx,rz,height)=>atlas.hills.push({x,z,rx,rz,height}),
 barrier(x,z,angle=0){
   atlas.barriers.push({x,z,angle});
   const a=angle*Math.PI/180;
   for(const i of [-3.2,0,3.2])b.site('wall',x+i*Math.cos(a),z-i*Math.sin(a),angle,'barrier');
 }
};
city(b);forest(b);river(b);
b.site('plane',-125,65);b.site('plane',146,-192);
const sat=t=>Math.max(0,Math.min(1,t)),ease=t=>(t=sat(t),t*t*(3-2*t));
function surface(x,z){
 const d=Math.abs(z-riverZ(x));
 const city=ease((z-130)/210);
 let y=3+Math.sin(x*.019+z*.006)*2.2+Math.sin(z*.026)*1.6+Math.sin(.045*x-.038*z)*.53;
 y=y*(1-city)+.4*city*Math.sin(.022*x+.015*z);
 for(const h of atlas.hills){
   const r=((x-h.x)/h.rx)**2+((z-h.z)/h.rz)**2;
   if(r<8)y+=h.height*(Math.exp(-r)-.000335);
 }
 const valley=ease((d-24)/44);
 // The boat channel is lower than the towpath. Only the east ford is wet.
 const bed=-2.45+ease((d-12)/9)*4.15;
 const base=bed*(1-valley)+y*valley;
 // Stamp the ford into the same triangle grid used by the road renderer.
 // On both banks, ease its ramps back to the original survey instead of
 // holding the deck at 1.7 m to the edge of the entire river region.
 if(z< -230&&z> -320){
   for(const a of crossings){
     const u=Math.abs(x-a),v=Math.abs(z-riverZ(a));
     if(u>9||v>31)continue;
     if(a===240){
       const h=-.11+1.81*ease((v-14)/10);
       return base+(h-base)*(1-ease((v-24)/7))*(1-ease((u-6)/3));
     }
     // Graded abutment against the timber deck, retaining the river bed.
     const weight=(1-ease((u-6)/3))*ease((v-18)/2)*(1-ease((v-24)/5));
     return base+(1.7575-base)*weight;
   }
 }
 return base;
}
// Two-metre survey grid. The mesh uses the same SW-NE triangle diagonal.
const W=481,H=545,grid=new Float32Array(W*H);
for(let j=0;j<H;j++)for(let i=0;i<W;i++)grid[i+j*W]=surface(2*i-480,2*j-544);
export function land(x,z){
 const a=Math.max(0,Math.min(W-1.0001,240+x*.5)),b=Math.max(0,Math.min(H-1.0001,272+z*.5));
 const i=Math.floor(a),j=Math.floor(b),k=i+j*W,u=a-i,v=b-j;
 return u+v<=1?grid[k]*(1-u-v)+grid[k+1]*u+grid[k+W]*v:
   grid[k+1]*(1-v)+grid[k+W]*(1-u)+grid[k+W+1]*(u+v-1);
}
export const deckHeight=land;
export function heightAt(x,z){
 if(z< -245&&z> -305){
   for(const a of crossings)if(a!==240&&Math.abs(x-a)<=6.15&&Math.abs(z-riverZ(a))<=22)return 1.7575;
 }
 return land(x,z);
}
// Visible fixtures share the same footprint for foot, track and sight tests.
// The bridge has an open rail. Its cap can block a ray, not the air above it.
const fixtures=[];
function fixture(x,z,w,d,b,t){
 fixtures.push({x,z,w,d,b,t});
}
for(const {x,z} of atlas.signals){
 const y=heightAt(x,z);
 fixture(x,z,.738,.595,y-.28,y+1.39);
}
for(const x of crossings)for(const side of [-1,1]){
 const z=riverZ(x);
 if(x===240){
   for(const v of [-19,-9,0,9,19])fixture(x+side*6.12,z+v,.125,.125,-2.18,2.42);
 }else{
   const rib=x+side*6.05;
   fixture(rib,z,.1,22,2.535,2.705);
   for(let j=0;j<=10;j++)fixture(rib,z-22+j*4.4,.155,.145,1.13,x===0&&j<10?6.88:2.95);
 }
}
for(const x of [-7.5,7.5])for(const z of [448,424,399,381,352,336]){
 const y=heightAt(x,z);
 fixture(x,z,.15,.15,y-.1,y+6.92);
}
function interval(x,dx,w){
 if(!dx)return Math.abs(x)>w?Infinity:-Infinity;
 return (-Math.sign(dx)*w-x)/dx;
}
export function railHit(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 let best=Infinity;
 const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),z0=Math.min(a.z,b.z),z1=Math.max(a.z,b.z);
 for(const f of fixtures){
   if(x0>f.x+f.w||x1<f.x-f.w||z0>f.z+f.d||z1<f.z-f.d)continue;
   const u=a.x-f.x,v=a.z-f.z,h=(f.t-f.b)/2,y=a.y-f.b-h;
   const lo=Math.max(0,interval(u,dx,f.w),interval(v,dz,f.d),interval(y,dy,h));
   if(lo>=best||lo>1)continue;
   const hi=Math.min(1,-interval(u,-dx,f.w),-interval(v,-dz,f.d),-interval(y,-dy,h));
   if(lo<=hi)best=lo;
 }
 return best;
}
const trees=new Map(),key=(x,z)=>Math.floor(x/10)*2048+Math.floor(z/10);
for(const t of atlas.trees){
 const id=key(t.x,t.z);
 if(!trees.has(id))trees.set(id,[]);
 trees.get(id).push(t);
}
export function passable(x,z,radius=0){
 if(Math.abs(x)>400||Math.abs(z)>464)return false;
 if(Math.abs(z-riverZ(x))<20+radius&&!crossings.some(a=>Math.abs(x-a)<=6-radius))return false;
 for(const f of fixtures){
   const u=Math.abs(x-f.x)-f.w;
   if(u>radius)continue;
   const v=Math.abs(z-f.z)-f.d;
   if(v<=radius&&Math.max(0,u)**2+Math.max(0,v)**2<=radius*radius)return false;
 }
 const id=key(x,z),pad=radius+.36;
 for(let i=-2048;i<=2048;i+=2048)for(let j=-1;j<=1;j++){
   const bin=trees.get(id+i+j);
   if(bin)for(const t of bin)if((t.x-x)**2+(t.z-z)**2<pad*pad)return false;
 }
 return true;
}
export function groundHit(a,b){
 const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y;
 const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/1.5));
 for(let i=1;i<=n;i++){
   let t=i/n;
   if(a.y+t*dy>heightAt(a.x+dx*t,a.z+dz*t))continue;
   let l=(i-1)/n;
   for(let j=0;j<10;j++){
     const m=(l+t)*.5;
     if(a.y+m*dy>heightAt(a.x+dx*m,a.z+dz*m))l=m;else t=m;
   }
   return t;
 }
 return Infinity;
}
// A trunk stops a ray but not a radio report. Visit only cells along the ray.
export function trunkHit(a,b){
 const dx=b.x-a.x,dz=b.z-a.z,L=dx*dx+dz*dz,n=Math.ceil(Math.sqrt(L)/7)||1;
 let best=Infinity,last;
 for(let i=0;i<=n;i++){
   const id=key(a.x+dx*i/n,a.z+dz*i/n);
   if(id===last)continue;
   last=id;
   for(let h=-2048;h<=2048;h+=2048)for(let j=-1;j<=1;j++){
     const bin=trees.get(id+h+j);
     if(!bin)continue;
     for(const o of bin){
       const t=sat(((o.x-a.x)*dx+(o.z-a.z)*dz)/(L||1));
       if(t>=best||(o.x-a.x-t*dx)**2+(o.z-a.z-t*dz)**2>.105)continue;
       const y=a.y+(b.y-a.y)*t-heightAt(o.x,o.z);
       if(y>=0&&y<=o.height*.77)best=t;
     }
   }
 }
 return best;
}

// Sample after all roads, tree collisions and bridge supports are registered.
placeWire(atlas);
placePatrols(atlas,passable);
