import {heightAt} from './escapeMap.js';
// Decompose the *removed* part of a wall only. A restored or late-joining
// scene uses the same column footprints as the host, with no extra packets.
import * as T from 'three';
import {contactLayer,debrisSurface,groundFragment} from './debrisSurface.js';
import {shell} from './destruction.js';

const brick=[0x724737,0x5e3b30,0x975b44,0x604437,0x8c7765,0x514743,0x948374];
const wood=[0x514038,0x6d5341,0x473730];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const g=9.81;
export function fragments(o,before,events){
  const pieces=[],house=o.kind==='house',c=o.c,s=o.sn;
  // Restrict sources to this building's recent structural hits. Ignore the
  // separate roof-dust message emitted at its centre.
  let source;
  for(let i=events.length-1;i>=0;i--){
    const e=events[i];
    if(e.kind!=='brick'||e.scale===1.68)continue;
    const x=(e.x-o.x)*c-(e.z-o.z)*s,z=(e.z-o.z)*c+(e.x-o.x)*s;
    if(Math.abs(x)>o.w*.5+.01||Math.abs(z)>o.d*.5+.01)continue;
    source={x,z,y:e.y,age:e.age,force:e.scale};break;
  }
  for(const [l,r,b,top,f,k] of before){
    const next=o.boxes.find(v=>v[0]===l&&v[4]===f);
    const low=next?next[3]:b;
    if(low>=top)continue;
    const slab=b>0,side=house&&!slab&&k-f>r-l;
    const mx=(l+r)/2,mz=(f+k)/2;
    const sign=side?Math.sign((source?.x??mx)-mx||mx):Math.sign((source?.z??mz)-mz||mz||1);
    const reach=source?Math.hypot(mx-source.x,mz-source.z):0;
    let seed=(o.index*617+Math.round(l*1000003)+Math.round(f*71345)+Math.round(top*32001))>>>0;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    // The street model has a taller, already hollow upper storey. Release
    // the upper bricks later than the first spray of impact chips.
    const high=house&&!slab&&!o.breakage?.roof&&top>=3.47?top+1.28:top;
    const n=slab?23:Math.max(3,Math.ceil((high-low)*3.7));
    for(let i=0;i<n;i++){
      const beam=slab&&i%3===0;
      const x=l+(r-l)*rand(),z=f+(k-f)*rand(),y=low+(i+.36)*(high-low)/n;
      const chips=!slab&&i%3===1,scale=chips?.05+.10*rand():.18+.2*rand();
      const w=beam?.85+rand()*.87:scale,h=beam?.10:scale*(.38+.17*rand()),d=beam?.14:scale*(.52+.5*rand());
      const tint=beam?wood[i%wood.length]:brick[Math.floor(rand()*brick.length)];
      const fall=Math.max(0,y-(source?.y??1)),speed=clamp((source?.force??1)*1.46/(.9+.35*reach+.18*fall),.52,2.12);
      const kick=sign*(rand()<.32?-1:1)*(.57+rand())*speed;
      const u=side?kick:(rand()-.5)*speed*1.5,v=side?(rand()-.5)*speed*1.5:kick;
      const dx=slab?u*.6:u,dz=slab?v*.6:v;
      const vy=slab?-.2*rand():(rand()*.87+(chips?.83:.06))*speed;
      const delay=(slab?.19:0)+.046*reach+.075*fall+.062*rand();
      const floor=h*.5-.003-.002*rand();
      const hit=(vy+Math.sqrt(vy*vy+2*g*Math.max(0,y-floor)))/g;
      const hop=2*(g*hit-vy)*(.145+.103*rand())/g;
      pieces.push({x:o.x+x*c+z*s,z:o.z+z*c-x*s,y:Math.max(y,floor),localX:x,localZ:z,
        vx:dx*c+dz*s,vz:dz*c-dx*s,vy,w,h,d,tint,delay,hit,hop,floor,
        yaw:o.yaw+(side?Math.PI*.5:0),spin:(.7+rand())*(beam?2:6)*(rand()<.5?-1:1),
        age:source?.age??4});
    }
  }
  return pieces;
}

// Analytical flight, an inelastic bounce and a short decelerating slide.
// Use simulation time so menu pauses, variable FPS and frame skips agree.
export function flight(f,age,p={}){
  const t=Math.max(0,age-f.delay),u=Math.min(t,f.hit);
  const v=clamp(t-f.hit,0,f.hop),slide=clamp((t-f.hit-f.hop)/.32,0,1);
  const travel=u+.39*v+.044*slide*(2-slide);
  p.x=f.x+f.vx*travel;p.z=f.z+f.vz*travel;
  p.y=t<f.hit?f.y+u*(f.vy-.5*g*u):f.floor+.5*g*v*(f.hop-v);
  p.spin=travel*f.spin;
  const landing=(f.hit+.39*f.hop)*f.spin;
  p.tilt=(p.spin-Math.round(landing/(2*Math.PI))*2*Math.PI)*(1-slide);
  p.rest=slide===1;
  return p;
}

// Chipped corners break up the silhouette without adding draw calls.
function chip(){
  // A bedded brick keeps a flat underside. Knock the corner off one end
  // and cut a sloping, irregular fracture across the opposite shoulder.
  const outline=[[-.5,-.29],[-.37,-.5],[.31,-.5],[.5,-.36],[.5,.5],[-.5,.5]];
  const rim=[[-.45,.31,-.23],[-.29,.48,-.43],[.24,.46,-.48],
    [.43,.27,-.34],[.47,.48,.42],[-.45,.5,.47]];
  const points=[],tri=(a,b,c)=>points.push(...a,...b,...c);
  const bed=outline.map(([x,z])=>[x,-.5,z]);
  for(let i=0;i<rim.length;i++){
    const j=(i+1)%rim.length;
    tri(bed[i],rim[i],bed[j]);tri(rim[i],rim[j],bed[j]);
    if(i&&j){tri(bed[0],bed[i],bed[j]);tri(rim[0],rim[j],rim[i]);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.computeVertexNormals();
  return geometry;
}

export function masonryDebris(root,terrain=false){
  const capacity=2048;
  const mesh=new T.InstancedMesh(chip(),debrisSurface(),capacity);
  const contact=contactLayer(mesh,terrain);
  mesh.name='masonry.debris';mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.count=0;mesh.visible=false;
  root.add(mesh);
  const color=new T.Color(),pose=new T.Object3D(),point={},moving=new Map(),prior=[];
  let cursor=0;
  function update(i,f,time){
    flight(f,time-f.start,point);
    pose.position.set(point.x,point.y,point.z);pose.scale.set(f.w,f.h,f.d);
    pose.rotation.set(point.tilt,f.yaw+point.spin*.62,.24*Math.sin(point.tilt),'YXZ');
    pose.updateMatrix();
    // Project the oriented half-extents onto the ground normal. Long snapped
    // joists must never dive through the road while recovering from a bounce.
    const m=pose.matrix.elements;
    m[13]=Math.max(m[13],.5*(Math.abs(m[1])+Math.abs(m[5])+Math.abs(m[9]))-.005);
    if(f.terrain){
      m[13]+=heightAt(point.x,point.z);
      if(terrain){
        pose.position.y=m[13];
        groundFragment(contact,i,pose);
      }
    }
    mesh.setMatrixAt(i,pose.matrix);
    if(point.rest)moving.delete(i);
  }
  return {
    reset(){
      cursor=mesh.count=contact.count=prior.length=0;mesh.visible=false;moving.clear();
    },
    break(o,events,time){
      const previous=prior[o.index]||shell(o.kind==='house');
      prior[o.index]=o.boxes.map(b=>b.slice());
      for(const f of fragments(o,previous,events)){
        const i=cursor++%capacity;
        mesh.count=Math.min(capacity,mesh.count+1);
        f.terrain=o.terrain;f.start=time-f.age;moving.set(i,f);
        mesh.setColorAt(i,color.setHex(f.tint));
      }
      contact.count=mesh.count;mesh.visible=mesh.count>0;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    },
    step(time){
      if(!moving.size)return;
      for(const [i,f] of moving)update(i,f,time);
      if(terrain)contact.geometry.attributes.groundPlane.needsUpdate=true;
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
}
