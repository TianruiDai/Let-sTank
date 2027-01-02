import {celFinish,convoyTrim} from './flockArt.js';
import {eyeShift,concussion} from './combatFeel.js';
import {cannonEffects} from './cannonEffects.js';
import {FOG_COLOR,FOG_NEAR,FOG_FAR,radialFog} from './northWeather.js';
import {fitGround} from './terrainPose.js';
import {heightAt} from './escapeMap.js';
import {Armour} from './armour.js';
import {surfaceGrain} from './sahara.js';
import {refitVehicle} from './refit.js';
import {equipSwift} from './swift.js';
import {geometry} from './models.js';
// Rain Swift • sky, sand, a single M4A3, and the marks it leaves.
// +X is right, -Z is forward. Angles in the simulation increase clockwise.
import {titleShot} from './showcase.js';
import {createBody} from './body.js';
import {createChase} from './perspective.js';
import {crewMates} from './crewMates.js';
import * as T from 'three';
import {weapons,gunAxis,handAxis,barrelStroke} from './weapons.js';
import {battlefield} from './battlefield.js';
import {buildInfantry} from './infantry.js';
import {buildModules,muzzleLength,mgLength} from './moduleMesh.js';
import {trackDamage} from './trackmesh.js';
import {hullScale} from './scale.js';
import {weaponFov,armed} from './kit.js';
const noKick={pitch:0,yaw:0};
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const PI = Math.PI, TAU=2*PI, up=V(0,1), front=V(0,0,-1);
const heading = (yaw,pitch=0)=>V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
const lightDir=V(-.62,.91,-.54).normalize();
function tex(draw,w=256,h=w) {
  const el=document.createElement('canvas');el.width=w;el.height=h;
  draw(el.getContext('2d'),w,h);
  const t=new T.CanvasTexture(el); t.colorSpace=T.SRGBColorSpace; return t;
}
// One continuous, softly shaded sky. Project the shared noise onto a high
// cloud deck so perspective flattens the wisps naturally near the horizon.
function plain(scene){
  const uniforms={tone:{value:surfaceGrain()},lightVec:{value:lightDir}};
  const sky=new T.Mesh(new T.SphereGeometry(550,32,20),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v;
    uniform vec3 lightVec;
    uniform sampler2D tone;
    void main(){
      vec3 d=normalize(v);
      float h=max(0.,d.y);
      float l=max(0.,dot(d,lightVec));
      vec3 haze=vec3(.927,.899,.816);
      vec3 col=mix(haze,vec3(.41,.67,.80),1.-exp(-h*6.6));
      col=mix(col,vec3(.135,.346,.56),smoothstep(.05,.92,h));
      vec2 uv=d.xz*vec2(.065,.113)/(h+.071);
      vec3 banks=texture2D(tone,uv).rgb;
      vec3 fibre=texture2D(tone,uv*2.13+vec2(.48,.36)).rgb;
      float cover=dot(banks,vec3(.50,.13,.09))+dot(fibre,vec3(.15,.09,.04));
      float cloud=smoothstep(.50,.735,cover)*smoothstep(.025,.18,h);
      vec3 silver=mix(vec3(.75,.82,.86),vec3(1.,.993,.954),smoothstep(.51,.74,cover));
      col=mix(col,silver,cloud*.87);
      col+=vec3(1.,.92,.72)*(.24*pow(l,9.)+.33*pow(l,105.)+.85*smoothstep(.9992,.9996,l));
      gl_FragColor=vec4(col,1.);
    }`
  }));
  scene.add(sky);
  const mat=new T.MeshLambertMaterial({fog:false});
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,uniforms);
    sh.vertexShader='varying vec3 ground;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n ground=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader='varying vec3 ground; uniform sampler2D tone;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
      vec2 uv=ground.xz;
      float dst=length(ground-cameraPosition);
      // Independent footprints in world space keep grains, wind ripples and
      // mineral patches pinned to the ground as the camera moves.
      vec4 local=texture2D(tone,uv*.073);
      vec4 basin=texture2D(tone,vec2(uv.x-.38*uv.y,uv.y+.38*uv.x)*.009);
      vec4 grit=texture2D(tone,vec2(uv.y-uv.x,uv.x+uv.y)*.185);
      float sand=mix(basin.r,local.r,.36)+.23*(basin.g-.5)+.17*(local.g-.5);
      float wave=dot(uv,vec2(8.,21.))+local.r*7.+local.g*1.9+basin.g*4.;
      float ripple=(sin(wave)+.29*sin(2.*wave))*(1.-smoothstep(4.,19.,dst));
      float speckle=(local.b-.5)*.14+(grit.a-.5)*.32;
      float gravel=smoothstep(.63,.92,local.g)*smoothstep(.69,.90,local.a);
      vec3 bed=mix(vec3(.385,.251,.151),vec3(.802,.641,.42),sand);
      diffuseColor.rgb=bed*(1.+speckle+.060*ripple-.28*gravel);
    `).replace('#include <opaque_fragment>',`
      outgoingLight=mix(outgoingLight,vec3(.75,.71,.597),1.-exp(-max(0.,dst-9.)*.0095));
      #include <opaque_fragment>
    `);
  };
  // A single horizon-sized triangle loses depth precision under the near
  // camera, hiding the thin road, track and contact layers above the sand.
  const sand=new T.Mesh(new T.PlaneGeometry(720,720,32,32),mat);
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
export function vehicle(scene){
  const make=(parent)=>{const g=new T.Group();parent.add(g);return g;};
  const hull=make(scene),tower=make(hull),gun=make(tower),hood=make(scene),bow=make(hull);
  hull.scale.setScalar(hullScale);hood.scale.setScalar(hullScale);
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
  const finishes={dark,metal,light,green,shade};
  const damage=trackDamage(hull,batch,spacing,finishes);
  const modules=buildModules(hull,batch,{...finishes,star},gun,bow);
  for(let i=0;i<path.length;i++){
    // Keep the centre of the upper run separate so it can part at a pin.
    if(i===2){
      for(const side of [-1,1])for(const [a,b] of [[path[i][0],damage.start],[damage.end,path[i+1][0]]])
        box(dark,side*1.115,1.10,(a+b)/2,.408,.068,b-a+.015);
      continue;
    }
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
    if(s>0){
      // The open cupola is the same exit used in the interior.
      t.ring(metal,x,.95,z,.312,.041);
      t.disc(dark,x,.937,z,.29,.032,'y',28);
      for(const k of [-1,1]){
        t.place(green,new T.CylinderGeometry(.299,.299,.045,20,1,false,0,PI),
          x+k*.336,1.002,z,0,k>0?PI:0,-k*1.86);
        t.disc(metal,x+k*.329,1.014,z,.038,.31,'z');
      }
    }else{
      t.disc(green,x,.931,z,.307,.06,'y');
      t.box(shade,x,1.001,z,.188,.051,.066);
    }
  }
  t.rod(dark,.012,[-.541,.73,.891],[-.587,2.49,1.04]);
  t.disc(shade,-.541,.826,.895,.052,.192);
  t.disc(shade,-.356,1.013,.799,.051,.42);
  t.box(metal,-.356,1.219,.717,.134,.128,.439);
  t.box(green,-.495,1.215,.755,.146,.165,.207);
  t.disc(dark,-.356,1.227,.125,.03,.877,'z',10);
  t.done();
  const g=batch(gun);
  g.disc(green,0,0,-.28,.31,.992,'x',16);
  g.disc(shade,0,0,-.492,.224,.283,'z');
  g.disc(green,0,0,-.689,.14,.349,'z',20,.119);
  g.disc(metal,.306,0,-.74,.037,.577,'z',10);
  g.done();
  refitVehicle({hull,tower,gun});
  const link=geometry('sherman','Link');
  const pads=new T.InstancedMesh(link||new T.BoxGeometry(.445,.093,spacing*.712),
    link?.hasAttribute('_armour')?new Armour():link?new T.MeshStandardMaterial({vertexColors:true,roughness:.78}):metal,k*2);
  pads.frustumCulled=false;hull.add(pads);
  const dummy=new T.Object3D();
  let travel=0,previousDamage;
  function roll(ds,s){
    const broken=Number(s.damage.left)+2*Number(s.damage.right);
    damage.update(s);modules(s,ds);
    if(!ds&&broken===previousDamage)return;
    previousDamage=broken;
    travel=(travel-ds/hullScale)%spacing;
    pads.count=0;
    for(let i=0;i<k;i++){
      const p=((i+.5)*spacing+travel+len)%len/len,a=belt.getPoint(p),b=belt.getPoint((p+.001)%1);
      dummy.rotation.x=Math.atan2(a.y-b.y,b.z-a.z);
      for(let side=-1;side<=1;side+=2){
        if((side<0?s.damage.left:s.damage.right)&&a.y>1.09&&a.z>=damage.start&&a.z<damage.end)continue;
        dummy.position.set(side*1.115,a.y,a.z);
        dummy.updateMatrix();pads.setMatrixAt(pads.count++,dummy.matrix);
      }
    }
    pads.instanceMatrix.needsUpdate=true;
  }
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
  return {hull,tower,gun,hood,roll,bow};
}

function trails(scene){
  const map=tex((c,w,h)=>{
    c.fillStyle='rgba(255,255,255,.36)';c.fillRect(3,0,w-6,h);
    c.fillStyle='#fff';c.fillRect(6,4,w-12,h*.51);
    c.fillRect(0,1,10,h*.79);c.fillRect(w-10,1,10,h*.79);
  },96,32);
  const pitch=.156*hullScale;
  const marks=new T.InstancedMesh(new T.PlaneGeometry(.465*hullScale,.163*hullScale),new T.MeshBasicMaterial({
    color:0x39291a,transparent:true,opacity:.23,map,depthWrite:false
  }),1200);
  marks.frustumCulled=false;marks.count=0;scene.add(marks);
  let last=null,offset=0;
  const m=new T.Object3D();
  function draw(s){
    if(!last){last={x:s.x,z:s.z,yaw:s.yaw};return;}
    const d=Math.hypot(s.x-last.x,s.z-last.z);
    if(d<pitch && Math.abs(Math.sin(s.yaw-last.yaw))<.135)return;
    const steps=Math.max(1,Math.min(6,Math.floor(d/pitch)));
    for(let j=1;j<=steps;j++){
      const x=last.x+(s.x-last.x)*j/steps,z=last.z+(s.z-last.z)*j/steps;
      for(const sign of [-1,1]){
        const lateral=1.116*sign*hullScale;
        m.position.set(x+lateral*Math.cos(s.yaw),.008,z+lateral*Math.sin(s.yaw));
        if(s.range?.run){
          fitGround(m,m.position.x,m.position.z,-s.yaw,.22,.09,-.012);
          m.rotateX(-PI*.5);
        }else m.rotation.set(-PI*.5,-s.yaw,0,'YXZ');
        m.updateMatrix();marks.setMatrixAt(offset,m.matrix);
        offset=(offset+1)%1200;if(marks.count<1200)marks.count++;
      }
    }
    marks.instanceMatrix.needsUpdate=true;
    last={x:s.x,z:s.z,yaw:s.yaw};
  }
  return {draw,clear(){offset=0;marks.count=0;last=null;}};
}

// The optical axis and outgoing tracer share a mount. Only the mount's
// offset from the vehicle centre scales; the world position is in metres.
function mount(position,s,seat){
  const mg=seat===2;
  const height=mg?1.417:seat===3?2.17:3.12;
  position.set(s.x,height*hullScale,s.z);
  position.addScaledVector(heading(s.yaw),(mg?2.457:.29)*hullScale);
  if(mg)position.addScaledVector(heading(s.yaw+PI*.5),.54*hullScale);
  return position;
}

export function effects(scene){
  const cannon=cannonEffects(scene);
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
  function puff(pos,v,size,color,opacity,life,hot=false,aspect=1,angle=0){
    const p=sprites[dustId++%sprites.length];
    p.sprite.visible=true;p.sprite.material.color.set(color);
    p.sprite.position.copy(pos);p.sprite.scale.set(size,size*aspect,1);
    p.sprite.material.blending=hot?T.AdditiveBlending:T.NormalBlending;
    p.sprite.material.rotation=angle;
    p.sprite.material.opacity=opacity;Object.assign(p,{v,size,opacity,life,hot,aspect,t:0});
  }
  function shoot(s,kind,line){
    const main=kind==='main',{yaw,pitch}=line;
    const dir=heading(yaw,pitch),origin=mount(V(),s,main?3:2);
    if(main)origin.addScaledVector(heading(yaw),(.88-barrelStroke*(s.recoil||0))*hullScale);
    else origin.y=1.399*hullScale;
    if(s.range?.run)origin.y+=heightAt(s.x,s.z);
    const start=origin.addScaledVector(dir,(main?muzzleLength(s):mgLength)*hullScale);
    if(main&&s.range?.run){cannon.fire(s.range,start,dir);return;}
    const side=heading(yaw+PI/2);
    if(main){
      // A quick white core followed by gas venting either side of the bore.
      // The centre is clear again before the smoke has finished dissipating.
      puff(start,dir.clone().multiplyScalar(6),1.42,0xffeac7,.97,.064,true,.83);
      puff(start,V(),3.34,0xff8829,.53,.103,true,.69);
      for(const sign of [-1,1]){
        const jet=start.clone().addScaledVector(side,.47*sign);
        const gas=side.clone().multiplyScalar(7*sign).addScaledVector(dir,4.3);
        puff(jet,gas,1.95,0xff922f,.84,.094,true,.36,sign*.16);
        for(let i=0;i<3;i++){
          const velocity=side.clone().multiplyScalar(sign*(1.7+1.5*i))
            .addScaledVector(dir,2.5+.6*i);
          velocity.y+=.65+.47*i;
          puff(jet,velocity,.86+.16*i,i===0?0x625c56:0xb8afa2,.3,.7+.15*i,false,.88,sign*.24);
        }
        // The low, broad disturbance travels out along the ground, outside
        // the central sight. Reduce loose dust on wet paving.
        for(let i=0;i<3;i++){
          const ground=start.clone().addScaledVector(side,sign*(.46+i*.36)).addScaledVector(dir,i*.65-.44);
          ground.y=.13+(s.range?.run?heightAt(ground.x,ground.z):0);
          const velocity=side.clone().multiplyScalar(sign*(3.1+i*.92)).addScaledVector(dir,i-1);
          velocity.y=.31+.12*i;
          puff(ground,velocity,1.54,s.range?.street?0x8f8881:0xc8b599,
            s.range?.street ? .31 : .46,.65+i*.085,false,.48);
        }
      }
    }else{
      // The bow optic looks right over the muzzle. Keep the hot part below
      // its aiming line; each shot gets one crisp pulse, even on a long frame.
      const glow=start.clone().addScaledVector(heading(yaw,pitch+PI/2),-.185*hullScale);
      puff(glow,V(),.145,0xffefd0,.94,.043,true);
      puff(glow,V(),.38,0xff8b32,.67,.061,true,.53);
      const v=dir.clone().multiplyScalar(1.45).addScaledVector(side,Math.random()-.5);
      v.y+=.43;
      puff(glow,v,.13,0x9e9285,.21,.29);
    }
    if(s.range)return; // Desert projectiles advance in simulation time.
    const r=shells[roundId++%shells.length];r.ray.visible=true;r.ray.position.copy(start);
    r.ray.scale.set(main?.062:.011,main?.062:.011,main?1.65:.34).multiplyScalar(hullScale);
    r.ray.quaternion.setFromUnitVectors(front,dir);
    Object.assign(r,{main,he:main&&s.round==='HE',v:dir.multiplyScalar(weapons[main?s.round:'mg'].speed),t:0});
  }
  function update(s,dt,camera){
    cannon.update(s,dt,camera);
    cadence+=dt;
    if(Math.abs(s.speed)>.7 && cadence>.048){
      cadence=0;
      for(const sign of [-1,1]){
        const pt=V(s.x,.13*hullScale,s.z).addScaledVector(heading(s.yaw),-1.9*Math.sign(s.speed)*hullScale)
          .addScaledVector(heading(s.yaw+PI*.5),sign*1.17*hullScale);
        if(s.range?.run)pt.y+=heightAt(pt.x,pt.z);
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
      // The incoming frame interval covers time before the trigger too.
      // Don't age a short flash out of existence before its first draw.
      const elapsed=p.hot&&!p.t?Math.min(dt,.009):dt;
      p.t+=elapsed;const u=Math.min(1,p.t/p.life);
      p.sprite.position.addScaledVector(p.v,elapsed);
      p.sprite.material.opacity=p.opacity*(1-u)*(1-u);
      const diameter=p.size*(1+u*(p.hot?.86:3.3));
      p.sprite.scale.set(diameter,diameter*p.aspect,1);
      if(u>=1)p.sprite.visible=false;
    }
  }
  return {shoot,update,clear(){cannon.clear();for(const p of sprites)p.sprite.visible=false;for(const r of shells)r.ray.visible=false;}};
}

export function createWorld(canvas){
  radialFog(T.ShaderChunk);celFinish(T.ShaderChunk);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,16/9,.035,635);
  camera.rotation.order='YXZ';
  const sun=new T.DirectionalLight(0xfff0dc,2.19);sun.castShadow=true;
  const radius=5*hullScale;
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius,near:1,far:50});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00023;sun.shadow.normalBias=.019;
  const ambient=new T.HemisphereLight(0xd7eeff,0xe3d6bc,1.73);
  scene.add(ambient,sun,sun.target);
  const mates=crewMates(scene,false),localBody=createBody(scene,false),chase=createChase();
  let following=false;
  const infantry=buildInfantry(scene),desert=battlefield(scene);
  const haze=new T.FogExp2(0xd4dbd9,.0077);
  const mist=new T.Fog(FOG_COLOR,FOG_NEAR,FOG_FAR);
  const smog=new T.FogExp2(0xa4c2c7,.018),backdrop=new T.Group();
  scene.add(backdrop);
  const surround=plain(backdrop),body=vehicle(scene),tracks=trails(scene),fx=effects(scene);
  if(!geometry('sherman','Hull'))equipSwift(body);else convoyTrim(body);
  function resize(w,h,dpr=1){
    renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
  }
  function render(s,dt,view,actor){
    const {x,z,yaw,turret,speed,external,seat}=s;
    const t=s.time||0,lookX=s.lookX||0,lookY=s.lookY||0;
    const driver=seat===1,gunner=seat===3,commander=seat===4,mg=seat===2;
    const hull=body.hull;
    const run=s.range?.run;
    // Cull scenery beyond the opaque bank; cabin and range have separate cameras.
    camera.far=run?FOG_FAR+8:635;
    if(run)fitGround(hull,x,z,-yaw,1.115*hullScale,1.70*hullScale);
    else {hull.position.set(x,0,z);hull.rotation.set(0,-yaw,0,'YXZ');}
    const ground=hull.position.y,slope=hull.rotation.x,bank=hull.rotation.z;
    body.tower.rotation.y=-turret;body.gun.rotation.x=s.pitch;
    body.bow.rotation.set(s.bowPitch??0,-(s.bowYaw??0),0,'YXZ');
    body.gun.position.z=-.88+barrelStroke*(s.recoil||0);
    body.hood.visible=false;
    body.hood.position.copy(hull.position);body.hood.rotation.y=-yaw;
    hull.visible=s.atTitle||external&&!s.range?.drill;
    if(hull.visible)body.roll(dt*speed,s);
    sun.target.position.set(x,ground,z);
    sun.position.copy(sun.target.position).addScaledVector(lightDir,21);
    if(s.atTitle){
      body.tower.rotation.y=.135;body.gun.rotation.x=.105;
      titleShot(camera,view.aspect);
    }else if(external){
      const p=s.outdoor;
      camera.position.set(x,p.y,z).addScaledVector(heading(yaw),-p.z).addScaledVector(heading(yaw+PI*.5),p.x);
      const shift=eyeShift(s);
      camera.position.addScaledVector(heading(yaw),-shift.z).addScaledVector(heading(yaw+PI*.5),shift.x);
      const k=armed(s)?handAxis(s):noKick;
      camera.rotation.set(Math.min(1.54,p.pitch+k.pitch),-yaw-p.yaw-k.yaw,-.42*k.yaw+.087*(p.lean||0)+.022*(p.slide||0)*(1-s.kit.aim),'YXZ');
      camera.clearViewOffset();camera.aspect=view.aspect;camera.fov=weaponFov(s.kit);
      camera.updateProjectionMatrix();
    }else{
      // The periscope and sight show a separate optical axis from the hull.
      const station=gunner||commander||mg;
      const k=mg?s.kick.mg:s.kick.main;
      const factor=mg||gunner?1:.17;
      const sight=gunner?gunAxis(s):null;
      const az=gunner?sight.yaw:yaw+(station?(mg?0:turret)+lookX:view.yaw)+k.yaw*factor;
      const tilt=gunner?sight.pitch:(station?lookY:view.pitch)+k.pitch*factor;
      if(station){
        mount(camera.position,s,seat);
      }else{
        camera.position.set(x,(view.y+.46)*hullScale,z);
        camera.position.addScaledVector(heading(yaw),-view.z*.78*hullScale);
        camera.position.addScaledVector(heading(yaw+PI*.5),view.x*.78*hullScale);
      }
      camera.rotation.set(tilt+(view.ridePitch||0),-az,-.55*k.yaw*factor+(view.rideRoll||0),'YXZ');
      camera.clearViewOffset();
      camera.aspect=view.aspect;
      camera.fov=gunner?(s.zoom?13:34):mg?(s.zoom?28:68):station&&s.zoom?28:view.fov;
      // The sight recoils along its optical axis, not across the reticle.
      if(gunner)camera.position.addScaledVector(heading(az,tilt),-.095*s.recoil);
      if(mg)camera.position.addScaledVector(heading(az,tilt),-.012*s.flash);
      camera.updateProjectionMatrix();
    }
    if(run){
      camera.position.y+=external?heightAt(camera.position.x,camera.position.z):ground;
      if(driver){
        camera.position.y+=1.5*Math.sin(slope)-.57*Math.sin(bank);
        camera.rotation.x+=slope*.82;
        camera.rotation.z+=bank*.51;
      }
    }
    // A compact rotational shudder about the sight axis keeps the
    // aim ray exact. Driver and commander also feel the pressure wave.
    const force=concussion(s);
    if(force&&!s.atTitle){
      camera.rotation.z+=force*.014*Math.sin(77*t);
      if(!external&&seat!==3)camera.position.y+=force*.028*Math.sin(63*t);
    }
    following=false;
    localBody(s,dt,following,view);
    renderer.shadowMap.enabled=!s.atTitle&&(!!hull.visible||!!s.range?.drill);

    const street=!!(s.range?.street||s.range?.drill);
    backdrop.visible=!street;
    ambient.color.setHex(street?0xd6efff:0xffedd6);
    ambient.groundColor.setHex(street?0xb79f91:0xc2a995);
    ambient.intensity=run?1.84:street?1.72:1.63;
    sun.color.setHex(run?0xffe4b5:street?0xffe9bf:0xfff0dc);sun.intensity=run?.88:street?1.34:2.05;
    // Slow banks ebb over the low ground. At their thinnest they still
    // conceal the entry points of incoming patrols.
    if(run)mist.far=FOG_FAR+1.8*Math.sin(s.time*.046+camera.position.x*.016+camera.position.z*.009)
      +1.2*Math.sin(s.time*.073-camera.position.z*.02);
    scene.fog=run?mist:street?smog:s.range?haze:null;desert(s,camera);
    surround(camera.position);tracks.draw(s);fx.update(s,dt,camera);infantry(s,dt);
    renderer.autoClear=true;
    mates(s,dt,camera);
    renderer.render(scene,camera);
  }
  return {resize,render,renderer,camera,get following(){return following;},aimPoint:chase.reticle,
    shoot:fx.shoot,reset(){chase.reset();tracks.clear();fx.clear();body.bow.rotation.set(0,0,0);}};
}
