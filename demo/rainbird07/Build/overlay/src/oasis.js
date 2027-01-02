import {part} from './models.js';
import {finishCover} from './coverFinish.js';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const pi=Math.PI,half=pi/2;
const clay=0xce6370,ochre=0xffb692,ivory=0xfff5f0,sand=0xffc8a0;
const wood=0x92505c,cedar=0xdc9165,bark=0x603b51,rope=0xffd391;
const iron=0x394063,ink=0x273353,slate=0x8da3ce,gold=0xffb851;
const olive=0x4b9ca6,khaki=0x9ddbc8,deep=0x324060;
const azure=0x38bfca,blue=0x2f6298,shadow=0x282b50;
const v=(...a)=>new T.Vector3(...a);
const painted=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,flatShading:true,side:T.DoubleSide});
const ground=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
ground.forceSinglePass=true;
// The optical and driving cameras have no dynamic shadow pass. Extend the
// existing soft footprint away from the sun, independent of each prop's yaw.
// Negative heights are individual silhouettes, e.g. overhead palm fronds.
ground.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float casterHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec2 sun=vec2(.68,.59);
    vec2 shadowVector=vec2(dot(normalize(modelMatrix[0].xz),sun),dot(normalize(modelMatrix[2].xz),sun));
    float side=smoothstep(-.16,.16,dot(position.xz,shadowVector));
    transformed.xz+=shadowVector*(casterHeight<0.?-casterHeight:side*casterHeight);
  `);
};
const height={house:3.6,tower:1.2,tent:1.72,wall:1.48,crate:1.18,drum:.93,
  sandbags:.67,cache:1.09,truck:1.7,flak:.94};
const models=new Map();

// Bake the tiny architectural details in local frames. Copies of a prop
// share one coloured mesh plus a soft, unlit contact patch on the sand.
function model(){
  const parts=[],basis=new T.Matrix4(),up=v(0,1,0);
  function frame(angle,x,z,draw){
    basis.makeRotationY(angle).setPosition(x,0,z);
    draw();basis.identity();
  }
  function add(color,g,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');
    if(rx||ry||rz)g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')));
    g.translate(x,y,z).applyMatrix4(basis);
    const tint=new T.Color(color),rgb=new Float32Array(3*g.attributes.position.count);
    for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(g);
  }
  function box(c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    add(c,new T.BoxGeometry(w,h,d),x,y,z,rx,ry,rz);
  }
  function soft(c,x,y,z,w,h,d,r,ry=0,rz=0){
    add(c,new RoundedBoxGeometry(w,h,d,1,r),x,y,z,0,ry,rz);
  }
  function disc(c,x,y,z,r,h,n=12,r0=r,rx=0){
    add(c,new T.CylinderGeometry(r,r0,h,n),x,y,z,rx);
  }
  function beam(c,a,b,width,depth){
    const start=v(...a),end=v(...b),dir=end.clone().sub(start);
    const mid=start.lerp(end,.5),len=dir.length();
    const g=depth?new T.BoxGeometry(width,len,depth):new T.CylinderGeometry(width,width,len,5,1,true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()));
    add(c,g,mid.x,mid.y,mid.z);
  }
  function triangles(c,points){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
    g.computeVertexNormals();add(c,g);
  }
  function finish(w,d,mesh=new T.Mesh(mergeGeometries(parts),painted),kind){
    const root=new T.Group();
    mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
    const pos=[],rgba=[],index=[],cast=[];
    for(const [scale,a] of [[.35,.53],[.84,.42],[1,.27],[1.18,0]]){
      for(let j=0;j<16;j++){
        const u=j*pi/8,f=x=>Math.sign(x)*Math.pow(Math.abs(x),.49);
        pos.push(w*.5*scale*f(Math.cos(u)),.012,d*.5*scale*f(Math.sin(u)));
        rgba.push(.025,.035,.054,a);
        cast.push(height[kind]||0);
      }
    }
    for(let j=1;j<15;j++)index.push(0,j,j+1);
    for(let j=0;j<48;j++){
      const k=j%16===15?j-15:j+1;
      index.push(j,k,j+16,k,k+16,j+16);
    }
    if(kind==='palm'){
      const vertex=(x,z,h,alpha)=>{
        pos.push(x,.012,z);cast.push(-h);rgba.push(.025,.035,.054,alpha);
      };
      const start=cast.length;
      vertex(-.15,.15,0,.42);vertex(.15,-.15,0,.42);
      vertex(.095,-.095,5.3,.29);vertex(-.095,.095,5.3,.29);
      index.push(start,start+1,start+2,start,start+2,start+3);
      for(let j=0;j<11;j++){
        const a=2.4*j,u=Math.cos(a),v=Math.sin(a),i=cast.length;
        const length=1.98+.53*Math.cos(1.7*j);
        vertex(0,0,5.3,.34);vertex(u-.22*v,v+.22*u,5.53,.32);
        vertex(u*length,v*length,4.97,.14);vertex(u+.22*v,v-.22*u,5.53,.32);
        index.push(i,i+1,i+2,i,i+2,i+3);
      }
    }
    const patch=new T.BufferGeometry();
    patch.setAttribute('casterHeight',new T.Float32BufferAttribute(cast,1));
    patch.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    patch.setAttribute('color',new T.Float32BufferAttribute(rgba,4));patch.setIndex(index);
    const contact=new T.Mesh(patch,ground);contact.name='contact';root.add(contact);
    return root;
  }
  return {frame,add,box,soft,disc,beam,triangles,finish};
}

function house({frame,add,box,soft,disc,beam,finish}){
  const lime=0xfff3ec,white=0xfffaf4;
  soft(ochre,0,.26,0,5.96,.52,4.72,.085);
  soft(lime,0,1.971,0,5.86,3.222,4.6,.091);
  box(sand,0,3.353,0,5.895,.111,4.634);
  soft(white,0,3.524,0,6,.219,4.737,.054);
  for(const k of [-1,1]){
    soft(lime,0,3.726,k*2.181,5.829,.316,.217,.034);
    soft(lime,k*2.786,3.727,0,.244,.318,4.3,.034);
    for(const j of [-1,1])soft(white,k*2.786,3.868,j*2.181,.33,.274,.301,.024);
  }
  function shutter(x,y){
    box(sand,x,y,.02,1.03,1.402,.086);
    box(shadow,x,y,.064,.917,1.281,.043);
    for(const k of [-1,1]){
      box(blue,x+k*.412,y,.103,.098,1.26,.117);
      box(azure,x,y+k*.588,.105,.918,.098,.119);
      box(azure,x+k*.254,y,.113,.176,1.048,.067);
      for(let i=-3;i<=3;i++)box(blue,x+k*.254,y+i*.132,.149,.166,.061,.04,-.25);
      for(let j=-1;j<=1;j++){
        beam(0x70c7d1,[x-.139,y+j*.326+k*.16,.134],[x+.139,y+j*.326-k*.16,.134],.018);
      }
    }
    box(white,x,y-.739,.074,1.142,.127,.245);
  }
  // Northern trading post. A tiled turquoise cupola, lantern and sail.
  const curve=[[.74,0],[.78,.08],[.753,.17],[.635,.34],[.46,.529],[.25,.655],[.08,.798],[.001,.839]];
  for(const s of [-1,1]){
    disc(blue,s*1.66,3.88,-.47,.835,.09,20);
    disc(white,s*1.66,3.99,-.47,.762,.167,20);
    add(azure,new T.LatheGeometry(curve.map(p=>new T.Vector2(...p)),24),s*1.66,4.072,-.47);
    for(let j=0;j<8;j++){
      const a=j*pi/4;
      const pt=([r,y])=>[s*1.66+Math.cos(a)*r,4.072+y,-.47+Math.sin(a)*r];
      for(let i=1;i<curve.length;i++)beam(0x6ae4cf,pt(curve[i-1]),pt(curve[i]),.021);
    }
    disc(gold,s*1.66,4.957,-.47,.035,.34,8);
    add(gold,new T.OctahedronGeometry(.114),s*1.66,5.122,-.47);
  }
  // Flush plaster around the opening, recessed blue shutters, square joists.
  for(let i=0;i<4;i++){
    const side=i%2===1;
    frame(i*half,[0,2.927,0,-2.927][i],[2.298,0,-2.298,0][i],()=>{
      const span=side?1.98:2.562;
      for(let j=-3;j<=3;j++){
        const x=span*j/3;
        box(bark,x,3.281,.067,.151,.161,.284);
        box(wood,x,3.281,.211,.106,.108,.008);
      }
      for(const k of [-1,1]){
        const sx=k*(side?1.18:1.84);
        shutter(sx,1.903);
        for(let m=-3;m<=3;m++){
          const col=m%2?white:(side?0x27bdbf:0xff6d83);
          box(col,sx+m*.197,2.718,.275,.198,.05,.575,.304);
          box(col,sx+m*.197,2.568,.536,.197,.163,.051);
          disc(col,sx+m*.197,2.491,.536,.097,.05,10,.097,half);
        }
        box(blue,sx,1.127,.21,1.14,.192,.385);
        box(azure,sx,1.168,.218,1.184,.076,.401);
        for(let j=-3;j<=3;j++){
          const x=sx+j*.143;
          add(j%2?0x169981:0x57be90,new T.IcosahedronGeometry(.143),x,1.226,.259);
          add(j%2?0xff6781:0xffcf59,new T.IcosahedronGeometry(.075),x,1.31+.04*Math.cos(j*12.8),.333);
        }
        for(let j=0;j<4;j++){
          const x=k*(span+.128-j*.425);
          box(j%2?sand:ochre,x,.526+.043*(j%3),.017,.339-j*.024,.189,.035);
        }
      }
    });
  }
  frame(0,0,2.292,()=>{
    const arch=(c,r,z)=>{
      const path=new T.Shape();
      path.moveTo(-r,.099);path.lineTo(-r,1.871);path.absarc(0,1.871,r,pi,0,true);
      path.lineTo(r,.099);path.closePath();
      add(c,new T.ShapeGeometry(path,12),0,0,z);
    };
    arch(shadow,.819,.104);arch(blue,.71,.112);
    for(let i=0;i<10;i++){
      const x=(i-4.5)*.133,h=1.722+Math.sqrt(.676**2-x*x);
      box(i%2?azure:0x216c98,x,.096+h*.5,.121,.126,h,.017);
    }
    for(const k of [-1,1]){
      soft(sand,k*.899,.953,.06,.218,1.887,.217,.025);
      box(white,k*.899,1.836,.095,.308,.139,.212);
      for(const y of [.433,1.696]){
        box(blue,k*.428,y,.145,.457,.085,.052);
        for(const j of [-1,1])disc(gold,k*.428+j*.168,y,.183,.026,.021,8,.026,half);
      }
      add(gold,new T.TorusGeometry(.065,.014,6,12),k*.138,1.126,.185);
      disc(iron,k*.138,1.201,.15,.042,.052,8,.042,half);
    }
    box(blue,0,1.277,.139,.055,2.374,.047);
    for(let j=-5;j<=5;j++){
      const a=j*pi/11;
      box(!j?white:j%2?sand:0xf5cd92,Math.sin(a)*.903,1.87+.903*Math.cos(a),.083,
        .256,j?.232:.312,.203,0,0,-a);
    }
    soft(white,0,.076,.122,1.87,.151,.237,.035);
  });
  for(const [x,z,s,c] of [[1.926,1.69,1,clay],[1.387,1.67,.758,ochre],[-2.013,-1.48,.921,clay]]){
    const jar=[[0,.131],[.135,.238],[.329,.25],[.504,.122],[.62,.11],[.64,.149],[.689,.149],[.685,.092],[.62,.078]];
    add(c,new T.LatheGeometry(jar.map(([y,r])=>new T.Vector2(r*s,y*s)),12),x,3.608,z);
    disc(rope,x,3.608+.287*s,z,.257*s,.054*s,12);
    disc(bark,x,3.608+.642*s,z,.089*s,.01,12);
  }
  return finish(5.94,4.716);
}

function palm({frame,disc,triangles,beam,add,finish}){
  // A leaning, stepped date-palm trunk with alternating cut leaf scars.
  const crown=5.34;
  for(let i=0;i<21;i++){
    const t=i/21,r=.19+.075*(1-t)**3+.053*t**5;
    disc([0x77445d,0xbd7262,0xae6863][i%3],.54*t*t,(i+.51)*crown/21+(i?0:.009),.19*t,
      r+.027,i?.297:.277,9,r-.02);
  }
  for(let i=0;i<10;i++){
    const a=i*pi/5;
    beam(bark,[.528,4.94,.19],[.528+.41*Math.sin(a),5.55,.19+.41*Math.cos(a)],.105);
    if(i%2)for(let j=0;j<3;j++){
      const u=a+j*.173;
      add(j===1?ochre:0xd48a2e,new T.IcosahedronGeometry(.121,0).scale(1,1.49,1),
        .528+.326*Math.sin(u),5.067-.112*j,.19+.326*Math.cos(u));
    }
  }
  // Two serrated leaflets per station meet along a raised spine. Fronds
  // radiate in three layers and droop toward the points of the lowest tier.
  const greens=[[0x21616c,0x288779],[0x3cb897,0x7ed59a],[0x83d88e,0xb6ef94]];
  for(let i=0;i<19;i++)frame(i*2.39996,.531,.19,()=>{
    const layer=i<8?0:i<15?1:2;
    const len=[2.411,2.721,1.89][layer]*(1+.093*Math.sin(i*72));
    const rise=[.79,1.073,1.295][layer],drop=[1.39,.445,-.533][layer];
    function point(t,k=0){
      const w=k*(.055+.393*Math.sin(pi*t)**.65)*(1-t*.12);
      return [w+.218*t*t,crown+rise*4*t*(1-t)-drop*t-.494*Math.abs(w),t*len];
    }
    for(let j=0;j<11;j++){
      const t=j/11,u=(j+1)/11;
      for(const k of [-1,1]){
        const a=point(t),b=point(u),c=point(Math.min(1,t+.126),k),d=point(Math.min(1,u+.079),k);
        triangles(greens[layer][k<0?0:1],[a,b,c,c,b,d]);
      }
      if(j<6)beam(0x73bc82,point(t),point(u),.037-j*.004);
    }
  });
  return finish(1,1);
}

function wall({box,soft,finish}){
  box(0x9d663d,0,.737,0,3.1,1.461,.384);
  for(let j=0;j<4;j++){
    const n=j%2?5:4;
    for(let i=0;i<n;i++){
      const w=3.2/n;
      soft([sand,0xe1a961,0xd19456,0xedb577,0xd7a068][(i+3*j)%5],(i-(n-1)/2)*w,.184+j*.362,0,
        w-.005,.36,.466+.027*Math.sin(i*13+j),.067,0,.012*Math.cos(i*3+j));
    }
  }
  for(let i=-2;i<=2;i++)soft(0xf6cc8e,.64*i,1.512,0,.644,.177,.512,.039);
  return finish(3.19,.54);
}

function crate({box,disc,frame,triangles,finish}){
  box(bark,0,.588,0,1.099,1.176,1.099);
  for(let i=-2;i<=2;i++)box(i%2?cedar:0xc87461,0,1.18,i*.214,1.117,.039,.201);
  for(let i=0;i<4;i++)frame(i*half,0,0,()=>{
    for(let j=-2;j<=2;j++)box(j%2?0xc87461:cedar,.21*j,.6,.549,.2,.918,.035);
    for(const k of [-1,1]){
      box(0xe1a455,0,.6+k*.508,.571,1.137,.162,.058);
      box(0xd49349,k*.493,.6,.566,.142,.864,.066);
      box(iron,k*.536,.6,.574,.127,.134,.056);
      for(const y of [.082,.6,1.117]){
        if(y!==.6)box(iron,k*.495,y,.576,.199,.131,.055);
        disc(slate,.5*k,y,.609,.032,.022,6,.032,half);
      }
    }
    box(sand,0,.599,.579,.138,1.068,.043,0,0,i%2?pi/4:-pi/4);
    for(const j of [-1,1])box(wood,.283*j,.6,.568,.013,.791,.012);
    if(i%2===0){
      box(ivory,-.26,.729,.578,.232,.023,.007);
      for(const x of [-.316,-.204]){
        box(ivory,x,.815,.578,.035,.113,.007);
        triangles(ivory,[[x-.05,.868,.582],[x+.05,.868,.582],[x,.939,.582]]);
      }
    }
  });
  for(let i=0;i<4;i++)frame(i*half,0,0,()=>{
    box(blue,0,.6,.601,.411,.411,.039,0,0,pi/4);
    box(azure,0,.6,.625,.331,.331,.024,0,0,pi/4);
    for(const s of [-1,1])box(ivory,s*.078,.6,.646,.178,.051,.022,0,0,.697*s);
    box(gold,0,.696,.653,.063,.063,.02,0,0,.785);
  });
  return finish(1.203,1.203);
}

function drum({disc,box,frame,add,finish}){
  const red=0xec335b,rust=0x6f284b;
  disc(red,0,.558,0,.376,1.079,24);
  for(const y of [.038,.341,.779,1.077]){
    disc(rust,0,y-.009,0,.386,.056,24);
    disc(y<.1||y>1?iron:0xff857b,0,y,0,.394,.044,24);
  }
  disc(rust,0,1.098,0,.37,.013,24);
  disc(red,0,1.105,0,.31,.009,24);
  disc(ink,-.167,1.105,.113,.069,.025,10);
  disc(slate,-.167,1.12,.113,.048,.021,6);
  for(const y of [.269,.851])disc(0xffd171,0,y,0,.38,.064,24);
  for(let i=0;i<4;i++)frame(i*half,0,0,()=>{
    box(ivory,0,.559,.376,.247,.247,.011,0,0,pi/4);
    box(rust,0,.559,.384,.214,.214,.009,0,0,pi/4);
    const flame=new T.Shape();
    flame.moveTo(0,.113);flame.lineTo(-.022,.041);flame.lineTo(-.043,.057);
    flame.quadraticCurveTo(-.095,-.052,-.012,-.069);flame.lineTo(-.002,-.009);
    flame.lineTo(.017,-.069);flame.quadraticCurveTo(.09,-.044,.051,.047);
    flame.lineTo(.036,.021);flame.closePath();
    add(gold,new T.ShapeGeometry(flame,5),0,.56,.39);
    box(gold,0,.475,.39,.088,.012,.007);
  });
  return finish(.759,.759);
}

function sandbags({soft,box,finish}){
  // Stretcher courses and two half-bags on alternate rows cover the joins.
  for(let j=0;j<4;j++){
    let left=-1.591;
    const n=j%2?5:4;
    for(let i=0;i<n;i++){
      const w=j%2&&(i===0||i===4)?.398:.796,angle=.039*Math.sin(10*i+j);
      const x=left+w*.5,y=.145+j*.236,z=.014*Math.cos(13*i+j);
      const c=[0xd3ac6b,0xb99456,0xc6a25d,0xddb978][(i*3+j)%4];
      soft(c,x,y,z,w+.029,.293,.678-j*.018,.136,angle,.023*Math.sin(j*35+i));
      for(const k of [-1,1])box(0x9f7c48,x,y-.033,z+k*(.336-j*.009),w-.215,.012,.012,0,angle);
      left+=w;
    }
  }
  return finish(3.207,.718);
}

// Pitched canvas stretched across two rows of posts, with a darker hem.
function canopy({box,beam},width,depth,base,top,tint,trim){
  const dx=width*.5,dy=top-base,len=Math.hypot(dx,dy);
  for(const k of [-1,1]){
    const angle=-k*Math.atan2(dy,dx);
    box(tint,k*dx/2,base+dy/2,0,len,.069,depth,0,0,angle);
    box(trim,k*dx,base-.069,0,.061,.204,depth);
    for(let j=-2;j<=2;j++)box(trim,k*dx/2,base+dy/2+.048,j*(depth-.086)/4,len,.043,.071,0,0,angle);
  }
  beam(trim,[0,top,-depth/2],[0,top,depth/2],.076);
}

function tower(b){
  const {box,beam,disc,frame,finish}=b;
  // Two garlands of three-dimensional pennants above the sand.
  for(const s of [-1,1])for(let i=-4;i<=4;i++){
    const x=i*.223,y=4.724+.014*i*i;
    box(i%2?0xff6e7e:ivory,x,y,1.201*s,.202,.195,.028,0,0,.785);
    box(blue,x,y+.071,1.208*s,.229,.064,.044);
  }
  const foot=1.236,top=1.074;
  for(const x of [-1,1])for(const z of [-1,1]){
    beam(wood,[foot*x,0,foot*z],[top*x,4.949,top*z],.203,.211);
    box(bark,foot*x,.193,foot*z,.23,.386,.23);
    box(cedar,x*top,5.753,z*top,.149,2.09,.149);
    beam(wood,[0,7.126,z*top],[1.468*x,6.649,z*top],.109,.164);
    beam(cedar,[.714*x,6.572,z*top],[1.073*x,6.106,z*top],.093,.125);
    for(const y of [4.01,4.656,5.867,6.532]){
      const lo=y<4.8;
      box(lo?iron:rope,x*top,y,z*top,lo?.247:.165,.132,lo?.247:.165);
    }
  }
  for(let i=0;i<4;i++)frame(i*half,0,0,()=>{
    for(const k of [-1,1]){
      beam(k<0?wood:cedar,[-1.154*k,.328,1.205+.088*k],[k*1.102,4.38,1.061+.088*k],.157,.104);
      for(const y of [.426,4.387,5.785])disc(iron,1.076*k,y,y<1?1.358:1.286,.042,.046,6,.042,half);
    }
    box(bark,0,.429,1.266,2.646,.191,.125);
    box(bark,0,4.393,1.206,2.596,.214,.144);
    for(let j=0;j<3;j++)box(j===1?wood:0xb27137,0,4.945+j*.209,1.126,2.341,.194,.099);
    box(cedar,0,5.785,1.149,2.485,.145,.147);
    box(bark,0,6.589,1.108,2.412,.148,.147);
  });
  for(let j=-4;j<=4;j++)box(j%2?wood:cedar,0,4.591,j*.292,2.698,.16,.28);
  for(const k of [-1,1])beam(cedar,[.346*k,0,1.48],[.346*k,4.666,1.32],.092,.099);
  for(let i=0;i<13;i++)box(0xd29850,0,.311+i*.343,1.48-i*.0117,.807,.067,.11);
  beam(bark,[0,7.124,-1.41],[0,7.124,1.41],.103,.118);
  for(const z of [-top,top])box(wood,0,6.842,z,.11,.522,.14);
  canopy(b,2.933,2.972,6.733,7.223,olive,deep);
  return finish(2.594,2.614);
}

function tent(b){
  const {box,beam,frame,triangles,finish}=b;
  const span=2.141;
  for(const side of [-1,1]){
    for(let i=-4;i<=4;i++)box(i%2?ivory:0xff6878,side*1.095,2.069,i*.417,2.584,.052,.382,0,0,-.518*side);
    for(let i=-4;i<=4;i++)box(i%2?ivory:0xff6878,side*2.218,1.327,i*.417,.048,.202,.386);
  }
  // A rolled fly, overlapping canvas panels and reinforced tie-downs.
  box(olive,0,.697,0,span*2,1.394,3.681);
  box(deep,0,.113,0,span*2+.018,.226,3.704);
  for(const k of [-1,1]){
    const z=1.832*k;
    triangles(olive,[[-span,1.383,z],[span,1.383,z],[0,2.631,z]]);
    box(deep,k*span,.679,0,.052,1.346,3.818);
    for(let i=-1;i<=1;i++){
      const d=i*1.693;
      box(wood,k*span, .718,d,.089,1.436,.09);
      beam(rope,[k*span,1.404,d],[2.465*k,.118,d],.019);
      box(bark,2.46*k,.131,d,.052,.264,.062);
    }
    frame(k*half,0,0,()=>{
      box(deep,0,.844,2.183,1.282,.668,.051);
      box(ink,0,.851,2.212,1.145,.499,.028);
      for(let j=-2;j<=2;j++)box(olive,j*.214,.839,2.232,.025,.479,.025);
      beam(khaki,[-.669,1.149,2.23],[.669,1.149,2.23],.082);
    });
  }
  box(deep,0,.975,1.847,1.646,1.956,.029);
  for(const k of [-1,1]){
    const x=.779*k;
    box(wood,.841*k,.984,1.875,.078,1.964,.08);
    box(khaki,.841*k,.164,1.883,.099,.086,.102);
    const a=[x,.049,1.879],b=[x,1.939,1.879],c=[0,1.938,1.951],d=[.082*k,.049,1.959];
    triangles(k<0?0x7a7c44:0x888644,[a,b,d,b,c,d]);
    triangles(k<0?0xa79e5d:0x9c9354,[a,[.349*k,.042,1.95],[.051*k,1.449,1.949]]);
    beam(khaki,c,d,.034);
    beam(olive,a,b,.036);
    for(let i=0;i<3;i++){
      const y=.407+.603*i;
      box(rope,.071*k,y,1.981,.203,.041,.038);
      box(bark,.122*k,y,2.001,.038,.078,.026);
    }
  }
  box(khaki,0,1.36,-1.857,1.031,.554,.036);
  box(deep,0,1.36,-1.88,.922,.432,.019);
  for(let i=-2;i<=2;i++)box(olive,0,1.36+.081*i,-1.897,.892,.049,.049,-.296);
  beam(deep,[-.884,1.976,1.885],[.884,1.976,1.885],.135);
  for(const k of [-1,1])beam(rope,[.49*k-.037,1.976,1.885],[.49*k+.037,1.976,1.885],.142);
  canopy(b,4.492,3.892,1.34,2.627,0x9b9b58,0x666c3d);
  return finish(4.306,3.719);
}

// Sand-coloured supply lorry, bonnet towards local +Z. Soft cabin corners,
// board sides and a ribbed canvas tilt share the existing one-draw prop batch.
function truck({box,soft,beam,disc,frame,triangles,finish}){
  const paint=0xc6a369,trim=0x92714c,rubber=0x312e2a,glass=0x385868;
  const wheel=(x,y,z)=>{
    disc(rubber,x,y,z,.463,.29,16,.463,half);
    disc(ink,x,y,z+.133,.37,.048,16,.37,half);
    disc(trim,x,y,z+.17,.282,.036,12,.26,half);
    disc(paint,x,y,z+.196,.148,.073,10,.153,half);
    for(let i=0;i<6;i++){
      const a=i*pi/3;
      disc(iron,x+.205*Math.cos(a),y+.205*Math.sin(a),z+.192,.026,.023,6,.026,half);
    }
  };
  box(iron,0,.591,0,1.47,.33,5.15);
  box(ink,0,.424,.04,.42,.214,3.83);
  for(const k of [-1,1]){
    frame(k*half,0,0,()=>{
      for(const z of [1.88,-1.72]){
        wheel(-k*z,.467,.915);
        if(z>0)for(let i=-2;i<=2;i++){
          const a=i*.476;
          box(paint,-k*z+.55*Math.sin(a),.467+.55*Math.cos(a),.878,.294,.073,.463,0,0,-a);
        }
      }
      box(trim,-k*.82,.588,1.014,.977,.095,.255);
      box(iron,-k*.19,.704,.908,.49,.39,.252);
      box(trim,-k*.19,.705,1.041,.4,.031,.019);
      box(trim,-k*.82,1.111,.952,.992,.688,.059);
      box(paint,-k*.82,1.115,.99,.914,.568,.045);
      box(iron,-k*.573,1.29,1.027,.184,.039,.048);
      box(glass,-k*.812,1.76,.949,.934,.579,.034);
      box(0x79a4a0,-k*.856,1.97,.971,.789,.055,.02);
      box(paint,-k*.82,1.44,.998,.963,.07,.04);
      box(paint,-k*1.115,1.756,.977,.044,.624,.055);
      for(let i=0;i<8;i++)box(iron,-k*(1.573+i*.103),1.217,.692,.042,.254,.029,0,0,.095);
      for(let j=0;j<4;j++)box(j===2?trim:paint,k*1.252,1.164+.158*j,1.017,2.95,.144,.084);
      for(let i=0;i<5;i++){
        const z=-2.656+i*.703;
        box(trim,-k*z,1.373,1.075,.094,.708,.044);
        box(iron,-k*z,1.1,1.104,.13,.181,.032);
        beam(rope,[-k*z,1.093,1.125],[-k*(z+.17),1.753,1.074],.019);
      }
      beam(iron,[-k*1.175,1.584,1],[-k*1.339,1.807,1.138],.022);
      box(iron,-k*1.339,1.821,1.139,.099,.22,.052);
      box(0xb32f21,k*2.724,.815,.795,.073,.151,.227);
    });
  }
  soft(paint,0,1.429,.843,1.898,1.408,1.158,.086);
  soft(paint,0,2.114,.836,1.993,.152,1.278,.071);
  soft(paint,0,1.184,1.939,1.369,.555,1.175,.102);
  box(trim,0,1.216,2.532,1.339,.679,.109);
  box(ink,0,1.189,2.599,1.166,.562,.055);
  for(let i=-5;i<=5;i++)box(paint,i*.101,1.199,2.639,.037,.545,.044);
  box(paint,0,1.332,2.672,.831,.05,.027);
  box(gold,0,1.332,2.705,.206,.142,.021,0,0,pi/4);
  box(trim,0,.667,2.657,2.131,.158,.216);
  for(const k of [-1,1]){
    box(glass,k*.447,1.778,1.43,.81,.508,.048);
    box(0x739592,k*.447,1.976,1.464,.787,.073,.02);
    beam(iron,[k*.216,1.519,1.476],[k*.555,1.674,1.476],.017);
    box(iron,k*.728,.668,2.661,.112,.196,.264);
    disc(iron,k*.868,1.191,2.321,.149,.188,12,.162,half);
    disc(ivory,k*.868,1.191,2.434,.121,.043,12,.11,half);
    box(iron,k*.868,1.191,2.461,.236,.043,.018);
  }
  box(wood,0,1.004,-1.268,2.164,.127,2.956);
  for(let j=0;j<4;j++)box(j===2?trim:paint,0,1.164+.158*j,-2.716,2.03,.14,.08);
  for(const k of [-1,1])box(iron,k*.575,1.366,-2.768,.078,.713,.035);
  const rib=(i,z)=>{
    const a=i*pi/8;
    return [1.047*Math.cos(a),2.108+.473*Math.sin(a),z];
  };
  for(let j=0;j<4;j++){
    const f=.214-.73*j,b=f-.73;
    for(let i=0;i<8;i++){
      const tint=(i+j)%4?0x9d985f:0xa69f67;
      triangles(tint,[rib(i,f),rib(i+1,f),rib(i,b),rib(i,b),rib(i+1,b),rib(i+1,f)]);
      beam(0x777c4b,rib(i,f),rib(i+1,f),.018);
    }
    for(const k of [-1,1]){
      box(olive,k*1.024,1.887,f-.365,.046,.45,.73);
      box(deep,k*1.049,1.724,f-.365,.028,.064,.729);
      box(khaki,k*1.05,1.893,f,.03,.46,.048);
    }
  }
  for(const z of [-2.707,.215]){
    for(let i=0;i<8;i++)triangles(olive,[rib(i,z),rib(i+1,z),[0,2.108,z]]);
    box(olive,0,1.893,z,2.094,.434,.047);
    box(rope,0,1.909,z-.032,.061,.438,.029);
  }
  return finish(2.262,5.577);
}

function flak({box,beam,frame,disc,add,finish}){
  const paint=0x948952,trim=0xc6ae71;
  for(let i=0;i<4;i++)frame(pi/4+i*half,0,0,()=>{
    box(iron,0,.237,.752,.148,.162,1.532);
    beam(paint,[0,.513,.17],[0,.354,1.394],.101,.117);
    disc(ink,0,.067,1.469,.168,.105,8);
    disc(slate,0,.244,1.469,.049,.426,8);
    box(iron,0,.466,1.469,.227,.036,.061);
  });
  disc(iron,0,.436,0,.412,.439,12,.525);
  disc(trim,0,.684,0,.517,.11,14);
  box(paint,0,.778,0,.971,.104,1.029);
  for(const k of [-1,1]){
    box(paint,k*.242,1.065,0,.156,.657,.551,-.119);
    box(trim,k*.569,1.351,.433,.882,1.176,.073,-.241,-k*.088);
    box(paint,k*.569,1.88,.303,.882,.081,.074,-.241,-k*.088);
    box(paint,k*.569,.867,.588,.86,.077,.098,-.241,-k*.088);
    for(const x of [.244,.901])for(const y of [.991,1.76])
      disc(iron,k*x,y,.497+.096*x-(y-1.3)*.247,.032,.057,6,.032,half);
    beam(iron,[k*.222,1.23,-.181],[k*.677,1.318,.404],.047);
    frame(k*half,0,0,()=>{
      disc(iron,0,1.28,.321,.187,.136,12,.19,half);
      disc(trim,0,1.28,.402,.128,.041,12,.128,half);
      add(ink,new T.TorusGeometry(.154,.021,4,12),k*.249,1.12,.496);
      box(iron,k*.249,1.12,.499,.312,.026,.026);
      box(iron,k*.249,1.12,.499,.026,.312,.026);
    });
  }
  const at=t=>[0,1.277+t*.446,t*.895];
  box(iron,0,1.2,-.158,.331,.334,.77,-.462);
  beam(ink,at(.163),at(1.574),.063);
  beam(paint,at(.064),at(.807),.119);
  beam(iron,at(1.416),at(1.611),.098);
  beam(ink,at(1.606),at(1.623),.071);
  for(const t of [.668,.798,1.497])beam(slate,at(t),at(t+.048),t<1?.127:.113);
  beam(iron,[0,.698,-.371],[0,.633,-.917],.056);
  beam(iron,[0,.634,-.91],[0,.81,-.91],.041);
  box(bark,0,.844,-.916,.422,.083,.313);
  box(bark,0,.975,-1.057,.396,.231,.046,.165);
  for(const k of [-1,1])for(let j=0;j<2;j++){
    box(deep,k*1.136,.173,-.644+.51*j,.436,.34,.47);
    box(khaki,k*1.136,.351,-.644+.51*j,.45,.045,.486);
    box(iron,k*1.136,.19,-.644+.51*j,.462,.379,.041);
  }
  return finish(2.66,2.617);
}

function wire({box,beam,finish}){
  for(const x of [-1.59,0,1.59]){
    box(wood,x,.535,0,.134,1.07,.138,0,0,.024*Math.sin(x));
    box(cedar,x,.986,0,.153,.081,.149);
    for(const y of [.27,.708,.929])box(iron,x,y,0,.158,.061,.157);
  }
  for(const k of [-1,1]){
    beam(bark,[1.587*k,.119,-.081],[0,.877,-.081],.091,.086);
    for(const y of [.285,.726,.936])beam(ink,[0,y,.086],[1.597*k,y,.086],.011);
    for(let i=0;i<7;i++){
      const a=(i+.5)*.224*k,y=i%2?.726:.936;
      beam(iron,[a-.043,y-.057,.109],[a+.043,y+.057,.054],.011);
      beam(iron,[a-.043,y+.052,.093],[a+.043,y-.052,.054],.011);
    }
  }
  const twist=i=>[-1.61+i*3.22/78,.435+.264*Math.sin(i*pi/3),.222*Math.cos(i*pi/3)];
  for(let i=0;i<78;i++)beam(slate,twist(i),twist(i+1),.012);
  return finish(3.33,.441);
}

function cache({box,disc,soft,beam,frame,finish}){
  const drum=(x,z)=>{
    disc(0xb64725,x,.525,z,.343,1.05,20);
    for(const y of [.053,.35,.717,1.022])disc(y>.7?iron:0x862d23,x,y,z,.356,.054,20);
    disc(gold,x,.531,z,.352,.212,20);
    disc(iron,x+.11,1.077,z-.14,.066,.062,8);
    box(ivory,x,.536,z+.352,.224,.224,.021,0,0,pi/4);
    box(0xbc3322,x,.536,z+.366,.152,.152,.019,0,0,pi/4);
  };
  drum(.623,.416);drum(.623,-.376);
  for(let j=0;j<2;j++)for(let i=0;i<2;i++){
    const z=.368-i*.739,y=.238+j*.467;
    box(j===i?wood:cedar,-.396,y,z,1.131,.453,.7);
    for(const k of [-1,1]){
      box(bark,-.395+k*.412,y,z,.093,.465,.717);
      box(iron,-.395+k*.411,y+.009,z,.051,.479,.729);
      box(ochre,-.396,y+k*.189,z+.35,1.126,.048,.044);
    }
    box(sand,-.402,y,z+.36,.373,.168,.019);
    for(const k of [-1,0,1])box(ink,-.401+.077*k,y,z+.375,.042,.09,.014);
  }
  soft(olive,-.385,1.104,-.18,1.135,.351,1.105,.082);
  frame(half,-.385,-.396,()=>disc(khaki,0,1.27,0,.164,1.118,10,.164,half));
  for(const k of [-1,1]){
    box(deep,-.396+k*.332,1.115,-.181,.071,.385,1.127);
    beam(rope,[-.396+k*.335,1.279,.344],[-.396+k*.315,.939,.414],.024);
  }
  return finish(1.973,1.582);
}

const builders={house,palm,wall,crate,drum,sandbags,tower,tent,truck,flak,wire,cache};
export function buildProp(kind){
  if(!models.has(kind)){
    const asset=part('oasis',kind);
    let group;
    if(asset){
      // Keep nested hubs, searchlight and gun pivots. Discard only the
      // presentation offset, preserving actor rotation and ground contact.
      asset.position.set(0,0,0);
      finishCover(asset,kind);
      asset.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true;});
      const footprint={house:[5.94,4.72],tower:[2.59,2.61],tent:[4.6,3.8],
        wall:[3.19,.54],crate:[1.2,1.2],drum:[.76,.76],palm:[1,1],sandbags:[3.2,.72],
        wire:[3.33,.44],cache:[1.97,1.58],truck:[2.38,5.4],flak:[2.66,2.62]};
      group=model().finish(...footprint[kind],asset,kind);
    }else group=builders[kind](model());
    group.name='oasis.'+kind;
    models.set(kind,group);
  }
  return models.get(kind).clone();
}
