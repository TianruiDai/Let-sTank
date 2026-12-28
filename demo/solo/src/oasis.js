import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const pi=Math.PI,half=pi/2;
const clay=0xb76239,ochre=0xe5ab69,ivory=0xffedc0,sand=0xe6bb7e;
const wood=0x97562b,cedar=0xc88742,bark=0x633d2d,rope=0xe3bc76;
const iron=0x465050,ink=0x242a2a,slate=0x73847e,gold=0xffbf51;
const olive=0x838547,khaki=0xb5ab66,deep=0x434d31;
const azure=0x2684ad,blue=0x17537b,shadow=0x173443;
const v=(...a)=>new T.Vector3(...a);
const painted=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,flatShading:true,side:T.DoubleSide});
const ground=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
ground.forceSinglePass=true;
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
  function finish(w,d){
    const root=new T.Group(),mesh=new T.Mesh(mergeGeometries(parts),painted);
    mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
    const pos=[],rgba=[],index=[];
    for(const [scale,a] of [[.35,.54],[.84,.36],[1,.19],[1.24,0]]){
      for(let j=0;j<16;j++){
        const u=j*pi/8,f=x=>Math.sign(x)*Math.pow(Math.abs(x),.49);
        pos.push(w*.5*scale*f(Math.cos(u)),.012,d*.5*scale*f(Math.sin(u)));
        rgba.push(.028,.014,.009,a);
      }
    }
    for(let j=1;j<15;j++)index.push(0,j,j+1);
    for(let j=0;j<48;j++){
      const k=j%16===15?j-15:j+1;
      index.push(j,k,j+16,k,k+16,j+16);
    }
    const patch=new T.BufferGeometry();
    patch.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    patch.setAttribute('color',new T.Float32BufferAttribute(rgba,4));patch.setIndex(index);
    const contact=new T.Mesh(patch,ground);contact.name='contact';root.add(contact);
    return root;
  }
  return {frame,add,box,soft,disc,beam,triangles,finish};
}

function house({frame,add,box,soft,disc,beam,finish}){
  const lime=0xffe6b4,white=0xfff2cd;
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
        shutter(k*(side?1.18:1.84),1.903);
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
    disc([0x90552f,0xaa6937,0xa06031][i%3],.54*t*t,(i+.51)*crown/21+(i?0:.009),.19*t,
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
  const greens=[[0x486333,0x638337],[0x698b3c,0x87a343],[0x8ba84a,0xacbd57]];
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
      if(j<6)beam(0x919943,point(t),point(u),.037-j*.004);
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
  for(let i=-2;i<=2;i++)box(i%2?cedar:0xb97736,0,1.18,i*.214,1.117,.039,.201);
  for(let i=0;i<4;i++)frame(i*half,0,0,()=>{
    for(let j=-2;j<=2;j++)box(j%2?0xbd7436:cedar,.21*j,.6,.549,.2,.918,.035);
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
  return finish(1.203,1.203);
}

function drum({disc,box,frame,add,finish}){
  const red=0xd64327,rust=0x902919;
  disc(red,0,.558,0,.376,1.079,24);
  for(const y of [.038,.341,.779,1.077]){
    disc(rust,0,y-.009,0,.386,.056,24);
    disc(y<.1||y>1?iron:0xee5733,0,y,0,.394,.044,24);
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

const builders={house,palm,wall,crate,drum,sandbags,tower,tent};
export function buildProp(kind){
  if(!models.has(kind)){
    const group=builders[kind](model());
    group.name='oasis.'+kind;
    models.set(kind,group);
  }
  return models.get(kind).clone();
}
