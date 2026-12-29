// Private first-person view model. Run after port.mjs, using the same glTF
// that drives the full body. Keep its authored bind axes, UVs and weights.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {Matrix4,Quaternion,Vector3} from '../../demo/solo/node_modules/three/build/three.module.js';
import {fingerKeys} from './fingerKeys.mjs';

// An optional <NAME>_FULL GLB retains the original topology even when
// the matching body is simplified for multiplayer.
const options=['player','ceobe','tide','kokoro','miyabi'];
const character=(process.argv[2]??'--player').replace(/^--/,'');
if(!options.includes(character))throw Error('Specify one of '+options.join(', '));
const si=character==='player',ceobe=character==='ceobe',tide=character==='tide';
const kokoro=character==='kokoro',miyabi=character==='miyabi';
const id=si?'hands':character+'Hands';
const source=readFileSync(process.env[character.toUpperCase()+'_FULL']||
  new URL('../generated/'+character+'.glb',import.meta.url));
const start=20+source.readUInt32LE(12),model=JSON.parse(source.subarray(20,start));
const bytes=source.subarray(start+8);
const inputView=i=>{
  const v=model.bufferViews[i],o=v.byteOffset||0;
  return bytes.subarray(o,o+v.byteLength);
};
function read(index){
  const a=model.accessors[index],v=inputView(a.bufferView);
  const Ctor=({5123:Uint16Array,5126:Float32Array,5125:Uint32Array})[a.componentType];
  const n=({SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16})[a.type];
  return new Ctor(v.buffer,v.byteOffset+(a.byteOffset||0),a.count*n);
}
const joints=model.skins[0].joints;
const world=read(model.skins[0].inverseBindMatrices);
const pivot=i=>new Vector3().fromArray(world,i*16+12).negate();
const parent=new Map();
joints.forEach((node,i)=>{
  for(const child of model.nodes[node].children||[])parent.set(joints.indexOf(child),i);
});

const g={asset:{...model.asset,generator:'Lets Tank • continuous radial wrist rig'},
  scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],skins:[],animations:[],
  materials:[],textures:[],samplers:model.samplers,images:[],accessors:[],
  bufferViews:[],buffers:[{byteLength:0}]};
const chunks=[];
function view(a){
  const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength),n=(4-b.length%4)%4;
  chunks.push(b,Buffer.alloc(n));
  const offset=g.buffers[0].byteLength;
  g.buffers[0].byteLength+=b.length+n;
  return g.bufferViews.push({buffer:0,byteOffset:offset,byteLength:b.length})-1;
}
function put(items,n,integer=false,bounds=false){
  if(integer&&items.some(i=>i>65535||i<0))throw Error('Hand index out of range');
  const array=integer?Uint16Array.from(items):Float32Array.from(items);
  if(!array.every(Number.isFinite))throw Error('Invalid hand geometry or animation');
  const a={componentType:integer?5123:5126,count:array.length/n,bufferView:view(array),
    type:n===16?'MAT4':n===1?'SCALAR':'VEC'+n};
  if(bounds){
    a.min=Array(n).fill(Infinity);a.max=Array(n).fill(-Infinity);
    array.forEach((v,i)=>{a.min[i%n]=Math.min(a.min[i%n],v);a.max[i%n]=Math.max(a.max[i%n],v);});
  }
  return g.accessors.push(a)-1;
}
function node(parent,props){
  const index=g.nodes.push(props)-1;
  if(parent==null)g.scenes[0].nodes.push(index);
  else (g.nodes[parent].children??=[]).push(index);
  return index;
}
const time=put(Array.from({length:15},(_,i)=>i*.5),1,false,true);
// Interpolating curved edge subdivision. The correction follows both
// tangent planes. Matching positions on separate UV charts use the same
// tangent, while each chart keeps its own UVs and split normals.
function refine(piece,passes=1){
  let {points,index}=piece;
  const key=p=>[p.x,p.y,p.z].map(v=>Math.round(v*1e6)).join();
  for(let pass=0;pass<passes;pass++){
    const split=new Map(),smooth=new Map(),next=[],end=points.length;
    for(const {p,n} of points){
      const k=key(p);
      if(!smooth.has(k))smooth.set(k,new Vector3());
      smooth.get(k).add(n);
    }
    for(const n of smooth.values())n.normalize();
    const normals=points.map(({p})=>smooth.get(key(p)));
    function halfway(i,j){
      const id=i<j?i*end+j:j*end+i;
      if(split.has(id))return split.get(id);
      const a=points[i],b=points[j],m=mix(a,b,.5);
      const e=b.p.clone().sub(a.p),na=normals[i],nb=normals[j];
      const alignment=na.dot(nb);
      if(alignment>.05){
        // Limit long, nearly axial edgelines so a long forearm polygon
        // cannot acquire the same bulge as a short, curved knuckle edge.
        const k=.125*Math.min(1,.024/Math.max(.00001,e.length()));
        m.p.addScaledVector(na,-k*e.dot(na)).addScaledVector(nb,k*e.dot(nb));
      }
      if(m.n.lengthSq()<.5)m.n.copy(a.n);
      normalizeWeights(m);
      split.set(id,points.length);points.push(m);return points.length-1;
    }
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];
      const u=halfway(a,b),v=halfway(b,c),w=halfway(c,a);
      next.push(a,u,w,u,b,v,w,v,c,u,v,w);
    }
    index=piece.index=next;
  }
  return piece;
}

function normalizeWeights(v){
  const merged=new Map();
  for(const [k,w] of v.weights)merged.set(k,(merged.get(k)||0)+w);
  v.weights=[...merged].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,4);
  const sum=v.weights.reduce((s,p)=>s+p[1],0);
  if(!sum)throw Error('Unweighted hand vertex');
  v.weights.forEach(p=>p[1]/=sum);
}

// Accentuate the padded knuckles, finger pads and narrow flexion grooves
// of the fitted gauntlet. Distances are measured along the authored joints,
// in metres, so both hands can use the same physical dimensions.
function tailor(piece,wrist,origin,inward){
  const digits=[5,9,13,17,21].map(start=>{
    const joint=Array.from({length:4},(_,i)=>pivot(wrist+start+i).sub(origin));
    const axis=joint[3].clone().sub(joint[0]).normalize();
    return {axis,joint,t:joint.map(p=>p.clone().sub(joint[0]).dot(axis))};
  });
  const palmAxis=pivot(wrist+15).sub(origin).normalize();
  const bell=x=>Math.exp(-x*x);
  const material=g.materials[piece.layer.output].name;
  const clamp=v=>Math.max(0,Math.min(1,v));
  for(const v of piece.points){
    const {p,n}=v;
    const influence=[0,0,0,0,0];
    for(const [i,w] of v.weights){
      const k=Math.floor((i-wrist-5)/4);
      if(k>=0&&k<5)influence[k]+=w;
    }
    let height=0,shade=1,blush=0;
    const plump=new Vector3();
    for(let k=0;k<5;k++){
      const w=influence[k];if(!w)continue;
      const {axis,joint,t}=digits[k];
      const x=p.clone().sub(joint[0]).dot(axis);
      // Expand pads along local finger sections, not along a single palm
      // normal. This keeps the original painted nail beds and fingertips
      // aligned through independently weighted interphalangeal joints.
      const j=x<t[1]?0:x<t[2]?1:2;
      const center=joint[j].clone().lerp(joint[j+1],clamp((x-t[j])/(t[j+1]-t[j])));
      const radial=p.clone().sub(center);
      radial.addScaledVector(axis,-radial.dot(axis));
      const u=clamp((x+.006)/.019);
      const mid=bell((x-(t[1]+t[2])*.5)/.017);
      const flesh=kokoro ? .118 : si ? .092 : miyabi ? .095 : .085;
      const gain=u*flesh*(.68+.32*mid)*(k ? .91 : .52);
      plump.addScaledVector(radial,w*gain*Math.min(1,.011/(radial.length()+1e-6)));
      const inside=n.dot(inward),palm=clamp(inside),back=clamp(-inside);
      const outer=bell(x/.009)+.8*bell((x-t[1])/.006)+.6*bell((x-t[2])/.004);
      const fold=bell((x-t[1])/.0027)+bell((x-t[2])/.0022);
      const pad=bell((x-(t[2]+t[3])*.5)/.008);
      height+=w*(.00073*outer*back+.00065*pad*palm-.00028*fold*palm);
      // Sidewall roll separates the bases of the four fingers. Pad the
      // thenar only near the thumb root to keep its web free when closing.
      const sidewall=1-Math.abs(inside);
      // Slightly pink knuckles and softer fingertip gradients read against
      // the cool cabin lighting without replacing the original albedo.
      blush+=w*(.6*outer*back+.84*pad+.25*fold+.15*palm);
      shade-=w*.08*sidewall*bell((x-.005)/.019);
      if(k>0){
        height-=w*.00014*bell((x-.011)/.013)*sidewall;
        shade-=w*(.095*bell((x-.008)/.013)*sidewall+.036*fold);
      }else{
        height+=w*.00095*bell((x-.006)/.017)*palm;
        shade-=w*.053*bell((x-.009)/.008);
      }
      shade+=w*(.092*outer*back-.162*fold*(.32+.68*palm)+.022*pad);
    }
    // Intermetacarpal shadows are strongest across the small depressions
    // between the tendons. Weight-free wrist and nail surfaces stay clean.
    const longitudinal=p.dot(palmAxis);
    if(longitudinal>.015&&longitudinal<.095){
      const across=p.z;
      const dorsal=clamp(-n.dot(inward))*bell((longitudinal-.055)/.027);
      for(const k of [1,2,3,4]){
        const ridge=bell((across-digits[k].joint[0].z*.83)/.005);
        height+=.00048*dorsal*ridge;
        shade+=.053*dorsal*(ridge-.45);
      }
    }
    const fade=clamp((longitudinal-.004)/.008);
    if(material==='Nails'){
      p.addScaledVector(plump,fade);
      continue;
    }
    p.addScaledVector(n,height*fade).addScaledVector(plump,fade);
    const skin=material==='Skin'&&!si;
    const warmth=skin?clamp(blush*fade):0;
    v.color=[1,1-warmth*.168,1-warmth*.136];
    v.shade=Math.max(.54,Math.min(1,1+(shade*.981-1)*fade));
    v.color=v.color.map(channel=>channel*v.shade);
  }
  return piece;
}

// Author the silhouette in the unposed wrist frame. The input art was
// built for arms hanging at the sides, where the cuff can sit away from
// the wrist. A camera-mounted arm needs a fitted oval section and a taper
// from the joint to the upper forearm. Keep the wrist cut bit-identical.
function contour(piece,forward,inward,side){
  const label=g.materials[piece.layer.output].name;
  const skin=label==='Skin',trim=label==='Trim'||label==='Uniform'||label.startsWith('Cuff');
  const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
  const bell=x=>Math.exp(-x*x);
  for(const v of piece.points){
    const {p}=v;
    const d=-p.dot(forward);
    if(d<-.054)continue;
    const along=p.dot(inward),rise=p.z;
    const wrist=smooth((d+.049)/.049);
    const mass=smooth((d-.025)/.107)*(1-.46*smooth((d-.166)/.105));
    let sx=1,sy=1,shift=0,vertical=0;
    if(ceobe){
      // Gather the thick bomber under the original wrist straps.
      if(label==='Jacket'){
        const gather=.042+.165*smooth((d-.020)/.135);
        sx=1-gather;sy=sx;
        shift=-.002*bell((d-.09)/.09);
      }else if(skin&&d>0){
        sx=1-.04*smooth(d/.06);
        shift=.017*smooth((d-.045)/.149);
      }
    }else if(kokoro){
      if(label==='Dress'){
        // The wide denim hems used to hover above the arm. Tailor the
        // flare at the elbow and leave room for the underlying sleeve.
        vertical=-.022+.008*smooth((d-.180)/.075);
        shift=-.028+.009*smooth((d-.180)/.075);
        sx=1.12;sy=.94;
      }else if(trim){sx=.925;sy=.95;}
      else{
        sx=1+wrist*(.138+.115*mass);sy=1+wrist*(.11+.114*mass);
      }
    }else if(tide){
      sx=1+wrist*(.056+.137*mass);sy=1+wrist*(.031+.131*mass);
      shift=.008*smooth(d/.222);
      if(trim){sx=.97;sy=.98;}
    }else if(si){
      if(trim){sx=.912;sy=.908;}
      else{
        sx=1+wrist*(.095+.034*mass);sy=1+wrist*(.067+.045*mass);
        shift=.016*smooth(d/.24);
      }
    }else if(miyabi){
      // One sleeve shares the hand material. Use the same longitudinal
      // profile on both sides so neither elbow balloons in a rifle pose.
      const cloth=smooth((d-.026)/.048);
      sx=1+.045*wrist-.104*cloth;sy=1+.032*wrist-.081*cloth;
      shift=.006*smooth(d/.145);
    }
    p.addScaledVector(inward,along*(sx-1)+shift);
    p.z=rise*sy+vertical;
    if(d<0||!skin)continue;
    // Local contact shadow beneath jewellery. Fade fully before the seam.
    let shade=1;
    if(si&&side<0)shade-=.176*(bell((d-.008)/.009)+bell((d-.038)/.011));
    if(kokoro&&side<0)shade-=.154*bell((d-.019)/.009);
    if(tide)shade-=.183*bell((d-.025)/.014);
    if(miyabi)shade-=.17*bell((d-.007)/.005);
    shade=1+(shade-1)*smooth(d/.006);
    v.color=[shade,shade,shade];
  }
}

const layers=new Map();
function patch(name){
  if(!layers.has(name)){
    const mesh=model.meshes.find(m=>m.name===name);
    if(!mesh)throw Error(character+' is missing the '+name+' surface');
    const {attributes,material,indices}=mesh.primitives[0];
    const [p,n,t,j,w]=['POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0'].map(k=>read(attributes[k]));
    const output=g.materials.push(structuredClone(model.materials[material]))-1;
    layers.set(name,{p,n,t,j,w,faces:read(indices),output,coords:[]});
  }
  return layers.get(name);
}

// Exact clipping at the forearm rings, including an interpolated four-bone
// skin at the new edges. The hand and sleeve meet at one shared ring.
function mix(a,b,t){
  return {p:a.p.clone().lerp(b.p,t),n:a.n.clone().lerp(b.n,t).normalize(),
    uv:a.uv.map((x,i)=>x+(b.uv[i]-x)*t),weights:a.weights.map(([k,v])=>[k,v*(1-t)])
      .concat(b.weights.map(([k,v])=>[k,v*t]))};
}
function cut(layer,origin,forward,lo,hi,bracelet=false,radius=.1){
  const {p,n,t,j,w,faces}=layer,points=[],index=[],lookup=new Map();
  const out=v=>{
    if(!lookup.has(v))lookup.set(v,points.push(v)-1);
    return lookup.get(v);
  };
  const vertex=Array.from({length:p.length/3},(_,i)=>{
    const point=new Vector3().fromArray(p,3*i).sub(origin),axis=point.dot(forward);
    const weights=[];
    for(let k=i*4;k<i*4+4;k++)if(w[k]>0)weights.push([j[k],w[k]]);
    return {p:point,n:new Vector3().fromArray(n,3*i),uv:[t[i*2],t[i*2+1]],axis,weights,
      radial:point.lengthSq()-axis*axis};
  });
  const planes=[{at:lo,sign:1,rim:[]},{at:hi,sign:-1,rim:[]}];
  for(let f=0;f<faces.length;f+=3){
    let poly=[vertex[faces[f]],vertex[faces[f+1]],vertex[faces[f+2]]];
    if(bracelet){
      // Only the left wrist has the double row of beads and silk ties.
      if(!poly.every(v=>v.weights.some(([b])=>b>=344&&b<=350)))continue;
      // The pendant below the cuff is a separate cloth-sim chain. Keep
      // the two closed cords; leave its dangling attachment on the body.
      if(g.materials[layer.output].name==='Uniform'&&poly.some(v=>v.uv[1]<.90))continue;
    }else{
      if(poly.some(v=>v.radial>radius*radius)||poly.every(v=>v.axis<lo)||poly.every(v=>v.axis>hi))continue;
      for(const plane of planes){
        const {at,sign,rim}=plane,clipped=[],edge=[];
        for(let i=0;i<poly.length;i++){
          const a=poly[i],b=poly[(i+1)%poly.length];
          const inside=(a.axis-at)*sign>=0;
          if(inside)clipped.push(a);
          if(inside!==((b.axis-at)*sign>=0)){
            const v=mix(a,b,(at-a.axis)/(b.axis-a.axis));
            v.axis=at;clipped.push(v);edge.push(v);
          }
        }
        if(edge.length===2)rim.push(edge);
        poly=clipped;
      }
    }
    for(let i=2;i<poly.length;i++)index.push(out(poly[0]),out(poly[i-1]),out(poly[i]));
  }
  for(const {rim,sign} of planes){
    if(!rim.length)continue;
    // Keep a common open seam at the exact PMX wrist. Its opposing edge
    // uses identical positions, normals and UVs on the neighbouring part.
    if(g.materials[layer.output].name==='Skin'&&Math.abs(rim[0][0].axis)<1e-6)continue;
    const normal=forward.clone().multiplyScalar(-sign),center=new Vector3();
    for(const [a] of rim)center.add(a.p);
    center.divideScalar(rim.length);
    // A rounded socket conceals the cut even when the wrist is at
    // right angles to the forearm. Keep the elbow end flat, out of view.
    const rounded=Math.abs(rim[0][0].axis)<.07;
    // Only the palm needs a deep cap. The forearm also stretches in the
    // view driver, so a long sleeve cap would poke out of a bent wrist.
    const depth=rounded ? (sign>0 ? .013 : .004) : 0;
    const first=rim[0][0],steps=rounded?5:1;
    const hub=out({...first,p:center.clone().addScaledVector(normal,depth),n:normal});
    const cap=(v,i)=>{
      if(!i)return out(v);
      if(i===steps)return hub;
      const angle=i/steps*Math.PI*.5,f=Math.sin(angle);
      const p=center.clone().lerp(v.p,Math.cos(angle)).addScaledVector(normal,depth*f);
      const n=v.n.clone().lerp(normal,f).normalize();
      return out({...v,p,n});
    };
    for(let [a,b] of rim){
      if(a.p.clone().sub(center).cross(b.p.clone().sub(center)).dot(normal)<0)[a,b]=[b,a];
      let l=out(a),r=out(b);
      for(let i=1;i<=steps;i++){
        const nextL=cap(a,i),nextR=cap(b,i);
        index.push(l,r,nextL);
        if(i<steps)index.push(r,nextR,nextL);
        l=nextL;r=nextR;
      }
    }
  }
  if(!index.length)throw Error('Missing wrist mesh');
  if(bracelet&&g.materials[layer.output].name==='Uniform'){
    // The four cord ends disappear into the dangling accessory in the
    // full body. Close the original square openings for close views.
    const unique=new Map(),edges=new Map();
    const ids=points.map(({p},i)=>{
      const key=p.toArray().map(x=>x.toFixed(6)).join();
      if(!unique.has(key))unique.set(key,i);
      return unique.get(key);
    });
    for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
      const a=ids[index[i+j]],b=ids[index[i+(j+1)%3]];
      if(!edges.delete(b+':'+a))edges.set(a+':'+b,[a,b]);
    }
    const next=new Map(edges.values());
    while(next.size){
      const [a,b]=next.entries().next().value,c=next.get(b),d=next.get(c);
      if(next.get(d)!==a)throw Error('Unexpected bracelet end');
      index.push(a,c,b,a,d,c);
      for(const v of [a,b,c,d])next.delete(v);
    }
  }
  for(const v of points)normalizeWeights(v);
  return {points,index,layer};
}

// Select each outfit's actual surfaces. Radius and axial clipping exclude
// leg straps, torso and other items sharing the same material atlas.
function outfit(side,sleeve,bracelet,origin,forward){
  const extract=(name,lo,hi,radius)=>cut(patch(name),origin,forward,lo,hi,false,radius);
  if(bracelet){
    if(si)return ['Trim','Uniform'].map(name=>cut(patch(name),origin,forward,0,0,true));
    if(tide)return ['CuffA','CuffB'].map(name=>extract(name,-.10,.01));
    return [extract('Trim',-.045,.01)];
  }
  if(!sleeve){
    // Miyabi's left cuff shares a material with her fingers. A cut
    // through the cuff would leave a piece of dark cloth on her palm.
    const hand=[extract('Skin',0,.19)];
    if(ceobe)hand.push(extract('Gloves',-.085,.19));
    if(kokoro)hand.push(extract('Nails',0,.19));
    return hand;
  }
  const arm=[extract('Skin',-.286,0)];
  if(ceobe){
    const jacket=extract('Jacket',-.284,.03,.125);
    // The loose sleeves flatten slightly against the arm in the ready pose.
    for(const {p} of jacket.points){
      const radial=p.clone().addScaledVector(forward,-p.dot(forward));
      p.addScaledVector(radial,-.12);
    }
    arm.push(jacket,extract('Trim',-.075,.05));
  }
  if(kokoro)arm.push(extract('Dress',-.286,-.10));
  if(miyabi&&side>0)arm.push(extract('Jacket',-.286,.02));
  return arm;
}

// Weld duplicate exports only when all surface and skin attributes match.
// Position resolution is under 0.01 mm. Use the exact integer-sum glTF
// convention for 8-bit normalized weights to avoid drifting fingertips.
function prepare(piece){
  const points=[],seen=new Map();
  const ids=piece.points.map(v=>{
    const p=v.p.toArray().map(x=>Math.round(x*131072));
    const n=v.n.toArray().map(x=>Math.round(x*2048));
    const uv=v.uv.map(x=>Math.round(x*131072));
    const weights=v.weights.map(([joint,w])=>[joint,Math.round(w*255)]);
    weights[0][1]+=255-weights.reduce((s,[,w])=>s+w,0);
    const key=[p,n,uv,weights,v.color].join();
    if(!seen.has(key)){
      seen.set(key,points.length);
      points.push({p:p.map(x=>x/131072),n:n.map(x=>x/2048),weights,uv:v.uv,color:v.color});
    }
    return seen.get(key);
  });
  return {points,index:piece.index.map(i=>ids[i]),layer:piece.layer};
}
function unorm(values,n,wide=false){
  const array=wide?Uint16Array.from(values):Uint8Array.from(values);
  if(!array.every((v,i)=>v===values[i]))throw Error('Invalid normalized attribute');
  return g.accessors.push({componentType:wide?5123:5121,normalized:true,count:array.length/n,
    bufferView:view(array),type:'VEC'+n})-1;
}

function limb(side,sleeve,braceletParent=null){
  const bracelet=braceletParent!=null;
  const letter=side===1?'R':'L',wrist=side===1?138:90;
  const name=(bracelet?'Bracelet_':sleeve?'Sleeve_':'Gauntlet_')+letter;
  const origin=pivot(wrist);
  const forward=pivot(wrist+15).sub(origin).setZ(0).normalize();
  const inward=new Vector3(-side*forward.y,side*forward.x,0);
  const pieces=outfit(side,sleeve,bracelet,origin,forward);
  // Increase resolution only where the source is coarse. The two original
  // Ceobe hands already include detailed nail beds and separate edges.
  for(const piece of pieces){
    const faces=piece.index.length/3;
    if(g.materials[piece.layer.output].name==='Skin'){
      // Both sides of the cut need exactly the same edge tessellation.
      if(!ceobe&&!tide)refine(piece);
      continue;
    }
    if(ceobe||(tide&&!bracelet)||faces>=4700)continue;
    refine(piece,faces<680&&!bracelet?2:1);
  }
  if(!sleeve)tailor(pieces[0],wrist,origin,inward);
  if((ceobe||kokoro)&&!sleeve)tailor(pieces[1],wrist,origin,inward);
  if(si&&!bracelet)for(const {p} of pieces[0].points){
    // Fill the wrist slightly inside its original double bracelet.
    const x=p.dot(forward),radial=p.clone().addScaledVector(forward,-x);
    p.addScaledVector(radial,.12*Math.exp(-(Math.max(0,x/.030)**2)));
  }
  for(const piece of pieces)contour(piece,forward,inward,side);
  // Fingers -> -Z, thumb -> +Y, palm -> -side X. The camera transform
  // and forearm stretch are parents of the unchanged body bind axes.
  const basis=new Matrix4().set(forward.y,-forward.x,0,0, 0,0,1,0, -forward.x,-forward.y,0,0, 0,0,0,1);
  // Preserve each character's proportions. A small, uniform view scale
  // brings the palm and distal joints into reach of the shared prop sockets.
  const eyeScale=({player:1.09,ceobe:1.11,tide:1.11,kokoro:1.08,miyabi:1.04})[character];
  // A cartridge is much wider than a gun grip. Place its axis relative
  // to each rig's middle knuckle, without changing the finger lengths.
  const shellInset=pivot(wrist+13).sub(origin).dot(forward)*eyeScale-.067-.027;
  const group=node(braceletParent,{name,extras:sleeve?undefined:{shellInset}});
  const stretch=node(group,{name:'Socket_'+name,translation:sleeve?[0,0,0]:[0,-.010,.067],
    scale:[eyeScale,eyeScale,eyeScale]});
  const frame=node(stretch,{name:'Bind_'+name,rotation:new Quaternion().setFromRotationMatrix(basis).toArray()});
  const used=new Set();
  for(const {points} of pieces)for(const v of points)for(const [j] of v.weights)used.add(j);
  if(!sleeve){
    used.add(wrist);
    // Only the original player has all four accessory bones above the wrist.
    for(let i=si?1:5;i<=24;i++)used.add(wrist+i);
  }
  // Keep the wrist's twist and elbow ancestors. Omit the shoulder and trunk.
  for(const i of used){
    const p=parent.get(i);
    if(p!=null&&p>=wrist-9)used.add(p);
  }
  const ids=[],nodes=new Map(),mapping=new Map(),inverse=[];
  function visit(i){
    if(!used.has(i)||ids.includes(i))return;
    visit(parent.get(i));ids.push(i);
  }
  for(const i of used)visit(i);
  for(const [k,i] of ids.entries()){
    mapping.set(i,k);
    const joint=model.nodes[joints[i]],p=parent.get(i),offset=pivot(i).sub(origin);
    const local=used.has(p)?joint.translation:offset.toArray();
    nodes.set(i,node(nodes.get(p)??frame,{name:(sleeve&&(!si||i<344)?(bracelet?'Cord_':'Arm_')+letter+'_':'')+joint.name,
      translation:local,extras:joint.extras}));
    inverse.push(...new Matrix4().makeTranslation(-offset.x,-offset.y,-offset.z).toArray());
  }
  // Cuff and glove share arc joints through the wrist. They are separate
  // siblings so the original animation channels and bind frame are intact.
  const stations=[0,.015,.030,.045,.060,.108,.286];
  const guides=[];
  if(sleeve||ceobe)for(let i=0;i<stations.length;i++){
    const slot=node(frame,{name:'Flex_'+name+'_'+i,extras:{distance:stations[i]}});
    mapping.set(-1-i,nodes.size+guides.length);
    guides.push(slot);
    inverse.push(...new Matrix4().toArray());
  }
  for(const piece of pieces){
    for(const v of piece.points){
      const d=-v.p.dot(forward);
      if(sleeve||d>1e-6&&ceobe){
        // Blend in physical distance instead of sorting by mesh index.
        let j=1;
        while(j<stations.length-1&&d>stations[j])j++;
        const u=Math.min(1,Math.max(0,(d-stations[j-1])/(stations[j]-stations[j-1])));
        v.weights=[[-j,1-u],[-j-1,u]];
      }else if(d>-.016){
        // Fade wrist rotation to zero at the shared cut, including in an
        // offline animation preview where there is no arm controller.
        const a=Math.min(1,Math.max(0,-d/.016));
        v.weights=[[parent.get(wrist),1-a],[wrist,a]];
      }
    }
  }
  const skin=g.skins.push({name:'Skin_'+name,skeleton:frame,joints:[...nodes.values(),...guides],
    inverseBindMatrices:put(inverse,16)})-1;
  for(const {layer,index,points} of pieces.map(prepare)){
    const positions=[],normals=[],uv=[],joint=[],weight=[],tint=[];
    const colored=points.some(v=>v.color);
    for(const v of points){
      if(colored)tint.push(...(v.color??[1,1,1]));
      positions.push(...v.p);normals.push(...v.n);uv.push(...v.uv);
      for(let i=0;i<4;i++){
        const pair=v.weights[i];joint.push(pair?mapping.get(pair[0]):0);weight.push(pair?pair[1]:0);
      }
    }
    const label=g.materials[layer.output].name;
    const meshName=(label==='Skin'?(sleeve?'Forearm':'Glove'):label)+'_'+letter;
    const attrs={POSITION:put(positions,3,false,true),NORMAL:put(normals,3),
      JOINTS_0:put(joint,4,true),WEIGHTS_0:unorm(weight,4)};
    if(tint.length)attrs.COLOR_0=put(tint,3);
    layer.coords.push({uv,attrs});
    const mesh=g.meshes.push({name:meshName,primitives:[{attributes:attrs,
      indices:put(index,1,true),material:layer.output}]})-1;
    node(frame,{name:meshName,mesh,skin});
    console.log(meshName,points.length,'vertices',index.length/3,'triangles');
  }
  if(!sleeve){
    const channels=[],samplers=[];
    for(const {bone,quaternions} of fingerKeys(side,{forward,inward,pivot,kokoro,miyabi})){
      if(!nodes.has(bone)||quaternions.length!==15)throw Error('Invalid finger channel '+bone);
      const sampler=samplers.push({input:time,output:put(quaternions.flat(),4),interpolation:'LINEAR'})-1;
      channels.push({sampler,target:{node:nodes.get(bone),path:'rotation'}});
    }
    g.animations.push({name,channels,samplers});
  }else if(!bracelet&&(tide||((si||kokoro)&&side<0))){
    // The rigid wrist section of the sleeve carries the separate trim.
    limb(side,true,group);
  }
}
for(const side of [-1,1]){limb(side,false);limb(side,true);}

// Crop each source atlas to its hand and sleeve UVs with a gutter. This
// avoids shipping a second set of full-body textures for the view model.
for(const [name,{coords,output}] of layers){
  const pbr=g.materials[output].pbrMetallicRoughness;
  if(name==='Skin')pbr.roughnessFactor=si?.49:.72;
  if(name==='Gloves')pbr.roughnessFactor=.53;
  if(name==='Nails')pbr.roughnessFactor=.36;
  if(name==='Trim'||name.startsWith('Cuff')){pbr.metallicFactor=.18;pbr.roughnessFactor=.39;}
  const tex=model.textures[pbr.baseColorTexture.index],image=model.images[tex.source];
  const input=inputView(image.bufferView);
  const convert=(...args)=>execFileSync('magick',['-',...args],{input,maxBuffer:20e6});
  const dims=convert('-format','%w %h','info:').toString().trim().split(' ').map(Number);
  const low=dims.slice(),high=[0,0];
  for(const {uv} of coords)uv.forEach((x,i)=>{
    const j=i%2;
    low[j]=Math.min(low[j],Math.max(0,Math.floor(x*dims[j])-12));
    high[j]=Math.max(high[j],Math.min(dims[j],Math.ceil(x*dims[j])+12));
  });
  const size=high.map((x,i)=>x-low[i]);
  // No alpha is used by the hands. Preserve small charts losslessly, use
  // full-chroma JPEG on the large clothing atlases to limit download size.
  const jpeg=size[0]*size[1]>175000;
  const texture=convert('-crop',size.join('x')+'+'+low.join('+'),'+repage','-strip',
    ...(jpeg?['-resize','1024x1024>','-sampling-factor','4:4:4','-quality','93','jpeg:-']:['png24:-']));
  const src=g.images.push({name,mimeType:jpeg?'image/jpeg':'image/png',bufferView:view(texture)})-1;
  pbr.baseColorTexture.index=g.textures.push({source:src,sampler:0})-1;
  for(const {uv,attrs} of coords){
    const chart=uv.map((x,i)=>(x*dims[i%2]-low[i%2])/size[i%2]);
    attrs.TEXCOORD_0=chart.every(x=>x>=0&&x<=1)?unorm(chart.map(x=>Math.round(x*65535)),2,true):put(chart,2);
  }
}
function pack(json){
  const body=Buffer.from(JSON.stringify(json)),pad=Buffer.alloc((4-body.length%4)%4,32);
  const n=body.length+pad.length,b=json.buffers[0].byteLength;
  const int=(...a)=>Buffer.from(Uint32Array.from(a).buffer);
  return Buffer.concat([int(0x46546c67,2,28+n+b,n,0x4e4f534a),body,pad,int(b,0x004e4942),...chunks]);
}
const dest=new URL('../local/',import.meta.url);
mkdirSync(dest,{recursive:true});
const glb=pack(g),packed=gzipSync(glb,{level:9});
writeFileSync(new URL(id+'.glb',dest),glb);
writeFileSync(new URL(id+'.glb.gz',dest),packed);
if(process.env.RIG_TEST_FILE){
  const rig=structuredClone(g);
  delete rig.images;delete rig.textures;
  for(const m of rig.materials)delete m.pbrMetallicRoughness.baseColorTexture;
  writeFileSync(process.env.RIG_TEST_FILE,pack(rig));
}
console.log('Rigged hands',glb.length,packed.length);
