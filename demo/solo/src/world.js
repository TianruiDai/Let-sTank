// Rain Swift • sky, sand, a single M4A3, and the marks it leaves.
// +X is right, -Z is forward. Angles in the simulation increase clockwise.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const PI = Math.PI, TAU=2*PI, up=V(0,1), front=V(0,0,-1);
const heading = (yaw,pitch=0)=>V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
const lightDir=V(-.62,.91,-.54).normalize();
function rng(seed) {
  return ()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
}
function tex(draw,w=256,h=w) {
  const el=document.createElement('canvas');el.width=w;el.height=h;
  draw(el.getContext('2d'),w,h);
  const t=new T.CanvasTexture(el); t.colorSpace=T.SRGBColorSpace; return t;
}
// Fixed seed, seamless square of hand-cut facets. Mipmapping keeps the horizon
// quiet and the little stone-coloured flecks give the driver a speed cue.
function sandMap(){
  const r=rng(202412),n=32,step=32,size=step*n;
  const nodes=Array.from({length:n*n},()=>[r()*.8,r()*.8,r()]);
  function point(i,j){
    const [u,v,h]=nodes[(i+n)%n+n*((j+n)%n)];
    return [(i+u)*step,(j+v)*step,h];
  }
  const map=tex(c=>{
    const tri=(a,b,d)=>{
      const u=(a[0]+b[0]+d[0])/size*TAU/3,v=(a[1]+b[1]+d[1])/size*TAU/3;
      const m=(a[2]+b[2]+d[2])/3-.5;
      const coast=Math.sin(u*2+Math.cos(v*3))*Math.cos(v*4)+Math.cos(u*4+v*2)*.43;
      const shade=Math.floor(m*26+coast*12);
      const ochre=coast<-.47?4:0;
      c.fillStyle=c.strokeStyle='rgb('+(232+shade)+','+(171+shade-ochre)+','+(90+shade-ochre)+')';
      c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.lineTo(d[0],d[1]);c.closePath();c.fill();c.stroke();
    };
    for(let i=-1;i<n;i++)for(let j=-1;j<n;j++){
      const a=point(i,j),b=point(i+1,j),d=point(i,j+1),e=point(i+1,j+1);
      if(a[2]>.5){tri(a,b,d);tri(e,d,b);}else{tri(a,b,e);tri(e,d,a);}
    }
    for(let j=0;j<790;j++){
      const x=r()*size,y=r()*size,w=1+r()**3*8;
      c.fillStyle=r()<.48?'#98502261':'#ffe598b8';
      c.beginPath();c.moveTo(x-w,y);c.lineTo(x-w*.17,y-w*.42);
      c.lineTo(x+w,y-w*.21);c.lineTo(x+w*.18,y+w*.44);c.closePath();c.fill();
    }
  },size);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=2;
  return map;
}

// Model cloud banks in sky space. Flat faces, a cool underside, warm tops.
function cloudBanks(){
  const random=rng(431),pieces=[];
  const lo=new T.Color(0xbddde1),hi=new T.Color(0xfff8dd);
  function tuft(x,y,z,w,h,d){
    const geo=new T.IcosahedronGeometry(1,1);
    geo.rotateY(random()*TAU).rotateZ((random()-.5)*.52);
    const a=geo.attributes.position,colors=[],color=new T.Color();
    for(let j=0;j<a.count;j+=3){
      const edge=(a.getY(j)+a.getY(j+1)+a.getY(j+2))/3;
      const side=(a.getX(j)+a.getX(j+1)+a.getX(j+2))/3;
      const f=edge-side*.32;
      color.copy(lo).lerp(hi,f<-.53?.09:f<-.15?.58:f<.19?.89:1);
      for(let k=j;k<j+3;k++){
        // Flatten the base of each puff into a single cumulus shelf.
        a.setXYZ(k,x+w*a.getX(k),y+h*Math.max(-.43,a.getY(k)),z+d*a.getZ(k));
        colors.push(color.r,color.g,color.b);
      }
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    pieces.push(geo);
  }
  function bank(angle,height,scale){
    const X=Math.sin(angle)*267,Z=-Math.cos(angle)*267;
    const cx=Math.cos(angle),cz=Math.sin(angle);
    const slices=[[-41,20,6],[-23,24,14],[-5,26,24],[16,20,15],[38,19,7]];
    for(const [dx,w,h] of slices){
      const d=dx*scale,r=h*scale*(.74+random()*.44);
      tuft(X+cx*d,height+r*.37,Z+cz*d,w*scale,r,scale*14);
    }
  }
  bank(-.58,26,1.14);bank(.445,19,.83);bank(.96,34,1.08);
  bank(-1.28,19,.59);
  for(let i=0;i<7;i++)bank(1.49+i*.50,17+random()*18,.66+random()*.55);
  for(let i=0;i<9;i++)bank(i*.703+.045,69+random()*93,.66+random()*1.71);
  const geo=mergeGeometries(pieces);
  pieces.forEach(g=>g.dispose());
  return new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true}));
}
function plain(scene){
  const uniforms={tone:{value:sandMap()},lightVec:{value:lightDir}};
  const sky=new T.Mesh(new T.SphereGeometry(550,32,20),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v;
    uniform vec3 lightVec;
    void main(){
      vec3 d=normalize(v);
      float h=max(0.,d.y);
      float l=dot(d,lightVec);
      vec3 haze=vec3(1.,.919,.71);
      vec3 col=mix(haze,vec3(.256,.749,.94),1.-exp(-h*18.));
      col=mix(col,vec3(.063,.426,.828),smoothstep(.0,.88,h));
      col+=vec3(1.,.82,.46)*(.29*pow(max(l,0.),12.)+.38*pow(max(l,0.),130.)+smoothstep(.9988,.999,l));
      gl_FragColor=vec4(col,1.);
    }`
  }));
  sky.add(cloudBanks());scene.add(sky);
  const mat=new T.MeshLambertMaterial({color:0xffffff,fog:false});
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,uniforms);
    sh.vertexShader='varying vec3 ground;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n ground=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader='varying vec3 ground; uniform sampler2D tone; uniform vec3 lightVec;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
      vec2 uv=ground.xz;
      vec3 eye=ground-cameraPosition;
      float dst=length(eye);
      vec3 small=texture2D(tone,uv*.043).rgb;
      vec3 broad=texture2D(tone,vec2(uv.x-uv.y,uv.x+uv.y)*.008).rgb;
      diffuseColor.rgb=mix(small,broad,.22)*vec3(.94,.98,1.04);
    `).replace('#include <opaque_fragment>',`
      vec3 dust=vec3(1.,.826,.477);
      outgoingLight=mix(outgoingLight,dust,1.-exp(-max(0.,dst-4.)*.022));
      #include <opaque_fragment>
    `);
  };
  const sand=new T.Mesh(new T.PlaneGeometry(720,720),mat);
  sand.rotation.x=-PI/2;sand.receiveShadow=true;
  scene.add(sand);
  return pos=>{sky.position.copy(pos);sand.position.set(pos.x,0,pos.z);};
}
// Build each stationary assembly in its own local space, then batch by finish.
function batch(parent){
  const entries=new Map();
  function place(finish,g,x,y,z,rx=0,ry=0,rz=0){
    if(g.index)g=g.toNonIndexed();
    g.rotateX(rx).rotateY(ry).rotateZ(rz);g.translate(x,y,z);
    if(!entries.has(finish)) entries.set(finish,[]);
    entries.get(finish).push(g);
  }
  const box=(m,x,y,z,w,h,d,...a)=>place(m,new T.BoxGeometry(w,h,d),x,y,z,...a);
  const disc=(m,x,y,z,r,h,axis='y',n=20,r2=r)=>place(m,new T.CylinderGeometry(r,r2,h,n),x,y,z,axis==='z'?PI*.5:0,0,axis==='x'?PI*.5:0);
  const ring=(m,x,y,z,r,t,axis='y')=>place(m,new T.TorusGeometry(r,t,6,24),x,y,z,axis==='y'?-PI*.5:0,axis==='x'?PI*.5:0);
  function rod(m,r,p,q){
    const a=V(...p),b=V(...q),v=b.clone().sub(a),mid=b.clone().add(a).multiplyScalar(.5);
    const g=new T.CylinderGeometry(r,r,v.length(),8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.normalize()));
    place(m,g,mid.x,mid.y,mid.z);
  }
  function shell(m,levels,round=0){
    const points=[],n=round||8;
    for(const [y,w,fore,aft,cut=.1] of levels){
      const corners=[[-w+cut,fore],[w-cut,fore],[w,fore+cut],[w,aft-cut],[w-cut,aft],[-w+cut,aft],[-w,aft-cut],[-w,fore+cut]];
      for(let i=0;i<n;i++){
        const a=TAU*i/n;
        const [x,z]=round?[w*Math.sin(a),fore+(aft-fore)*(.5-.5*Math.cos(a))]:corners[i];
        points.push(x,y,z);
      }
    }
    const idx=[];
    for(let k=1;k<levels.length;k++)for(let j=0;j<n;j++){
      const a=n*(k-1)+j,b=n*(k-1)+(j+1)%n;
      idx.push(a,a+n,b,b,a+n,b+n);
    }
    const top=n*(levels.length-1);
    for(let j=1;j<n-1;j++)idx.push(0,j,j+1,top,top+j+1,top+j);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(idx);
    g.computeVertexNormals();g.setAttribute('uv',new T.BufferAttribute(new Float32Array(points.length/3*2),2));
    const flat=g.toNonIndexed();if(!round)flat.computeVertexNormals();place(m,flat,0,0,0);
  }
  function done(){
    for(const [finish,parts] of entries){
      const group=mergeGeometries(parts);
      const mesh=new T.Mesh(group,finish);
      mesh.castShadow=!finish.transparent; mesh.receiveShadow=true;
      parent.add(mesh);parts.forEach(g=>g.dispose());
    }
  }
  return {box,disc,rod,ring,shell,place,done};
}
// The player's own avatar in the external view. Four rigid pieces allow a
// blink, a glance towards the camera and a small startled bob on recoil.
function lookout(tower){
  const part=parent=>{const o=new T.Group();parent.add(o);return o;};
  const actor=part(tower),torso=part(actor),head=part(torso),eyes=part(head);
  actor.position.set(.428,1.087,.368);
  const vertexPaint=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.94});
  function model(parent){
    const parts=[];
    function shape(c,g,x,y,z,rx=0,ry=0,rz=0){
      if(g.index)g=g.toNonIndexed();
      g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
      const a=[],color=new T.Color(c);
      for(let i=0;i<g.attributes.position.count;i++)a.push(color.r,color.g,color.b);
      g.setAttribute('color',new T.Float32BufferAttribute(a,3));parts.push(g);
    }
    function oval(c,x,y,z,w,h,d,rz=0,ry=0,n=12){
      shape(c,new T.SphereGeometry(1,n,Math.max(6,Math.round(n*.65))).scale(w,h,d),x,y,z,0,ry,rz);
    }
    function loop(c,x,y,z,r,w,ax=0,ay=0){
      shape(c,new T.TorusGeometry(r,w,6,18),x,y,z,ax,ay);
    }
    function done(){
      const mesh=new T.Mesh(mergeGeometries(parts),vertexPaint);
      mesh.castShadow=true;parent.add(mesh);
      parts.forEach(g=>g.dispose());
    }
    return {oval,shape,loop,done};
  }
  const t=model(torso),h=model(head),e=model(eyes),rim=model(actor);
  const skin=0xffbd7d,rose=0xf68559,nose=0xeb543e,ink=0x221a23,hair=0x40251f;
  const helm=0x976037,hide=0x603923,trim=0xc48a4e,brass=0xf2ae46;
  const jacket=0x829842,cuff=0x536436,scarf=0xf0a12c,goggles=0x21405a;
  rim.oval(0x221c20,0,.004,0,.339,.022,.339);
  rim.loop(0x4b6638,0,.002,0,.348,.045,PI*.5);
  rim.done();
  t.oval(jacket,0,.089,.018,.286,.267,.249);
  t.oval(cuff,0,.243,-.018,.266,.128,.206);
  t.oval(scarf,0,.285,-.011,.27,.092,.252,-.1);
  t.oval(scarf,-.181,.232,-.219,.066,.101,.06,-.71);
  for(const s of [-1,1]){
    const x=s*.224;
    t.oval(jacket,s*.248,.148,-.031,.112,.137,.179,-s*.40);
    t.oval(cuff,x,.112,-.165,.101,.091,.13,s*.12);
    t.oval(hide,x,.066,-.242,.106,.084,.102);
    for(let i=-1;i<=1;i++)t.oval(helm,x+i*.052,.05,-.309,.035,.074,.046,s*.14);
    t.oval(trim,x-s*.080,.10,-.264,.041,.041,.075,-s*.24);
  }
  t.done();
  h.oval(skin,0,0,0,.396,.393,.369,0,0,18);
  h.oval(skin,0,-.126,-.104,.35,.249,.278);
  h.oval(hair,0,-.212,-.343,.081,.062,.036);
  h.oval(0xffd8a4,.004,-.19,-.371,.057,.019,.014);
  // Low leather cap with padded ribs and a pair of raised driving goggles.
  h.oval(hide,0,.251,.024,.446,.269,.433,0,0,16);
  h.oval(helm,0,.263,.026,.442,.286,.415,0,0,16);
  for(let j=-2;j<=2;j++)h.oval(helm,j*.133,.314,.019,.099,.243-Math.abs(j)*.037,.351,-j*.157);
  h.oval(hide,0,.271,0,.463,.081,.434);
  h.oval(trim,0,.281,-.382,.133,.029,.048);
  for(const s of [-1,1]){
    h.oval(hide,.37*s,.081,.034,.096,.251,.204,.11*s);
    h.oval(ink,s*.426,.034,.06,.075,.168,.166);
    h.oval(helm,s*.46,.031,.06,.059,.136,.138);
    h.oval(trim,s*.498,.031,.06,.029,.088,.087);
    h.oval(skin,s*.376,-.065,-.097,.092,.092,.074);
    h.oval(rose,s*.401,-.066,-.148,.049,.057,.034);
    h.oval(rose,.26*s,-.095,-.268,.072,.037,.025,0,-s*.69);
    // Black bean eyes with a single enamel catchlight.
    e.oval(ink,.148*s,0,-.344,.048,.073,.03,0,-s*.30);
    e.oval(0xffffff,.148*s+.011,.026,-.373,.012,.016,.008);
    h.oval(hair,s*.156,.114+(s===1?.021:0),-.348,.082,.026,.034,-s*.23,-s*.36);
    h.oval(hair,s*.103,-.156,-.382,.133,.055,.053,-s*.198);
    h.oval(hair,s*.217,-.162,-.351,.065,.033,.038,s*.59,-s*.42);
    const gx=s*.172;
    h.oval(hide,gx,.299,-.353,.164,.161,.092,0,-.29*s,16);
    h.loop(brass,gx,.299,-.394,.125,.022,0,-.31*s);
    h.oval(goggles,gx,.299,-.399,.119,.119,.047,0,-.31*s,16);
    h.oval(0x73b8c5,gx+.029,.348,-.436+.008*s,.045,.018,.009,-.52,-.34*s);
  }
  h.oval(nose,0,-.067,-.412,.143,.119,.134,.09,0,14);
  h.oval(0xffb17b,.042,-.022,-.532,.034,.014,.009,-.36);
  h.done();e.done();
  eyes.position.y=.013;
  let watch=0,ready=false;
  return function pose(s,dt){
    actor.visible=s.external;
    if(!actor.visible){ready=false;return;}
    const t=s.time,az=s.orbit+PI-s.turret,wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));
    // He leans out to watch the orbit camera, then occasionally glances away.
    if(!ready){watch=wrap(az);ready=true;}
    watch+=wrap(az-watch)*(1-Math.exp(-dt*7));
    const flinch=s.recoil||0;
    torso.rotation.y=-watch;
    torso.position.y=.007*Math.sin(t*2.9);
    head.position.set(0,.642+.012*Math.sin(t*2.9)+.012*Math.sin(t*13)*Math.min(1,Math.abs(s.speed)/6),-.013+flinch*.064);
    head.rotation.set(s.elevation-.204+.038*Math.sin(t*1.7)+flinch*.31,.11*Math.sin(t*1.14)+.23*Math.pow(Math.max(0,Math.sin(t*1.76)),8),.064*Math.sin(t*1.5)-.086,'YXZ');
    const blink=(t+1.3)%3.56;
    eyes.scale.y=Math.max(.054,Math.min(1,Math.abs(blink-.122)*11));
  };
}

function vehicle(scene){
  const make=(parent)=>{const g=new T.Group();parent.add(g);return g;};
  const hull=make(scene),tower=make(hull),gun=make(tower),hood=make(scene),bow=make(hull);
  bow.position.set(.54,1.399,-2.457);
  const contact=tex((c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0);
    for(const [x,o] of [[0,0],[.1,.18],[.2,.91],[.28,.95],[.5,.8],[.72,.95],[.8,.91],[.9,.18],[1,0]])g.addColorStop(x,'rgba(255,255,255,'+o+')');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    const v=c.createLinearGradient(0,0,0,h);
    for(const [x,o] of [[0,0],[.22,1],[.78,1],[1,0]])v.addColorStop(x,'rgba(255,255,255,'+o+')');
    c.globalCompositeOperation='destination-in';c.fillStyle=v;c.fillRect(0,0,w,h);
  },64,128);
  const ao=new T.Mesh(new T.PlaneGeometry(4.18,6.43),new T.MeshBasicMaterial({
    color:0x23190d,map:contact,transparent:true,opacity:.88,depthWrite:false
  }));
  ao.rotation.x=-PI*.5;ao.position.y=.013;hull.add(ao);
  tower.position.set(0,1.70,-.29);gun.position.set(0,.47,-.88);
  const matte=c=>new T.MeshStandardMaterial({color:c,roughness:.89,flatShading:true});
  const green=matte(0x7e9749),shade=matte(0x485e37),light=matte(0xbbba71),metal=matte(0x535647),dark=matte(0x27272d);
  const fabric=matte(0xcda14c),strap=matte(0x704121),glass=matte(0x144458),lamp=matte(0xffdf8f),rubber=matte(0x26292c);
  const paint=(draw,w,h)=>new T.MeshBasicMaterial({map:tex(draw,w,h),transparent:true,depthWrite:false,side:T.DoubleSide});
  const star=paint(c=>{
    c.fillStyle='#fffae6';c.strokeStyle='#fffae6';c.lineWidth=9;c.beginPath();c.arc(128,128,117,0,TAU);c.stroke();
    c.beginPath();
    for(let i=0;i<10;i++){const a=PI*i/5,r=i%2?42:110;c.lineTo(128+Math.sin(a)*r,128-Math.cos(a)*r);}c.fill();
  });
  const code=paint(c=>{c.fillStyle='#eee5c9';c.font='bold 48px monospace';c.textAlign='center';c.fillText('U.S.A.  3046217',256,50);},512,64);
  const {box,disc,rod,ring,shell,place,done}=batch(hull);
  shell(shade,[[.37,.85,-2.48,2.44],[.83,.91,-2.84,2.56],[1.22,.91,-2.72,2.66]]);
  shell(green,[[1.12,1.24,-2.67,2.65],[1.60,1.22,-2.18,2.62],[1.72,1.21,-2.05,1.25]]);
  place(star,new T.PlaneGeometry(.55,.55),-.118,1.426,-2.39,-PI*.238,PI,0);
  box(shade,0,1.15,-2.68,1.83,.09,.15,.32);
  for(let i=-7;i<=7;i++)disc(metal,.119*i,1.15,-2.77,.029,.032,'z',6);
  // Raised sprockets with three VVSS trucks, return rollers and linked shoes.
  const path=[[-2.59,.69],[-2.58,.94],[-2.4,1.10],[2.38,1.10],[2.56,.94],[2.60,.70],[2.52,.51],[1.87,.075],[1.70,.042],[-1.70,.042],[-1.88,.08],[-2.5,.51]];
  // Straight tangents on the road contact and return sections.
  const segments=path.map(([z,y],i)=>{const q=path[(i+1)%path.length];return new T.LineCurve3(V(0,y,z),V(0,q[1],q[0]));});
  const belt=new T.CurvePath();segments.forEach(q=>belt.add(q));
  const len=belt.getLength(),k=84,spacing=len/k;
  for(let i=0;i<path.length;i++){
    const seg=segments[i],pos=seg.getPoint(.5),tan=seg.getTangent(.5);
    for(let sign of [-1,1])box(dark,sign*1.115,pos.y,pos.z,.408,.068,seg.getLength()+.015,Math.atan2(-tan.y,tan.z));
  }
  for(let sign of [-1,1]){
    const x=sign*1.12;
    box(shade,x,1.174,0,.6,.07,5.58);
    box(green,sign*1.413,1.15,0,.045,.107,5.53);
    for(const z of [-2.26,2.26]){
      disc(metal,x,.777,z,.325,.415,'x');
      disc(shade,1.34*sign,.777,z,.271,.053,'x');
      ring(green,1.369*sign,.777,z,.203,.031,'x');
      disc(green,1.386*sign,.777,z,.114,.1,'x',12);
      for(let j=0;j<8;j++)disc(dark,1.373*sign,.777+.146*Math.sin(TAU*j/8),z+.146*Math.cos(TAU*j/8),.038,.007,'x',8);
    }
    for(const z of [-1.36,0,1.36]){
      for(const dz of [-.346,.346]){
        const zz=z+dz;
        disc(rubber,x,.361,zz,.288,.36,'x');
        disc(shade,1.301*sign,.361,zz,.244,.044,'x');
        ring(green,1.324*sign,.361,zz,.205,.021,'x');
        disc(metal,1.37*sign,.361,zz,.08,.088,'x',10);
        rod(green,.071,[sign*1.35,.361,zz],[sign*1.35,.605,z]);
      }
      disc(dark,x,.906,z+.19,.15,.31,'x',12);
      box(shade,1.2*sign,.693,z,.33,.31,.53);
      box(green,1.376*sign,.691,z,.091,.266,.349);
      box(green,1.31*sign,.87,z,.215,.07,.59);
      for(let j=-1;j<=1;j++)disc(light,1.423*sign,.718,z+j*.114,.023,.028,'x',6);
    }
    place(code,new T.PlaneGeometry(1.36,.17),sign*1.237,1.417,.503,0,sign*PI*.5);
    // Front hatches, running lights, lifting eyes.
    disc(shade,.653*sign,1.733,-1.574,.378,.071);
    disc(green,.653*sign,1.78,-1.574,.35,.055);
    box(shade,sign*.653,1.854,-1.738,.336,.105,.148);
    box(glass,sign*.653,1.86,-1.813,.266,.055,.023);
    disc(shade,sign*.98,1.428,-2.512,.119,.169,'z');
    disc(lamp,sign*.98,1.425,-2.602,.096,.021,'z');
    ring(metal,sign*.98,1.439,-2.599,.136,.021,'z');
    ring(shade,sign*.78,.661,-2.793,.114,.03,'x');
    ring(green,sign*1.,1.695,2.39,.078,.022,'x');
    box(shade,.825*sign,1.309,2.649,.56,.461,.12);
    box(metal,.825*sign,1.309,2.717,.593,.06,.045);
    box(dark,.849*sign,.81,2.619,.384,.251,.139);
    box(shade,.849*sign,.88,2.728,.429,.096,.129);
    for(let z of [-1.24,-1.04,-.42,1.55,2.34])box(shade,1.267*sign,1.331,z,.078,.235,.071,0,0,.215*sign);
  }
  disc(shade,.54,1.399,-2.45,.195,.16,'z');
  const mg=batch(bow);
  mg.disc(metal,0,0,-.427,.035,.751,'z',10);mg.done();
  // Access-panel bolts, spare cans and tie-downs on the engine deck.
  for(const sign of [-1,1]){
    for(let i=0;i<4;i++)disc(light,sign*(.61+.145*i),1.432,2.728,.018,.026,'z',6);
    ring(metal,sign*.49,.692,2.617,.079,.021,'x');
    box(metal,sign*.49,.692,2.55,.13,.231,.152);
    const x=sign*.934;
    box(shade,x,1.833,1.601,.354,.4,.29);
    box(green,x,1.892,1.602,.358,.132,.295);
    box(metal,x,2.044,1.602,.242,.044,.051);
    for(const b of [-1,1])box(metal,x+b*.09,2.011,1.602,.028,.08,.049);
    box(fabric,x,1.88,1.606,.048,.381,.303);
  }
  for(let i=0;i<13;i++)box(metal,0,1.726-i*.006,1.229+i*.073,1.164,.072,.029,.27);
  for(let i=-4;i<=4;i++)box(metal,i*.124,1.298,2.669,.092,.379,.046);
  for(let j=0;j<2;j++){
    const z=2.113+.321*j;
    disc(fabric,0,1.81,z,.166,1.636,'x',10);
    for(const x of [-.614,-.09,.613])disc(strap,x,1.81,z,.177,.062,'x',10);
  }
  done();
  const t=batch(tower);
  t.disc(shade,0,.071,0,.912,.192,'y',28);
  t.shell(green,[[.123,.948,-.948,1.124],[.247,1.043,-1.011,1.264],[.61,.999,-.936,1.227],[.792,.87,-.79,1.071],[.845,.767,-.67,1.01]],28);
  t.box(shade,0,.459,-.899,1.155,.611,.323);
  t.box(green,0,.517,1.174,1.034,.438,.29);
  t.box(metal,0,.514,1.314,1.16,.098,.089);
  for(const s of [-1,1]){
    t.place(star,new T.PlaneGeometry(.594,.594),s*1.04,.436,.092,0,PI*.5*s,-s*.114);
    t.ring(green,.769*s,.656,-.59,.082,.021,'z');
    const x=s*.428,z=s>0?.368:.053;
    t.disc(shade,x,.861,z,.347,.093,'y');
    t.disc(green,x,.931,z,.307,.06,'y');
    if(s>0){
      t.disc(glass,x,.984,z,.281,.09,'y',12);
      for(let j=0;j<6;j++)t.disc(shade,x+.265*Math.sin(j*PI/3),.987,z+.265*Math.cos(j*PI/3),.028,.1,'y',6);
      t.disc(green,x,1.057,z,.316,.073,'y');
    }
    t.box(shade,x,s>0?1.11:1.001,z,.188,.051,.066);
  }
  t.rod(dark,.012,[-.541,.73,.891],[-.587,2.49,1.04]);
  t.disc(shade,-.541,.826,.895,.052,.192);
  t.disc(shade,-.356,1.013,.799,.051,.42);
  t.box(metal,-.356,1.219,.717,.134,.128,.439);
  t.box(green,-.495,1.215,.755,.146,.165,.207);
  t.disc(dark,-.356,1.227,.125,.03,.877,'z',10);
  t.done();
  const pose=lookout(tower);
  const g=batch(gun);
  g.disc(green,0,0,-.28,.31,.992,'x',16);
  g.disc(shade,0,0,-.492,.224,.283,'z');
  g.disc(green,0,0,-.689,.14,.349,'z',20,.119);
  g.disc(green,0,0,-1.523,.13,1.866,'z',12,.105);
  g.disc(shade,0,0,-2.44,.142,.098,'z',12);
  g.disc(dark,0,0,-2.49,.09,.016,'z',12);
  g.disc(metal,.306,0,-.74,.037,.577,'z',10);
  g.done();
  const pads=new T.InstancedMesh(new T.BoxGeometry(.445,.093,spacing*.712),metal,k*2);
  pads.frustumCulled=false;hull.add(pads);
  const dummy=new T.Object3D();
  let travel=0;
  function roll(ds){
    travel=(travel-ds)%spacing;
    for(let i=0;i<k;i++){
      const p=((i+.5)*spacing+travel+len)%len/len,a=belt.getPoint(p),b=belt.getPoint((p+.001)%1);
      dummy.rotation.x=Math.atan2(a.y-b.y,b.z-a.z);
      for(let j=0;j<2;j++){
        dummy.position.set(j?1.115:-1.115,a.y,a.z);
        dummy.updateMatrix();pads.setMatrixAt(i*2+j,dummy.matrix);
      }
    }
    pads.instanceMatrix.needsUpdate=true;
  }
  roll(0);
  // A separate near-field mesh keeps the driver's prism clear of the turret.
  const h=batch(hood);
  h.box(green,0,1.72,-1.89,2.49,.051,.624);
  h.box(shade,0,1.747,-2.193,2.49,.036,.068);
  for(let s of [-1,1]){
    h.ring(shade,.98*s,1.78,-2.117,.078,.019,'x');
    h.box(shade,1.113*s,1.77,-2.146,.11,.071,.109);
    h.disc(metal,.84*s,1.758,-2.097,.034,.023,'y',6);
  }
  for(let i=-7;i<=7;i++)h.disc(light,.11*i,1.755,-2.174,.015,.019,'y',6);
  h.done();hood.children.forEach(mesh=>{mesh.receiveShadow=false;});
  return {hull,tower,gun,hood,roll,bow,pose};
}

function trails(scene){
  const map=tex((c,w,h)=>{
    c.fillStyle='rgba(255,255,255,.36)';c.fillRect(3,0,w-6,h);
    c.fillStyle='#fff';c.fillRect(6,4,w-12,h*.51);
    c.fillRect(0,1,10,h*.79);c.fillRect(w-10,1,10,h*.79);
  },96,32);
  const marks=new T.InstancedMesh(new T.PlaneGeometry(.465,.163),new T.MeshBasicMaterial({
    color:0x39291a,transparent:true,opacity:.23,map,depthWrite:false
  }),1200);
  marks.frustumCulled=false;marks.count=0;scene.add(marks);
  let last=null,offset=0;
  const m=new T.Object3D();
  function draw(s){
    if(!last){last={x:s.x,z:s.z,yaw:s.yaw};return;}
    const d=Math.hypot(s.x-last.x,s.z-last.z);
    if(d<.156 && Math.abs(Math.sin(s.yaw-last.yaw))<.135)return;
    const steps=Math.max(1,Math.min(6,Math.floor(d/.156)));
    for(let j=1;j<=steps;j++){
      const x=last.x+(s.x-last.x)*j/steps,z=last.z+(s.z-last.z)*j/steps;
      for(const sign of [-1,1]){
        m.position.set(x+1.116*sign*Math.cos(s.yaw),.008,z+1.116*sign*Math.sin(s.yaw));
        m.rotation.set(-PI*.5,-s.yaw,0,'YXZ');m.updateMatrix();marks.setMatrixAt(offset,m.matrix);
        offset=(offset+1)%1200;if(marks.count<1200)marks.count++;
      }
    }
    marks.instanceMatrix.needsUpdate=true;
    last={x:s.x,z:s.z,yaw:s.yaw};
  }
  return {draw,clear(){offset=0;marks.count=0;last=null;}};
}

function effects(scene){
  const soft=tex((c,w)=>{
    const r=w/2,g=c.createRadialGradient(r,r,0,r,r,r);
    g.addColorStop(0,'white');g.addColorStop(.42,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=g;c.fillRect(0,0,w,w);
  },64);
  const sprites=Array.from({length:100},()=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({transparent:true,map:soft,depthWrite:false}));
    sprite.visible=false;scene.add(sprite);return {sprite};
  });
  const shells=Array.from({length:10},()=>{
    const ray=new T.Mesh(new T.SphereGeometry(1,7,6),new T.MeshBasicMaterial({color:0xffdf84,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
    ray.visible=false;scene.add(ray);return {ray};
  });
  let dustId=0,roundId=0,cadence=0;
  function puff(pos,v,size,color,opacity,life){
    const p=sprites[dustId++%sprites.length];
    p.sprite.visible=true;p.sprite.material.color.set(color);
    p.sprite.position.copy(pos);p.sprite.scale.setScalar(size);
    p.sprite.material.opacity=opacity;Object.assign(p,{v,size,opacity,life,t:0});
  }
  function shoot(s,kind){
    const main=kind==='main',yaw=main?s.yaw+s.turret:s.yaw+s.lookX,pitch=main?s.pitch:s.lookY;
    const dir=heading(yaw,pitch),origin=V(s.x,main?2.17:1.417,s.z);
    if(main)origin.addScaledVector(heading(s.yaw),.29);
    else origin.addScaledVector(heading(s.yaw),2.457).addScaledVector(heading(s.yaw+PI*.5),.54);
    const start=origin.addScaledVector(dir,main?3.375:.79);
    puff(start,V(),main?2.5:.62,0xffc264,.99,.138);
    for(let i=0;i<(main?11:2);i++){
      const v=V(Math.random()-.5,Math.random()*.76,Math.random()-.5).multiplyScalar(2).addScaledVector(dir,1.6);
      puff(start,v,main?.625:.192,0xccc3b0,.34,main?1.05:.36);
    }
    const r=shells[roundId++%shells.length];r.ray.visible=true;r.ray.position.copy(start);
    r.ray.scale.set(main?.062:.046,main?.062:.046,main?1.65:.86);
    r.ray.quaternion.setFromUnitVectors(front,dir);
    Object.assign(r,{main,he:main&&s.round==='HE',v:dir.multiplyScalar(main?145:104),t:0});
  }
  function update(s,dt){
    cadence+=dt;
    if(s.external && Math.abs(s.speed)>.7 && cadence>.048){
      cadence=0;
      for(const sign of [-1,1]){
        const pt=V(s.x,.13,s.z).addScaledVector(heading(s.yaw),-1.9*Math.sign(s.speed)).addScaledVector(heading(s.yaw+PI*.5),sign*1.17);
        puff(pt,V(.12,Math.random()*.63,.017),.59,0xe5cfa1,Math.min(.34,Math.abs(s.speed)*.037),1.5);
      }
    }
    for(const r of shells)if(r.ray.visible){
      r.t+=dt;r.v.y-=dt*9.8;r.ray.position.addScaledVector(r.v,dt);
      const p=r.ray.position;
      if(p.y<.015){
        r.ray.visible=false;p.y=.04;
        puff(p,V(0,.055,0),r.main?2.8:2.03,0x563a24,1,r.main?1.46:.72);
        if(r.he){
          puff(p,V(0,3.7,0),3.9,0xff8f26,1,.53);
          puff(p,V(0,4,0),2.9,0xffde65,1,.29);
        }
        for(let i=0;i<(r.main?18:5);i++){
          const v=V(Math.random()-.5,Math.random(),Math.random()-.5).multiplyScalar(r.main?4.5:2.35);
          puff(p,v,r.main?1.075:.976,i%2?0x724125:0xe6c995,.83,r.main?1.35:.67);
        }
      }
      if(r.t>1.85)r.ray.visible=false;
    }
    for(const p of sprites)if(p.sprite.visible){
      p.t+=dt;const u=Math.min(1,p.t/p.life);
      p.sprite.position.addScaledVector(p.v,dt);
      p.sprite.material.opacity=p.opacity*(1-u)*(1-u);
      p.sprite.scale.setScalar(p.size*(1+u*3.3));
      if(u>=1)p.sprite.visible=false;
    }
  }
  return {shoot,update,clear(){for(const p of sprites)p.sprite.visible=false;for(const r of shells)r.ray.visible=false;}};
}

export function createWorld(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,16/9,.035,635);
  camera.rotation.order='YXZ';
  const sun=new T.DirectionalLight(0xffedcf,2.43);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-5,right:5,bottom:-5,top:5,near:1,far:50});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00023;sun.shadow.normalBias=.019;
  scene.add(new T.HemisphereLight(0xe2f1ff,0xffe7da,1.51),sun,sun.target);
  const surround=plain(scene),body=vehicle(scene),tracks=trails(scene),fx=effects(scene);
  let bodyReady=false;
  function resize(w,h,dpr=1){
    renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
  }
  function render(s,dt){
    const {x,z,yaw,turret,speed,external,seat}=s;
    const t=s.time||0,lookX=s.lookX||0,lookY=s.lookY||0;
    const driver=seat===1,gunner=seat===3,commander=seat===4,mg=seat===2;
    const hull=body.hull;
    hull.position.set(x,0,z);hull.rotation.y=-yaw;
    body.tower.rotation.y=-turret;body.gun.rotation.x=s.pitch;
    if(mg)body.bow.rotation.set(lookY,-lookX,0,'YXZ');
    body.gun.position.z=-.88+.146*(s.recoil||0);
    body.hood.visible=!external && driver;
    body.hood.position.copy(hull.position);body.hood.rotation.y=-yaw;
    hull.visible=external || commander;
    body.pose(s,dt);
    if(hull.visible && (speed||!bodyReady)){body.roll(dt*speed);bodyReady=true;}
    sun.target.position.set(x,0,z);
    sun.position.copy(sun.target.position).addScaledVector(lightDir,21);
    if(external){
      const aim=V(x,1.74,z);
      camera.position.copy(aim).addScaledVector(heading(yaw+s.orbit,-s.elevation),-s.distance);
      camera.position.y=Math.max(.28,camera.position.y);
      camera.lookAt(aim);
      camera.fov=45;camera.setViewOffset(1536,864,0,58,1536,864);
    }else{
      const tilt=gunner?s.pitch+.012*s.recoil*Math.sin(s.recoil*3.14):lookY;
      const az=yaw+(gunner||commander||seat===5?turret:0)+(gunner?0:lookX);
      const bump=Math.min(1,Math.abs(speed)*.123);
      camera.position.set(x,driver?1.922:mg?1.417:gunner?2.17:3.026,z);
      camera.position.addScaledVector(heading(yaw),driver?1.337:mg?2.457:.29);
      if(driver||mg)camera.position.addScaledVector(heading(yaw+PI*.5),driver?-.644:.54);
      if(commander)camera.position.addScaledVector(heading(yaw+turret+PI*.5),.405).addScaledVector(heading(yaw+turret),-.26);
      camera.position.y+=Math.sin(12.2*t)*.012*bump;
      camera.rotation.set(tilt+.0021*Math.sin(t*21.2)*bump,-az,.003*Math.sin(t*4.81)*bump,'YXZ');
      camera.fov=gunner?(s.zoom?12:32):s.zoom?26:64;
      camera.setViewOffset(1536,864,0,82,1536,864);
    }
    renderer.shadowMap.enabled=!!hull.visible;

    surround(camera.position);tracks.draw(s);fx.update(s,dt);
    // Inside the tank, shade the glass area only. The metal frame is opaque.
    renderer.setScissorTest(!external);
    if(!external){
      const [left,top,w,h]=[null,[170,135,1196,392],[260,118,1016,405],[505,92,526,516],[0,114,1536,412]][seat];
      renderer.setScissor(left,864-top-h,w,h);
    }
    renderer.render(scene,camera);
  }
  return {resize,render,stepHidden:fx.update,shoot:fx.shoot,reset(){tracks.clear();fx.clear();body.bow.rotation.set(0,0,0);bodyReady=false;}};
}
