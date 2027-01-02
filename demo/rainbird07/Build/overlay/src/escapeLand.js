import * as T from 'three';
import {atlas,crossings,heightAt,deckHeight,riverZ} from './escapeMap.js';
import {frontSky,turbulence} from './frontEffects.js';
import {part} from './models.js';
import {fitGround} from './terrainPose.js';
import {thickets,woodland} from './woodland.js';
import {FOG_COLOR,FOG_FAR} from './northWeather.js';
import {weatherMasonry} from './weathering.js';

const tau=2*Math.PI;
const stream=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
const tile=(x,z)=>Math.floor(x/72)*100+Math.floor(z/72);
const light=new T.Color(),pose=new T.Object3D();
// Paint road, tread and contact masks in survey coordinates. Fine aggregate
// and gravel are sampled independently in metres so the atlas can stay small.
function roadMask(plants){
 const c=document.createElement('canvas');c.width=c.height=3072;
 const g=c.getContext('2d');g.translate(1536,1536);g.scale(3,3);
 g.lineJoin=g.lineCap='round';g.fillStyle='#000';g.fillRect(-512,-512,1024,1024);
 const rand=stream(51);
 for(const extra of [1.8,.5,0])for(const {width,points} of atlas.roads){
   g.strokeStyle=extra===0?'#ff0000':extra===.5?'#af0000':'#570000';
   g.lineWidth=width+extra;g.beginPath();
   for(const p of points)g.lineTo(...p);
   g.stroke();
 }
 g.globalCompositeOperation='lighter';
 for(const {width,points} of atlas.roads)if(width>4){
   for(let j=1;j<points.length;j++){
     const [x,z]=points[j-1],[u,v]=points[j],l=Math.hypot(x-u,z-v);
     g.save();g.translate(x,z);g.rotate(Math.atan2(x-u,v-z));
     for(const side of [-1,1])for(let i=0;i<l;i+=.35){
       const a=1.38*side+.16*Math.sin(.25*i)+.28*Math.sin(i*.08);
       g.fillStyle='rgba(0,255,0,'+(.28+.42*rand())+')';g.fillRect(a-.29,i,.58,.3);
     }
     g.restore();
   }
 }
 for(const o of [...atlas.trees,...atlas.sites]){
   if(['soldier','plane','tank'].includes(o.kind))continue;
   const r=o.kind==='house'?6.1:o.kind?2.55:o.height*.29;
   const gradient=g.createRadialGradient(o.x,o.z,.2,o.x,o.z,r);
   gradient.addColorStop(0,'#0000ff');gradient.addColorStop(.45,'#000099');gradient.addColorStop(1,'#000000');
   g.fillStyle=gradient;g.fillRect(o.x-r,o.z-r,r*2,r*2);
 }
 // Soft contact under small shrubs without thousands of shadow decals.
 g.fillStyle='#000040';
 for(const {x,z,height} of plants){
   g.beginPath();g.arc(x,z,height*.56,0,tau);g.fill();
 }
 const t=new T.CanvasTexture(c);t.flipY=false;t.anisotropy=4;return t;
}
function buildGround(root,plants){
 const mat=new T.MeshLambertMaterial({color:0xffffff});
 const mask=roadMask(plants);
 mat.onBeforeCompile=s=>{
   s.uniforms.strips={value:mask};s.uniforms.mottle={value:turbulence()};
   s.vertexShader='varying vec3 survey;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n survey=position;');
   s.fragmentShader='uniform sampler2D strips, mottle; varying vec3 survey;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     vec2 p=survey.xz;
     float lo=texture2D(mottle,p/67.).r;
     float rough=texture2D(mottle,p/7.3).r;
     float stone=texture2D(mottle,p/1.17).r;
     vec3 lane=texture2D(strips,.5+(p+.65*(rough-.5))/1024.).rgb;
     float city=smoothstep(157.,360.,p.y+32.*lo);
     vec3 field=mix(vec3(.059,.139,.095),vec3(.277,.262,.098),smoothstep(.22,.8,lo));
     field=mix(field,vec3(.178,.172,.161),city);
     vec2 block=p*vec2(2.72,5.12);
     block.x+=.5*mod(floor(block.y),2.);
     vec2 mortar=abs(fract(block)-.5);
     float stoneEdge=1.-smoothstep(.395,.495,max(mortar.x,mortar.y)+.052*(rough-.5));
     stoneEdge=mix(stoneEdge,.76,smoothstep(.15,.9,fwidth(block.y)));
     vec3 track=mix(vec3(.293,.203,.112),vec3(.133,.164,.19)*(.53+.62*stoneEdge),city);
     vec3 soil=mix(field,track,smoothstep(.2,.92,lane.r+.35*(rough-.5)));
     soil*=.83+.15*smoothstep(.38,.44,rough)+.14*stone;
     soil*=1.-.56*lane.b-.48*lane.g;
     diffuseColor.rgb=soil*(.96+.1*lo);
   `);
 };
 // Chunks get individual bounding spheres; only the visible neighbourhood
 // reaches the GPU. All coordinates are absolute, avoiding cracks at seams.
 const chunks=[];
 for(let z=-544;z<544;z+=64)for(let x=-480;x<480;x+=64){
   const geom=new T.PlaneGeometry(64,64,32,32);geom.rotateX(-Math.PI/2);
   const a=geom.attributes.position;
   for(let i=0;i<a.count;i++){
     const u=Math.round(x+32+a.getX(i)),v=Math.round(z+32+a.getZ(i));
     a.setXYZ(i,u,deckHeight(u,v),v);
   }
   geom.computeVertexNormals();
   const mesh=new T.Mesh(geom,mat);mesh.receiveShadow=true;root.add(mesh);
   chunks.push([mesh,x+32,z+32,46]);
 }
 return chunks;
}
function landscape(root,chunks,plants){
 const bins=new Map(),rand=stream(1499);
 function batch(id,g,m,matrix,color=0xffffff){
   if(!bins.has(id))bins.set(id,{g,m,copies:[]});
   bins.get(id).copies.push([matrix.clone(),color]);
 }
 const grass=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 woodland(atlas,plants,batch,(x,z)=>Math.floor(x/39)*100+Math.floor(z/39));
 // Broken masonry fans out from facades, with sparse stones and reed
 // clumps on the verges. They are ankle-high dressing, not extra blockers.
 const debris=new T.BoxGeometry(),stone=new T.MeshLambertMaterial();
 function chip(x,z,w,d,h,c){
   pose.position.set(x,heightAt(x,z)+h*.27,z);pose.scale.set(w,h,d);
   pose.rotation.set(rand()*.44,rand()*tau,rand()*.26);pose.updateMatrix();
   batch('chips/'+tile(x,z),debris,stone,pose.matrix,c);
 }
 for(const b of atlas.sites){
   if(!['house','tower','wall'].includes(b.kind))continue;
   const n=b.kind==='house'?28:14;
   const a=rand()*tau;
   for(let j=0;j<n;j++){
     const t=j%2?rand()*tau:a+rand()*.63,r=(n===28?3.35:1.75)+rand()**2*3.1;
     const w=.075+.36*rand()**2;
     chip(b.x+Math.cos(t)*r,b.z+Math.sin(t)*r,w,w*(.29+rand()*.52),w*.42,
       [0x724a38,0x68594d,0x443d38,0x998a75,0x59504b][j%5]);
   }
 }
 const blades=[],tones=[];
 for(let i=0;i<22;i++){
   const x=rand()-.5,z=rand()-.5,a=rand()*tau,d=.12+rand()*.28;
   const u=.042*Math.cos(a),v=.042*Math.sin(a);
   blades.push(x-u,-.08,z-v,x+u,0,z+v,x+v*4+.09,d,z-u*4);
   for(const f of [.33,.52,1.14])tones.push(f*.72,f*.68,f*.42);
 }
 const tuft=new T.BufferGeometry();tuft.setAttribute('position',new T.Float32BufferAttribute(blades,3));
 tuft.setAttribute('color',new T.Float32BufferAttribute(tones,3));tuft.computeVertexNormals();
 for(const road of atlas.roads){
   for(let j=1;j<road.points.length;j++){
     const [x,z]=road.points[j-1],[u,v]=road.points[j],length=Math.hypot(x-u,z-v);
     for(let along=.7;along<length;along+=.78+rand()*1.23){
       const side=(rand()>.5?1:-1)*(road.width*.5+.12+rand()*2.06);
       const px=x+((u-x)*along+(v-z)*side)/length,pz=z+((v-z)*along-(u-x)*side)/length;
       if(Math.abs(pz-riverZ(px))<23)continue;
       if(pz>308&&Math.abs(px)<105||rand()<.22){
         chip(px,pz,.17+rand()*.4,.24,.08+rand()*.18,rand()<.5?0x565046:0x766b5c);continue;
       }
       pose.scale.setScalar(.64+.97*rand());
       fitGround(pose,px,pz,rand()*tau,.46,.46,.025);pose.updateMatrix();
       batch('tufts/'+tile(px,pz),tuft,grass,pose.matrix,rand()<.55?0x827755:0x697150);
     }
   }
 }
 const stock=new Map();
 for(const p of atlas.details){
   if(!stock.has(p.model))stock.set(p.model,weatherMasonry(part('ruins',p.model)));
   const node=stock.get(p.model);if(!node)continue;
   node.position.set(p.x,heightAt(p.x,p.z)-.035,p.z);
   const yaw=p.angle*Math.PI/180;
   node.rotation.set(0,yaw,0);node.scale.setScalar(p.scale);
   if(p.model==='shell_crater'||p.model==='wreck_heap')fitGround(node,p.x,p.z,yaw,p.scale,p.scale,.035);
   node.updateMatrixWorld();
   node.traverse(o=>{if(o.isMesh)batch('prop/'+tile(p.x,p.z)+'/'+o.geometry.uuid,o.geometry,o.material,o.matrixWorld);});
 }
 for(const {g,m,copies} of bins.values()){
   const mesh=new T.InstancedMesh(g,m,copies.length);
   copies.forEach(([matrix,tint],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,light.setHex(tint));});
   mesh.receiveShadow=true;mesh.castShadow=true;
   // A sphere transformed by the tallest scale greatly exaggerates the
   // radius of narrow upright firs. Fit the tile around its actual extents.
   mesh.computeBoundingBox();mesh.boundingSphere=mesh.boundingBox.getBoundingSphere(new T.Sphere());
   const p=mesh.boundingSphere.center;root.add(mesh);chunks.push([mesh,p.x,p.z,mesh.boundingSphere.radius]);
 }
}
function structures(root){
 const cube=new T.BoxGeometry(),iron=new T.MeshStandardMaterial({roughness:.77,metalness:.24});
 const pieces=[],temporary=new T.Object3D();
 function box(color,x,y,z,w,h,d,a=0,b=0,c=0){
   temporary.position.set(x,y,z);temporary.scale.set(w,h,d);temporary.rotation.set(a,b,c,'YXZ');
   temporary.updateMatrix();pieces.push([temporary.matrix.clone(),color]);
 }
 function bar(color,x,y,z,x1,y1,z1,r){
   const offset=new T.Vector3(x1-x,y1-y,z1-z);
   temporary.position.set((x1+x)/2,(y1+y)/2,(z1+z)/2);
   temporary.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),offset.clone().normalize());
   temporary.scale.set(r,offset.length(),r);temporary.updateMatrix();pieces.push([temporary.matrix.clone(),color]);
 }
 for(const p of atlas.details)if(p.model==='ruin_spire'){
   // The spire is upright on a plinth extending into the downhill bank.
   const h=heightAt(p.x,p.z),y=p.angle*Math.PI/180;
   box(0x514944,p.x,h-1.015,p.z,5.2*p.scale,2.0,5.2*p.scale,0,y);
 }
 const steel=0x434b4b,wood=0x69543b,rust=0x81422c,yellow=0xf5b336;
 for(const x of crossings){
   const z=riverZ(x);
   if(x===240){
     for(const side of [-1,1])for(const dz of [-19,-9,0,9,19]){
       const a=x+side*6.12;
       box(wood,a,.12,z+dz,.22,4.6,.22);
       box(0xe7dbbc,a,2.16,z+dz,.25,.26,.25);box(rust,a,1.89,z+dz,.25,.27,.25);
     }
     continue;
   }
   box(0x51483e,x,1.22,z,12.35,.53,44);
   for(let i=0;i<88;i++)box(x===0?(i%4?0x686963:0x605e59):[wood,0x78624d,0x675745][i%3],x,1.605,z-21.75+i*.5,12.3,.305,.487);
   for(const side of [-1,1]){
     const u=x+side*6.05;
     box(steel,u,1.02,z,.45,.95,44);box(steel,u,2.62,z,.19,.17,44);
     for(const dz of [-18,-6,6,18])box(0x59554d,x+side*4.6,-.78,z+dz,1.65,4.3,2.7);
     for(let i=0;i<=10;i++){
       const a=z-22+i*4.4;
       box(steel,u,2.04,a,.31,1.82,.26);
       box(0xb99759,u,2.85,a,.35,.19,.3);
       if(i===10)continue;
       bar(steel,u,1.77,a,u,2.62,a+4.4,.1);
       if(x===0){
         box(steel,u,4.14,a,.29,5.48,.29);
         box(steel,u,6.86,a+2.2,.29,.32,4.48);
         bar(steel,u,i%2?6.8:1.82,a,u,i%2?1.82:6.8,a+4.4,.24);
         if(side===1&&i%2===0)box(steel,x,6.84,a,12.35,.23,.35);
       }
     }
   }
 }
 // Ruined tram line along the first avenue. Suspended wire sections
 // break at the shell scar rather than continuing through the intersection.
 for(const side of [-1,1]){
   let prev;
   for(const z of [448,424,399,381,352,336]){
     const x=side*7.5,y=heightAt(x,z);
     box(steel,x,y+3.34,z,.16,7.16,.16,0,0,.012*side);
     box(rust,x,y+.32,z,.32,.79,.32);
     box(steel,x-side*1.62,y+6.58,z,3.48,.12,.14);
     bar(steel,x,y+5.01,z,x-side*2.61,y+6.54,z,.086);
     box(0x89705a,x-side*3,y+6.23,z,.49,.37,.46);
     if(prev&&z!==352){
       for(let i=0;i<6;i++){
         const curve=f=>[x-side*2.68,6.69+prev.y+(y-prev.y)*f-1.1*f*(1-f),prev.z+(z-prev.z)*f];
         bar(steel,...curve(i/6),...curve((i+1)/6),.034);
       }
     }
     prev={y,z};
   }
 }
 // Timber stacks at the evacuation camp, and barricade stripe markers.
 for(const side of [-1,1]){
   for(let i=0;i<8;i++){
     const x=80+side*(12+i*2.5),z=-431+.5*Math.sin(i);
     const level=heightAt(x,z);
     box(0x47382f,x,level-.29,z,2.46,.62,.49,0,.07*i);
     for(let h=0;h<4;h++)box(h%2?wood:0x534b40,x,level+.17+.309*h,z,2.48,.31,.51,0,.07*i);
   }
 }
 for(const {x,z} of atlas.signals){
   const y=heightAt(x,z);
   for(const side of [-1,1]){
     bar(steel,x+side*.66,y-.2,z,x,y+10.3,z,.14);
     bar(steel,x,y-.1,z+side*.66,x,y+10.3,z,.14);
     for(let j=0;j<9;j++)bar(steel,x-side*.65*(1-j/10),y+j,z,x+side*.65*(1-(j+1)/10),y+j+1,z,.057);
   }
   box(0x535848,x,y+.63,z,1.35,1.32,1.05);
   box(yellow,x,y+1.2,z,1.37,.22,1.08);
   for(const side of [-1,1]){
     box(steel,x+.68*side,y+.67,z,.09,1.41,1.11);
     for(let i=0;i<6;i++)box(0x272926,x+.733*side,y+.44+i*.083,z,.034,.043,.71);
     box(steel,x,y+1.09,z+.55*side,1.33,.057,.08);
   }
   box(0x302d29,x,y+.6,z+.535,1.1,.63,.06);
   for(const k of [-1,0,1])box(0xbfb18e,x+.32*k,y+.66,z+.596,.14,.11,.12);
   box(steel,x,y+10.12,z,3.6,.12,.1);box(steel,x,y+10.92,z,.13,2.32,.13);
   for(let i=0;i<7;i++)box(yellow,x+.25+i*.39,y+8.57+.11*Math.sin(i),z+.12*Math.cos(i),.42,1.62-i*.071,.05,0,.29*Math.sin(i));
   box(0xfbd883,x,y+12.17,z,.18,.3,.18);
 }
 for(const p of atlas.barriers)for(const side of [-1,1])for(const k of [-1,1]){
   const u=p.x+4.98*side,v=p.z+k*.5;
   box(0xdeb35b,u,heightAt(u,v)+1.09,v,.14,2.65,.18,0,0,k*.42);
 }
 // Twin white posts at the open road beyond customs.
 const {x,z}=atlas.goal;
 for(const sign of [-1,1]){
   const a=x+sign*9.4;
   box(steel,a,heightAt(a,z)+4.85,z,.21,10.6,.21);
   box(0xe6dfc4,a+1.36,heightAt(a,z)+8.85,z,2.82,1.68,.1);
   for(let i=0;i<4;i++)box(i%2?0xe4e0ca:0x476859,a,heightAt(a,z)+.34+.64*i,z,.37,.64,.37);
 }
 // The driver sees wayfinding boards at eye level, even when the flags
 // are hidden above the narrow aperture of the driver's periscope.
 function board(x,z,angle,title,caption,gold=false){
   const y=heightAt(x,z),face=document.createElement('canvas');face.width=512;face.height=192;
   const g=face.getContext('2d');g.fillStyle=gold?'#b88c43':'#273a35';g.fillRect(0,0,512,192);
   g.strokeStyle=g.fillStyle=gold?'#191e1b':'#eff0da';g.lineWidth=5;g.strokeRect(9,9,494,174);
   g.textAlign='center';g.font='bold 64px "Microsoft YaHei",sans-serif';g.fillText(title,256,88,463);
   g.font='bold 39px Consolas,sans-serif';g.fillText(caption,256,149,462);
   const t=new T.CanvasTexture(face);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
   const sign=new T.Mesh(new T.PlaneGeometry(3.36,1.26),new T.MeshLambertMaterial({map:t,side:T.DoubleSide}));
   sign.position.set(x,y+2.26,z);sign.rotation.y=angle;root.add(sign);
   for(const k of [-1,1]){
     const u=x+k*1.24*Math.cos(angle)-.097*Math.sin(angle),v=z-k*1.24*Math.sin(angle)-.097*Math.cos(angle);
     const bottom=heightAt(u,v)-.18,top=y+2.875;
     box(wood,u,(bottom+top)/2,v,.125,top-bottom,.13,0,angle);
   }
 }
 board(-7.8,405,.17,'← 维修院','SALVAGE   /   G',true);
 board(7.7,382,-.28,'邮局  ↖','RADIO   /   B',true);
 board(-7.8,342,.26,'← 西山    北门 ↑','KING’S AVENUE');
 board(-7,-189,.24,'← 磨坊桥','MILL   /   WEST');
 board(7,-190,-.27,'浅滩 →','FORD   /   EAST');
 board(80,-441,0,'B   北岸撤离','EVACUATION');
 board(69,-424,.93,'北岸  B','EVAC',true);
 board(91,-424,-.93,'北岸  B','EVAC',true);
 const batch=new T.InstancedMesh(cube,iron,pieces.length);
 pieces.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,light.setHex(c));});
 batch.castShadow=batch.receiveShadow=true;root.add(batch);
}
function streamBed(root){
 const water=new T.Mesh(new T.PlaneGeometry(990,46),new T.MeshPhongMaterial({color:0x297c89,specular:0xb7c1bf,shininess:36,
   transparent:true,opacity:.83,depthWrite:false,bumpMap:turbulence(),bumpScale:.08}));
 water.rotation.x=-Math.PI/2;water.position.set(0,.07,-275);
 water.material.bumpMap=turbulence().clone();water.material.bumpMap.repeat.set(46,6);water.material.bumpMap.needsUpdate=true;
 root.add(water);
 return t=>{water.material.bumpMap.offset.x=-.032*t;water.material.bumpMap.offset.y=.017*Math.sin(t);};
}
export function buildEscape(){
 const root=new T.Group(),sky=frontSky(FOG_COLOR),plants=thickets(atlas),chunks=buildGround(root,plants);
 root.add(sky);landscape(root,chunks,plants);structures(root);
 const flow=streamBed(root);
 root.userData.advance=(s,camera)=>{
   const p=camera.position;sky.position.copy(p);sky.material.uniforms.seconds.value=s.time;
   // Cull a whole stand only when its nearest edge is lost in the fog.
   const reach=Math.max(135,FOG_FAR*Math.hypot(1,Math.tan(camera.fov*Math.PI/360)*Math.hypot(1,camera.aspect)));
   for(const [node,x,z,radius] of chunks)node.visible=(x-p.x)**2+(z-p.z)**2<(reach+radius)**2;
   flow(s.time);
 };
 return root;
}
