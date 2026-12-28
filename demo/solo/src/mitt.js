// A glove is one quad surface. Fingers share their webs with the palm and
// the thumb grows through a side opening. Bend the coarse cage, then smooth
// twice, preserving the leather's shading across the moving joints.
import * as T from 'three';

const {lerp,clamp}=T.MathUtils;
function subdivision(n,faces){
  const edges=[],byKey=new Map(),quads=[];
  const stars=Array.from({length:n},()=>[]);
  for(let i=0;i<faces.length;i++){
    const f=faces[i];
    const sides=f.map((a,j)=>{
      const b=f[(j+1)%f.length],key=Math.min(a,b)*n+Math.max(a,b);
      let edge=byKey.get(key);
      if(edge===undefined){
        edge=n+faces.length+edges.length;byKey.set(key,edge);
        edges.push([a,b]);
      }
      edges[edge-n-faces.length].push(n+i);
      stars[a].push(b,n+i);
      return edge;
    });
    for(let j=0;j<f.length;j++)quads.push([f[j],sides[j],n+i,sides[(j+f.length-1)%f.length]]);
  }
  // Precompute the Catmull-Clark stencil once. Evaluation uses no temporary
  // vectors and reads face centres before moving the original vertices.
  const size=n+faces.length+edges.length,indices=[],weights=[],offset=[0],dest=[];
  function entry(i,k){indices.push(3*i);weights.push(k);}
  function end(i){dest.push(3*i);offset.push(indices.length);}
  faces.forEach((f,i)=>{for(const v of f)entry(v,1/f.length);end(n+i);});
  edges.forEach((e,i)=>{
    if(e.length!==4)throw Error('Open glove seam');
    for(const v of e)entry(v,.25);
    end(n+faces.length+i);
  });
  stars.forEach((star,i)=>{
    const m=star.length/2;
    entry(i,1-2/m);
    for(const v of star)entry(v,1/(m*m));
    end(i);
  });
  const idx=new Uint32Array(indices),w=new Float32Array(weights),count=3*n;
  function apply(input,out){
    for(let i=0;i<size;i++){
      let x=0,y=0,z=0;
      for(let j=offset[i];j<offset[i+1];j++){
        const k=idx[j],a=w[j],v=k<count?input:out;
        x+=v[k]*a;y+=v[k+1]*a;z+=v[k+2]*a;
      }
      const d=dest[i];out[d]=x;out[d+1]=y;out[d+2]=z;
    }
    return out;
  }
  return {apply,faces:quads,size};
}

function pattern(){
  const pts=[],colors=[],faces=[];
  function vertex(x,y,z,c){
    pts.push(x,y,z);colors.push(...new T.Color(c).toArray());return pts.length/3-1;
  }
  // Ring ordering is counterclockwise from the wrist. Each quad has its
  // outer normal facing away from the central axis.
  function join(a,b,slot=false){
    for(let i=0;i<a.length;i++){
      if(slot&&i>=1&&i<5)continue;
      const j=(i+1)%a.length;faces.push([a[i],a[j],b[j],b[i]]);
    }
  }
  function cap(ring,flip=false){
    const mid=vertex(0,0,0,0xfec874);
    for(let i=0;i<ring.length;i+=2){
      const face=[ring[i],ring[i+1],ring[(i+2)%ring.length],mid];
      faces.push(flip?face.reverse():face);
    }
    return mid;
  }
  const rim=[],roots=[];
  // Each finger is an octagon. Its lower edge is shared with the next digit.
  for(let i=0;i<4;i++){
    const y=.053-i*.035;
    const arc=[vertex(.030,y,-.032,0xf6b760)];
    if(i)arc.push(roots[i-1][7],roots[i-1][6],roots[i-1][5]);
    else arc.push(vertex(.025,.070,-.030,0xf9bf6f),vertex(0,.072,-.030,0xffbd68),vertex(-.023,.069,-.029,0xf2a254));
    arc.push(vertex(-.024,y,-.030,0xd88344));
    for(const x of [-.022,0,.024])
      arc.push(vertex(x,y-.0175,i===3?-.024:-.03,i===3?0xe08b46:0xca763e));
    roots.push(arc);
  }
  rim.push(roots[0][1],roots[0][2],roots[0][3]);
  for(const arc of roots)rim.push(arc[4],arc[5]);
  rim.push(roots[3][6],roots[3][7]);
  for(let i=3;i>=0;i--){rim.push(roots[i][0]);if(i)rim.push(roots[i][1]);}
  function palm(z,rx,ry,dy,opening=false){
    return rim.map((v,i)=>{
      if(opening&&i>1&&i<5)return null;
      const a=pts[v*3]/.03,b=pts[v*3+1]/.07;
      return vertex(a*rx*(1.23-.29*b*b),b*ry*(1.075-.11*a*a)+dy,z,
        i>=3&&i<=10?0xdf8f4b:i===11?0xe59b52:0xebaa54);
    });
  }
  const mid=palm(.001,.039,.072,0,true),heel=palm(.036,.037,.062,-.004),wrist=palm(.071,.031,.044,-.010);
  join(rim,mid,true);join(mid,heel,true);join(heel,wrist);
  const center=cap(wrist);pts[3*center+2]=.071;
  const opening=[...rim.slice(1,6),mid[5],...heel.slice(1,6).reverse(),mid[1]];
  function tube(start,shades,reverse){
    let prev=start;
    const rings=[];
    for(const c of shades){
      const next=start.map((_,i)=>vertex(0,0,0,i===4&&!reverse?0xda8c48:c));
      if(reverse)join(prev,next);else join(next,prev);
      prev=next;rings.push(next);
    }
    return {rings,tip:cap(prev,!reverse)};
  }
  const fingers=roots.map(r=>tube(r,[0xf4ad58,0xf4ad58,0xf1ac5a,0xfabc69,0xffc675,0xffcd80],false));
  const thumb=tube(opening,[0xeea153,0xfbb663,0xfbb866,0xffc676,0xffcd80],true);
  const first=subdivision(pts.length/3,faces),second=subdivision(first.size,first.faces);
  const index=[];
  for(const [a,b,c,d] of second.faces)index.push(a,b,c,a,c,d);
  const tmp=new Float32Array(first.size*3);
  function smooth(p,out){return second.apply(first.apply(p,tmp),out);}
  return {pts,thumb,fingers,smooth,index,size:second.size,
    colors:smooth(colors,new Float32Array(second.size*3))};
}

let cut;
const lengths=[.111,.118,.108,.088],widths=[.0218,.0224,.0217,.0198];
const along=[.176,.385,.56,.737,.88,.97],width=[1.09,1.055,1.03,1.01,.85,.51];
const circle=n=>Array.from({length:n},(_,i)=>[Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n)]);
const section=circle(8),round=circle(12).map((_,i,list)=>list[(i+7)%12]);
const thumbAlong=[.18,.44,.68,.85,.96],thumbWidth=[.035,.031,.029,.025,.015];
export function makeMitt(parent,cloth){
  cut??=pattern();
  const g=new T.BufferGeometry(),p=new Float32Array(cut.pts);
  const pos=new T.BufferAttribute(new Float32Array(cut.size*3),3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',pos);g.setAttribute('color',new T.BufferAttribute(cut.colors,3));
  g.setIndex(cut.index);g.boundingSphere=new T.Sphere(new T.Vector3(),.24);
  const skin=new T.Mesh(g,cloth);parent.add(skin);skin.name='glove';
  const P=new T.Vector3(),A=P.clone(),B=P.clone(),C=P.clone(),D=P.clone(),U=P.clone(),V=P.clone();
  function put(id,x,y,z){
    p[id*3]=x;p[id*3+1]=y;p[id*3+2]=z;
  }
  // Free hands breathe. A closed fist only deforms when the grip changes.
  let lastGrip=-1,lastRadius,lastGun,lastTrigger,lastSide;
  function bend(grip,radius,point,gun,trigger,flex,brace,side){
    if(grip===1&&lastGrip===grip&&lastRadius===radius&&lastGun===gun&&lastSide===side&&
       (!gun||side<0||lastTrigger===trigger))return;
    lastGrip=grip;lastRadius=radius;lastGun=gun;lastSide=side;lastTrigger=trigger;
    const tight=grip*clamp((.07-radius)/.054,0,1);
    for(let i=0;i<4;i++){
      const {rings,tip}=cut.fingers[i],index=gun&&side>0&&i===0;
      const loose=lerp(.22+i*.083+flex-(i===0?point*.19:0),.045,brace);
      const start=index && gun!=='rifle' ? .245 : index ? -.17 : lerp(loose,.60,grip)-.058*tight;
      const arc=index ? (gun==='rifle' ? 2.45 : 2.25)+.32*trigger : lerp(.88+i*.195+flex*2-(i===0?point*.56:0),1.12,grip)+1.82*tight;
      const spread=(1.5-i)*(.069+.13*brace)*(1-grip)+(index?.055:0);
      const length=lengths[i]*(1-.09*tight),r=widths[i]*(1-.10*tight);
      let x=0,z=i===3?-.026:-.031,prev=0;
      for(let k=0;k<=rings.length;k++){
        const t=along[k]??1;
        const half=start+arc*(prev+t)*.5,angle=start+arc*t;
        x-=length*(t-prev)*Math.sin(half);
        z-=length*(t-prev)*Math.cos(half);
        prev=t;
        const y=.053-i*.035+length*spread*t;
        if(k===rings.length){put(tip,x,y,z);break;}
        const cs=Math.cos(angle),sn=Math.sin(angle);
        for(let j=0;j<8;j++){
          const [xx,yy]=section[j],h=xx*r*width[k]*1.12;
          put(rings[k][j],x+h*cs,y+yy*r*width[k],z-h*sn);
        }
      }
    }
    // The thumb opposes the finger arc. Ease the web over the grip then
    // lay the soft pad across the barrel, handle or fingertips.
    A.set(-.009,.044,.006);
    B.set(-.045,.084,.015);
    C.set(-.081+.009*flex,.081+.01*point,-.02-.018*point);
    D.set(-.094+.013*tight,.055,.047-.050*tight);
    if(gun){
      // Curl around the rear of the grip. Leave the slide clear.
      if(side>0&&gun==='rifle')D.set(-.081,.056,-.037);
      else if(side>0){
        B.set(-.054,.046,.102);
        D.set(-.099,.052,-.001);
      }else D.set(-.049,.056,-.080);
    }
    C.lerp(D,grip);
    const {rings,tip}=cut.thumb;
    for(let i=0;i<rings.length;i++){
      const t=thumbAlong[i],r=thumbWidth[i];
      P.copy(A).multiplyScalar((1-t)**2).addScaledVector(B,2*t*(1-t)).addScaledVector(C,t*t);
      D.subVectors(B,A).multiplyScalar(1-t).addScaledVector(C,t).addScaledVector(B,-t).normalize();
      U.set(-D.y,D.x,0).normalize();V.crossVectors(D,U);
      for(let j=0;j<12;j++){
        const x=r*round[j][0],y=r*round[j][1];
        put(rings[i][j],P.x+x*U.x+y*V.x,P.y+x*U.y+y*V.y,P.z+x*U.z+y*V.z);
      }
    }
    put(tip,C.x,C.y,C.z);
    cut.smooth(p,pos.array);pos.needsUpdate=true;g.computeVertexNormals();
  }
  return {skin,bend};
}
