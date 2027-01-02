import * as T from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {weatherMasonry} from './weathering.js';
import {createFront,frontSky,turbulence} from './frontEffects.js';
import dress from './FrontDress.json' with {type:'json'};
import {part} from './models.js';
import layout from './BellfoundryStreet.json' with {type:'json'};
import map from './bellfoundry-front.json' with {type:'json'};

import additions from './BellfoundryLocks.json' with {type:'json'};
import {switches,unlocked} from './streetMission.js';
const facades=new Map(layout.facades.concat(additions.facades).map(f=>[f.x+','+f.z,f]));
function model(name){
  const m=part('street',name);
  if(!m)throw Error('Missing street model '+name);
  return m;
}
export function streetProp(o){
  const f=facades.get(o.x+','+o.z);
  const key=o.kind==='tower'?'ruin_stack':o.kind==='wall'?'broken_wall':
    'ruin_'+'abcd'[(o.index*7+Math.round(Math.abs(o.x*7+o.z*3)))%4];
  const node=part('ruins',key)||model(o.kind==='wall'?'brick_wall':f.model);
  if(f?.flip)node.rotation.y=Math.PI;
  return weatherMasonry(node);
}
function tile(n,paint){
  const c=document.createElement('canvas');c.height=c.width=n;
  paint(c.getContext('2d'),n);
  const m=new T.CanvasTexture(c);
  m.flipY=false;m.anisotropy=4;
  return m;
}
function generator(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
// R stores stone relief. GB carry the bevel slope across the mortar bed.
function paving(){
  const grime=tile(1536,(ctx,n)=>{
    ctx.fillStyle='#fff';ctx.fillRect(0,0,n,n);
    ctx.translate(n/2,n/2);ctx.scale(n/192,n/192);
    const rand=generator(417);
    function stain(x,z,w,v){
      const g=ctx.createRadialGradient(x,z,0,x,z,w);
      g.addColorStop(0,'rgba(0,0,0,'+v+')');g.addColorStop(.47,'rgba(0,0,0,'+v*.73+')');g.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=g;ctx.fillRect(x-w,z-w,2*w,2*w);
    }
    for(const p of dress.props)if(p.model==='shell_crater'||p.model==='wreck_heap')stain(p.x,p.z,3.9*p.scale,.94);
    for(const o of map.sites){
      if(['house','wall','tower','truck','sandbags','crate'].includes(o.kind))
        stain(o.x,o.z,o.kind==='house'?6.2:o.kind==='truck'?3.2:2,.95);
    }
    for(const road of map.roads){
      for(let j=1;j<road.points.length;j++){
        const p=road.points[j-1],q=road.points[j];
        const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);
        ctx.save();ctx.translate(p.x,p.z);ctx.rotate(Math.atan2(-dx,dz));
        for(const k of [-1,1])for(let i=0;i<d;i+=.21){
          const x=k*1.37+Math.sin(i*.31)*.26+Math.cos(i*.55)*.17;
          ctx.fillStyle='rgba(0,0,0,'+(.18+rand()*.36)+')';ctx.fillRect(x-.28,i,.56,.142);
          if(rand()<.45)stain(x+(rand()-.5)*1.4,i,rand()*1.24,.33);
        }
        ctx.restore();
      }
    }
    for(let i=0;i<2100;i++)stain(rand()*112-52,rand()*122-77,.4+rand()*3.8,.3*rand());
  });
  const random=generator(17);
  const stones=tile(512,(ctx,n)=>{
    ctx.fillStyle='#161616';ctx.fillRect(0,0,n,n);
    for(let j=0;j<24;j++)for(let i=-1;i<12;i++){
      const x=(i+.5*(j%2))*n/12,y=j*n/24,b=112+random()*85;
      ctx.beginPath();ctx.roundRect(x+.6,y+.7,n/12-1.6,n/24-1.5,2.9);
      ctx.fillStyle='rgb('+b+',128,128)';ctx.fill();
    }
    const img=ctx.getImageData(0,0,n,n);
    // Sample a wrapped height field once. The reflection now bends around
    // individual cobbles and remains stable across tile boundaries and mips.
    const level=(x,y)=>img.data[4*(((x+n)%n)+n*((y+n)%n))];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const k=4*(x+n*y);
      img.data[k+1]=128+.5*(level(x-1,y)-level(x+1,y))+random()*54-27;
      img.data[k+2]=128+.5*(level(x,y-1)-level(x,y+1))+random()*54-27;
    }
    for(let k=0;k<img.data.length;k+=4)img.data[k]+=random()*23-12;
    ctx.putImageData(img,0,0);
  });
  stones.wrapS=stones.wrapT=T.RepeatWrapping;
  const road=tile(1536,(ctx,n)=>{
    ctx.fillStyle='#000';ctx.fillRect(0,0,n,n);
    ctx.translate(n/2,n/2);ctx.scale(n/192,n/192);ctx.lineCap=ctx.lineJoin='round';
    for(const step of [1,0])for(const path of map.roads){
      ctx.strokeStyle=step?'#fff':'#737373';ctx.lineWidth=path.width+step*.32;ctx.beginPath();
      for(const v of path.points)ctx.lineTo(v.x,v.z);
      ctx.stroke();
    }
  });
  const floor=new Reflector(new T.PlaneGeometry(460,460),{
    clipBias:.002,textureWidth:512,textureHeight:288,multisample:0,
    shader:{...Reflector.ReflectorShader,
      vertexShader:`
        uniform mat4 textureMatrix;
        varying vec4 proj;
        varying vec2 p;
        void main(){
          proj=textureMatrix*vec4(position,1.);
          p=(modelMatrix*vec4(position,1.)).xz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec4 proj;
        varying vec2 p;
        uniform sampler2D tDiffuse,stones,road;
        uniform vec4 fires[2];
        uniform vec4 chassis;
        uniform sampler2D grime,erosion;
        uniform float rainTime;
        vec2 wave(vec2 p){
          vec2 cell=floor(p);
          vec3 noise=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
          noise+=dot(noise,noise.yzx+33.33);
          vec2 centre=fract((noise.xx+noise.yz)*noise.zy)*.44+.28;
          vec2 r=fract(p)-centre;
          float t=fract(.89*rainTime+noise.z);
          float front=length(r)-t*.27;
          return r*exp(-1000.*front*front)*sin(133.*front)*(1.-t);
        }
        void main(){
          float mask=texture2D(road,.5+p/192.).r;
          vec3 tex=texture2D(stones,p/4.).rgb;
          float ripple=texture2D(erosion,p*vec2(.18,.72)).r;
          float pool=texture2D(erosion,.106*p).r;
          float wet=smoothstep(.38,.73,.71*pool+.29*ripple);
          vec2 ripples=wave(p*1.83)+wave(p*1.43+4.1);
          vec2 uv=proj.xy/proj.w+vec2(.005,.021)*(tex.gb-.5)+vec2(.002,.009)*(ripple-.5);
          uv+=wet*vec2(.042,.09)*ripples;
          vec3 mirror=texture2D(tDiffuse,uv).rgb;
          float soot=texture2D(grime,.5+p/192.).r;
          float grit=texture2D(erosion,p*4.67).r;
          float mud=smoothstep(.23,.65,.46*soot+grit*.32+.26*ripple);
          vec3 col=mix(vec3(.049,.042,.035),vec3(.088,.085,.077),mud);
          col*=.75+smoothstep(.35,.62,mask)*.24;
          for(int i=0;i<2;i++){
            vec2 r=p-fires[i].xz;
            col+=vec3(.52,.108,.011)*fires[i].w*exp(-.26*dot(r,r));
          }
          col*=mix(.77,1.21*tex.r,mud)*(.24+.76*soot);
          float facing=dot(tex.gb-.5,vec2(.57,.83));
          col*=(1.05-.31*wet)*(1.+.66*facing*mud);
          float edge=smoothstep(.49,.93,mask);
          col=mix(col,col*vec3(.51,.56,.59),edge);
          col+=wet*vec3(.52,.62,.72)*abs(ripples.y);
          col+=mirror*(.062+.48*wet*wet)*(.28+.72*soot)*(.44+.83*tex.r);
          vec2 q=p-chassis.xy;
          vec2 local=abs(vec2(dot(q,chassis.zw),dot(q,vec2(-chassis.w,chassis.z))));
          vec2 under=max(local-vec2(1.24,2.14),vec2(0.));
          col*=1.-.89*exp(-1.74*dot(under,under));
          float f=length(cameraPosition.xz-p)*.018;
          gl_FragColor=vec4(mix(col,vec3(.327,.376,.382),1.-exp(-f*f)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}
  });
  floor.rotation.x=-Math.PI/2;floor.position.y=-.007;
  Object.assign(floor.material.uniforms,{rainTime:{value:0},erosion:{value:turbulence()},stones:{value:stones},road:{value:road},grime:{value:grime},chassis:{value:new T.Vector4()}});
  return {floor};
}
// Flush tram rail heads and recessed gutter grates. All metalwork stays
// below the objective markings, with one static batch and no lane collider.
function tracks(root){
  const nodes=map.roads[0].points.map(v=>new T.Vector3(v.x,0,v.z));
  nodes.unshift(new T.Vector3(-32,0,52));
  nodes.at(-1).z+=6;
  const path=new T.CatmullRomCurve3(nodes,false,'catmullrom',.21);
  const pos=[],rgb=[],idx=[],color=new T.Color();
  function vertex(x,y,z,tint){
    pos.push(x,y,z);
    color.setHex(tint);rgb.push(color.r,color.g,color.b);
  }
  // The head is polished by the running surface, the flange groove holds
  // dark water. Mirror the profile across the track centre.
  const profile=[[-.105,-.0071,0x35322d],[-.095,.001,0x47413a],[-.071,.003,0x585247],
    [-.067,-.004,0x191a19],[-.037,-.004,0x151616],[-.031,.008,0x898980],
    [.021,.009,0x727670],[.037,.005,0x534c43],[.047,-.002,0x2c2924],[.089,-.0071,0x49443e]];
  for(const side of [-1,1])for(let i=0;i<=240;i++){
    const p=path.getPointAt(i/240),t=path.getTangentAt(i/240);
    for(let j=0;j<profile.length;j++){
      const [offset,y,c]=profile[j],w=side*(.74+offset);
      const b=pos.length/3,a=b-profile.length;
      vertex(p.x+t.z*w,y,p.z-t.x*w,c);
      if(i&&j)idx.push(a-1,a,b-1,b-1,a,b);
    }
  }
  for(const road of map.roads){
    if(road.width<6)continue;
    for(let i=1;i<road.points.length;i++){
      const p=road.points[i-1],q=road.points[i];
      const length=Math.hypot(q.x-p.x,q.z-p.z);
      if(length<11)continue;
      const dx=(q.x-p.x)/length,dz=(q.z-p.z)/length;
      for(const sign of [-1,1])for(let d=5.3;d<length-4;d+=10.2){
        const x=p.x+d*dx+sign*dz*(road.width/2-.18);
        const z=p.z+d*dz-sign*dx*(road.width/2-.18);
        function plate(u,v,w,h,y,tint){
          const a=pos.length/3;
          for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
            const r=u+s*w*.5,k=v+t*h*.5;
            vertex(x+dx*r+dz*k,y,z+dz*r-dx*k,tint);
          }
          idx.push(a,a+1,a+2,a,a+2,a+3);
        }
        plate(0,0,.85,.47,-.003,0x534b41);
        plate(0,0,.768,.399,.001,0x151719);
        for(let k=-5;k<=5;k++)plate(.07*k,0,.032,.406,.005,0x454642);
        plate(0,0,.77,.023,.008,0x4f514d);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(idx);
  const streetMetal=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  streetMetal.name='Tram rails and drain grates';root.add(streetMetal);
}
function dressing(root){
  const groups=new Map();
  function instance(node,p,yaw){
    node.position.set(p.x,0,p.z);node.rotation.y=yaw;
    node.scale.multiplyScalar(p.scale??1);node.updateMatrixWorld();
    node.traverse(o=>{
      if(!o.isMesh)return;
      const k=o.geometry.uuid+o.material.uuid;
      if(!groups.has(k))groups.set(k,{mesh:o,matrices:[]});
      groups.get(k).matrices.push(o.matrixWorld);
    });
  }
  for(const p of dress.props){
    const node=weatherMasonry(part('ruins',p.model));
    if(node)instance(node,p,(180-p.yaw)*Math.PI/180);
  }
  for(const p of layout.props){
    if(!['tram_wire','tram'].includes(p.model))continue;
    if(p.model==='tram_wire'&&Math.round(p.z)%3===0)continue;
    instance(model(p.model),p,(180-p.yaw)*Math.PI/180);
  }
  for(const {mesh,matrices} of groups.values()){
    const batch=new T.InstancedMesh(mesh.geometry,mesh.material,matrices.length);
    matrices.forEach((m,i)=>batch.setMatrixAt(i,m));root.add(batch);
  }
}
function rain(){
  const random=generator(77),pos=[];
  for(let i=0;i<1960;i++){
    const r=3.8+random()*14,a=random()*Math.PI*2,x=r*Math.cos(a),z=r*Math.sin(a),y=random()*22;
    pos.push(x,y,z,x+.034,y-.29,z-.028);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  return new T.LineSegments(g,new T.LineBasicMaterial({transparent:true,depthWrite:false,color:0xe0eded,opacity:.135}));
}
// Elevated service bridges narrow the sightline without adding invisible
// collision to the lane below. Steelwork uses a single instanced box batch.
function crossings(root){
  const beams=[],tmp=new T.Object3D();
  const add=(x,y,z,w,h,d,color,a=0)=>{
    tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.z=a;tmp.updateMatrix();
    beams.push([tmp.matrix.clone(),new T.Color(color)]);
  };
  const iron=0x393e3c,brass=0x695542;
  for(const [x,z,span,y,n] of [[-32.5,14.3,16.4,5.4,9],[5,-13,14,6,8],[40,-55.8,14.2,5.8,8]]){
    const l=x-span/2,step=span/n;
    add(x,y,z,span,.22,2.4,iron);
    add(x-span*.36,y+1.9,z,span*.28,.14,2.5,iron);
    add(x+span*.363,y+1.9,z,span*.274,.11,2.39,iron);
    for(const side of [-1,1]){
      const edge=z+side*1.1;
      for(let i=0;i<n;i++){
        const col=l+step*(i+.5);
        const end=i<2||i>=n-2;
        if(end)add(col,y+.54,edge,step*.97,.96,.105,0x514e46);
        if(end||i%3===0)add(col,y+1,edge+side*.17,.062,1.72,.088,iron,end?0:.29*side);
        if(end)add(col,y+1.29,edge+side*.17,step,.061,.084,iron);
        add(col-step*.5,y+(end?.91:.39),edge+side*.205,.12,end?1.96:.82,.12,iron);
        if(i%3===1)add(col,y-.88,edge,.065,1.41,.06,brass,.31*side);
        add(col,y-.38,edge,Math.hypot(step,.62),.1,.1,0x403e38,i%2?.33:-.33);
      }
      add(x,y-.7,edge,span,.095,.1,brass);
      add(x+side*(span*.5-1.28),y-1.54,z,3.4,.27,1.2,iron,.77*side);
      add(x+side*(span*.5-.11),y-1.55,z,.46,3.5,1.35,iron);
    }
  }
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.68}),beams.length);
  beams.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color);});
  root.add(batch);
}
function stationMarkers(root){
  return switches.map(q=>{
    const marker=new T.Group();marker.position.set(q.x,.045,q.z);root.add(marker);
    const paint=new T.MeshBasicMaterial({color:0xcfac74,side:T.DoubleSide});
    const disc=new T.Mesh(new T.RingGeometry(2.48,2.6,64),paint);
    disc.rotation.x=-Math.PI/2;marker.add(disc);
    const fill=new T.Mesh(new T.RingGeometry(2.24,2.4,100),new T.MeshBasicMaterial({color:0xb2c1a0,side:T.DoubleSide}));
    fill.rotation.x=-Math.PI/2;marker.add(fill);
    const sign=tile(192,(ctx,n)=>{
      ctx.fillStyle='#0c2030';ctx.beginPath();ctx.arc(96,96,90,0,Math.PI*2);ctx.fill();
      ctx.lineWidth=10;ctx.strokeStyle='#fff';ctx.stroke();
      ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='bold 119px Arial';ctx.fillText(q.key.toUpperCase(),96,138);
    });
    sign.flipY=true;
    const badge=new T.Sprite(new T.SpriteMaterial({map:sign,transparent:true,depthWrite:false}));
    badge.position.y=2.28;badge.scale.setScalar(1.16);marker.add(badge);
    for(let i=0;i<8;i++){
      const p=i*Math.PI/4;
      const light=new T.Mesh(new T.BoxGeometry(.093,.37,.093),paint);
      light.position.set(2.54*Math.sin(p),.15,2.54*Math.cos(p));marker.add(light);
    }
    return m=>{
      const progress=m[q.key],done=progress>=1;
      fill.geometry.setDrawRange(0,Math.round(progress*100)*6);
      paint.color.setHex(done?0xb2c1a0:0xcfac74);
      badge.material.color.copy(paint.color);
    };
  });
}
export function buildStreet(){
  const root=new T.Group(),dome=frontSky(),drops=rain(),{floor}=paving();
  dressing(root);const markers=stationMarkers(root);crossings(root);

  const end=new T.Mesh(new T.RingGeometry(map.goalRadius-.22,map.goalRadius,100),
    new T.MeshBasicMaterial({color:0xffbb51,side:T.DoubleSide}));
  end.rotation.x=-Math.PI/2;end.position.set(map.goalX,.016,map.goalZ);
  root.add(floor,dome,drops,end);tracks(root);
  root.userData.street={rainTime:floor.material.uniforms.rainTime,front:createFront(root,dome,floor),chassis:floor.material.uniforms.chassis.value,markers,drops,dome,end,last:0};
  return root;
}
export function updateStreet(root,s,camera){
  const v=root.userData.street,c=camera.position;
  v.dome.position.copy(c);
  v.chassis.set(s.x,s.z,Math.cos(s.yaw),Math.sin(s.yaw));
  v.rainTime.value=s.time;v.front(s,camera);
  for(const draw of v.markers)draw(s.range.mission);
  v.end.material.color.setHex(s.range.goalReached?0x62f5c0:unlocked(s.range)?0xffbb51:0xdd5c4f);
  v.drops.position.set(c.x,0,c.z);
  const a=v.drops.geometry.attributes.position,dt=Math.max(0,Math.min(s.time-v.last,.1));v.last=s.time;
  for(let i=0;i<a.count;i+=2){
    const y=(a.getY(i)-dt*11+22)%22;
    a.setY(i,y);a.setY(i+1,y-.29);
  }
  a.needsUpdate=true;
}
