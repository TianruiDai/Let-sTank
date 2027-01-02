// Northbank. Tree centres belong to the survey and are physical. Bramble
// and fern roots below are cosmetic, so they never change collision or AI.
import * as T from 'three';
import {heightAt} from './escapeMap.js';
import {fitGround} from './terrainPose.js';

const tau=2*Math.PI;
const stream=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);

export function thickets(atlas){
  const rand=stream(89361),plants=[],bins=new Map();
  const key=(x,z)=>Math.floor(x/10)*256+Math.floor(z/10);
  function place(x,z,u,v,r){
    const dx=u-x,dz=v-z,line={x,z,dx,dz,inv:1/(dx*dx+dz*dz||1),r2:r*r};
    for(let i=Math.floor((Math.min(x,u)-r)/10);i<=Math.floor((Math.max(x,u)+r)/10);i++)
      for(let j=Math.floor((Math.min(z,v)-r)/10);j<=Math.floor((Math.max(z,v)+r)/10);j++){
        const k=i*256+j;
        if(!bins.has(k))bins.set(k,[]);
        bins.get(k).push(line);
      }
  }
  for(const {points,width} of atlas.roads)
    for(let i=1;i<points.length;i++)place(...points[i-1],...points[i],width*.5+.82);
  for(const {x,z} of atlas.trees)place(x,z,x,z,.7);
  for(const {x,z} of atlas.signals)place(x,z,x,z,9);
  for(const {x,z,kind} of atlas.sites)place(x,z,x,z,kind==='tank'?6:kind==='house'?5:2.7);
  for(const {x,z} of atlas.details)place(x,z,x,z,2.2);

  function patch(x,z,width,yaw,n){
    const h=.55+rand()*.56,shade=rand();
    for(let i=0;i<n;i++){
      const a=rand()*tau,r=Math.sqrt(rand());
      const u=width*r*Math.sin(a),v=1.45*r*Math.cos(a);
      const px=x+u*Math.cos(yaw)-v*Math.sin(yaw),pz=z+u*Math.sin(yaw)+v*Math.cos(yaw);
      if(Math.abs(px)>398||Math.abs(pz)>457||Math.abs(pz+275)<28)continue;
      const local=bins.get(key(px,pz));
      if(local&&local.some(b=>{
        const dx=px-b.x,dz=pz-b.z,t=Math.min(1,Math.max(0,(dx*b.dx+dz*b.dz)*b.inv));
        return (dx-t*b.dx)**2+(dz-t*b.dz)**2<b.r2;
      }))continue;
      const height=h*(1.1-.35*r+.14*rand());
      plants.push({x:px,z:pz,height,shade});place(px,pz,px,pz,.75);
    }
  }
  // Broken runs of roadside scrub and islands beneath mature trees. Leave
  // the paved avenue, crossing ramps and the open views onto the radios clear.
  for(const {x,z,height:h} of atlas.trees){
    if(rand()>(Math.abs(z)<150?.51:.30))continue;
    const a=rand()*tau,d=1.4+rand()*h*.24;
    patch(x+d*Math.sin(a),z+d*Math.cos(a),1.6+rand()*2.2,a,4+Math.floor(rand()*4));
  }
  for(const {points,width} of atlas.roads)for(let j=1;j<points.length;j++){
    const [x,z]=points[j-1],dx=points[j][0]-x,dz=points[j][1]-z,len=Math.hypot(dx,dz);
    for(let d=rand()*7;d<len;d+=4+rand()*9){
      const k=(rand()<.5?1:-1)*(width/2+1.6+rand()*2.1);
      const u=x+(d*dx-k*dz)/len,v=z+(d*dz+k*dx)/len;
      if(v>215||Math.abs(v)>150&&rand()<.66)continue;
      patch(u,v,4.3,Math.atan2(dz,dx),9);
    }
  }
  return plants;
}

// One mipmapped atlas. The bark and cutout foliage share a draw, including
// the depth pass. Needle sprays and leaves follow their own supporting stem.
function forestTexture(){
  const c=document.createElement('canvas');c.width=c.height=1024;
  const g=c.getContext('2d'),rand=stream(1449);
  function line(color,w,x,y,u,v){
    g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  }
  g.fillStyle='#685747';g.fillRect(0,0,512,512);
  for(let i=0;i<3800;i++){
    const x=rand()*512,y=rand()*542,l=12+rand()*96;
    line(i%3?'#231e1a4d':'#c2ad8a4f',1+rand()*5,x,y,x+rand()*9-5,y-l);
  }
  function stem(pine){
    const tilt=rand()*24-12;
    const mid=t=>256+tilt*t+6*Math.sin(6*t);
    for(let j=0;j<26;j++){
      const f=j/26,t=f+1/26;
      line(pine?'#614f39':'#73603c',1+11*(1-f),mid(f),495-466*f,mid(t),495-466*t);
    }
    const forks=pine?17:13;
    for(let j=0;j<forks;j++)for(const side of [-1,1]){
      const t=.04+(.87*j+.68*rand())/forks;
      const x=mid(t),y=495-t*466;
      const length=(.46+.54*rand())*(1-t*t),dx=side*196*length,dy=-(36+85*length)*(.75+.36*rand());
      const k=pine?16:8;
      line('#5e5535',3.4,x,y,x+dx,y+dy);
      for(let i=0;i<=k;i++){
        const p=i/k,a=x+p*dx,b=y+p*dy;
        if(pine){
          for(let n=0;n<10;n++){
            const ang=Math.atan2(dy,dx)+(rand()-.5)*2.57,reach=(10+37*rand())*(1-.4*t);
            const green=['#16514c','#286456','#437756','#639458','#377359','#87a957'][Math.floor(rand()*6)];
            line(green,1.6+rand()*3.6,a,b,a+reach*Math.cos(ang),b+reach*Math.sin(ang));
          }
        }else{
          const angle=Math.atan2(dy,dx)+(i%2?-1:1)*(.55+.74*rand());
          const reach=10+rand()*23,cx=a+reach*Math.cos(angle),cy=b+reach*Math.sin(angle);
          const w=reach*(.33+rand()*.32),lx=w*Math.sin(angle),ly=-w*Math.cos(angle);
          const u=(cx+a)*.5,v=(cy+b)*.5;
          g.fillStyle=['#316153','#537f46','#48784f','#699048','#8ba750','#c8a444'][Math.floor(rand()*6)];
          g.beginPath();g.moveTo(a,b);g.quadraticCurveTo(u+lx,v+ly,cx,cy);
          g.quadraticCurveTo(u-lx,v-ly,a,b);g.fill();
          line('#b3ad6688',1.6,a,b,cx,cy);
        }
      }
    }
  }
  g.translate(512,0);stem(true);
  g.translate(-512,512);stem(false);
  g.translate(512,0);stem(true);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.flipY=false;map.anisotropy=2;
  return map;
}

// Cross sections along a bough retain its droop and its thickness in
// profile. Two heights of the first live branch break up the lower edge.
function foliage(seed,tree){
  const rand=stream(seed),pos=[],uv=[],rgb=[],indices=[];
  function vertex(x,y,z,u,v,light){
    pos.push(x,y,z);uv.push(u,v);rgb.push(light,light,light);
  }
  function strip(i,n){
    indices.push(i,i+n,i+1,i+1,i+n,i+n+1);
  }
  if(tree){
    // Horizontal units are metres; height is normalised to the survey.
    // Nearly constant trunk diameter at eye level matches the .36 m collider.
    const levels=[[-.06,.43],[.025,.36],[.18,.316],[.47,.245],[.75,.13],[.99,.024]];
    const bark=Array.from({length:10},()=>.78+.33*rand());
    for(let j=0;j<levels.length;j++){
      const [y,r]=levels[j];
      for(let i=0;i<=10;i++){
        const a=i*tau/10,u=i%10,b=bark[u];
        if(j&&i)strip(pos.length/3-12,11);
        vertex(Math.sin(a)*r*(.89+.12*b),y,Math.cos(a)*r*(.89+.12*b),
          .012+.046*i,.012+(j%2)*.476,b*(j===0?.32:j===1?.55:.95));
      }
    }
  }
  const count=tree?50:15,crown=seed===47?.22:.34;
  for(let i=0;i<count;i++){
    const f=i/count,a=i*2.4+.51*rand(),s=Math.sin(a),c=Math.cos(a);
    const start=tree?crown+(.99-crown)*f+(rand()-.5)*.042:-.06;
    const l=tree?(2.65-2.45*f)*(.58+.56*rand()):(.19+.66*(1-f))*(.65+.55*rand());
    const fall=tree?(.025-.12*(1-f))*(.36+.94*rand()):.44+.48*f+.29*rand();
    const width=tree?.61*l:.22+rand()*.18,lean=(rand()-.5)*1.17;
    const ox=tree?.5:0,oy=tree&&i%2?.0:.5;
    const near=pos.length/3;
    const value=.61+.36*f+.28*rand();
    for(let j=0;j<=2;j++)for(let k=-1;k<=1;k++){
      const q=j/2,dist=q*l,side=k*width*(j===1?1:.6);
      const y=start+q*fall+(j===1?(tree?-.005:.14):0)
        +(lean*k-Math.abs(k)*.58)*width*(tree?.09:1)*(j===1?1:.55);
      vertex(s*dist+c*side,y,c*dist-s*side,ox+.25+.245*k,oy+.495-.245*j,
        value*(.52+.57*q));
      if(j&&k>=0)strip(near+(j-1)*3+k,3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();return g;
}

export function woodland(atlas,plants,batch,tile){
  const material=new T.MeshLambertMaterial({map:forestTexture(),side:T.DoubleSide,vertexColors:true,alphaTest:.33});
  const rand=stream(1499),pose=new T.Object3D();
  const firs=[foliage(47,true),foliage(811,true)],scrub=foliage(56,false);
  for(const {x,z,height:h} of atlas.trees){
    const i=Math.floor(rand()*2),r=.83+.18*rand()+Math.min(.11,(h-5)*.012);
    pose.position.set(x,heightAt(x,z),z);pose.rotation.set(0,tau*rand(),0);
    pose.scale.set(r,h,r);pose.updateMatrix();
    batch('fir/'+tile(x,z)+'/'+i,firs[i],material,pose.matrix,
      [0xcfd6bd,0xf3eed7,0xc3d2ce,0xf3dbb5][Math.floor(rand()*4)]);
  }
  for(const {x,z,height:h,shade} of plants){
    fitGround(pose,x,z,rand()*tau,.32,.32,.018);
    pose.scale.set(h*(.9+rand()*.4),h,h*(.9+rand()*.4));pose.updateMatrix();
    batch('scrub/'+tile(x,z),scrub,material,pose.matrix,
      shade<.15?0xf9bb71:shade<.55?0xc8d0ad:0xece3bd);
  }
}
