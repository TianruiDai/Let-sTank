import {heightAt} from './escapeMap.js';
import {fitGround,foundations} from './terrainPose.js';
import * as T from 'three';
import {masonryDebris} from './collapse.js';
import {debrisSurface} from './debrisSurface.js';
import {cutFacade} from './facadeCut.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const tau=Math.PI*2;
const ochre=0xd29252,white=0xffefca,plaster=0xffe4af,cedar=0x995828;
const stone=[0xd79756,0xc58049,0xe8b570,0xeac183,0xa8623c,0xffda96];
const fract=n=>n-Math.floor(n);
const noise=i=>fract(Math.sin(i*51.274+28.22)*10325.81);

// A shallow, asymmetric rim over the sand plane. The centre is scorched,
// without changing the height used by wheel contacts or the player.
function crater(street=false){
  const pos=[],rgb=[],index=[],tint=new T.Color(),n=27;
  const rings=[[0,.033,0x402e29],[.36,.035,0x503329],[.57,.07,0x795238],
    [.8,.143,0xb8753e],[.92,.117,0xf1bc6c],[1.14,.004,0xd19557]];
  if(street){
    const palette=[0x211d19,0x352e29,0x48423b,0x675849,0x79695a,0x4b423a];
    rings.forEach((r,i)=>r[2]=palette[i]);
  }
  for(let i=0;i<rings.length;i++){
    const [r,h,c]=rings[i];
    for(let j=0;j<n;j++){
      const a=tau*j/n,b=r*(.87+.21*noise(j)+noise(i*3+j)*.06);
      pos.push(b*Math.sin(a),i<2?h:h*(.7+.55*noise(j+i)),.9*b*Math.cos(a));
      tint.setHex(c).multiplyScalar(.77+.33*noise(j*7+i)).toArray(rgb,rgb.length);
      const cur=i*n+j,next=i*n+(j+1)%n;
      if(i)index.push(cur-n,cur,next,next, next-n,cur-n);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Project decorative details back onto intact sections only. There is no
// uncut facade mesh left behind the new opening.
function ruin(o,place){
  const house=o.kind==='house',seed=o.index*217;
  function box(c,x,y,z,w,h,d,rot=0,tilt=0,lean=0){
    place(c,o.x+x*o.c+z*o.sn,y,o.z+z*o.c-x*o.sn,w,h,d,o.yaw+rot,tilt,lean);
  }
  if(house){
    box(0xb78057,0,.015,0,5.79,.035,4.53);
    for(let i=-2;i<=2;i++)box(0xc99265,i*1.06,.028,0,1.044,.017,3.76);
  }
  for(const [l,r,b,t,f,k] of o.boxes){
    const w=r-l,d=k-f,x=(l+r)/2,z=(f+k)/2;
    if(b>0){
      box(white,0,3.55,0,w,.18,d);
      for(const side of [-1,1]){
        box(plaster,0,3.77,side*2.18,5.83,.29,.217);
        box(plaster,side*2.78,3.77,0,.24,.29,4.28);
      }
      for(let i=-2;i<=2;i++)box(cedar,i*1.14,3.39,0,.15,.16,4.98);
      continue;
    }
    const side=house&&w<d,hash=seed+17*x+31*z;
    if(!house){
      for(let j=0;j<Math.round(t/.362);j++){
        const c=stone[Math.floor(4*noise(hash+j))];
        box(c,x,.181+j*.362,z,w,.36,d);
      }
      if(t>1.49)box(0xf6cc8e,x,1.51,z,w,.18,d+.014);
    }else{
      box(plaster,x,t/2,z,w+.001,t,d+.001);
      box(ochre,x,.21,z,w+.021,.42,d+.021);
      if(t>3.4){
        box(white,x,3.34,z,w+.073,.185,d+.073);
        if(!o.breakage.roof&&noise(hash)>.45)box(cedar,x,3.29,z,side?.72:.13,.16,side?.13:.72);
      }
    }
    // Exposed cut faces reveal the clay underneath the outer plaster.
    for(const dir of [-1,1]){
      const u=side?x:x+dir*(w*.5+.03),v=side?z+dir*(d*.5+.03):z;
      if(house&&Math.abs(u)>2.97||!house&&Math.abs(u)>1.61)continue;
      const next=o.boxes.find(([a,b,f,,c,d])=>!f&&u>=a&&u<=b&&v>=c&&v<=d);
      const above=next?.[3]||0;
      if(t<=above)continue;
      for(let j=0;j<Math.floor((t-above)/.25);j++){
        const a=hash+dir*14+j*10,q=noise(a),h=above+.124+j*.25;
        box(stone[Math.floor(noise(a+2)*6)],u,h,v,side?.37:.115+.19*q,.249,
          side?.115+.19*q:house?.37:.49,noise(a+3)*.28-.14,.15*q,.32*q-.15);
      }
      if(above===0)for(let j=0;j<8;j++){
        const a=hash+dir*34+j*7;
        box(stone[j%6],u+.72*(noise(a)-.5),.033+noise(a+3)*.045,
          v+.96*(noise(a+2)-.5),.25,.147,.21,a,noise(a+5)*.48,a);
      }
    }
    if(t<(house?3.4:1.49)){
      for(let i=0;i<3;i++){
        const n=noise(hash+i),offset=(i-1)*.14;
        box(stone[(i+1)%5],x+(side?0:offset),t-.045+.06*n,z+(side?offset:0),
          side?d*.72:.143,.13+n*.1,side?.143:d*.8,n*.25,n*.16,n*.4-.2);
      }
    }
  }
  if(house&&o.hp){
    // Each painted shutter needs two neighbouring, full-height supports.
    for(let i=0;i<4;i++){
      const angle=i*tau/4,cs=Math.cos(angle),sn=Math.sin(angle),side=i%2===1;
      for(const sign of [-1,1]){
        const u=sign*(side?1.12:1.76);
        const enough=[-.44,.44].every(dx=>o.boxes.some(([l,r,b,t,f,k])=>{
          const depth=side?2.76:2.13;
          const x=cs*(u+dx)+sn*depth,z=cs*depth-sn*(u+dx);
          return !b&&l<=x&&r>=x&&f<=z&&k>=z&&t>2.67;
        }));
        if(!enough)continue;
        const frame=(c,y,w,h,d,push)=>box(c,cs*u+sn*push,y,cs*push-sn*u,w,h,d,angle);
        const depth=side?2.93:2.30;
        frame(0x18577e,1.91,.97,1.29,.083,depth+.026);
        frame(0x133447,1.91,.74,1.11,.06,depth+.062);
        for(let j=-3;j<=3;j++)frame(0x2585ae,1.91+j*.14,.74,.067,.067,depth+.093);
        frame(white,1.18,1.13,.13,.226,depth+.078);
      }
    }
  }

  // Low angular scree stays below the character's effective step height.
  const loss=1-o.hp/o.max;
  for(let i=0;i<(house?85:28)*loss;i++){
    const a=seed+11*i,az=tau*noise(a+1),r=Math.sqrt(noise(a+3)),scale=.09+.23*noise(a);
    const x=Math.sin(az)*r*(house?3.24:1.72),z=Math.cos(az)*r*(house?2.66:1.13);
    const timber=house&&i%9===0;
    box(timber?cedar:stone[i%6],x,.047,z,timber?1.27:scale*1.45,scale*.56,
      scale*.83,az+noise(a+6),noise(a+7)*.48,noise(a+8)*.33);
  }
}

// Close the open cut faces with dark coursed stone and fractured bricks.
// These caps sit almost entirely inside the surviving collision columns.
const rubble=[0x583a31,0x78483a,0x4e4037,0x645142,0x755b47,0x665b50];
function seam(o,place){
  const house=o.kind==='house';
  for(const [l,r,b,t,f,k] of o.boxes){
    if(b)continue;
    const side=house&&k-f>r-l,depth=house?.49:.47;
    const x=(l+r)/2,z=(k+f)/2,half=side?(k-f)/2:(r-l)/2;
    const stamp=o.index*137+l*11+f*33;
    function piece(u,y,w,h,n){
      const a=side?x+Math.sign(x)*.06:x+u;
      const v=side?z+u:house?z+Math.sign(z)*.06:z;
      place(rubble[Math.floor(noise(n)*6)],o.x+o.c*a+o.sn*v,y,o.z+o.c*v-o.sn*a,
        w,h,depth,o.yaw+(side?Math.PI*.5:0)+noise(n+4)*.12-.06,
        noise(n+5)*.15-.075,noise(n+9)*.23-.115,o.y);
    }
    for(const dir of [-1,1]){
      const u=side?x:x+dir*(half+.02),v=side?z+dir*(half+.02):z;
      if(Math.abs(u)>o.w/2||Math.abs(v)>o.d/2)continue;
      const near=o.boxes.find(([ll,rr,b,,ff,kk])=>!b&&ll<=u&&rr>=u&&ff<=v&&kk>=v);
      const low=near?.[3]??0;
      if(t<=low)continue;
      piece(dir*(half-.054),(low+t)*.5,.113,t-low,stamp+dir);
      for(let y=low+.105;y<t;y+=.208){
        const n=stamp+dir*17+y*13;
        piece(dir*(half-.028+.035*noise(n)),y,.11+.14*noise(n+1),.2,n);
      }
    }
    if(t<(house?3.47:1.6))for(let j=0;j<3;j++)
      piece((j-1)*half*.66,t-.036+.045*noise(stamp+j),half*.68,.118,stamp+j);
  }
}

// Only rebuild instance transforms after an impact or reset. The fixed pools
// are reused across scene changes and neither mesh is drawn during peacetime.
export function breachLayer(root){
  const blocks=new T.InstancedMesh(new RoundedBoxGeometry(1,1,1,1,.053),
    new T.MeshStandardMaterial({roughness:.95,flatShading:true}),5120);
  const marks=new T.InstancedMesh(crater(),new T.MeshLambertMaterial({vertexColors:true,flatShading:true}),24);
  blocks.castShadow=blocks.receiveShadow=marks.receiveShadow=true;
  root.add(blocks,marks);
  const pose=new T.Object3D(),tint=new T.Color();
  let footing;
  function bed(color,x,y,z,w,h,d,rot){
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(0,rot,0,'YXZ');
    pose.updateMatrix();
    footing.setMatrixAt(footing.count,pose.matrix);
    footing.setColorAt(footing.count++,tint.setHex(color));
  }
  // Torn edges stay flush with the upright wall. Loose rubble rests on the slope.
  function place(color,x,y,z,w,h,d,rot=0,tilt=0,lean=0,floor=seen?.run?heightAt(x,z):0){
    if(blocks.count>=blocks.instanceMatrix.count)return;
    pose.position.set(x,y+floor,z);pose.scale.set(w,h,d);
    pose.rotation.set(tilt,rot,lean,'YXZ');pose.updateMatrix();
    blocks.setMatrixAt(blocks.count,pose.matrix);
    blocks.setColorAt(blocks.count++,tint.setHex(color));
  }
  let seen,last,debris;
  const versions=[],towers=[];
  return (r,actors,time=0)=>{
    if(r.street&&!debris){
      debris=masonryDebris(root,!!r.run);
      if(r.run){
        const limit=r.objects.reduce((n,o)=>n+(o.kind==='house'?34:o.kind==='wall'?7:o.kind==='tower'?1:0),0);
        footing=new T.InstancedMesh(new T.BoxGeometry(),debrisSurface(),limit);
        footing.name='masonry.footings';footing.receiveShadow=true;root.add(footing);
      }
      marks.geometry.dispose();marks.geometry=crater(true);
    }
    if(seen!==r||r.objects.some(o=>versions[o.index]&&!o.breakage))debris?.reset();
    const craters=r.craters,tail=craters?.[craters.length-1];
    if(seen===r&&tail===last&&!r.objects.some(o=>versions[o.index]!==o.breakage||footing&&o.kind==='tower'&&towers[o.index]!==!!o.hp)){debris?.step(time);return;}
    seen=r;last=tail;
    blocks.count=marks.count=0;
    if(footing)footing.count=0;
    for(const o of r.objects){
      if(footing){
        foundations(o,bed);
        if(o.kind==='tower')towers[o.index]=!!o.hp;
      }
      if(r.street&&(o.kind==='house'||o.kind==='wall')){
        if(versions[o.index]!==o.breakage){
          cutFacade(actors[o.index],o);
          if(o.breakage)debris.break(o,r.events,time);
          versions[o.index]=o.breakage;
        }
        if(o.breakage)seam(o,place);
        continue;
      }
      versions[o.index]=o.breakage;
      if(!o.breakage)continue;
      actors[o.index].base.visible=false;
      ruin(o,place);
    }
    debris?.step(time);
    for(const {x,z,size} of craters||[]){
      if(r.run)fitGround(pose,x,z,x+z,size*.7,size*.7,-.004);
      else {pose.position.set(x,.004,z);pose.rotation.set(0,x+z,0);}
      pose.scale.setScalar(size);pose.updateMatrix();
      marks.setMatrixAt(marks.count++,pose.matrix);
      for(let i=0;i<19;i++){
        const a=tau*i/19,radius=(.64+.72*noise(i+x))*size,s=(.03+.12*noise(i+z))*size;
        place((r.street?rubble:stone)[i%5],x+Math.sin(a)*radius,.043*size,z+Math.cos(a)*radius,s,.77*s,.9*s,a,i*3,a*.5);
      }
    }
    for(const mesh of footing?[marks,blocks,footing]:[marks,blocks]){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  };
}
