// Static scenery. Radii are measured from the middle of the airfield (0,-20).
// Only stones, blades of grass and paint enter the playable rectangle.
import * as T from 'three';

const {PI,cos,sin,abs,pow}=Math,turn=PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const polar=(a,r,y)=>[sin(a)*r,y,-20-cos(a)*r];

// Tiled noise baked once at start-up. Broad strata, wind, coarse granules
// and fine grit occupy separate channels with ordinary hardware mipmaps.
let grain;
export function surfaceGrain(){
  if(grain)return grain;
  let seed=219371;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24);
  const n=512,pixels=new Uint8Array(n*n*4);
  for(const [channel,step] of [[0,32],[1,8],[2,3],[3,1]]){
    const width=Math.floor(n/step),values=Uint8Array.from({length:width*width},random);
    const at=(u,v)=>values[(v%width)*width+(u%width)];
    const fade=t=>t*t*(3-2*t);
    for(let y=0;y<n;y++){
      const v=y*width/n,j=Math.floor(v),b=fade(v-j);
      for(let x=0;x<n;x++){
        const u=x*width/n,i=Math.floor(u),a=fade(u-i);
        const top=mix(at(i,j),at(i+1,j),a),base=mix(at(i,j+1),at(i+1,j+1),a);
        pixels[(y*n+x)*4+channel]=mix(top,base,b);
      }
    }
  }
  grain=new T.DataTexture(pixels,n,n);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.generateMipmaps=true;grain.magFilter=T.LinearFilter;
  grain.minFilter=T.LinearMipmapLinearFilter;grain.anisotropy=2;
  grain.needsUpdate=true;
  return grain;
}

// Bake the sunlight into each facet. Only atmospheric perspective depends on
// the camera. A separate translucent layer lets sand show through the road.
function batch(root,name,decals=false){
  const vertices=[],colors=[],rgb=new T.Color();
  function point(p,c,l=1,opacity=1){
    vertices.push(...p);
    rgb.setHex(c);
    colors.push(rgb.r*l,rgb.g*l,rgb.b*l);
    if(decals)colors.push(opacity);
  }
  function tri(a,b,c,color,l=1,opacity=1){
    for(const p of [a,b,c])point(p,color,l,opacity);
  }
  function quad(a,b,c,d,...finish){
    tri(a,b,c,...finish);tri(a,c,d,...finish);
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,decals?4:3));
    const m=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,fog:false,
      transparent:decals,depthWrite:!decals,polygonOffset:decals,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    m.forceSinglePass=true;
    m.onBeforeCompile=sh=>{
      sh.uniforms.grain={value:surfaceGrain()};
      sh.vertexShader='varying vec3 landscape;\n'+sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n landscape=position;');
      sh.fragmentShader='varying vec3 landscape; uniform sampler2D grain;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        float rangeM=length(landscape-cameraPosition);
        vec2 uv=landscape.xz+vec2(.37,1.12)*landscape.y;
        vec4 grit=texture2D(grain,uv*.053);
        outgoingLight*=.84+dot(grit,vec4(.053,.067,.091,.109));
      `+(decals?
        'diffuseColor.a*=1.-smoothstep(76.,205.,rangeM);\n#include <opaque_fragment>':
        `float haze=smoothstep(28.,290.,rangeM)*.69;
        outgoingLight=mix(outgoingLight,vec3(.537,.631,.686),haze);
        #include <opaque_fragment>`));
    };
    const mesh=new T.Mesh(g,m);
    mesh.name=name;
    if(decals)mesh.renderOrder=-3;
    root.add(mesh);
  }
  return {tri,quad,finish};
}

export function buildSahara(){
  const root=new T.Group();
  root.name='Sahara';
  const solid=batch(root,'Sandstone and dunes'),dust=batch(root,'Airstrip and windblown sand',true);
  const {tri,quad}=solid;
  let seed=71219;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const between=(a,b)=>mix(a,b,random());
  const pick=palette=>palette[Math.floor(random()*palette.length)];
  // The ergs have asymmetrical profiles. A pale knife edge separates the
  // gentle windward shoulder from an abrupt apricot slip face.
  function ridge(layer){
    const n=128,rows=[];
    for(let i=0;i<n;i++){
      const a=turn*i/n,t=a+layer*1.62;
      const w=sin(7*t+.62*cos(5*t))+.48*sin(13*t)+.22*cos(23*t);
      const r=139+layer*47+10*cos(5*t)+6*sin(9*t);
      const h=(8+4*layer)*(1+.48*w);
      const light=.88+.24*cos(5*t)+.12*sin(12*t);
      const toe=layer? r-41:111+3*cos(4*t);
      rows.push({light,v:[
        polar(a,toe,-.25),polar(a+.022,mix(toe,r,.55),h*(.34+.14*sin(8*t))),
        polar(a+.014,r-1,h*.969),polar(a,r,h),
        polar(a-.032,r+13,h*.37),polar(a,r+32,-.25)
      ]});
    }
    for(let i=0;i<n;i++){
      const {v:a,light}=rows[i],{v:b}=rows[(i+1)%n];
      const shades=[0xd3af82,0xb99574,0xe7c997,0x846455,0xa5806b];
      for(let j=0;j<5;j++){
        const c=shades[j];
        tri(a[j],b[j],b[j+1],c,light);
        tri(a[j],b[j+1],a[j+1],c,light*between(.92,1.09));
      }
      if(random()<.52){
        const t=between(.13,.7),len=between(3,10);
        const start=a[2].map((x,k)=>mix(x,b[2][k],t));
        const tip=[start[0]+len,start[1]+between(.4,1.25),start[2]+len*.21];
        dust.tri(start,tip,[start[0],start[1]+.48,start[2]],0xffefbe,1,.43);
      }
    }
  }
  for(let i=0;i<3;i++)ridge(i);

  // A common fractured outline keeps strata aligned through overhangs.
  function mesa(x,z,w,d,h){
    const n=12,phase=random()*.5;
    const outline=Array.from({length:n},(_,i)=>{
      const a=phase+turn*(i+random()*.33)/n;
      const edge=t=>Math.sign(t)*pow(abs(t),.65)*between(.87,1.09);
      return [edge(cos(a)),edge(sin(a)),between(-.047,.047),between(.85,1.1)];
    });
    let prev;
    const strata=.037*cos(x*.55);
    for(const [height,r,c] of [
      [-.1,1.56,0],[.34,1.06,0x886450],[.42,1,0xaf8263],[.45,.87,0xe0bf94],
      [.64,.82,0x806052],[.69,.83,0xa87e65],[.72,.78,0xcaa17e],[.91,.75,0x976f57],
      [.92,.83,0x624d46],[.98,.81,0xb48967],[1,.75,0xd8b18c]
    ]){
      const row=outline.map(([u,v,y],i)=>{
        const bevel=.042*cos(i*7.5+y+height*9);
        return [x+u*w*(r+bevel)+h*height*.054,(height+y+strata*u)*h,z+v*d*(r+bevel)];
      });
      if(prev)for(let i=0;i<n;i++){
        const j=(i+1)%n,[u,v,,tone]=outline[i];
        const light=tone*(.91-.44*u-.26*v);
        tri(prev[i],prev[j],row[j],c,light);
        tri(prev[i],row[j],row[i],c,light*(1+.15*cos(i*.8+height*7)));
        if((height===.91||height===.64)&&sin(x+i*2.5+height*16)>.24){
          // Recesses break up the vertical walls between softer strata.
          const at=(s,t)=>prev[i].map((v,k)=>mix(mix(v,prev[j][k],s),mix(row[i][k],row[j][k],s),t));
          const a=.14+.21*abs(sin(i+x+height*3)),b=a+.07+.10*abs(cos(x+i));
          const foot=at(b,.14+.32*cos(z+i)**2),lip=at(a,1),shadow=at(b,1);
          foot[0]+=u*w*.037;foot[2]+=v*d*.037;
          tri(lip,foot,shadow,0x55443e,light);
          tri(shadow,foot,at(b+.067,1),0x82604f,light);
        }
      }
      prev=row;
    }
    for(let i=0;i<n;i++)tri(prev[i],prev[(i+1)%n],[x,h,z],0xd2af87);
  }
  for(const [x,z,w,d,h] of [
    [-145,-198,59,24,45],[-92,-201,27,22,54],[-69,-197,10,13,32],
    [-23,-293,57,23,36],[88,-229,37,26,46],[58,-202,10,13,34],
    [127,-210,19,20,65],[138,-192,11,15,41],[195,-106,36,28,38],
    [211,12,31,54,62],[179,32,19,17,41],[152,140,52,29,47],
    [37,174,36,26,53],[5,179,14,15,44],[-12,153,9,13,26],
    [-118,186,82,24,40],[-166,95,17,22,47],[-167,67,10,13,30],
    [-221,-46,34,51,53],[-186,-26,15,24,31]
  ])mesa(x,z,w,d,h);

  function box(x,y,z,w,h,d,c){
    const corners=[[x-w,y,z+d],[x+w,y,z+d],[x+w,y,z-d],[x-w,y,z-d]];
    const upper=corners.map(([u,,v])=>[u,y+h,v]);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad(corners[i],corners[j],upper[j],upper[i],c,[.75,.52,.91,1.05][i]);
    }
    quad(...upper,c,1.1);
  }
  function dome(x,y,z,r,c){
    const pos=(i,b)=>[x+r*cos(b)*sin(i*turn/10),y+r*sin(b),z+r*cos(b)*cos(i*turn/10)];
    for(let i=0;i<10;i++)for(let j=0;j<3;j++){
      const a=j*PI/6,b=a+PI/6;
      quad(pos(i,a),pos(i+1,a),pos(i+1,b),pos(i,b),c,.68+.23*j-.31*sin(i*turn/10));
    }
  }
  const grove=[];
  function palm(x,z,h){
    const lean=between(-.21,.21)*h,X=x+lean;
    grove.push([x,z,h,X]);
    const q=[X,h,z];
    for(let i=0;i<3;i++){
      const pt=(t,s,u)=>[x+lean*t*t+s*(.26-t*.09),h*t,z+u*(.26-t*.09)];
      for(const [s,u] of [[1,0],[0,1]]){
        quad(pt(i/3,-s,-u),pt(i/3,s,u),pt((i+1)/3,s,u),pt((i+1)/3,-s,-u),s?0x733d24:0x905430);
      }
    }
    for(let j=0;j<11;j++){
      const a=j*2.4,r=h*between(.27,.42),b=between(-.44,.56);
      const p=(t,w,v)=>[X+cos(a)*r*t+sin(a)*w,h+v*r,z+sin(a)*r*t-cos(a)*w];
      const mid=p(.55,0,.34+b*.35),tip=p(1,0,b-.27);
      for(const side of [-1,1]){
        const leaf=p(.57,side*r*.19,.17+b*.35);
        const c=side>0?0x397265:0x759268;
        tri(q,mid,leaf,c);
        tri(leaf,mid,p(.67,side*r*.066,.18+b*.44),c,1.07);
        tri(p(.77,side*r*.148,b*.65),mid,tip,c,1.19);
      }
    }
  }
  function village(x,z){
    for(let i=0;i<20;i++){
      const X=x+(i%10-5)*4+random()*1.8,Z=z+(i<10?-3:3);
      const h=between(2.8,6.5)+(i<10?3:0),w=between(1.6,3.4),c=pick([0xf2ecde,0xdeceb4,0xc5ab91,0xf2e6ce]);
      box(X,0,Z,w,h,2.4,c);
      box(X,h-.38,Z,w+.17,.44,2.52,0xffedc9);
      for(const s of [-1,1])box(X+s*.5*w,h-2,Z+2.42,.29,.95,.06,0x365285);
      if(i%6===1)dome(X,h,Z,w*.83,0x5e9aa1);
      if(i>9){
        for(const s of [-1,1]){
          for(let k=-2;k<=2;k++){
            const x0=X+s*w*.5+.163*k;
            box(x0,h-1.03,Z+2.57,.085,.116,.235,k%2?0xd6864d:0xfff6d2);
          }
          box(X+s*.5*w,h-2.2,Z+2.51,.514,.17,.152,0x4c828f);
        }
      }
    }
    box(x,0,z,1.6,13,1.6,0xffe4ad);
    box(x,12.6,z,1.95,.86,1.95,0xfff0bd);
    box(x,13.4,z,1.04,2.4,1.04,0xffd696);
    for(let i=-1;i<=1;i++)box(x+i*.83,10.2,z+1.62,.17,1.7,.06,0x6b5942);
    dome(x,15.8,z,1.1,0x439b98);
    box(x,16,z,.075,2,.09,0x65513c);
    box(x+5,5,z,3.9,3,3.9,0xffefd2);dome(x+5,8,z,3.6,0x56a6a2);
  }
  // Seven fluted observation balloons behind the playable airfield.
  // All cloth gores, rigging and baskets share the existing scenery batch.
  function balloon(x,y,z,r,tint){
    const profile=[[.11,-1.38],[.23,-1.16],[.64,-.74],[.93,-.25],[1,.18],[.88,.58],[.56,.9],[.22,1.021],[0,1.033]];
    const point=(j,k)=>{
      const [w,h]=profile[k],a=j*turn/24,v=r*w*(j%2?.962:1);
      return [x+sin(a)*v,y+r*h,z+cos(a)*v];
    };
    for(let j=0;j<24;j++){
      const shade=.84+.16*cos(j*turn/24+1.14);
      for(let k=0;k<profile.length-1;k++){
        const swatch=k===0||k===6?0xc59b56:(Math.floor(j/2)%2?tint:0xe3e1d8);
        quad(point(j,k),point(j+1,k),point(j+1,k+1),point(j,k+1),swatch,shade*(k<2?.76:k===2?.94:1));
      }
    }
    for(const s of [-1,1]){
      const a=point(s*5,1),b=[x+s*r*.176,y-r*1.61,z];
      quad(a,[a[0]+.09,a[1],a[2]],b,[b[0]-.09,b[1],b[2]],0x314759);
    }
    box(x,y-r*1.82,z,.19*r,r*.245,.16*r,0x283c4c);
    box(x,y-r*1.61,z,.214*r,r*.06,.18*r,0xffbb70);
  }
  for(const p of [[-57,26,-139,5.2,0xbd7041],[-45,31,-146,3.2,0x367589],
      [99,38,-114,6.2,0x356386],[-112,24,-62,4,0x446075],
      [128,30,75,5.3,0xc27a49],[119,24,77,3.3,0x497380],[-48,29,122,5.1,0xbb723d]])balloon(p[0],p[1],p[2],p[3]*.67,p[4]);
  village(-30,-129);village(26,94);
  for(const [x,z,n] of [[-57,-115,10],[-12,-121,7],[61,-114,12],[114,-52,7],[-117,5,10],[9,89,11],[49,85,6]]){
    for(let j=0;j<n;j++)palm(x+between(-11,11),z+between(-4,4),between(5.5,13));
  }

  // The road and runway are translucent ground decals, below the tank's
  // own track prints. Broken edges let the desert creep across the paint.
  const ground=(x,z)=>[x,.002,z];
  function patch(x,z,w,d,c,o){
    dust.quad(ground(x-w,z-d),ground(x+w,z-d),ground(x+w,z+d),ground(x-w,z+d),c,1,o);
  }
  function streak(x,z,w,d,c,o,k=0){
    dust.quad(ground(x-w,z),ground(x-k,z-d),ground(x+w,z),ground(x+k,z+d),c,1,o);
  }
  for(const [x,z] of [[-55,-122],[60,-118],[9,86]]){
    for(const [r,w,c] of [[26,12,0x838a39],[21,9,0x8ca958],[16,7,0x43b5ad]]){
      for(let i=0;i<24;i++){
        const p=t=>ground(x+cos(t)*r*(1+.06*sin(t*7)),z+sin(t)*w*(1+.19*sin(t*5)));
        dust.tri(ground(x,z),p(i*turn/24),p((i+1)*turn/24),c,1,.98);
      }
    }
    for(let j=1;j<=11;j++){
      const u=x+9*sin(j*3.8),v=z+j*.72-4;
      dust.tri(ground(u-2,v),ground(u+2.4,v+.31),ground(u-.87,v+.66),0xaef4dc,1,.54);
    }
  }
  // Project palm shadows away from the same northwest light as the tank.
  for(const [x,z,h,X] of grove){
    const u=X+.68*h,v=z+.59*h;
    dust.quad(ground(x-.24,z),ground(x+.24,z),ground(u+.24,v),ground(u-.24,v),0x623f26,1,.44);
    for(let i=0;i<7;i++){
      const a=i*turn/7;
      dust.tri(ground(u-.78,v),ground(u+.78,v+.48),ground(u+h*.38*cos(a),v+h*.31*sin(a)),
        0x583f28,1,.33);
    }
  }
  const road=z=>-3+11*sin(z*.055+.4)-.0023*z*z;
  function ribbon(path,start,end,offset,width,color,alpha,fray=0){
    let prev;
    const n=Math.ceil((end-start)/1.38);
    for(let i=0;i<=n;i++){
      const z=mix(start,end,i/n),x=path(z)+offset,w=width+random()*fray;
      const row=[ground(x-w,z),ground(x+w,z)];
      if(prev)dust.quad(...prev,row[1],row[0],color,between(.89,1.05),alpha*between(.83,1));
      prev=row;
    }
  }
  ribbon(road,-124,101,0,3.4,0x81634a,.31,1.5);
  ribbon(road,-124,101,0,2.27,0x936f4d,.33,.7);
  for(const side of [-1,1]){
    ribbon(road,-124,101,1.29*side,.53,0x66503c,.26,.13);
    for(const k of [-1,1])ribbon(road,-124,101,1.29*side+.31*k,.063,0xecd4a9,.21,.062);
    for(let i=0;i<285;i++){
      const z=between(-106,75),x=road(z)+side*between(.2,4.5);
      streak(x,z,between(.035,.15),between(.03,.28),pick([0x604532,0xdfc997]),.26);
    }
  }
  const strip=()=>23;
  ribbon(strip,-90,50,0,7.1,0x867561,.54,1.06);
  ribbon(strip,-90,50,0,6.9,0x4d5e68,.93,.16);
  // Individual prefabricated slabs, expansion joints and recessed guide
  // lamps all sit in the original decals batch below vehicle tread marks.
  patch(23,-20,6.91,69.98,0x354657,.42);
  for(let row=0;row<20;row++){
    const z=-86.5+row*7;
    for(let col=0;col<4;col++){
      const x=23+3.18*(col-1.5);
      patch(x,z,1.575,3.46,(row+col*3)%7<3?0x96a3a5:0x627788,.16);
      patch(x,z+3.48,1.58,.022,0x293642,.57);
    }
    for(const sign of [-1,1]){
      const x=23+6.79*sign;
      patch(x,z,.255,3.45,0x23323e,.91);
      patch(x,z,.102,1.28,0x75909b,.79);
      patch(x,z,.065,1.12,row%5?0x66dffe:0xffa352,.98);
      if(row%4===1)for(let k=0;k<3;k++){
        const u=23+sign*5.92,v=z+k*.6;
        dust.quad(ground(u,v),ground(u-sign*.57,v-.29),ground(u-sign*.57,v-.05),
          ground(u,v+.24),0xf3a24b,1,.86);
      }
    }
  }
  for(let i=0;i<46;i++){
    const off=between(-6.75,6.75),z=between(-90,38);
    ribbon(strip,z,Math.min(50,z+between(7,68)),off,between(.06,.45),pick([0x243340,0x97a29e]),.15,.07);
  }
  const chalk=0xeee8d8;
  for(let z=-75;z<=35;z+=8)patch(23,z,.19,1.87,chalk,.83);
  for(const sign of [-1,1]){
    patch(23+6.46*sign,-20,.088,69,chalk,.75);
    patch(23+6.24*sign,-20,.038,69,0xe9a34a,.85);
    for(let i=0;i<4;i++)for(const z of [-87,47])patch(23+sign*(1+i*1.33),z,.42,2.13,chalk,.9);
    for(let i=0;i<28;i++){
      const x=23+sign*between(.75,2.5),z=between(-68,31);
      streak(x,z,between(.072,.26),between(2,12),0x202b32,between(.19,.72),between(-.21,.35));
    }
  }
  // Painted runway headings, read towards the centre from each end.
  function number(z,sign,digits){
    const bars=[[0,1.9,.93,.19],[0,0,.93,.19],[0,-1.9,.93,.19],
      [-.75,.94,.18,.97],[.75,.94,.18,.97],[-.75,-.94,.18,.97],[.75,-.94,.18,.97]];
    digits.forEach((segments,i)=>{
      for(const j of segments){
        const [u,v,w,d]=bars[j];
        patch(23+sign*((i-.5)*2.64+u),z-sign*v,w,d,chalk,.85);
      }
    });
  }
  number(41,1,[[0,1,2,4,6],[0,1,2,3,5,6]]);
  number(-81,-1,[[4,6],[0,1,2,3,4,5,6]]);
  for(let i=0;i<440;i++)streak(between(16,30),between(-90,50),random()*.18,random()*.56,0xa59271,.19);

  function stone(x,z,r){
    const y=r*between(.31,.86),p=[x-r*.25,y,z],q=[x+r*.36,y*.89,z+r*.19];
    const a=ground(x-r,z+r*.14),b=ground(x-.27*r,z-r*.62);
    const c=ground(x+r,z-r*.27),d=ground(x+.08*r,z+r*.72);
    tri(a,b,p,0xaf8a67);quad(b,c,q,p,0xd3b892);
    quad(a,p,q,d,0x8b6548);tri(c,d,q,0x6d503e);
    streak(x+.39*r,z+.24*r,1.53*r,r,0x4f3d30,.55,.61*r);
  }
  function tuft(x,z,h){
    streak(x+.32*h,z+.31*h,1.33*h,.63*h,0x5d4b38,.36,.66*h);
    for(let j=0;j<8;j++){
      const a=j*2.4,t=between(.25,1.19),w=h*.14;
      const p=side=>ground(x+side*cos(a)*w,z+side*sin(a)*w);
      tri(p(1),p(-1),[x+t*h*sin(a),h*(1.4-.72*t),z+t*h*cos(a)],
        pick([0x937552,0x826e43,0xc5a068,0xe8cc90,0x858753]));
    }
  }
  seed=233780;
  for(let i=0;i<610;i++){
    const z=between(-106,69),x=i<145?road(z)+pick([-1,1])*between(3.8,6):between(-87,87);
    if(abs(x-23)<8.8||abs(x-road(z))<3.08)continue;
    if(random()<.52)tuft(x,z,between(.16,.37));
    const r=between(.049,.29);
    for(let j=1;j<=4;j++)stone(x+between(-.68,.68),z+between(-.59,.59),r/j);
  }
  // Split out a few weathered buttresses and talus fans along the skyline.
  for(const [x,z,w,d,h] of [
    [-135,-172,17,13,28],[-106,-171,10,15,33],[-82,-184,8,10,35],
    [-90,-166,14,9,20],[-172,-139,12,14,29],[101,-196,13,18,24],
    [122,-191,10,14,49],[150,-175,15,16,32],[185,1,13,21,30],
    [168,83,11,13,24],[-195,-15,15,20,41],[-175,-70,20,15,24],
    [22,154,17,16,23],[-145,104,9,12,34]
  ])mesa(x,z,w,d,h);
  // Isolated scree fans soften the circular boundary of the sand basin.
  for(let i=0;i<27;i++){
    const a=between(0,turn),r=between(106,111);
    for(let j=0;j<22;j++){
      const [x,,z]=polar(a+between(-.067,.067),r+between(-2,3),0);
      if((abs(x)<79&&z<59&&z>-99)||(abs(x)<76&&z<-91))continue;
      stone(x,z,between(.34,2.49));
    }
  }
  // Low fans of date seedlings and split reeds at the water's edge.
  for(const [x,z] of grove){
    const size=between(.64,1.79);
    streak(x+.3,z+.3,size*2,size*.97,0x664626,.58,size*.42);
    for(let i=0;i<14;i++){
      const a=i*2.4,r=size*between(.41,1.34);
      const tip=[x+r*sin(a),size*between(.47,1.4),z+r*cos(a)];
      const w=size*.28;
      const mid=[x+sin(a)*r*.63,tip[1]*.49,z+cos(a)*r*.63];
      for(const side of [1,-1]){
        const edge=ground(x+side*w*cos(a),z-side*w*sin(a));
        const color=side>0?0x437868:0x9fa463;
        tri(ground(x,z),mid,edge,color,.71);tri(mid,tip,edge,color,1.12);
      }
    }
  }
  // The compressed ruts catch the light at a different angle to the tread.
  for(const side of [-1,1])for(let z=-106;z<73;z+=.43){
    if(random()<.24)continue;
    const x=road(z)+1.29*side,k=(road(z+.25)-road(z-.25))*.31;
    const slope=side*.05-k;
    dust.quad(ground(x-.39,z-slope),ground(x+.39,z+slope),
      ground(x+.38,z+slope+.12),ground(x-.4,z-slope+.09),0x504332,1,between(.09,.29));
  }
  for(let i=0;i<280;i++){
    const z=between(-97,60),x=between(-78,80);
    if(abs(x-23)<11||abs(x-road(z))<5.4)continue;
    // Fine aeolian streaks gather on the lee sides of the hummocks.
    for(let j=0;j<4;j++){
      const X=x+between(-1.13,1.13),Z=z+j*.21,w=between(.75,2.4);
      dust.tri(ground(X-w,Z+.16),ground(X+w,Z-.23),ground(X-w*.35,Z+.22),
        j%2?0xecd5a2:0xa07a51,1,.21);
    }
  }
  // Two corrugated aircraft sheds beyond the runway. The arched ribs and
  // split doors are silhouettes against the far ridge, outside playable bounds.
  function hangar(x,z,r,depth){
    const rib=(u,v,f)=>[x+u*cos(f),.83+u*sin(f),z-v];
    const shade=[0xcdd4d1,0x8799a6,0xa8b1b4,0xadc1c8];
    box(x,0,z-depth*.5,r,.86,depth*.5,0x465966);
    for(let i=0;i<18;i++){
      const a=i*PI/18,b=(i+1)*PI/18;
      quad(rib(r,0,a),rib(r,depth,a),rib(r,depth,b),rib(r,0,b),shade[i%4],.72+.28*sin(a));
      solid.tri(rib(r,0,a),rib(r,0,b),[x,.83,z],0x1c2d37,.8);
      for(let k=0;k<6;k++){
        const u=k*depth/6;
        quad(rib(r+.13,u,a),rib(r+.13,u+.16,a),rib(r+.13,u+.16,b),rib(r+.13,u,b),0x445159,.93);
      }
      quad(rib(r+.1,-.08,a),rib(r+.1,-.08,b),rib(r-.38,-.08,b),rib(r-.38,-.08,a),0xdee2d8);
    }
    for(const sign of [-1,1])for(let i=0;i<6;i++){
      const u=r*(.39+i*.09);
      box(x+u*sign,0,z+.16,r*.044,Math.min(r*.73,Math.sqrt(r*r-u*u)),.08,i%2?0x415664:0x536574);
    }
    box(x,r*.77,z+.16,1.46,.9,.1,0xe1d3b7);
    box(x,r*.83,z+.29,1.16,.135,.04,0x49dbfd);
    for(const sign of [-1,1]){
      box(x+sign*r*.37,.1,z+.19,.18,r*.73,.12,0xd6dace);
      box(x+sign*r*.37,r*.31,z+.33,.082,r*.34,.045,0x54dded);
      for(let k=0;k<4;k++)box(x+sign*r*.37,.26+k*.47,z+.34,.13,.23,.05,0xe68031);
      box(x+sign*r*.68,r*.63,z+.22,r*.16,.46,.051,0xe2803c);
    }
    box(x,r*.72,z+.18,r*.37,.23,.14,0xb9c5c6);
    box(x,.01,z-.4,r*.35,r*.7,.04,0x192736);
  }
  hangar(9,-98,9.5,18);hangar(45,-98,12,25);
  for(const [x,z] of [[-8,-99],[58,-108],[64,-105]]){
    for(let i=0;i<11;i++)box(x,i*.94,z,.39,.945,.39,i%2?0xe1dfcf:0xd6783e);
    box(x,10.32,z,1.74,.14,.1,0x494339);
    box(x,10.77,z,.08,3.46,.08,0x494339);
  }
  // Wheel marks on the airport apron and along the supply convoy.
  for(const [x,z,yaw] of [[16.8,-15.1,-.32],[-13.7,-10.4,.49],[34,-41,1.32],[13,17,-.72]]){
    const point=(l,v)=>ground(x+v*cos(yaw)+l*sin(yaw),z-v*sin(yaw)+l*cos(yaw));
    for(const side of [-1,1])for(let i=0;i<27;i++){
      const t=-.9-i*.36,w=side*.91;
      dust.quad(point(t,w-.128),point(t,w+.128),point(t-.31,w+.128),point(t-.31,w-.128),
        0x744326,1,.28-i*.009);
    }
  }
  solid.finish();dust.finish();
  return root;
}
