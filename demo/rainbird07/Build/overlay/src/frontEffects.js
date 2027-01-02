import * as T from 'three';
import {lastBarrage} from './battleClock.js';

// A single periodic turbulence tile for cloud cover, smoke edges and flames.
// All positions use workbench coordinates (XZ), in metres.
function seedStream(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
let field;
export function turbulence(){
  if(field)return field;
  const rnd=seedStream(6813),size=256,out=new Uint8Array(size*size);
  const levels=[4,8,16,32,64,128].map(n=>({n,d:Float32Array.from({length:n*n},rnd)}));
  const smooth=x=>x*x*(3-2*x);
  const mix=(a,b,t)=>a+(b-a)*t;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let gain=.43,sum=0;
    for(const {n,d} of levels){
      const u=x*n/size,v=y*n/size,i=u|0,j=v|0,a=smooth(u-i),b=smooth(v-j);
      const l=(i+1)%n,k=(j+1)%n;
      sum+=gain*mix(mix(d[i+j*n],d[l+j*n],a),mix(d[i+k*n],d[l+k*n],a),b);
      gain*=.59;
    }
    out[y*size+x]=Math.min(255,Math.max(0,Math.round(127+404*(sum-.5))));
  }
  field=new T.DataTexture(out,size,size,T.RedFormat);
  field.wrapS=field.wrapT=T.RepeatWrapping;
  field.generateMipmaps=true;field.minFilter=T.LinearMipmapLinearFilter;
  field.magFilter=T.LinearFilter;field.needsUpdate=true;return field;
}

export function frontSky(horizon=null){
  const sky=new T.Mesh(new T.SphereGeometry(362,40,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{clouds:{value:turbulence()},seconds:{value:0},flare:{value:new T.Vector3()},
      lowCloud:{value:horizon===null?new T.Vector3(-1,0,0):new T.Color(horizon)}},
    vertexShader:`varying vec3 ray;void main(){
      ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_Position.z=.99999*gl_Position.w;
    }`,
    fragmentShader:`varying vec3 ray;
      uniform sampler2D clouds;
      uniform vec3 flare, lowCloud;
      uniform float seconds;
      void main(){
        vec3 d=normalize(ray);float h=max(.0,d.y);
        vec2 uv=d.xz/(.42+h)*.57-vec2(.0032,.0008)*seconds;
        float n=texture2D(clouds,uv).r*.76+texture2D(clouds,uv*2.53).r*.24;
        float sun=pow(max(0.,dot(normalize(vec3(.62,.21,-.73)),d)),3.);
        float flash=pow(max(0.,dot(d.xz,flare.xz)),10.)*flare.y;
        vec3 low=vec3(.86,.757,.539);
        vec3 c=mix(low,vec3(.139,.435,.584),1.-exp(-2.*h));
        c=mix(c*.78,c*1.04,smoothstep(.32,.43,n));
        c=mix(c,vec3(.96,.893,.706),.66*smoothstep(.63,.645,n));
        c+=vec3(.22,.179,.095)*sun*(.62+.55*n);
        c+=vec3(1.,.37,.085)*flash*(1.-h)*(.22+.91*n);
        // Under a low ceiling, fog and sky share a horizon, even in the
        // direction of the sun. Keep only a diffuse glow through the clouds.
        if(lowCloud.x>=0.){
          float ceiling=smoothstep(.015,.63,h);
          vec3 high=mix(vec3(.126,.335,.456),vec3(.78,.801,.699),.68*smoothstep(.54,.576,n));
          high+=vec3(.135,.124,.095)*sun*(.58+.76*n);
          c=mix(lowCloud,high,ceiling);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-10;return sky;
}

// Two instanced, depth-tested billboard passes. The view-space expansion is
// also valid in the reflected camera. Alpha and orientation have dedicated
// attributes so no scene nodes or materials are allocated per smoke puff.
export function particles(root,name,capacity,hot){
  const geom=new T.PlaneGeometry(1,1);
  const attr=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3);
  geom.setAttribute('billboard',attr.setUsage(T.DynamicDrawUsage));
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:hot?T.AdditiveBlending:T.NormalBlending,
    uniforms:{turb:{value:turbulence()},clock:{value:0}},
    vertexShader:`attribute vec3 billboard;
      varying vec2 st;varying vec3 col;varying vec3 data;
      void main(){
        st=uv;col=instanceColor;
        vec4 v=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
        float a=billboard.y;
        vec2 dir=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        v.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*dir;
        data=vec3(billboard.x,billboard.z,-v.z);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`varying vec2 st;varying vec3 col;varying vec3 data;
      uniform sampler2D turb;uniform float clock;
      void main(){
        vec2 p=st*2.-1.;float r=length(p);
        if(r>1.)discard;
        vec2 uv=st*.69+vec2(data.y,-clock*.047);
        float n=texture2D(turb,uv).r;
        float alpha=1.;vec3 c=col;
        #ifdef HOT
          if(data.y<0.){
            alpha=pow(1.-r,2.8);
          }else{
            float f=texture2D(turb,uv*1.6-vec2(.08*clock,.87*clock)).r;
            p.x+=(n-.5)*.5*st.y;
            float edge=1.-length(p*vec2(1.+st.y,1.))+.7*(f-.55);
            alpha=smoothstep(.01,.49,edge)*(1.-smoothstep(.5,1.,st.y));
            c*=mix(vec3(1.,.27,.06),vec3(1.1,1.,.78),smoothstep(.1,.83,edge));
          }
        #else
          float f=texture2D(turb,uv*1.85+vec2(.044*clock,.08*clock)).r;
          float base=1.-r+.55*(n-.55)+.22*(f-.5);
          alpha=smoothstep(.07,.69,base)*(.66+.34*f);
          c*=.49+.83*n+.41*f;
          c=mix(c,vec3(.265,.31,.315),smoothstep(23.,94.,data.z));
        #endif
        gl_FragColor=vec4(c,alpha*data.x*smoothstep(.32,1.75,data.z)*(1.-smoothstep(65.,105.,data.z)));
        #include <colorspace_fragment>
      }`,
    defines:hot?{HOT:1}:{}
  });
  mat.forceSinglePass=true;
  const mesh=new T.InstancedMesh(geom,mat,capacity);
  mesh.name=name;mesh.frustumCulled=false;mesh.renderOrder=hot?4:3;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const transform=new T.Matrix4(),col=new T.Color();
  mesh.setColorAt(0,col);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  root.add(mesh);
  return {
    reset(t){mesh.count=0;mat.uniforms.clock.value=t;},
    put(x,y,z,w,h,colour,alpha,angle=0,offset=0){
      if(mesh.count===capacity||alpha<.002)return;
      transform.makeScale(w,h,1);transform.setPosition(x,y,z);
      mesh.setMatrixAt(mesh.count,transform);mesh.setColorAt(mesh.count,col.setHex(colour));
      attr.setXYZ(mesh.count++,alpha,angle,offset);
    },
    end(){mesh.visible=!!mesh.count;mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=attr.needsUpdate=true;}
  };
}

const fires=[
  // The truck at the bend, damaged shops and oil fires beyond the perimeter.
  [-37.1,1.15,5.5,1.27],[-25.3,.07,16.9,.51],[-18.1,2.9,7.45,.82],
  [-31,4.8,-17.5,1.1],[-2,4.5,-39,1.4],[26.3,.3,-46.7,.8],
  [48.7,4.75,-57.4,1.5],[31.1,1,-10.5,.9],[-43,4.2,-36.5,2.8],
  [-34,3,-19,2.3],[11,3,-60,2.2],[67,2,-39,3.1],[-1,3,26,2.1]
];

function streetRubble(root){
  const rnd=seedStream(3584),matrix=new T.Object3D(),col=new T.Color();
  const chunks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),950);
  chunks.name='front.masonry';chunks.count=0;
  for(const [x,z] of [[-36,18],[-27,12],[-35.2,7],[-29,5],[-24,-7],[-17,5],
    [-5,-2],[2,-6],[10,-17],[-21,-25],[-17,-34],[13,-23],[20,-43],[35,-40],[41,-52],[45,-62]]){
    for(let i=0;i<57;i++){
      const q=rnd(),d=q*q*4.7,angle=6.28*rnd(),size=(1-q)*(.05+.21*rnd())+.024;
      matrix.position.set(x+d*Math.cos(angle),.013+size*.23,z+d*Math.sin(angle));
      matrix.rotation.set(.55*rnd(),rnd()*6,rnd()*.33);
      matrix.scale.set(size*1.52,size*.54,size*.78);matrix.updateMatrix();
      chunks.setMatrixAt(chunks.count,matrix.matrix);
      chunks.setColorAt(chunks.count++,col.setHex([0x7d4b3c,0x3a3836,0x71675e,0x8b7a60,0x69635c][i%5]));
    }
  }
  root.add(chunks);
}
export function createFront(root,dome,ground){
  const smoke=particles(root,'front.smoke',420,false),hot=particles(root,'front.glow',384,true);
  const lights=[0,1].map(()=>new T.PointLight(0xff650f,0,12,1.95));
  root.add(...lights);streetRubble(root);
  const sky=dome.material.uniforms;
  // Nearest burning sources provide the two local point lights. The rest
  // remain visible with emissive fire, soot, reflected glow and sparks.
  const scores=[0,0],sources=[new T.Vector4(),new T.Vector4()];
  if(ground)ground.material.uniforms.fires={value:sources};
  let time=0;
  function glow(x,y,z,w,color,alpha){hot.put(x,y,z,w,w,color,alpha,0,-1);}
  function heat(x,y,z,k,camera){
    const score=k/(16+(x-camera.x)**2+(z-camera.z)**2);
    if(score<scores[1])return;
    const first=score>scores[0];
    if(first){scores[1]=scores[0];sources[1].copy(sources[0]);}
    const i=first?0:1;scores[i]=score;sources[i].set(x,y,z,k);
  }
  function burn(x,y,z,k,seed,camera,flame=true){
    const d=Math.hypot(x-camera.x,z-camera.z);if(d>100)return;
    const count=d>50?10:17;
    for(let i=0;i<count;i++){
      const a=(time*.145+seed*.071+i/count)%1,angle=a*7+i*13.7+seed;
      const w=(2.1+a*6.9)*k,dx=(a*a*7.8+Math.sin(angle)*(.37+.56*a))*k;
      smoke.put(x+dx,y+k*(.72+a*15.4),z+Math.cos(angle)*k*.64,w,w*1.14,
        i%3?0x312e2e:0x474341,Math.min(.72,(1-a)*1.3)*Math.min(1,.2+5*a),angle*.53,seed*.173+i*.41);
    }
    if(!flame)return;
    const flicker=.87+.09*Math.sin(14*time+seed)+.07*Math.sin(23*time+seed*5);
    heat(x,y+1,z,k*flicker,camera);
    glow(x,y+.75*k,z,6.7*k,0xff6313,.54*flicker);
    for(let i=0;i<7;i++){
      const a=i*2.48+seed,h=(2.6+.92*Math.sin(a+time*5)+.29*Math.cos(i+time*17))*k;
      hot.put(x+Math.sin(a)*k*.64,y+h*.34,z+Math.cos(a)*k*.63,1.08*k,h*.83,0xffab39,.98,-.2+.16*Math.sin(time*4+a),i*.71);
    }
    for(let i=0;i<11&&d<43;i++){
      const a=(i*.141+seed+time*(.52+i*.012))%1;
      const dx=(Math.sin(i*41+a)*.87+a*a*1.1)*k;
      hot.put(x+dx,y+k*(.33+3.3*a),z+k*Math.cos(i*2+a),.065,.22,0xffc352,1-a,-a*.8,-1);
    }
  }
  return (s,camera)=>{
    const r=s.range,c=camera.position;
    time=r.opposition?.time??s.time;
    smoke.reset(time);hot.reset(time);scores.fill(0);sources.forEach(v=>v.set(0,0,0,0));
    sky.seconds.value=time;
    const barrage=lastBarrage(r);
    sky.flare.value.set(0,0,0);
    if(barrage&&barrage.age<.8){
      const {x,z,age}=barrage,d=Math.hypot(x-c.x,z-c.z)||1;
      sky.flare.value.set((x-c.x)/d,1.23*Math.exp(-age*5.8),(z-c.z)/d);
      glow(x,9,z,32,0xff9530,Math.exp(-age*4));
    }
    // Reserve the first slots for real contacts and rounds. Ambient fires
    // can drop small embers when the pool fills, never a projectile cue.
    for(const {p,type} of r.bullets||[]){
      const mg=type==='mg';
      glow(p.x,p.y,p.z,mg?.29:.81,type==='HE'?0xff9750:0xffda87,mg?.64:.85);
    }
    for(const e of r.events){
      const {x,y,z,age,scale}=e;
      if(e.kind==='spark'&&age<.155){
        const power=Math.exp(-age*19);
        glow(x,y,z,1.87*scale,0xffdeb0,power);
        if(scale>1)glow(x,y,z,4.32*scale,0xff7126,power*.54);
      }
      if(e.kind==='blast'&&age<.35){
        const power=Math.exp(-age*7);
        glow(x,y+.3,z,11*scale,0xff8824,power);
        glow(x,y,z,3.79*scale,0xffedd4,power*power);
        heat(x,y+1,z,6*power*scale,c);
      }
      // Low masonry and earth impacts kick grit out along the ground;
      // high wall strikes do not spawn a second cloud at street level.
      if(scale>1&&y<.45&&age<.64&&(e.kind==='dust'||e.kind==='blast'||e.kind==='brick')){
        const radius=scale*(.14+2.9*(1-Math.exp(-age*4.5)));
        for(let j=0;j<7;j++){
          const a=.8976*j+x*.3,w=(.62+age*2)*scale;
          smoke.put(x+Math.cos(a)*radius,.1+.44*age,z+Math.sin(a)*radius,w,w*.54,0xab9681,
            .53*(1-age/.64),.17*Math.sin(a),j*.37);
        }
      }
    }
    for(let i=0;i<fires.length;i++)burn(...fires[i],i,c);
    for(const o of r.objects){
      if(o.kind==='tank'){
        const dx=Math.sin(o.yaw),dz=Math.cos(o.yaw);
        if(o.hp<o.max*.48||o.modules?.engine.hp===0)
          burn(o.x-dx*1.65,1.51,o.z-dz*1.65,o.hp?.56:1.12,o.index,c,!o.hp);
        else if(Math.abs(o.speed)>.25){
          const a=(time*1.7+o.index*.18)%1;
          smoke.put(o.x-dx*3,1.35+a, o.z-dz*3,1.6,1.35,0x413f3d,.49*(1-a),a,a);
        }
      }else if(!o.hp&&o.index!==166&&(o.kind==='truck'||o.kind==='cache')){
        burn(o.x,.14,o.z,.67,o.index,c);
      }
      if(o.hp&&o.flash>0){
        const tank=o.kind==='tank',angle=o.yaw+(tank?o.turret:0),d=tank?4.72:1.08;
        glow(o.x+Math.sin(angle)*d,tank?2.1:1.44,o.z+Math.cos(angle)*d,tank?4.6:1.38,0xffab54,Math.min(1,o.flash*6));
      }
    }
    for(const e of r.events){
      const {x,y,z,age,scale}=e,blast=e.kind==='blast';
      if(e.kind==='spark')continue;
      for(let i=0;i<(blast?6:3);i++){
        const a=i*2.4+z*.03,q=age*(1+.29*(i%3)),w=(.88+2.1*q)*scale;
        smoke.put(x+Math.sin(a)*q,y+q,z+Math.cos(a)*q,w,w*1.1,blast?0x423f3e:0x968672,.65*(1-age/1.55),a+q,i*.47);
      }
    }
    for(const shot of r.incoming){
      const {p}=shot;
      glow(p.x,p.y,p.z,shot.type==='shell'?1.5:.43,0xff893d,.93);
    }
    lights.forEach((l,i)=>{
      const v=sources[i];l.position.set(v.x,v.y,v.z);l.intensity=49*v.w;
    });
    smoke.end();hot.end();
  };
}
