// Run in the merged overlay alongside package.json: node makeForgeHands.mjs
// Preserve the original animation samplers, joints and inverse bind matrices.
// Only the six mesh primitives change. Construction dimensions are millimetres.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {Vector3,Color,BufferGeometry,Float32BufferAttribute,Matrix4,MathUtils} from 'three';

const base=gunzipSync(readFileSync(new URL('../../art/runtime/rainbird07/hands.glb.gz',import.meta.url)));
const end=20+base.readUInt32LE(12);
const doc=JSON.parse(base.subarray(20,end)),binary=base.subarray(end+8);
const chunks=doc.bufferViews.map(({byteOffset=0,byteLength})=>binary.subarray(byteOffset,byteOffset+byteLength));
const {sin,cos,PI,sqrt,exp}=Math,{lerp,smoothstep}=MathUtils;
const V=(...p)=>new Vector3(...p),tau=2*PI;
const hill=(x,w)=>exp(-(x*x)/(w*w));
const leather=1,wool=1-1/32,brass=1-2/32,thread=1-3/32;
const rubber=1-4/32,hooks=1-5/32,webbing=1-7/32,shell=1-8/32;
const black=0x202321,welt=0x33312c,hide=0x504a40,reinforcement=0x665e4d,edge=0x786f5f;
const twine=0x92866b,khaki=0x5b6051,olive=0x484d41,trim=0x343831;
const colors=new Map();
function sample(c){
  if(!colors.has(c))colors.set(c,new Color(c));
  return colors.get(c);
}
const anchor=doc.accessors[doc.skins[1].inverseBindMatrices].bufferView;
const rest=new Float32Array(chunks[anchor].buffer,chunks[anchor].byteOffset,16*16);
const joints=Array.from({length:16},(_,i)=>V().setFromMatrixPosition(
  new Matrix4().fromArray(rest,i*16).invert()).multiplyScalar(1000).sub(V(140,0,0)));

function store(index,array){
  const a=doc.accessors[index],view=doc.bufferViews[a.bufferView];
  chunks[a.bufferView]=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
  view.byteLength=array.byteLength;
  a.count=array.length/({SCALAR:1,VEC3:3,VEC4:4}[a.type]);
  if(a.min||a.max){
    const n=array.length/a.count;
    a.min=Array(n).fill(Infinity);a.max=Array(n).fill(-Infinity);
    array.forEach((v,i)=>{
      a.min[i%n]=Math.min(a.min[i%n],v);
      a.max[i%n]=Math.max(a.max[i%n],v);
    });
  }
}

// Blend a narrow band around each crease. Bind a seam to its exact underlying
// weights so leather and thread cannot separate at the trigger or thumb.
const fixed=[0,0,1];
class Mesh{
  positions=[];indices=[];colors=[];bones=[];weights=[];
  vertex(p,hue,kind=leather,light=1,skin=fixed){
    const col=sample(hue);
    this.positions.push(p.x,p.y,p.z);
    this.colors.push(...[col.r*light,col.g*light,col.b*light,kind].map(c=>Math.min(65535,Math.round(65535*c))));
    this.bones.push(skin[0],skin[1],0,0);this.weights.push(skin[2],1-skin[2],0,0);
  }
  grid(rows,cols,fn,closed=true,reverse=false){
    const start=this.positions.length/3;
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      fn(i,j,j/(closed?cols:cols-1),i/(rows-1));
      if(!i||(!closed&&j===cols-1))continue;
      const a=start+(i-1)*cols+j,b=start+(i-1)*cols+(j+1)%cols;
      if(reverse)this.indices.push(a,b+cols,b,a,a+cols,b+cols);
      else this.indices.push(a,b,b+cols,a,b+cols,a+cols);
    }
  }
  line(points,r,c,kind=leather,sides=6,skin=()=>fixed){
    const tangent=V(),normal=V(),binormal=V();
    this.grid(points.length,sides,(i,j,u)=>{
      if(!j){
        tangent.subVectors(points[Math.min(i+1,points.length-1)],points[Math.max(0,i-1)]).normalize();
        if(!i)normal.copy(Math.abs(tangent.x)<.85?V(1,0,0):V(0,1,0));
        binormal.crossVectors(tangent,normal).normalize();
        normal.crossVectors(binormal,tangent);
      }
      const p=points[i].clone().addScaledVector(normal,r*cos(u*tau)).addScaledVector(binormal,r*sin(u*tau));
      this.vertex(p,c,kind,1,skin(i));
    });
  }
  seam(n,fn,c=twine,r=.54,skin=()=>fixed){
    for(let i=0;i<n;i++){
      const start=(i+.08)/n,stop=(i+.74)/n;
      this.line([fn(start),fn(stop)],r,c,thread,4,k=>skin(k?stop:start));
    }
  }
  finish(meshID,side,sleeve=false){
    const prim=doc.meshes[meshID].primitives[0],attrs=prim.attributes;
    const points=this.positions.map((v,i)=>.001*(i%3===0?side*(v+(sleeve?0:140)):v));
    if(side<0)this.indices.reverse();
    if(points.length/3>=65536||!points.every(Number.isFinite))throw Error('Invalid mesh '+meshID);
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(points,3));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    store(attrs.POSITION,geo.attributes.position.array);
    store(attrs.NORMAL,geo.attributes.normal.array);
    store(attrs.COLOR_0,new Uint16Array(this.colors));
    if(!sleeve){
      store(attrs.JOINTS_0,new Uint8Array(this.bones));
      store(attrs.WEIGHTS_0,new Float32Array(this.weights));
    }
    store(prim.indices,new Uint16Array(this.indices));
    console.log(doc.meshes[meshID].name,points.length/3,'vertices',this.indices.length/3,'triangles');
  }
}

const path=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const profile=(stops,t)=>{
  let i=1;
  while(i<stops.length-1&&t>stops[i][0])i++;
  const a=stops[i-1],b=stops[i],f=MathUtils.clamp((t-a[0])/(b[0]-a[0]),0,1);
  return a.slice(1).map((v,j)=>lerp(v,b[j+1],f));
};

function digit(m,id){
  const thumb=id===4,bone=1+3*id;
  const [a,b,c]=joints.slice(bone,bone+3);
  const base=a.distanceTo(b),mid=base+b.distanceTo(c),tip=mid+[39,41,38,33,33][id];
  const first=b.clone().sub(a).normalize(),last=c.clone().sub(b).normalize();
  const third=thumb?V(-.738,.081,-.67):last;
  const R=[16.8,17.25,16.7,14.9,19.4][id];
  const tangent=first.clone(),u=V(),v=V(),center=V();
  function axes(s){
    tangent.copy(first).lerp(last,smoothstep(s,base-14,base+14)).lerp(third,smoothstep(s,mid-11,mid+11)).normalize();
    if(s<=base)center.copy(a).addScaledVector(first,s);
    else if(s<=mid)center.copy(b).addScaledVector(last,s-base);
    else center.copy(c).addScaledVector(third,s-mid);
    u.set(1,thumb?1.7:0,0);v.crossVectors(tangent,u).normalize();u.crossVectors(v,tangent);
  }
  function weights(s){
    if(s<11)return [0,bone,1-smoothstep(s,-12,11)];
    if(s<base+13)return [bone,bone+1,1-smoothstep(s,base-13,base+13)];
    return [bone+1,bone+2,1-smoothstep(s,mid-10,mid+10)];
  }
  function point(s,t,r=0){
    axes(s);
    const dist=tip-s,side=cos(t);
    const cap=dist>=R?1:sqrt(Math.max(.0007,1-(dist/R-1)**2));
    // Compression gathers on the inside of a bend. The pads taper at the
    // tip, while the leather between the joints remains slightly flattened.
    const pinch=(s-base)+10+1.4*sin(2*t);
    const folds=.076*hill(s-base,7)+.063*hill(s-mid,6)-.094*hill(pinch,2.8)
      -.079*hill(s-mid+8+1.3*cos(3*t),2.2)+.043*hill(pinch+4,2.6);
    const swelling=1+.106*hill(s,22)+folds+.052*hill(dist-R,8)-.117*s/tip;
    const thick=R*cap*swelling;
    const ripple=.49*sin(s*.59+2*t)*hill(s-base+4,24);
    return center.clone().addScaledVector(u,side*(thick*(1.03-.066*side*hill(dist-12,14))+r+ripple))
      .addScaledVector(v,sin(t)*(thick*(.963+.066*side*side)+r));
  }
  const cuts=[-15,-8,0,7,15,base-17,base-14,base-11,base-8,base-3,base+3,base+8,
    mid-13,mid-11,mid-8,mid-5,mid,mid+6,tip-R,tip-R*.68,tip-R*.36,tip-R*.14,tip-R*.044,tip];
  cuts.sort((x,y)=>x-y);
  m.grid(cuts.length,16,(i,j,f)=>{
    const s=cuts[i],t=f*tau;
    const light=1-.41*hill(s-base+10+sin(2*t),3)-.38*hill(s-mid+8,2.8)+.12*cos(t)
      +.12*hill(tip-s-6,5)-.13*hill(s-4,5);
    m.vertex(point(s,t),cos(t)>.08?hide:welt,leather,light,weights(s));
  });
  // Raised waxed welt on both sides and segmented reinforcement panels.
  for(const side of [-1,1]){
    const ang=side*1.16;
    m.line(cuts.slice(2,-1).map(s=>point(s,ang,.2)),.83,edge,leather,5,i=>weights(cuts[i+2]));
    const s=t=>lerp(6,tip-11,t);
    m.seam(21,t=>point(s(t),ang*.85,.77),0x786f60,.42,t=>weights(s(t)));
  }
  for(const [start,end] of [[6,base-11],[base+5,mid-8],[mid+4,tip-6]]){
    if(end-start<7)continue;
    m.grid(6,9,(i,j,f,h)=>{
      const ang=lerp(-.84,.84,f),s=lerp(start,end,h)+(1-2*h)*ang**2*3;
      const height=.66+1.67*Math.pow(Math.max(0,sin(PI*h)*sin(PI*f)),.42);
      m.vertex(point(s,ang,height),0x363836,rubber,.8+.36*sin(f*PI),weights(s));
    },false);
    const ribs=Math.floor((end-start)/6);
    for(let i=0;i<ribs;i++){
      const s=lerp(start+2.8,end-2.8,(i+.5)/ribs);
      m.line(path(6,t=>point(s,(t-.5)*1.14,2.61)),.94,0x434540,rubber,5,()=>weights(s));
    }
  }
}

function glove(){
  const m=new Mesh();
  const shape=[[-43,9,46,1],[-38,18,63,0],[-31,25,70,0],[-20,31,71,0],
    [-6,31.8,70,-.7],[6,31,67,-2],[17,32,62,-5],[29,33,59,-7],[36,32,57,-9],
    [42,34,57,-10],[48,31,53,-10],[56,31,48,-10],[64,29,45,-10]];
  const point=(s,t,r=0)=>{
    const [rx,ry,y]=profile(shape,s);
    const shapeAt=a=>Math.sign(a)*Math.abs(a)**.8;
    const ridge=1.76*sin(s*.41+3*t)*hill(s-29,13)+2.21*hill(s+18,15)*cos(11*t+.033*s)
      -2.27*hill(s-21-11*sin(t),3.3)+1.53*hill(s-16-10*sin(t),3.5);
    return V((rx+r+ridge)*shapeAt(cos(t)),y+(ry+r+ridge*.54)*shapeAt(sin(t)),s);
  };
  m.grid(38,32,(i,j,f,h)=>{
    const s=lerp(-43,64,h),a=f*tau;
    m.vertex(point(s,a),cos(a)<-.04?welt:hide,leather,
      1-.3*hill(s-36,4)-.26*hill(s+36,6)+.08*sin(s*.39+3*a));
  });
  // The tough side pieces wrap the heel of the hand, tapering below the
  // knuckles. Their edges turn down into the base leather at both ends.
  for(const side of [-1,1]){
    function gusset(f,h,lift=0){
      const angle=side*(.99+.63*f-.12*h);
      const z=lerp(-16+11*f,43-7*f,h);
      return point(z,angle,lift+.11+2.4*Math.max(0,sin(PI*f)*sin(PI*h))**.55);
    }
    m.grid(13,7,(i,j,f,h)=>m.vertex(gusset(f,h),0x675c47,webbing,
      .62+.53*sin(f*PI)-.25*hill(h-.58+.24*f,.064)),false,side<0);
    m.seam(12,t=>gusset(.74,t,.55),twine,.51);
  }
  // A curved yoke follows the metacarpals. Its seams run into the knuckles.
  function panel(f,h,r=0){
    const a=(f-.5)*2.03,s=lerp(-30+9*a*a+3.4*a,34-10*a*a+4*cos(5*a),h);
    const press=.85*sin(11*a+1.5*h)*hill(h-.56,.28)-1.1*hill(h-.78-.08*sin(4*a),.057);
    return point(s,a,r+.39+(2.78+press)*Math.pow(Math.max(0,sin(f*PI)*sin(h*PI)),.41));
  }
  m.grid(25,35,(i,j,f,h)=>{
    const shadow=.4*hill(h-.45,.081)+.35*hill(Math.min(1-h,f,1-f),.038);
    m.vertex(panel(f,h),reinforcement,leather,.98+.15*cos(5*f+3*h)-shadow);
  },false);
  for(const k of [.042,.958]){
    m.seam(11,t=>panel(k,t,.77));m.seam(23,t=>panel(t,k,.77));
    m.line(path(21,t=>panel(t,k-.025,.2)),.68,welt);
  }
  for(const k of [.268,.5,.732]){
    const stripe=t=>panel(k+.14*(.5-k)*sin(t*PI),.41+t*.45,.11);
    m.line(path(13,stripe),1.63,welt);
    m.seam(7,t=>stripe(t).add(V(1.47,0,0)),twine,.44);
  }
  // Four flexible knuckle guards sit over the roots, separated by cloth.
  for(let k=0;k<4;k++){
    const center=.5+(k-1.5)*.224;
    const knuckle=(f,h)=>{
      const curve=1-.31*Math.pow(2*h-1,4);
      const t=center+(f-.5)*.211*curve;
      const crown=Math.max(0,sin(PI*f)*sin(PI*h));
      const dome=Math.pow(crown,.32);
      // The moulding has a raised impact bridge and two recessed flex
      // grooves. The dark edge is the rubber seam below the hard shell.
      const cut=h+.15*Math.abs(f-.5);
      const notch=hill(cut-.304,.056)+hill(cut-.758,.059);
      const dent=hill(f-.5,.38)*notch;
      const bridge=hill(cut-.53,.108)*hill(f-.5,.36);
      const r=(9.7-1.1*Math.abs(k-1.7)-3.1*dent+2.3*bridge)*dome;
      const s=h*(.49-.04*Math.abs(k-1.5));
      const rim=hill(Math.min(f,1-f,h,1-h)-.078,.05);
      m.vertex(panel(t,s,.36+r),0x494940,shell,.29+.81*dome-.72*dent+.63*rim+.22*bridge);
    };
    m.grid(18,13,(i,j,f,h)=>knuckle(f,h),false);
  }
  for(let i=0;i<5;i++)digit(m,i);
  return m;
}

// A press stud with concentric retaining rings, built along the radial normal.
function stud(m,center,normal,r){
  const u=V(0,0,1),v=normal.clone().cross(u).normalize();u.crossVectors(v,normal);
  const rings=[[0,1],[.24,.98],[.33,.86],[.25,.73],[.33,.53],[.35,.18],[.31,.01]];
  m.grid(rings.length,20,(i,j,f)=>{
    const [h,d]=rings[i];
    m.vertex(center.clone().addScaledVector(normal,h*r).addScaledVector(u,d*r*cos(f*tau))
      .addScaledVector(v,d*r*sin(f*tau)),i===3?0x21241f:0x55574e,brass,.89+.11*cos(i));
  });
}
function strap(){
  const m=new Mesh();
  function point(z,t,r=0){
    const roll=.53*cos(t*4+.66*z);
    return V(-2+cos(t)*(44+r+roll),-10+sin(t)*(56+r+roll),z+1.1*sin(3*t));
  }
  const rings=[[38,-8],[39,-1],[41,1],[43,1],[44,-1],[46,1.8],[49,2],[52,1.4],
    [59,1.4],[64,1.9],[69,1.7],[71,0],[73,1],[76,.9],[78,-5]];
  m.grid(rings.length,40,(i,j,f)=>{
    const [z,r]=rings[i];
    m.vertex(point(z,f*tau,r),i<5||i>11?black:hide,leather,.87+.22*sin(6*f+z*.1));
  });
  // Rounded gussets keep the wrist sealed even with the sleeve at its
  // steepest angle during reloads and unarmed poses.
  for(const back of [true,false]){
    m.grid(6,32,(i,j,f,h)=>{
      const t=f*tau,a=h*PI*.5;
      const p=back?point(78,t,-5):point(38,t,-8);
      const z=back?78:38;
      m.vertex(V(-2+(p.x+2)*cos(a),-10+(p.y+10)*cos(a),
        z+(p.z-z)*cos(a)+(back?14:-8)*sin(a)),0x32352e,hooks,.82+.14*cos(a));
    },true,!back);
  }
  for(const z of [48,67])m.seam(56,t=>point(z,t*tau,2.61),twine,.63);
  // Adjustable hook-and-loop strap, reinforced edge and woven pull tab.
  function pad(t,h,r=0){
    return point(44+h*28,t*2.28-.93,r+3.6+2.1*sin(h*PI));
  }
  m.grid(15,39,(i,j,t,h)=>{
    const lip=hill(h-.07,.047)+hill(h-.93,.047);
    const dent=hill(t-.56-.067*sin(h*3.8),.058);
    m.vertex(pad(t,h,.65*lip-1.1*dent),0x444337,webbing,.92+.24*lip-.3*dent);
  },false);
  for(const h of [.10,.90])m.seam(24,t=>pad(t,h,.76),0x807d68,.66);
  for(const f of [.062,.91])m.seam(6,h=>pad(f,h,.78),0x8c8a74,.63);
  for(const t of [.68,.72,.76,.8])m.line(path(9,h=>pad(t,h,1.19)),1.33,0x4c5148,rubber,6);
  // Turn each cut edge underneath the strap. The keeper seats against
  // the lower layer and the returning end emerges through its opening.
  for(const side of [0,1]){
    m.grid(3,19,(i,j,u,t)=>{
      const p=pad(u,side),q=point(44+28*side,2.28*u-.93,-.6);
      m.vertex(q.lerp(p,t),trim,webbing,.56+.49*t);
    },false,side===1);
    m.grid(3,10,(i,j,h,t)=>{
      const p=pad(side,h),q=point(44+28*h,2.28*side-.93,-.6);
      m.vertex(q.lerp(p,t),trim,webbing,.56+.49*t);
    },false,side===0);
  }
  const keeper=(a,h,r)=>pad(.445+a,.5+h,r);
  // A bent metal loop with rounded corners. End sections run from the
  // buckle down into the leather, never relying on the fabric's normal.
  for(const side of [-1,1]){
    const u=.079*side;
    m.line([keeper(u,-.48,-2.8),keeper(u,-.525,.45),keeper(u,-.49,1.25),
      keeper(u,-.29,1.94),keeper(u,0,2.46),keeper(u,.29,1.94),
      keeper(u,.49,1.25),keeper(u,.525,.45),keeper(u,.48,-2.8)],1.82,0x88816b,brass,8);
    m.line(path(6,t=>keeper(.158*(t-.5),side*.521,.32)),1.89,0x777363,brass,8);
  }
  m.grid(7,11,(i,j,f,h)=>{
    const w=sin(f*PI);
    m.vertex(keeper(.164*(f-.5),.778*(h-.5),2.45+2.4*w),0x70654c,webbing,.67+.42*w);
  },false);
  // Bar tacks prevent the strap from splitting where it folds back.
  for(const k of [-1,1])m.seam(9,t=>pad(.12+.246*t,.5+k*.33*(2*t-1),.85),0x897d63,.58);
  return m;
}

function coat(){
  const m=new Mesh();
  // The ribbed cuff turns back under the fabric. Bias the folds so they
  // gather on the inside of the forearm rather than forming parallel rings.
  const shape=[[-31,3],[-28,24],[-24,38],[-18,44],[-10,47],[0,48],[7,48],[16,49],[31,51],[38,53],[43,56],
    [48,63],[54,74],[64,78],[77,79],[96,80],[117,78],[166,83],[221,89],[278,94],[349,95],[410,86]];
  function point(z,t,extra=0){
    const c=cos(t),s=sin(t),woolen=smoothstep(z,40,58);
    const r=profile(shape,z)[0];
    const bias=z+14*sin(t+.3)+6*sin(z*.052+2*t);
    const crease=z-131+25*cos(t+.27)-12*sin(2*t+.038*z);
    const tuck=z-64+10*sin(3*t+.5)+8*cos(2*t);
    const fold=5.6*hill(bias-78,9)-5.1*hill(bias-87,6)
      +4.3*hill(bias-99,10)-3.1*hill(bias-107,6)
      +(4.7*hill(crease+10,8)-6.1*hill(crease,5.2)+3.2*hill(crease-9,7))*(.72+.28*s)
      +3.51*hill(tuck+5,5.2)-3.9*hill(tuck,5)
      +hill(z-79,38)*(1.9*sin(16*t+.084*z)+1.4*sin(23*t-.036*z+1.6*c))
      +5.4*hill(bias-154+23*c,15)-3.5*hill(bias-171+17*c,8)
      +3.8*hill(bias-208-17*c,13)-3.9*hill(bias-221-12*c,9)
      +4.2*sin(.055*z+2*t)*smoothstep(z,234,315)
      +2.8*sin(3*t+.034*z)+1.77*sin(t*7+.025*z)+1.1*cos(11*t-.018*z);
    const radius=r+lerp(.89*sin(t*27+.23*sin(t*5+z*.11))+.56*cos(z*.37+1.8*sin(t*2)+.8*sin(t*5+z*.12))+1.35*sin(4*t+.04*z),fold,woolen)+extra;
    return V(c*radius,s*radius*1.019,z+3.71*sin(3*t)*hill(z-51,19));
  }
  const rows=[...path(31,t=>-31+74*t),...path(66,t=>45+192*t),...path(18,t=>243+167*t)];
  m.grid(rows.length,72,(i,j,f)=>{
    const z=rows[i],t=tau*f;
    const p=point(z,t),rise=Math.hypot(p.x,p.y)-profile(shape,z)[0];
    const ao=.96+.037*rise+.097*cos(27*t+.23*sin(t*5+z*.11))*(z<41?1:0)
      -.27*hill(z-36,9)+.067*cos(6*t+.04*z)-.19*hill(z-53,3.1);
    m.vertex(p,z<42?trim:z<49?olive:khaki,wool,ao);
  });
  // Folded sleeve hem and two lapped seams, with ochre thread.
  m.line(path(72,t=>point(51,t*tau,.5)),1.55,olive,wool,8);
  for(const z of [56,61])m.seam(82,t=>point(z,t*tau,1.08),0x888a71,.66);
  for(const start of [.54,3.49]){
    const seam=(t,a)=>point(57+342*t,start+.31*t+.052*sin(t*4.3)+a,1.3);
    m.line(path(84,t=>seam(t,0)),1.94,trim,wool,7);
    for(const k of [-1,1])m.seam(57,t=>seam(t,k*.051),0x80806c,.69);
  }
  // A stitched wrist tab conforms to the underlying pleats at every angle.
  function tab(u,v,h=0){
    const t=lerp(.75,2.18,u)+.075*(1-2*u)*Math.pow(2*v-1,6);
    const z=lerp(77,114,v)+5*cos(t*3)+2.8*sin(t*5+.68*v)
      +4*Math.pow(1-u,8)*Math.sign(.5-v)*Math.pow(Math.abs(.5-v)*2,2);
    const crease=hill(u-.59+.05*sin(PI*v),.05);
    return point(z,t,h+.81+(3.87-1.7*crease)*Math.pow(Math.max(0,sin(u*PI)*sin(v*PI)),.28));
  }
  m.grid(17,37,(i,j,f,h)=>m.vertex(tab(f,h),olive,webbing,
    .86+.22*sin(f*PI)-.28*hill(f-.59+.05*sin(PI*h),.05)),false);
  for(const k of [.028,.972])m.line(path(32,t=>tab(t,k,.4)),1.13,trim,wool,5);
  for(const k of [.092,.91])m.seam(21,t=>tab(t,k,1.22),0x92917a,.69);
  for(const k of [.029,.97])m.seam(7,t=>tab(k,t,1.22),0x92917a,.69);
  for(const f of [.28]){
    const p=tab(f,.5,1.3),n=V(p.x,p.y,0).normalize();
    stud(m,p,n,9.1);
  }
  return m;
}

for(const [i,m] of [glove(),strap(),coat()].entries()){
  m.finish(i,-1,i===2);
  m.finish(i+3,1,i===2);
}
doc.materials[0].name='Forge field gloves';
doc.materials[0].pbrMetallicRoughness={metallicFactor:.02,roughnessFactor:.79};
doc.asset.generator='Lets Tank - Forge gloves';
const pad=(data,fill=0)=>Buffer.concat([data,Buffer.alloc((4-data.length%4)%4,fill)]);
let cursor=0;
const tex=Buffer.concat(chunks.map((chunk,i)=>{
  doc.bufferViews[i].byteOffset=cursor;
  const raw=pad(chunk);cursor+=raw.length;
  return raw;
}));
doc.buffers[0].byteLength=tex.length;
const json=pad(Buffer.from(JSON.stringify(doc)),32);
const words=(...args)=>Buffer.from(new Uint32Array(args).buffer);
const glb=Buffer.concat([words(0x46546c67,2,json.length+tex.length+28,json.length,0x4e4f534a),
  json,words(tex.length,0x004e4942),tex]);
writeFileSync(new URL('./src/ForgeHands.glb.gz',import.meta.url),gzipSync(glb,{level:9}));
