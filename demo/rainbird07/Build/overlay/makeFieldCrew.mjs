// Run node makeFieldCrew.mjs in the merged desktop stage.
// Articulated Y-up parts authored at the existing joint origins in metres.
// Opaque vertex alpha carries the material code for fieldCloth.js.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
const scene=new T.Scene(),paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.76});
const vec=(...p)=>new T.Vector3(...p),sides=[-1,1],half=Math.PI/2;
const {sin,cos,PI,abs,exp,pow,max,min,sqrt}=Math,TAU=2*PI;
const M=(hex,kind)=>hex+kind*0x1000000;
const hide=M(0x674633,1),leather=M(0x402c21,1),black=M(0x1d201f,3);
const iron=M(0x414542,2),steel=M(0x82857d,2),brass=M(0xb49859,2),copper=M(0x86653c,2);
const stitch=0xb4a180;
const dark=(c,k=.76)=>M(new T.Color(c&0xffffff).multiplyScalar(k).getHex(),c>>>24);
const gauss=x=>exp(-x*x);
const signed=(a,p)=>Math.sign(a)*pow(abs(a),p);
let parts=[],frame=new T.Matrix4();
function at(p,r,fn){
  const prev=frame;
  const local=new T.Matrix4().makeRotationFromEuler(new T.Euler(...r,'YXZ')).setPosition(...p);
  frame=frame.clone().multiply(local);fn();frame=prev;
}
function emit(g,c,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  g.deleteAttribute('uv');
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z).applyMatrix4(frame);
  const n=g.attributes.normal,p=g.attributes.position,col=new T.Color(c&0xffffff),rgba=[];
  const surface=c>>>24;
  for(let i=0;i<n.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),light=n.getY(i);
    const wear=.047*sin(73*x+94*y+22*z)*sin(23*x-41*y+18*z)+.043*sin(87*x+204*z+122*y)*cos(79*z-127*y);
    const variation=surface===4?1:.94+light*.12+wear+(g.tint?.[i]||0);
    const a=max(.18,variation);
    rgba.push(a*col.r,a*col.g,a*col.b,1-surface/32);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
  parts.push(g.index?g:mergeVertices(g));
}
// Bake short-range ambient shadow into the joint colours. Each orthographic
// depth pass sees the complete part (including loose straps and hardware).
// A cosine weight rejects the back hemisphere. Detached joints remain free
// to move without dragging the shadow of a rifle or a pack along with them.
function occlusion(geo,name){
  const {position:p,normal:n,color:c}=geo.attributes,indices=geo.index.array;
  const count=p.count,size=224,depth=new Float32Array(size*size);
  const data=()=>new Float32Array(count),u=data(),v=data(),d=data(),ao=data(),total=data();
  const unit=/Sleeve|Cuff/.test(name)?.31:1;
  const samples=24,normal=vec(),offset=vec();
  geo.computeBoundingBox();
  const ext=geo.boundingBox.getSize(vec());ext.y*=unit;
  const factor=(size-4)/ext.length(),center=geo.boundingBox.getCenter(vec());
  for(let k=0;k<samples;k++){
    const h=(k+.5)*2/samples-1,r=sqrt(1-h*h),t=2.39996323*k;
    const w=vec(r*sin(t),h,r*cos(t)),a=vec(cos(t),0,-sin(t)),b=w.clone().cross(a);
    depth.fill(-1e4);
    for(let i=0;i<count;i++){
      offset.fromBufferAttribute(p,i).sub(center);offset.y*=unit;
      u[i]=size*.5+factor*offset.dot(a);
      v[i]=size*.5+factor*offset.dot(b);
      d[i]=offset.dot(w);
    }
    for(let j=0;j<indices.length;j+=3){
      const A=indices[j],B=indices[j+1],C=indices[j+2];
      const x0=u[A],x1=u[B],x2=u[C],y0=v[A],y1=v[B],y2=v[C];
      const left=Math.ceil(min(x0,x1,x2)),right=Math.floor(max(x0,x1,x2));
      const low=Math.ceil(min(y0,y1,y2)),high=Math.floor(max(y0,y1,y2));
      if(left>right||low>high)continue;
      const det=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);
      if(abs(det)<1e-5)continue;
      const nx=(y2-y0)/det,ny=(x0-x2)/det,mx=(y0-y1)/det,my=(x1-x0)/det;
      for(let y=low;y<=high;y++){
        let s=(left-x0)*nx+(y-y0)*ny,f=(left-x0)*mx+(y-y0)*my;
        for(let x=left;x<=right;x++,s+=nx,f+=mx){
          if(s<0||f<0||s+f>1)continue;
          const z=d[A]+s*(d[B]-d[A])+f*(d[C]-d[A]),index=x+size*y;
          if(z>depth[index])depth[index]=z;
        }
      }
    }
    for(let i=0;i<count;i++){
      normal.fromBufferAttribute(n,i);normal.y/=unit;
      const weight=normal.normalize().dot(w);
      if(weight<=0)continue;
      total[i]+=weight;
      const dz=depth[Math.round(v[i])*size+Math.round(u[i])]-d[i];
      if(dz>.00036+.55/factor/weight)ao[i]+=weight*max(0,1-dz/.135);
    }
  }
  for(let i=0;i<count;i++){
    const attenuation=max(.16,1-1.38*ao[i]/max(.01,total[i]));
    c.setXYZ(i,c.getX(i)*attenuation,c.getY(i)*attenuation,c.getZ(i)*attenuation);
  }
}
function finish(name){
  const geo=mergeGeometries(parts),mesh=new T.Mesh(geo,paint);
  // Dirt settles in the rand and at the knee. Bake it before contact
  // shadows, in local space, so it stays put on a falling character.
  if(name==='Boot'||name==='Puttee'){
    const {position:p,color:c,normal:n}=geo.attributes;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const splash=.44+.28*sin(69*x+58*z+47*y)+.13*cos(153*x-178*y)+.15*sin(293*z+166*y);
      const contact=name==='Boot'?gauss((y+.068)/.067):gauss((y+.298)/.082)+gauss(y/.06)*max(0,n.getZ(i));
      const mud=min(.48,max(0,splash-.17)*contact*.64);
      c.setXYZ(i,c.getX(i)*(1-mud)+.125*mud,c.getY(i)*(1-mud)+.091*mud,c.getZ(i)*(1-mud)+.061*mud);
    }
  }
  occlusion(geo,name);mesh.name=name;scene.add(mesh);parts=[];
  console.log(name,geo.attributes.position.count,'vertices',geo.index.count/3,'triangles');
}
function pad(c,x,y,z,w,h,d,r=0,...angles){
  emit(r>.00095?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z,...angles);
}
function oval(c,x,y,z,w,h,d,...angles){
  emit(new T.SphereGeometry(1,14,8).scale(w,h,d),c,x,y,z,...angles);
}
function pin(c,x,y,z,r,h,...angles){
  // Sub-centimetre studs occupy a handful of pixels even at arm’s length.
  emit(new T.CylinderGeometry(r,r,h,r<.005?7:r<.01?10:16),c,x,y,z,...angles);
}
function line(c,r,...path){
  const loop=path.at(-1)===path[0];
  const points=loop?path.slice(0,-1):path;
  emit(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>vec(...p)),loop),max(3,Math.ceil(points.length*1.5)),r,r<.002?4:5,loop),c);
}
function ring(c,r,n,fn){
  const path=Array.from({length:n},(_,j)=>fn(TAU*j/n));line(c,r,...path,path[0]);
}
function torus(c,x,y,z,r,w,rx=0,ry=0,rz=0){
  emit(new T.TorusGeometry(r,w,7,26),c,x,y,z,rx,ry,rz);
}
function surface(pos,idx,tint){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);
  g.computeVertexNormals();g.tint=tint;return g;
}
// Superelliptic tailoring sections. Make separate, flat cap normals to keep
// the shoulder, boot and chin curves smooth right out to their rolled edge.
function loft(c,rows,power=.84,n=20,warp){
  const pos=[],idx=[],tint=[];
  rows.forEach(([y,w,d,z=0,tilt=0,cx=0],i)=>{
    for(let j=0;j<n;j++){
      const a=j*TAU/n,x=w*signed(sin(a),power),v=d*signed(cos(a),power);
      const p={x:x+cx,y:y+x*tilt,z:z+v,light:0};
      warp?.(p,a,i,y);
      pos.push(p.x,p.y,p.z);tint.push(p.light);
      const k=i*n+j,l=i*n+(j+1)%n;
      if(i)idx.push(k-n,l-n,k,l-n,l,k);
    }
  });
  for(const end of [0,1]){
    const from=end*(rows.length-1)*n,top=pos.length/3;
    pos.push(...pos.slice(from*3,(from+n)*3));tint.push(...tint.slice(from,from+n));
    for(let i=1;i<n-1;i++)idx.push(top,top+i+1-end,top+i+end);
  }
  emit(surface(pos,idx,tint),c);
}
// Subdivide a fitted pattern in the seam direction, then press diagonal
// folds into the material. Depth, pitch and compression vary along a limb.
function fabric(c,rows,depth,frequency,seed,power=.9,n=22,steps=2){
  const cuts=[];
  for(let i=0;i<rows.length-1;i++){
    const a=rows[i],b=rows[i+1];
    for(let j=0;j<steps;j++){
      const u=j/steps;
      cuts.push(Array.from({length:6},(_,k)=>(a[k]||0)*(1-u)+(b[k]||0)*u));
    }
  }
  cuts.push(rows.at(-1));
  loft(c,cuts,power,n,(p,a,i,y)=>{
    const t=i/(cuts.length-1),flow=sin(a*3+y*6+seed),bias=cos(2*a+seed);
    const wave=frequency*y+seed+1.28*sin(2*a+t*8)+1.63*sin(a+.9);
    const peak=sin(wave)*.6+cos(wave*1.71+flow*1.5)*.32;
    const crease=gauss(3.1*(sin(wave)-.54));
    const f=depth*(.38+.64*abs(bias))*(.34*flow+peak-.77*crease+.22*cos(a*7+seed+y*4));
    p.x+=sin(a)*f;p.z+=cos(a)*f;
    p.y+=depth*(.67*sin(a*2+t*7)+.43*cos(a*4+seed))*sin(PI*t);
    p.light=.15*peak-.21*crease+.049*flow;
  });
}
// Cut a flat strap with raised edge stitching along the curved jacket.
function webbing(c,width,path,stitches=true){
  const curve=new T.CatmullRomCurve3(path.map(p=>vec(...p))),rows=path.length*3;
  const bands=[],idx=[],tint=[],seams=[[],[]];
  for(let i=0;i<=rows;i++){
    const v=curve.getPoint(i/rows),d=curve.getTangent(i/rows);
    const side=vec(1,0,0).addScaledVector(d,-d.x).normalize(),normal=side.clone().cross(d);
    const shape=[[-.5,-.004],[-.5,.001],[-.425,.004],[.425,.004],[.5,.001],[.5,-.004],[-.5,-.004]];
    for(let j=0;j<shape.length;j++){
      const [s,h]=shape[j];
      const p=v.clone().addScaledVector(side,width*s).addScaledVector(normal,h);
      bands.push(...p.toArray());tint.push(j===2||j===3?.08:-.24);
      if(i&&j){
        const k=i*shape.length+j;
        idx.push(k-8,k-7,k,k-8,k,k-1);
      }
      if(j===2||j===3)seams[j-2].push(p.toArray());
    }
  }
  emit(surface(bands,idx,tint),c);
  if(stitches)for(const seam of seams)line(dark(c,1.46),.00078,...seam.filter((_,i)=>i%2===0));
}
function keeper(x,y,z,w,h,angle=0){
  at([x,y,z],[0,angle,0],()=>{
    const a=w*.5,b=h*.5;
    for(const s of sides){
      pad(copper,s*a,0,0,.0048,h,.005,.001);
      pad(brass,0,s*b,0,w+.0048,.005,.005,.001);
    }
    pad(copper,0,0,.002,w,.004,.005,.001);
    pin(brass,0,-.005,.004,.0018,.016,.23);
  });
}
const nylon=hex=>M(hex,7),coat=hex=>M(hex,8),plastic=hex=>M(hex,3);
const ripstop=hex=>M(hex,9);
const graphite=plastic(0x292d2c),rubber=plastic(0x1b1e1e);
function fastener(x,y,z,r=.003){
  pin(iron,x,y,z,r,.002,half);pin(black,x,y,z+.0012,r*.48,.0007,half);
}
function patch(c,points,spacing=.002){
  for(let i=0;i<points.length-1;i++){
    const p=vec(...points[i]),q=vec(...points[i+1]),n=max(1,Math.round(p.distanceTo(q)/spacing));
    const m=q.clone().sub(p).multiplyScalar(1/n);
    for(let j=0;j<n;j+=2){
      const a=p.clone().addScaledVector(m,j+.5);
      emit(new T.CylinderGeometry(.00053,.00053,m.length(),4,1,true).applyQuaternion(
        new T.Quaternion().setFromUnitVectors(vec(0,1,0),m.clone().normalize())),c,...a.toArray());
    }
  }
}
// Curved panel whose columns follow the form below. Separate strips let
// the soft goggle seal, stiff frame and polarised glass overlap naturally.
function panel(c,n,m,point){
  const pos=[],idx=[],tint=[];
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    pos.push(...point(i/n,j/m));tint.push(0);
    const k=i+j*(n+1);
    if(i&&j)idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
  }
  emit(surface(pos,idx,tint),c);
}
for(const enemy of [false,true]){
  const name=enemy?'sentinel':'patrol',sign=enemy?-1:1;
  const cloth=enemy?0x545657:0x5b624e,shade=enemy?0x353b3c:0x383f33,hem=enemy?0x75736b:0x797d65;
  const web=nylon(enemy?0x606362:0x8a7959),edge=nylon(enemy?0x838276:0xa69877);
  const band=enemy?0x95412d:0xbeb691,shell=coat(enemy?0x373f42:0x565e4d);
  const trim=enemy?0x293034:0x3a4035,mask=enemy?0x303333:0x272d29;
  const mount=coat(enemy?0x4f5553:0x6b6a53),strap=nylon(enemy?0x3f4241:0x565743);
  // Short stretch hood. The bridge projects well past the lower jaw and
  // tension lines radiate outward from the cheekbones and folds at the chin.
  fabric(mask,[[-.045,.066,.069,-.006],[-.019,.065,.075,-.006],[-.002,.057,.086,.006],
    [.021,.065,.099,.004],[.05,.072,.102,.003],[.076,.078,.104,.003],
    [.11,.082,.103],[.158,.089,.1],[.216,.079,.095]],.0035,125,2,.96,34,3);
  loft(mask,[[-.014,.049,.058,.022],[-.002,.055,.069,.032],[.02,.067,.074,.032],
    [.041,.069,.077,.032],[.064,.076,.077,.035],[.081,.075,.069,.035],
    [.108,.077,.069,.028],[.14,.07,.059,.029]],.94,32,
    (p,a)=>{p.z+=gauss(p.x/.022)*gauss((p.y-.082)/.032)*.019;});
  // A panel cut on the bias follows the nasal bridge, the cheekbones and
  // the angle of the jaw. Darts open out near the ears, away from the nose.
  function face(x,t){
    const u=abs(x),y=-.006+t*.114+.013*u**1.6;
    const z=.106+.008*t-.046*u**2.45-.009*(1-t)**3;
    const nose=.023*gauss(x/.268)*gauss((t-.778)*5.15);
    const mouth=.005*gauss(x/.46)*gauss((t-.39)*6);
    const cheek=.007*gauss((u-.61)*5.4)*gauss((t-.655)*5);
    const v=t+.079*cos(x*3.65)-.104*u+.024*sin(x*5.7);
    const pleat=.0057*gauss((v-.231)*18)-.0034*gauss((v-.303)*26)
      +.0046*gauss((v-.434)*19)-.003*gauss((v-.499)*25)
      +.0036*gauss((v-.588)*24);
    return [x*(.053+.035*t**.8),y,
      z+nose+mouth+cheek+.006+pleat*(.54+.48*u)+.001*sin(x*14-7*t)];
  }
  panel(dark(mask,1.46),39,39,(s,t)=>face(2*s-1,t));
  for(const s of sides){
    const seam=Array.from({length:14},(_,i)=>{
      const t=i/13,p=face(s*(.72-.18*sin(PI*t)),.065+.73*t);
      p[2]+=.0015;return p;
    });
    line(dark(mask,1.03),.0018,...seam);
    line(dark(mask,1.95),.00075,...seam.map(([x,y,z])=>[x-.002*s,y,z+.0002]));
    // Small laser-cut vents gather only on the muzzle panel.
    for(let i=0;i<4;i++)for(let j=0;j<3;j++){
      const x=s*(.064+.101*i+.034*(j%2)),t=.412+.056*j+.05*abs(x);
      const p=face(x,t);
      emit(new T.CircleGeometry(.00155,6),rubber,p[0],p[1],p[2]+.001,-.06,x*.6);
    }
  }
  // The glass is its own curved sheet. Keep the contact seal continuous
  // across the bridge even when the ballistic lens has separate surrounds.
  function visor(u,t,offset){
    const x=(u*2-1),a=abs(x),bend=1.104*x;
    const lower=.075+.029*gauss(x/.193)+.012*a**3.8;
    const upper=.139-.005*a*a-.009*a**5+.002*gauss((a-.48)*5);
    const crown=.0045*(1-(2*t-1)**2);
    return [.102*sin(bend),lower+t*(upper-lower),
      .126-.075*(1-cos(bend))+crown+offset+.0019*cos(x*3.9)];
  }
  const layers=[[rubber,1.13,1.44,-.013],[graphite,1.092,1.33,-.008],
    [dark(mount,.91),1.062,1.235,-.004],[rubber,1.026,1.13,.0003]];
  for(const [c,w,h,o] of layers)panel(c,36,6,(s,t)=>visor((s-.5)*w+.5,(t-.5)*h+.5,o));
  panel(M(enemy?0x57371f:0x172c34,4),48,12,(s,t)=>visor(s,t,.001));
  for(const t of [0,1]){
    const path=Array.from({length:33},(_,i)=>visor(i/32,t,.001));
    line(black,.0028,...path);
    line(dark(mount,1.34),.0011,...path.map(([x,y,z])=>[x,y+(t?.0047:-.0047),z-.0008]));
  }
  // The upper gasket turns inward below the brow. The front roll follows
  // the lens curvature while the two return faces close off the temples.
  function brow(u,t,lift=0){
    const p=visor((u-.5)*1.075+.5,1.01+.132*t,.002+lift);
    p[2]+=.005*sin(PI*t)-.004*t*t;
    return p;
  }
  panel(mount,36,5,brow);
  line(dark(mount,1.47),.0017,...Array.from({length:28},(_,i)=>brow(i/27,.375)));
  for(const s of sides){
    panel(graphite,4,7,(u,t)=>visor(.5+s*(.503+.072*(s>0?u:1-u)),t,.002-.008*(s>0?u:1-u)));
  }
  if(!enemy){
    // Separate angled central protector, and raised lower air vents.
    panel(graphite,8,10,(u,t)=>visor(.5+(.109-.078*t)*(u-.5),t,.005));
    for(const s of sides){
      line(dark(mount,.92),.0019, ...Array.from({length:8},(_,i)=>{
        const t=i/7;return visor(.5+(.11-t*.078)*s*.5,t,.005);
      }));
      for(let i=0;i<6;i++){
        const u=.5+s*(.143+.051*i);
        at(visor(u,-.104,.002),[0,(u-.5)*1.66,0],()=>pad(black,0,0,0,.006,.0026,.002));
      }
    }
  }
  for(const s of sides){
    at([s*.093,.107,.078],[0,s*1.14,0],()=>{
      pad(graphite,0,0,0,.038,.061,.015,.007);
      pad(shell,0,.001,.008,.023,.046,.006,.003);
      for(const y of [-.011,0,.011])pad(black,0,y,.011,.016,.003,.002);
    });
    line(strap,.009,[s*.095,.104,.064],[s*.087,.106,.02],[s*.089,.107,-.026],[s*.054,.1,-.08]);
  }
  // High-cut aramid shell. The rim scoops out around the communication cups
  // and drops down the nape. The shroud and rails are not painted-on panels.
  const rim=a=>.152-.047*max(0,-cos(a))+.004*sin(a)**2;
  function dome(a,h,offset=0){
    const f=h*half,w=.118*cos(f)+offset;
    return [w*sin(a),rim(a)+( .263-rim(a))*sin(f),w*1.168*cos(a)-.012];
  }
  const shellRows=Array.from({length:20},(_,i)=>{
    const h=i/19*.982;
    return [h,.118*cos(h*half),.13782*cos(h*half),-.012];
  });
  loft(shell,shellRows,1,52,(p,a,i)=>{p.y=dome(a,i/19)[1];});
  ring(black,.0044,52,a=>dome(a,0));
  ring(mount,.0026,52,a=>dome(a,.019,.0006));
  // The field cover is pulled under the rail at the temples and tucked
  // behind the battery at the nape. Shape the folds along the actual dome
  // normal so the cloth stays proud even near the pole.
  const fly=ripstop(enemy?0x71746d:0x828262);
  function cover(a,t,extra=0){
    const bottom=.239-.13*max(0,-cos(a))**3+.018*sin(a*4+.4);
    const h=bottom+(.995-bottom)*t;
    const pull=a+.116*t+.03*sin(6*a+4*t);
    const slack=(1-t)**1.45*(.0028*cos(13*pull)+.0015*sin(9*pull+2*t)
      +.0012*cos(22*pull)-.0025*gauss(4*sin(6*pull)));
    const extent=.0062+slack+extra;
    const p=dome(a,h,extent*cos(h*half));
    p[1]+=extent*sin(h*half);
    return p;
  }
  panel(fly,68,11,(u,t)=>cover(TAU*u,t));
  // Crown button traps all six folded seams below the fabric cap.
  oval(dark(fly,.71),0,.268,-.012,.017,.0038,.018);
  ring(strap,.0032,54,a=>cover(a,.005));
  ring(dark(web,1.08),.0011,54,a=>cover(a,.036,.0006));
  for(const s of sides){
    // Flat-felled seam, directional ID panel and cords secured at the rails.
    for(const a of [.43,1.82,2.65]){
      const edge=(u,t)=>cover(s*(a+.072*t+(s>0?u:1-u)*.091),t*.921,.0016);
      panel(strap,2,9,edge);
      line(dark(hem,1.12),.001,...Array.from({length:10},(_,i)=>edge(.5,i/9)));
    }
    const patchPoint=(u,v,lift)=>cover(s*(1.032+(s>0?u:1-u)*.626),.093+v*.338,lift);
    panel(trim,12,4,(u,v)=>patchPoint(u,v,.0026));
    panel(strap,10,4,(u,v)=>patchPoint(.06+.88*u,.086+.828*v,.0036));
    for(let i=0;i<3;i++)panel(band,2,3,(u,v)=>patchPoint(.238+.205*i+.092*u+s*.087*v,.21+.58*v,.0047));
    const cinch=Array.from({length:16},(_,i)=>cover(s*(.536+1.896*i/15),.051+.019*sin(i*.67),.0023));
    line(black,.0025,[s*.061,.184,.111],...cinch,[s*.064,.14,-.132]);
    // Flexible bungee cords to the front equipment bracket.
    line(black,.0022,[s*.029,.196,.122],[s*.056,.193,.11],[s*.089,.188,.073],[s*.107,.171,.047]);
    const atRail=(a,h,offset=0)=>dome(s*a,h,offset);
    panel(black,24,3,(u,t)=>atRail(.76+(s>0?u:1-u)*1.56,.027+t*.163,.004));
    for(const h of [.022,.177]){
      line(mount,.0039,...Array.from({length:19},(_,i)=>atRail(.76+i*1.56/18,h,.006)));
    }
    for(let i=0;i<14;i++){
      const a=.802+i*.112;
      at(atRail(a,.099,.006),[-.146,s*a,0],()=>{
        pad(mount,0,0,0,.009,.022,.007,.002);
        if([0,5,12].includes(i))fastener(0,0,.004,.004);
      });
    }
    // Fitted comms headset with sprung wire supports.
    at([s*.098,.087,-.008],[0,s*half,0],()=>{
      oval(rubber,0,0,0,.044,.058,.022);
      pad(graphite,0,0,.012,.075,.104,.02,.009);
      oval(shell,0,0,.019,.037,.05,.016);
      pad(mount,0,0,.029,.049,.067,.013,.006);
      pad(graphite,0,.007,.037,.039,.045,.004,.002);
      for(let j=0;j<4;j++)pad(iron,0,.02-j*.009,.04,.029,.003,.002);
      for(const v of sides){
        fastener(v*.016,-.023,.037,.0027);
        line(iron,.0024,[v*.012,.084,.024],[v*.029,.063,.023],[v*.035,.012,.022],[v*.032,-.009,.019]);
      }
      pad(graphite,0,.076,.026,.042,.027,.014,.005);
      pin(steel,0,.076,.034,.006,.004,half);
    });
    line(strap,.0054,[s*.081,.145,.071],[s*.084,.079,.059],[s*.07,.031,.061],[s*.042,.002,.084]);
    line(strap,.005,[s*.071,.023,.057],[s*.077,.03,-.033],[s*.088,.099,-.069]);
    at([s*.081,.06,.064],[-.34,s*1.17,0],()=>keeper(0,0,0,.014,.015));
  }
  at([0,.193,.116],[-.34,0,0],()=>{
    pad(mount,0,0,0,.069,.071,.013,.006);
    pad(black,0,0,.007,.043,.05,.004,.002);
    for(const s of sides){
      pad(iron,s*.021,.002,.011,.007,.051,.007,.002);
      fastener(s*.027,-.025,.009,.003);
    }
    for(const y of [-.019,.019])pad(steel,0,y,.012,.044,.009,.007,.002);
    fastener(0,.029,.008,.003);
    pad(iron,0,-.006,.013,.022,.017,.01,.003);
    pad(black,0,-.005,.019,.012,.007,.002);
  });
  line(black,.0048,[-sign*.128,.067,.01],[-sign*.119,.045,.047],[-sign*.107,.04,.087],
    [-sign*.078,.033,.116],[-sign*.034,.031,.12]);
  oval(black,-sign*.026,.031,.124,.025,.013,.013,.09,.18*sign);
  for(let i=-1;i<=1;i++)pad(iron,-sign*.026+i*.006,.031,.136,.002,.013,.002);
  // Directional helmet lamp and soft rear counterweight.
  at([sign*.111,.174,-.006],[0,sign*half,.038],()=>{
    pad(black,0,0,.016,.062,.032,.024,.008);
    pin(graphite,0,.004,.035,.014,.078,0,0,half);
    pin(mount,-sign*.026,.004,.035,.016,.027,0,0,half);
    pin(iron,-sign*.041,.004,.035,.017,.005,0,0,half);
    pin(M(0x546266,4),-sign*.044,.004,.035,.012,.003,0,0,half);
  });
  // Battery cover and rear retaining strap.
  at([0,.146,-.142],[.22,0,0],()=>{
    pad(graphite,0,0,0,.109,.049,.025,.008);
    pad(shell,0,0,-.012,.092,.037,.011,.004);
    for(const s of sides)pad(strap,s*.03,0,-.017,.013,.054,.007,.003);
  });
  // The two silhouettes must read differently at a distance. A raised,
  // folded dual optic identifies the crew, the opposing sentry wears an
  // abbreviated helmet cover with a rigid side marker and counterweight.
  if(!enemy){
    const olive=coat(0x535743),caseBlack=plastic(0x252a29),steelBlue=M(0x565f60,6);
    at([0,.199,.134],[-.18,0,0],()=>{
      pad(graphite,0,0,0,.042,.038,.023,.005);
      pad(steelBlue,0,.013,.014,.032,.039,.014,.004);
      pin(rubber,0,.021,.018,.014,.06,0,0,half);
      for(const side of sides)pin(iron,side*.03,.021,.018,.009,.004,0,0,half);
    });
    at([0,.222,.147],[.67,0,0],()=>{
      pad(graphite,0,.019,0,.035,.066,.025,.005);
      pad(olive,0,.027,.014,.02,.048,.009,.003);
      for(const s of sides)pad(steelBlue,s*.014,.023,.013,.004,.036,.004);
    });
    pad(olive,0,.246,.137,.084,.023,.031,.009);
    pad(caseBlack,0,.254,.133,.031,.024,.041,.005);
    pin(steelBlue,0,.266,.145,.006,.005);
    for(const s of sides){
      at([s*.043,.249,.142],[-.3,s*.126,0],()=>{
        // Concentric dark field stops sit inside a hard, knurled rubber lip.
        pin(caseBlack,0,0,-.004,.024,.077,half);
        pin(olive,0,0,.003,.027,.042,half);
        pin(graphite,0,0,-.034,.025,.018,half);
        pin(rubber,0,0,-.047,.028,.012,half);
        pin(steelBlue,0,0,.026,.025,.006,half);
        pin(caseBlack,0,0,.037,.026,.019,half);
        for(let i=0;i<20;i++){
          const a=TAU*i/20;
          pad(graphite,.026*sin(a),.026*cos(a),.037,.0035,.0036,.016,0,0,0,-a);
        }
        pin(dark(mount,.86),0,0,.047,.026,.004,half);
        pin(rubber,0,0,.049,.023,.003,half);
        emit(new T.SphereGeometry(1,16,6).scale(.018,.018,.0036),
          M(0x195456,4),0,0,.05);
        torus(steelBlue,0,0,.051,.019,.0011);
        pad(graphite,0,.024,-.008,.018,.011,.035,.005);
        pin(iron,s*.025,0,-.006,.009,.012,0,0,half);
        pin(caseBlack,s*.032,0,-.006,.0065,.003,0,0,half);
      });
      line(black,.0027,[s*.066,.239,.134],[s*.092,.202,.116],[s*.107,.177,.061],[s*.108,.168,.042]);
    }
  }else{
    // Sew the opposing team tabs directly to the cover above the brow.
    for(const s of sides){
      panel(dark(strap,1.24),11,5,(u,t)=>cover(s*(.54+.43*(s>0?u:1-u)),.107+.31*t,.0029));
      for(const v of [.176,.263]){
        line(dark(band,.84),.0027,...Array.from({length:8},(_,i)=>cover(s*(.57+i*.05),v+.012*i,.0046)));
      }
      line(graphite,.003,[s*.02,.211,.127],[s*.069,.205,.087],[s*.091,.181,.073]);
    }
  }
  for(const s of sides){
    at([s*.098,.087,-.008],[0,s*half,0],()=>{
      // Sculpted outer headset bail, pivot pins and a lower volume dial.
      line(black,.0038,[-.023,.052,.029],[-.03,.019,.031],[-.027,-.024,.028],
        [-.009,-.038,.026],[.022,-.025,.028],[.032,.013,.029],[.022,.054,.029]);
      pin(black,0,-.022,.037,.011,.006,half);
      pin(iron,0,-.022,.041,.008,.003,half);
      pad(graphite,0,-.022,.044,.003,.012,.003,0,0,0,-.25*s);
      for(const x of [-.029,.029])pin(iron,x,.013,.033,.005,.008,half);
    });
    line(black,.0022,[s*.109,.075,-.043],[s*.125,.114,-.058],[s*.111,.137,-.064],[s*.105,.156,-.078]);
  }
  finish(name+'Head');
  // Curved utility pouches. A sewn gusset, binding, double web flap and
  // cinched shock cord sit over the soft shell instead of a square box.
  function pouch(c,w,h,d){
    const hw=w/2,hh=h/2,hz=d/2;
    loft(c,[[-hh,hw*.75,hz*.76],[-hh*.87,hw,hz],[-hh*.26,hw*.96,hz*.94],
      [hh*.32,hw*.98,hz],[hh*.88,hw*.945,hz],[hh,hw*.78,hz*.84]],.48,16,
      (p,a)=>{p.z+=.0018*sin(a*5+p.y*52);p.light=.081*cos(a*6+p.y*9);});
    for(const s of sides){
      line(dark(c,1.23),.00135,[s*hw*.83,-hh*.76,hz*.74],
        [s*hw*.92,0,hz*.73],[s*hw*.81,hh*.89,hz*.72]);
    }
    const tab=dark(c,.84);
    loft(tab,[[.05*hh,.89*hw,hz],[.15*hh,hw*1.02,hz+.004],[.79*hh,hw*1.04,hz+.003],
      [hh*1.01,.95*hw,hz],[hh*1.04,hw*.78,hz*.7]],.46,16,
      (p,a)=>{p.y-=.009*cos(a)*gauss(p.x/.025);});
    line(dark(c,1.26),.0014,[-hw*.84,.12*hh,hz],[0,.11*hh-.007,hz+.004],[hw*.84,.12*hh,hz]);
    pad(dark(c,.76),0,-hh*.04,hz+.005,.021,h*.52,.006,.002);
    pad(graphite,0,-hh*.13,hz+.01,.029,.021,.008,.003);
    pad(c,0,-hh*.13,hz+.015,.019,.01,.003,.001);
  }
  // Padded battle belt, double-lock buckle and quick-release side kits.
  fabric(cloth,[[-.099,.16,.117],[-.091,.178,.123],[-.041,.18,.121],
    [-.009,.175,.122],[.021,.167,.116],[.059,.163,.115],[.091,.157,.113]],.006,114,2,.85,24,3);
  loft(trim,[[.018,.171,.123],[.026,.179,.129],[.087,.17,.124],[.098,.164,.121]]);
  loft(black,[[.033,.181,.132],[.085,.173,.128]]);
  loft(strap,[[.041,.182,.134],[.079,.176,.13]]);
  for(const y of [.041,.08])ring(trim,.0018,28,a=>[(y<.06?.183:.175)*signed(sin(a),.84),y,(y<.06?.134:.13)*signed(cos(a),.84)]);
  pad(graphite,0,.059,.139,.072,.047,.014,.005);
  pad(iron,0,.059,.147,.037,.032,.008,.002);
  for(const s of sides){
    pad(strap,s*.045,.06,.13,.014,.057,.016,.003);
    pad(black,s*.021,.059,.15,.008,.01,.004);
    for(let i=0;i<3;i++){
      at([s*(.073+i*.033),.06,.125-i*.018],[0,s*(.31+.26*i),0],()=>{
        pad(dark(strap,1.17),0,0,0,.014,.056,.009,.003);
      });
    }
    at([s*.167,.017,.071],[.061,s*1.03,-s*.04],()=>pouch(dark(web,.86),.089,.13,.062));
    at([s*.164,.033,-.082],[0,s*2.19,s*.142],()=>pouch(strap,.093,.107,.068));
  }
  at([0,.035,-.137],[.1,PI,0],()=>firstAid(web));
  finish(name+'Belt');
  // The shoulder seam turns forward; the waist is drawn in with several
  // diagonal compression folds before the jacket meets the web belt.
  fabric(cloth,[[.062,.149,.106],[.098,.159,.118],[.115,.167,.123],[.127,.174,.131],
    [.15,.166,.119],[.183,.158,.116],[.225,.16,.116],[.268,.174,.123,.005],
    [.315,.178,.126,.006],[.352,.19,.13,.008],[.408,.199,.124,.008],
    [.446,.207,.115,.004],[.483,.198,.105],[.504,.166,.092],[.521,.112,.08]],.0098,87,.16,.91,32,3);
  // Keep the neck narrower than the jaw. The high seam runs from under
  // the left ear to the right collarbone, with folds fanning out below.
  const wrap=enemy?0x414444:0x525540;
  fabric(dark(wrap,.8),[[.441,.08,.076,.032],[.456,.101,.082,.024],
    [.479,.112,.096,.019],[.494,.106,.105,.014],[.513,.092,.097,.012],
    [.532,.089,.089,.012],[.553,.078,.086,.01],[.571,.075,.08,.008]],
    .0068,143,2.61,.92,32,4);
  function gaiter(u,v){
    const a=TAU*(u-.5),w=sin(a),f=cos(a),front=max(f,0);
    const knot=.61*gauss((a+.74)/.57);
    const tension=sin(5*a+.9)+.55*sin(8*a+v);
    const rise=.13*v+.015*front-.012*w+.015*tension*(v-.4);
    const y=.446+rise-.031*front*front+.012*sin(3*a+1.2);
    const s=v+.116*sin(a*1.9)-.046*cos(4*a+v)+.09*v*w;
    const wrinkle=.009*gauss((s-.13)*15)-.007*gauss((s-.21)*18)
      +.011*gauss((s-.34)*13)-.004*gauss((s-.41)*23)
      +.012*gauss((s-.526)*16)+.01*gauss((s-.741)*11)
      -.004*gauss((s-.825)*20)+.004*gauss((s-.956)*27);
    const r=.111-.026*v+.004*tension+wrinkle*(.84+knot);
    return [r*w,y,.019+(.007+.012*(1-v)+r)*f+.012*(1-v)*front**4];
  }
  panel(wrap,42,27,gaiter);
  for(const v of [.995,.96]){
    line(v>.99?dark(wrap,.69):dark(wrap,1.56),v>.99?.0019:.00091,
      ...Array.from({length:39},(_,j)=>gaiter(j/38,v)));
  }
  for(const s of sides){
    // Stand collar with a single zipper running along each outer hem.
    const path=[[s*.042,.438,.133],[s*.089,.458,.11],[s*.113,.478,.061],
      [s*.118,.489,-.006],[s*.094,.505,-.066],[s*.051,.503,-.095]];
    webbing(dark(cloth,1.06),.036,path);
    line(dark(hem,.94),.002,...path);
    pad(trim,s*.096,.466,.107,.022,.018,.012,.002,.065,.46*s,.34*s);
  }
  // Shaped plate carrier. The taper gives the shoulder and armpit regions
  // clearance, and the bound edging follows the cut corners on the chest.
  const carrier=nylon(enemy?0x43494b:0x55583f);
  loft(black,[[.13,.163,.142],[.139,.183,.15],[.26,.19,.152],[.298,.171,.15]],.77,26);
  for(let j=0;j<3;j++){
    const y=.146+j*.045;
    loft(carrier,[[y,.189,.154],[y+.031,.189,.156]],.76,26);
    for(const s of sides){
      pad(dark(strap,1.35),s*.186,y+.015,-.007,.012,.034,.046,.004);
    }
  }
  at([0,0,.132],[0,0,0],()=>{
    const shape=[[.117,.139,.024],[.124,.159,.034],[.151,.166,.038],
      [.296,.167,.038],[.35,.15,.037],[.394,.121,.032],[.444,.103,.026],[.457,.086,.021]];
    loft(trim,shape,.38,24);
    loft(carrier,shape.map(([y,w,d])=>[y+.002,w*.96,d,.007]),.39,24);
    for(const s of sides){
      line(strap,.004,...shape.map(([y,x,d])=>[s*x*.956,y,d*.8+.006]));
      line(dark(web,1.19),.0012,...shape.map(([y,x,d])=>[s*x*.895,y,d*.91+.006]));
    }
    // Individually stitched horizontal web channels, with seams and slots.
    for(let j=0;j<4;j++){
      const y=.27+.038*j,slots=j>1?3:4;
      for(let i=-slots;i<slots;i++){
        const x=(i+.5)*.0345,z=.047-.013*(x/.145)**4-.0026*j;
        pad(strap,x,y,z,.036,.024,.007,.002,0,x*.85);
        pad(dark(strap,1.31),x-.015,y,z+.004,.002,.025,.002);
      }
    }
    pad(dark(carrier,.54),0,.411,.036,.155,.042,.012,.004);
    pad(dark(strap,1.2),0,.411,.043,.134,.034,.006,.002);
    for(let i=0;i<3;i++)pad(band,-.047+i*.013,.41,.047,.006,.02,.002,0,0,0,-.37);
    // Abstract embroidered unit recognition chevrons.
    for(const s of sides)pad(trim,.021+s*.012,.412,.047,.031,.006,.002,0,0,0,s*.36);
    for(const y of [.397,.425])patch(dark(edge),[[-.06,y,.047],[.06,y,.047]],.0032);
    for(let i=-1;i<=1;i++){
      at([i*.089,.199,.066-.008*i*i],[-.068,i*.164,-i*.024],()=>{
        const pouchTone=dark(web,i===0?1.06:.89);
        // Elastic magazine sleeves with individual pull loops and retainers.
        pad(graphite,0,.055,0,.071,.111,.033,.004);
        for(let j=0;j<3;j++)pad(iron,0,.098-j*.009,0,.076,.004,.036,.001);
        loft(pouchTone,[[-.073,.034,.021],[-.066,.041,.026],[-.011,.04,.024],
          [.04,.041,.026],[.06,.04,.024]],.37,18,(p,a)=>{p.z+=.0015*sin(a*4+p.y*94);});
        for(const s of sides){
          line(dark(web,1.41),.0013,[s*.035,-.063,.021],[s*.036,.008,.021],[s*.036,.056,.021]);
          line(black,.0022,[s*.025,.05,.027],[s*.016,.099,.02],[s*.01,.113,.013],[s*.009,.113,-.016],[s*.017,.044,-.027]);
        }
        pad(trim,0,.107,.004,.027,.022,.043,.004);
        pad(hem,0,.106,.026,.016,.008,.002);
        for(const y of [-.04,-.003,.034]){
          pad(dark(pouchTone,.76),0,y,.026,.081,.024,.006,.002);
          for(const s of sides)pad(pouchTone,s*.029,y,.03,.004,.023,.002);
        }
        patch(dark(edge),[[-.031,.056,.027],[.031,.056,.027]],.003);
      });
    }
  });
  for(const s of sides){
    // Cushioned shoulder inserts fill the arched harness.
    oval(trim,s*.133,.483,.005,.048,.043,.087);
    webbing(strap,.065,[[s*.132,.337,.143],[s*.122,.402,.13],[s*.119,.464,.112],
      [s*.13,.506,.069],[s*.134,.525,.026],[s*.137,.524,-.028],
      [s*.144,.489,-.078],[s*.146,.414,-.103],[s*.138,.319,-.119]]);
    at([s*.125,.43,.13],[-.32,s*.21,-s*.11],()=>{
      pad(trim,0,0,0,.072,.108,.024,.011);
      pad(black,0,-.002,.014,.064,.054,.014,.005);
      pad(strap,0,.002,.021,.041,.018,.006,.002);
      for(const y of [-.034,.032])pad(web,0,y,.015,.06,.015,.013,.003);
    });
    // Shoulder panels clear of the pivot with a short pull loop.
    line(dark(strap),.005,[s*.152,.51,.023],[s*.181,.509,-.005],[s*.186,.481,-.039]);
  }
  // Hand microphone and coiled lead, attached to the carrier.
  at([-.128,.348,.179],[-.145,-.28,.16],()=>{
    pad(black,0,0,0,.065,.084,.038,.013);
    pad(graphite,0,.002,.016,.061,.07,.015,.006);
    for(let i=0;i<6;i++)pad(black,0,.02-.008*i,.024,.043,.004,.004,.001);
    fastener(-.019,.028,.023,.0027);
    pad(iron,-.033,0,0,.008,.046,.022,.003);
  });
  line(black,.005,[-.127,.382,.185],[-.163,.443,.146],[-.157,.507,.083],[-.148,.526,.029]);
  const coil=[];
  for(let i=0;i<=32;i++){
    const t=i/32,a=t*TAU*6;
    coil.push([-.132-.062*t+.004*sin(a),.309-.08*t,.188-.082*t*t+.004*cos(a)]);
  }
  line(black,.0021,...coil,[-.184,.226,.077],[-.164,.225,.065]);
  at([-.177,.225,.071],[0,-1.16,0],()=>{
    pad(strap,0,0,0,.033,.026,.016,.004);
    pin(graphite,0,0,.009,.008,.009,half);
  });
  // Low-profile map board clipped onto the upper webbing. The different
  // closure hardware and parallel hinges read clearly against the textile.
  at([.008,.35,.191],[-.135,.025,.006],()=>{
    pad(black,0,0,0,.144,.078,.014,.006);
    pad(dark(web,.7),0,0,.007,.138,.075,.01,.004);
    pad(graphite,0,0,.012,.127,.065,.006,.003);
    pad(dark(mount,.8),0,.001,.016,.118,.056,.004,.002);
    for(const s of sides){
      pin(iron,s*.039,-.037,.013,.005,.038,0,0,half);
      pad(black,s*.039,.032,.017,.018,.018,.007,.0017);
      pad(dark(edge,.9),s*.039,.036,.021,.011,.005,.004);
      for(const y of [-.018,.019]){
        pin(iron,s*.054,y,.019,.0025,.002,half);
      }
      for(let k=0;k<4;k++){
        const x=s*(.02+.008*k);
        pad(graphite,x,.001,.019,.002,.026,.002,0,0,0,-s*.23);
      }
    }
    pad(dark(black,1.3),0,0,.019,.025,.026,.002,.0009);
    pad(hem,0,0,.021,.012,.006,.001);
  });
  // A small hydration hose from the back reservoir. Secure its loose end
  // outside the arm socket, clear of the player's cheek and rifle stock.
  // Hose exits through a compression fitting stitched into the shoulder.
  at([.104,.438,-.153],[.68,0,-.39],()=>{
    pad(strap,0,-.019,0,.053,.041,.046,.009);
    pin(graphite,0,0,0,.015,.026);
    pin(iron,0,.008,0,.0154,.005);
  });
  line(dark(black,1.3),.008,[.104,.43,-.154],[.136,.487,-.106],[.145,.532,-.046],
    [.153,.543,.018],[.154,.51,.084],[.148,.469,.129],[.146,.418,.153],[.131,.38,.178],[.116,.346,.192]);
  for(const s of sides){
    at([s*.125,.43,.13],[-.32,s*.21,-s*.11],()=>{
      for(const v of sides)pad(iron,v*.021,.002,.024,.006,.037,.007,.002);
      pad(graphite,0,.003,.029,.041,.02,.009,.003);
      pad(dark(shell,1.25),0,.005,.034,.029,.009,.004);
      for(const i of [-1,0,1])pad(black,i*.006,.005,.037,.002,.007,.002);
      for(const y of [-.034,.032]){
        patch(edge,[[-.024,y-.004,.022],[.024,y-.004,.022]],.004);
      }
    });
  }
  at([.115,.343,.193],[.27,-.131,-.38],()=>{
    pin(iron,0,.017,0,.009,.019);
    pin(graphite,0,.009,0,.01,.008);
    pin(shell,0,-.006,0,.011,.026);
    line(black,.006,[0,-.015,0],[-.002,-.024,.001],[-.017,-.026,.005]);
    for(const y of [-.013,-.006,.001])pin(black,0,y,0,.0115,.002);
  });
  // Sewn rescue pouch, two-way zip, pull tabs and a subdued patch.
  function firstAid(skin){
    fabric(skin,[[-.056,.044,.021],[-.051,.057,.029],[-.042,.06,.033],[0,.061,.032],
      [.04,.06,.033],[.052,.052,.028],[.057,.041,.023]],.0023,78,4,.43,18,2);
    ring(black,.0027,22,a=>[.058*signed(sin(a),.47),.053*signed(cos(a),.47),.024]);
    ring(dark(web,1.37),.0012,22,a=>[.056*signed(sin(a),.47),.052*signed(cos(a),.47),.026]);
    for(const s of sides){
      pad(dark(skin,.64),s*.041,0,.034,.016,.091,.007,.002);
      pad(graphite,s*.041,.003,.038,.019,.028,.005,.002);
      pad(skin,s*.041,.003,.041,.014,.012,.002);
      pad(iron,s*.012,.052,.027,.018,.008,.005,.001);
      line(dark(web,.77),.0024,[s*.013,.052,.028],[s*.024,.042,.041],
        [s*.024,.024,.044],[s*.016,.028,.043],[s*.008,.05,.028]);
    }
    pad(dark(strap,.69),0,0,.033,.056,.05,.008,.003);
    const tape=enemy?0x929993:0xc0b589;
    pad(tape,0,0,.038,.012,.036,.003);
    pad(tape,0,0,.038,.036,.012,.003);
    line(web,.004,[0,-.048,.008],[.017,-.072,.011],[0,-.078,.017],[-.017,-.072,.012],[0,-.048,.009]);
  }
  at([.176,.242,.124],[-.09,.883,.086],()=>firstAid(dark(web,.91)));
  // A small radio with a flexible aerial behind the shoulder strap.
  at([.174,.364,-.119],[.044,-.23,-.081],()=>{
    pad(graphite,0,0,0,.067,.152,.054,.007);
    pad(carrier,0,-.022,0,.074,.125,.066,.008);
    for(const y of [-.046,-.003])pad(web,0,y,0,.079,.022,.072,.006);
    for(const s of sides)pin(black,s*.019,.081,0,.01,.022);
    pin(iron,.019,.101,0,.007,.018);
    line(graphite,.0037,[.019,.105,0],[.019,.151,-.005],[.022,.212,-.019],[.025,.264,-.033]);
    pin(black,.025,.264,-.033,.0047,.016);
  });
  // Main hydration compartment, zip-around pocket and shock cord lacing.
  at([0,.299,-.159],[.066,PI,0],()=>{
    loft(trim,[[-.19,.112,.045],[-.173,.149,.067],[-.098,.156,.067],
      [.079,.154,.064],[.149,.139,.051],[.177,.116,.044],[.185,.086,.032]],.51,24,
      (p,a)=>{p.z+=.003*sin(a*7+p.y*61);p.light=.1*cos(a*3+p.y*27);});
    for(const s of sides){
      line(black,.004,[s*.137,-.159,.046],[s*.142,.052,.046],[s*.117,.146,.043],[s*.064,.167,.041]);
      line(strap,.002,[s*.131,-.155,.05],[s*.136,.051,.05],[s*.115,.141,.046],[s*.064,.163,.045]);
      for(let k=0;k<2;k++)at([s*.141,-.077+k*.147,.002],[0,s*1.14,0],()=>pouch(dark(strap),.087,.126,.048));
      for(let i=0;i<3;i++){
        const y=-.117+i*.108;
        pad(strap,s*.125,y,.065,.063,.026,.008,.003);
        pad(black,s*.12,y,.071,.028,.024,.009,.003);
      }
    }
    at([0,-.073,.071],[0,0,0],()=>pouch(dark(web,.84),.196,.155,.067));
    pad(carrier,0,.076,.064,.201,.117,.051,.022);
    for(let i=0;i<3;i++){
      const y=.113-i*.034;
      pad(strap,0,y,.09,.186,.024,.006,.002);
      for(let k=-2;k<=2;k++)pad(trim,k*.032,y,.094,.004,.023,.003);
    }
    for(const s of sides)line(black,.0026,[s*.118,.095,.077],[-s*.087,.059,.098],
      [s*.087,.015,.097],[-s*.079,-.044,.114],[s*.078,-.1,.112],[-s*.112,-.118,.076]);
    // A compressed rain cape rides above the pack flap. Two stays are
    // stitched into the pack instead of hanging free at the shoulder.
    at([0,.159,.064],[.036,.032,-half],()=>{
      const wrap=enemy?ripstop(0x5e625c):ripstop(0x747353);
      const pinch=x=>gauss((abs(x)-.092)/.018);
      const roll=(a,x,extra=0)=>{
        const fold=.0032*sin(3*a+9*x)+.0025*cos(6*a+15*x);
        const r=.044+fold+.003*sin(38*x+a)-.006*pinch(x)+extra;
        return [r*sin(a),x,r*cos(a)*.96];
      };
      loft(wrap,Array.from({length:25},(_,i)=>[-.153+.306*i/24,.044,.044]),1,20,
        (p,a,i,x)=>{[p.x,p.y,p.z]=roll(a,x);p.light=.092*sin(5*a)+.035*cos(22*x)-.35*pinch(x);});
      for(const s of sides){
        const spiral=Array.from({length:33},(_,i)=>{
          const t=i/32,a=TAU*(1.93*t+.06*s),r=.004+.033*t;
          return [sin(a)*r,s*(.153+.002*t),cos(a)*r];
        });
        line(dark(wrap,.5),.0024,...spiral);
        ring(dark(wrap,1.21),.0024,20,a=>roll(a,s*.15));
        const x=s*.092;
        panel(strap,24,5,(u,t)=>roll(TAU*u,x+.029*(t-.5),.0025));
        for(const v of sides)ring(hem,.0011,22,a=>roll(a,x+v*.012,.0029));
        pad(trim,.038,x,0,.042,.032,.07,.006);
        pad(graphite,0,x,.043,.034,.037,.009,.004);
        pad(web,0,x,.048,.019,.023,.004);
      }
    });
  });
  finish(name+'Jacket');
  // The two arm pieces are scaled by the actual animated joint distance.
  // Ease the shoulder into its jacket; gather cloth at the hinge and wrist.
  fabric(cloth,[[-1.108,.041,.043],[-1.047,.061,.063],[-.99,.065,.066],
    [-.919,.066,.07],[-.857,.061,.066],[-.79,.073,.074],[-.73,.067,.071],
    [-.666,.075,.078],[-.525,.069,.074],[-.38,.078,.081],[-.21,.077,.082],
    [-.09,.079,.085],[.008,.081,.083],[.102,.071,.072],[.167,.053,.05],
    [.20,.026,.026],[.211,.009,.008]],.0058,25,.53,.94,22,3);
  // Broad sewn upper-arm pocket. Anchors are in the sleeve's unit-length
  // frame; cloth folds grow towards the elbow and stop at the zipper.
  function badge(u,t,offset=0){
    const a=(u-.5)*1.66;
    const roll=.0085*sin(PI*u)**.8*sin(PI*t)**.8;
    return [(.081+roll+offset)*sin(a),-.586+.407*t+.021*(u-.5),
      (.087+roll+offset)*cos(a)];
  }
  panel(dark(cloth,.83),16,7,(u,t)=>badge(u,t,.001));
  for(const u of [.028,.974]){
    const path=Array.from({length:8},(_,j)=>badge(u,.048+.912*j/7,.002));
    line(trim,.0023,...path);
  }
  for(const t of [.083,.866,.913]){
    const path=Array.from({length:13},(_,j)=>badge(.029+.942*j/12,t,.0025));
    line(t===.866?graphite:dark(hem,.83),.0017,...path);
  }
  panel(dark(strap,.87),14,5,(u,t)=>badge(.105+.79*u,.15+.66*t,.003));
  panel(dark(web,.88),14,5,(u,t)=>badge(.144+.712*u,.206+.556*t,.004));
  panel(strap,14,5,(u,t)=>badge(.16+.68*u,.223+.52*t,.005));
  for(let i=-1;i<=1;i++){
    const x=.48+.151*i;
    panel(band,2,3,(u,t)=>badge(x+.063*u+.069*(t-.5),.33+.297*t,.006));
  }
  for(const s of sides){
    const x=s*.048;
    line(shade,.0022,[x,-.69,.051],[x*1.25,-.56,.061],[x*1.43,-.29,.057],[x*1.29,-.075,.062],
      [x*.86,.093,.056],[0,.176,.039]);
  }
  pad(iron,-.033,-.236,.087,.014,.025,.006,.002);
  line(black,.0026,[-.033,-.233,.09],[-.043,-.253,.093],[-.046,-.311,.093],
    [-.036,-.316,.096],[-.028,-.247,.093]);
  if(enemy)loft(band,[[-.68,.075,.078],[-.643,.078,.08],[-.584,.08,.084]],.96,18);
  finish(name+'Sleeve');
  fabric(cloth,[[-.949,.043,.044],[-.78,.048,.054],[-.713,.057,.06],
    [-.675,.061,.063],[-.621,.067,.07],[-.546,.059,.06],[-.476,.067,.07],
    [-.344,.067,.069],[-.232,.069,.072],[-.126,.07,.071],[-.054,.071,.075],
    [.042,.062,.069],[.139,.055,.056],[.19,.041,.039],[.205,.017,.016]],.0057,31,1.32,.97,22,3);
  loft(dark(cloth,.77),[[-.884,.051,.054],[-.875,.056,.057],[-.734,.059,.063],
    [-.718,.055,.061]],.93);
  loft(shade,[[-.83,.056,.061],[-.793,.057,.062]]);
  for(const y of [-.854,-.749])ring(hem,.0015,18,a=>[.057*sin(a),y,.061*cos(a)]);
  // Segmented hard cups float on a fabric elbow pad. Shorter end plates
  // leave a flex gap while the forearm scales between its two sockets.
  const guard=(u,t,lift=0)=>{
    const w=(u-.5)*2,v=2*t-1;
    return [-w*(.064-.016*v*v),-.376+.483*t+.024*w*w*v,
      -.068-.022*(1-v*v)+.034*w*w-lift];
  };
  panel(strap,12,11,guard);
  for(const u of [.02,.98])line(hem,.00185,...Array.from({length:9},(_,i)=>guard(u,i/8,.001)));
  for(const [lo,hi] of [[.041,.243],[.275,.724],[.755,.959]]){
    panel(graphite,12,7,(u,t)=>guard(.071+.858*u,lo+(hi-lo)*t,
      .001+.008*max(0,sin(PI*t)*sin(PI*u))**.45));
  }
  loft(trim,[[-.83,.058,.062],[-.769,.059,.064]]);
  pad(graphite,0,-.811,.062,.052,.073,.009,.004);
  finish(name+'Cuff');
  fabric(dark(cloth,.72),[[-.455,.066,.065],[-.434,.079,.077],[-.413,.081,.083],
    [-.395,.08,.088],[-.376,.076,.079],[-.352,.089,.091],[-.315,.084,.09],
    [-.292,.09,.091],[-.239,.089,.096],[-.2,.095,.099],[-.114,.096,.112],
    [-.052,.098,.108],[0,.099,.11],[.038,.092,.082]],.0066,109,3.81,.914,22,3);
  for(const s of sides)line(shade,.0023,[s*.076,-.405,.009],[s*.088,-.298,.013],
    [s*.09,-.239,.011],[s*.098,-.135,.011],[s*.099,-.064,.013]);
  at([0,-.228,.088],[-.06,0,.019],()=>{
    pouch(dark(cloth,.68),.133,.133,.038);
    pad(strap,0,.044,.03,.112,.019,.006,.002);
  });
  loft(trim,[[-.373,.087,.091],[-.347,.091,.097]],.95);
  // Anchor the lower corners of the cargo pouch against leg movement.
  for(const s of sides){
    webbing(strap,.016,[[s*.042,-.36,.083],[s*.047,-.318,.092],[s*.047,-.28,.105]],false);
    pad(trim,s*.047,-.302,.096,.024,.012,.008,.002,-.21);
  }
  finish(name+'Thigh');
}
// Preserve the Puttee socket for the new reinforced gaiter with a floating
// segmented kneecap. Its pivot is still the planted knee of the walking rig.
const canvasOlive=nylon(0x515348),knee=plastic(0x363b37);
fabric(0x45493e,[[-.398,.047,.048],[-.33,.048,.051],[-.287,.058,.061],[-.25,.067,.069],
  [-.222,.063,.074],[-.181,.07,.078],[-.145,.068,.076],[-.11,.073,.079],[-.081,.076,.082],
  [-.048,.083,.087],[-.015,.082,.087],[.024,.078,.08],[.054,.066,.071]],.0071,126,1.45,.94,22,3);
loft(knee,[[-.127,.078,.084],[-.102,.079,.086]],.97);
loft(0x42463c,[[-.065,.073,.084],[-.023,.084,.09],[.031,.084,.094],[.059,.074,.082]],.94);
loft(canvasOlive,[[-.108,.045,.019,.073],[-.093,.064,.022,.073],[-.048,.073,.026,.074],
  [.018,.078,.029,.073],[.056,.067,.025,.068],[.075,.044,.017,.07]],.67,18);
loft(knee,[[-.086,.037,.013,.092],[-.064,.055,.019,.094],[-.023,.062,.022,.095],
  [.024,.061,.021,.094],[.049,.051,.017,.091],[.054,.033,.013,.087]],.68,18);
for(let i=0;i<3;i++){
  const y=.014-i*.024;
  line(black,.0021,[-.046,y,.11],[0,y-.007,.117],[.046,y,.11]);
}
for(const s of sides)for(const y of [-.06,.027]){
  at([s*.045,y,y<0?.105:.108],[y<0?.29:-.13,.41*s,0],()=>{
    pin(knee,0,0,-.002,.0085,.009,half);
    fastener(0,0,.003,.004);
  });
}
finish('Puttee');
const suede=M(0x544b3f,1),welt=M(0x38332d,1);
loft(black,[[-.099,.057,.125,.052],[-.093,.064,.138,.057],[-.08,.066,.14,.058],
  [-.066,.064,.139,.059]],.62,24,(p,a)=>{p.y+=.009*gauss(a/.38);});
loft(welt,[[-.077,.066,.139,.06],[-.072,.067,.141,.06],[-.064,.064,.138,.06]],.63,24);
loft(suede,[[-.07,.063,.138,.06],[-.052,.064,.134,.061],[-.03,.062,.126,.059],
  [-.017,.059,.103,.047],[-.006,.059,.085,.023],[.016,.057,.066,.009],
  [.036,.056,.064],[.061,.054,.063],[.095,.055,.064],[.118,.056,.066],[.149,.053,.061]],.74,24,
  (p,a)=>{p.light=.11*cos(a*5);p.z+=.0017*sin(p.y*147+a*3);});
loft(welt,[[.099,.055,.064],[.118,.061,.07],[.139,.063,.071],[.153,.057,.064]],.88,22);
loft(knee,[[-.073,.064,.055,.149],[-.061,.066,.054,.15],[-.042,.062,.052,.15],
  [-.024,.056,.046,.146],[-.017,.043,.037,.135]],.73,23);

line(suede,.002,[-.058,-.053,.119],[-.053,-.026,.117],[0,-.016,.122],[.049,-.024,.117],[.06,-.05,.116]);
for(const s of sides){
  line(welt,.0065,[s*.055,-.053,.095],[s*.061,-.024,.041],[s*.058,.03,.024],[s*.054,.092,.022]);
  line(welt,.005,[s*.057,-.046,-.013],[s*.054,.016,-.052],[s*.048,.091,-.049]);
  for(let i=0;i<10;i++){
    const z=.062+.0016*max(0,i-5)**2,y=.119-.014*i;
    pin(iron,s*.024,y,z,.005,.005,half);
    line(0x8a7760,.0021,[s*.024,y,z+.002],[0,y-.005,z+.008],[-s*.024,y-.014,z+.01]);
  }
  // The arch has no centre lugs. Staggered tread blocks interlock on the
  // toe and heel, preserving the old stance plane at y = -100.5 mm.
  for(let i=0;i<8;i++){
    const heel=i<3,z=-.054+i*.031;
    pad(black,s*.044,-.094,z,.037,.013,.021,.003,0,s*(heel?-.31:.31));
    if(i!==3)pad(dark(black,1.38),s*.014,-.094,z+(heel?.003:-.003),.022,.013,.013,0,0,s*(heel?.41:-.41));
  }
}
finish('Boot');
// Padded palms with a separately swept proximal, middle and distal curve
// per finger. The thumb crosses the grip diagonally beneath the knuckles.
const glove=nylon(0x554f40),palm=M(0x332f29,1),reinforced=plastic(0x2e2e29);
loft(palm,[[-.052,.024,.023],[-.042,.033,.031],[-.022,.039,.032],
  [.022,.041,.032],[.047,.037,.031],[.066,.034,.03]],.76,18);
oval(glove,0,.013,-.023,.039,.052,.019);
for(let i=0;i<4;i++){
  const y=.0345-i*.0215,k=1-[.04,0,.036,.149][i],h=[.0106,.0112,.0104,.0093][i];
  const curve=new T.CatmullRomCurve3([vec(.032*k,y,.002),vec(.034*k,y+.001,.018),
    vec(.023*k,y+.001,.033),vec(.008*k,y,.043),vec(-.01*k,y-.002,.043),
    vec(-.027*k,y-.005,.036),vec(-.03*k,y-.008,.024)]);
  emit(new T.TubeGeometry(curve,14,h,9,false),palm);
  for(const [t,len] of [[.224,.013],[.467,.014],[.729,.013]]){
    const p=curve.getPoint(t),q=curve.getTangent(t);
    const g=new T.SphereGeometry(1,10,6).scale(h*1.064,len,h*1.07);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),q));
    emit(g,t<.3?reinforced:glove,...p.toArray());
  }
  oval(palm,-.03*k,y-.008,.023,h,h,h);
  oval(reinforced,.033*k,y,-.007,.011,.011,.017);
  line(dark(glove,1.39),.00082,[.03*k,y+.006,.019],[.012*k,y+.008,.047],[-.017*k,y+.004,.048]);
}
oval(glove,-.032,.025,.009,.017,.034,.021,-.19,-.16,-.32);
line(palm,.0126,[-.039,.024,.009],[-.046,.02,.024],[-.039,.012,.044],[-.021,.008,.053]);
oval(glove,-.02,.009,.051,.015,.012,.011);
// Match the four dorsal knuckle cups of the first-person glove.
for(let i=0;i<4;i++){
  const y=.0345-i*.0215;
  oval(reinforced,.018,y,-.032,.015,.0105,.0095,0,-.33);
  line(dark(glove,1.26),.0011,[-.021,y*.86,-.035],[-.007,y*.92,-.041],[.012,y,-.039]);
}
finish('Glove');
// Trigger-centred prop art in the +Z sight frame. The three muzzle anchors
// and the sniper objective stay at the simulation's established positions.
const blue=M(0x36404b,6),edgeSteel=M(0x677074,6),gunmetal=M(0x232932,6),oil=M(0x515966,6);
const canvas=M(0x777253,7),soot=M(0x14191e,3);
function stock(c,rows,power=.78,n=19){
  at([0,0,0],[half,0,0],()=>loft(c,rows.map(([z,bottom,top,r])=>[z,r,(top-bottom)/2,-(top+bottom)/2]),power,n));
}
function stud(x,y,z,r,theta=.42){
  pin(oil,x,y,z,r,.004,0,0,half);
  pad(soot,x+Math.sign(x)*.0022,y,z,.001,r*1.5,r*.32,0,theta);
}
function hoop(z,y,rx,ry,width,c=blue){
  stock(c,[[z-width/2,y-ry,y+ry,rx],[z+width/2,y-ry,y+ry,rx]],.82,16);
  for(const side of sides)stud(side*rx,y-.005,z,.0042);
}
function loop(y,z){
  line(oil,.0025,[-.019,y,z],[-.02,y-.016,z],[.02,y-.016,z],[.019,y,z]);
  pin(gunmetal,0,y,z,.0045,.042,0,0,half);
}
function mark(s,x,y,z){
  // A few worn, stamped numbers set into the action plate.
  const patterns=[119,36,93,109,46,107,123,37,127,111];
  at([s*x,y,z],[0,s*half,0],()=>{
    for(const [i,v] of [7,0,4,1,9].entries())for(let bit=0;bit<7;bit++){
      if(!(patterns[v]&(1<<bit)))continue;
      const cx=(i-2)*.0065,cy=bit<3?.0025:-.0025;
      if([0,3,6].includes(bit))pad(steel,cx,.005*(1-bit/3),0,.0038,.00082,.00045);
      else pad(steel,cx+(bit===1||bit===4?-.002:.002),cy,0,.00074,.004,.00045);
    }
  });
}
for(const [role,reach] of [['rifle',.91],['gunner',1.09],['sniper',1.29]]){
  const mg=role==='gunner',sniper=role==='sniper',fore=mg?.384:sniper?.842:.673;
  const armour=coat(mg?0x535942:sniper?0x58594b:0x52584f);
  // Telescoping comb and tapered rubber shoulder pad. The cut-out below
  // the sliding frame remains visible through either side of the stock.
  pin(gunmetal,0,.051,-.113,.019,.199,half);
  for(const z of [-.15,-.133,-.103,-.05])pin(oil,0,.051,z,.021,.006,half);
  pin(black,0,.051,-.047,.024,.026,half);
  stock(graphite,[[-.29,.019,.077,.026],[-.263,.015,.082,.03],[-.116,.02,.074,.029],[-.094,.034,.071,.023]],.64);
  stock(armour,[[-.255,.048,.078,.032],[-.242,.042,.084,.034],[-.163,.034,.084,.034],[-.132,.038,.078,.032]],.48);
  stock(rubber,[[-.309,-.069,.066,.017],[-.304,-.074,.077,.022],[-.286,-.074,.078,.025]],.56);
  stock(armour,[[-.289,-.072,.073,.026],[-.272,-.069,.072,.026],[-.252,-.044,.028,.024]],.61);
  pad(oil,0,-.015,-.194,.031,.018,.183,.004,-.52);
  pad(gunmetal,0,.012,-.122,.035,.026,.067,.005,-.19);
  for(const s of sides){
    stud(s*.027,-.04,-.28,.005);
    stud(s*.034,.057,-.152,.004);
    for(let i=0;i<6;i++)pad(blue,s*.025,-.056+.018*i,-.296,.004,.005,.018);
    pad(soot,s*.034,.057,-.208,.001,.012,.052);
  }
  // Ribbed polymer grip with a curved heel, safety catch and guard.
  at([0,-.035,-.018],[.26,0,0],()=>{
    loft(graphite,[[-.062,.018,.028],[-.058,.022,.03],[-.049,.022,.027],
      [.016,.019,.021],[.043,.021,.025],[.059,.022,.024]],.73,16);
    for(let i=0;i<6;i++)loft(gunmetal,[[-.047+.011*i,.021,.026],[-.043+.011*i,.021,.026]],.7,12);
  });
  // A bent guard, tang, chamber cap and cocking handle in the grip recess.
  line(blue,.0045,[-.002,.023,-.016],[-.002,-.018,-.012],[-.002,-.023,.031],
    [-.002,-.017,.062],[-.002,.029,.067]);
  line(edgeSteel,.0036,[0,.032,.027],[0,.005,.014],[0,-.005,.02]);
  stock(blue,[[-.034,.032,.066,.019],[-.022,.018,.075,.025],[.07,.019,.077,.025],
    [.117,.022,.079,.026],[.176,.018,.074,.026],[.217,.028,.072,.024]],.49);
  pin(blue,0,.067,.078,.019,.24,half);
  pin(edgeSteel,0,.069,.051,.017,.129,half);
  for(const z of [-.038,-.022,.004,.112,.142,.174])pin(gunmetal,0,.068,z,.021,.008,half);
  pin(oil,0,.068,-.048,.013,.021,half);
  for(const s of sides){
    pad(oil,s*.025,.044,.077,.005,.026,.145,.002);
    for(const z of [.022,.127,.17])stud(s*.028,.045,z,.0047,z*16);
    mark(s,.028,.046,.085);
    pad(gunmetal,s*.025,.057,.051,.007,.008,.096,.002);
  }
  line(oil,.006,[.012,.074,.009],[.044,.068,.009],[.052,.03,-.008]);
  oval(gunmetal,.053,.025,-.009,.014,.014,.014);
  pin(gunmetal,0,.064,(reach+.166)/2,.014,reach-.166,half);
  // Top rib is part of the silhouette. Clamp grooves stay visible near the camera.
  pad(blue,0,.087,.083,.043,.011,.217,.002);
  for(let i=0;i<17;i++)pad(oil,0,.096,-.022+.013*i,.037,.01,.007,.001);
  if(!mg){
    // Curved box magazine, stamped ribs and a heel plate.
    stock(graphite,[[.06,-.036,.025,.025],[.155,-.04,.026,.027]],.4);
    loft(gunmetal,[[-.163,.02,.04,.157],[-.157,.021,.044,.153],[-.119,.021,.044,.134],
      [-.071,.02,.044,.118],[-.029,.02,.044,.111],[.012,.02,.044,.105]],.35,16);
    for(const s of sides){
      for(let j=-1;j<=1;j++)line(oil,.003,[s*.02,-.149,.149+j*.022],[s*.02,-.087,.123+j*.022],[s*.02,-.033,.111+j*.022]);
      for(let j=0;j<3;j++)pad(blue,s*.022,-.065-j*.036,.116+.014*j,.004,.008,.075,.001,.06+j*.16);
      pad(black,s*.027,-.014,.11,.004,.016,.069,.002);
      stud(s*.029,-.014,.129,.004);
    }
    pad(graphite,0,-.16,.156,.05,.013,.097,.003,-.31);
  }
  stock(armour,[[.175,.004,.091,.032],[.191,.003,.09,.035],
    [fore-.024,.014,.086,.029],[fore,.019,.085,.028]],.52);
  const slots=Math.floor((fore-.21)/.041);
  for(const s of sides){
    for(let j=0;j<slots;j++){
      const z=.225+j*.041,x=s*(.035-.006*(z-.19)/(fore-.19));
      pad(soot,x,.043,z,.004,.013,.031,.001);
      pad(gunmetal,x,.07,z,.004,.011,.03,.001);
      if(j%3===0)stud(x,.025,z,.0037);
    }
    pad(gunmetal,s*.028,.046,fore-.019,.009,.063,.033,.003);
    stud(s*.033,.046,fore-.019,.004);
  }
  for(let i=0;i<(fore-.186)/.015;i++){
    const z=.19+i*.015;
    pad(blue,0,.092,z,.033,.009,.009);
    pad(gunmetal,0,.009,z,.031,.009,.008);
  }
  hoop(.201,.047,.036,.045,.015,gunmetal);
  if(!mg){
    // Canted task light with bezel and recessed reflector.
    const z=fore-.088;
    pin(black,-.049,.046,z,.016,.124,half);
    for(const v of [-.046,-.011,.039,.052])pin(oil,-.049,.046,z+v,.019,.008,half);
    pin(M(0x423e2c,4),-.049,.046,z+.062,.013,.005,half);
    pad(gunmetal,-.033,.046,z-.009,.025,.04,.029,.003);
    line(rubber,.0024,[-.049,.046,z-.058],[-.058,.069,z-.08],[-.045,.08,z-.128],[-.028,.072,z-.135]);
  }
  // Fabric sling rests against the left side of the stock.
  const end=mg?.37:fore-.141;
  loop(-.064,-.273);loop(.013,end);
  webbing(canvas,.024,[[0,-.058,-.273],[0,-.084,-.273],[-.045,-.102,-.227],
    [-.088,-.133,-.138],[-.121,-.16,.056],[-.11,-.125,.201],[-.055,-.078,end-.053],
    [-.009,-.003,end],[0,.009,end]],false);
  at([-.086,-.131,-.14],[1.87,0,-.27],()=>keeper(0,0,0,.028,.021));
  // Recessed bore sleeve and diagonally cut shroud.
  const sight=reach-.096;
  pin(gunmetal,0,.064,reach-.079,.024,.143,half);
  for(const z of [-.147,-.139,-.117,-.039,-.01]){
    pin(oil,0,.064,reach+z,.025,.004,half);
  }
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    for(let j=0;j<3;j++)pad(black,.024*cos(a),.064+.024*sin(a),sight+.018*j,.003,.013,.009,0,0,0,a);
  }
  pin(soot,0,.064,reach-.0016,.014,.002,half);
  torus(edgeSteel,0,.064,reach-.0014,.017,.0014);
  if(!sniper){
    const z=mg?.076:.102;
    pad(gunmetal,0,.104,z,.047,.021,.068,.003);
    pin(blue,0,.137,z,.033,.069,half);
    for(const d of [-.034,.034])torus(edgeSteel,0,.137,z+d,.032,.002);
    pin(M(0x183337,4),0,.137,z+.035,.028,.003,half);
    pin(M(0x261f1c,4),0,.137,z-.035,.029,.003,half);
    pin(oil,0,.168,z,.012,.015);
    pin(graphite,.031,.142,z,.015,.017,0,0,half);
    for(const s of sides)stud(s*.023,.104,z,.005);
  }
  if(sniper){
    for(const z of [.035,.213]){
      pad(blue,0,.112,z,.035,.057,.026,.003);
      pin(blue,0,.152,z,.028,.017,half);
      for(const s of sides)stud(s*.018,.118,z,.0057);
    }
    pin(gunmetal,0,.152,.126,.019,.342,half);
    stock(blue,[[.222,.131,.173,.021],[.262,.117,.187,.035],[.313,.117,.187,.035]],1,26);
    for(const [z,r] of [[-.042,.026],[-.021,.025],[.01,.025],[.283,.036],[.306,.036]]){
      pin(oil,0,.152,z,r,.006,half);
    }
    pin(blue,0,.178,.119,.019,.023);
    pin(edgeSteel,0,.188,.119,.021,.004);
    for(let i=0;i<18;i++){
      const a=i*TAU/18;
      pad(gunmetal,.018*cos(a),.18,.119+.018*sin(a),.004,.01,.004,0,0,-a);
    }
    pin(blue,.024,.152,.119,.015,.031,0,0,half);
    pin(M(0x21393b,4),0,.152,.314,.029,.002,half);
    pin(soot,0,.152,-.05,.021,.009,half);
  }
  if(mg){
    // Perforated jacket, folded legs, belt links and pressed feed box.
    pin(blue,0,.064,.677,.032,.59,half);
    for(let i=0;i<10;i++){
      const z=.43+i*.053;
      for(let j=0;j<8;j++){
        const a=TAU*j/8;
        at([.032*cos(a),.064+.032*sin(a),z+(j%2)*.012],[0,0,a],()=>{
          emit(new T.SphereGeometry(1,8,4).scale(.002,.008,.017),soot);
        });
      }
    }
    for(const z of [.392,.402,.865,.893,.962])pin(oil,0,.064,z,.037,.012,half);
    pad(blue,0,.066,.149,.117,.104,.194,.014);
    pad(gunmetal,0,.119,.153,.119,.018,.185,.006);
    for(const s of sides){
      for(const z of [.094,.166,.219])stud(s*.059,.075,z,.006);
      line(blue,.007,[0,.026,.89],[s*.045,-.004,.844],[s*.071,-.019,.449]);
      pad(oil,s*.073,-.017,.443,.024,.021,.037,.004);
    }
    at([.079,-.036,.161],[.02,-.03,-.073],()=>{
      pad(M(0x555744,8),0,0,0,.114,.155,.135,.013);
      for(const y of [-.069,.061])pad(iron,0,y,0,.119,.011,.143,.003);
      for(let i=-1;i<=1;i++)pad(M(0x6c6b51,8),.058,.001,i*.03,.005,.102,.012,.001);
    });
    for(let i=0;i<8;i++){
      const x=-.06-.102*sin(i*.173),y=.069-.09*(1-cos(i*.173));
      pin(brass,x,y,.155,.0065,.073,half);
      pin(blue,x,y,.154,.0072,.022,half);
      pin(copper,x,y,.19,.0045,.022,half);
      pin(brass,x,y,.119,.007,.004,half);
    }
  }
  finish('arm_'+role);
}
globalThis.FileReader=class{
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.();}
};
const glb=await new GLTFExporter().parseAsync(scene,{binary:true});
writeFileSync('src/fieldCrew.glb.gz',gzipSync(new Uint8Array(glb),{level:9}));
console.log('Field uniform library',scene.children.length,'parts',glb.byteLength,'bytes');
