// Cabinet and first-person versions share the same geometry. +Z faces the
// shoulder; the rest position of the web of the right hand is at the origin.
// The four original guns load from the Blender forge library. The R-99 and
// AK-47 are authored here as editable procedural meshes, using the same
// gradient paint palette and ArmouryFinish surface shader as that library.
import * as T from 'three';
import {weaponModel} from './weaponModel.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {ArmouryFinish} from './armouryFinish.js';

const ink=0x152329,steel=0x425553,edge=0x8ba79c,blue=0x293c43,brass=0xe1ae5b;
const dark=0x5b3022,wood=0x9d4e29,amber=0xcc7534,grain=0xf0a355;
const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.15});
const shapes=new Map(),forged=new Map();
const half=Math.PI/2;
function part(name,build){
  if(!shapes.has(name)){
    const pieces=[];
    function add(g,c,x,y,z,rx=0,ry=0,rz=0){
      if(g.index)g=g.toNonIndexed();
      g.deleteAttribute('uv');
      g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
      const color=new T.Color(c),rgb=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i);
      g.setAttribute('color',new T.BufferAttribute(rgb,3));pieces.push(g);
    }
    function box(c,x,y,z,w,h,d,r=0,rx=0){
      add(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z,rx);
    }
    function tube(c,y,z,r,d,x=0,axis='z'){
      add(new T.CylinderGeometry(r,r,d,16),c,x,y,z,axis==='y'?0:half,axis==='x'?half:0);
    }
    function woodwork(c,width,points){
      // Extrude a tapered stock profile with a soft, hand-sanded bevel.
      const path=new T.Shape(points.map(([z,y])=>new T.Vector2(-z,y)));
      const g=new T.ExtrudeGeometry(path,{depth:width,bevelThickness:.003,bevelSize:.003,bevelSegments:1});
      add(g,c,-width/2,0,0,0,half);
    }
    build(box,tube,woodwork);
    shapes.set(name,mergeGeometries(pieces));
    for(const p of pieces)p.dispose();
  }
  const mesh=new T.Mesh(shapes.get(name),mat);mesh.name=name;return mesh;
}
function guard(box){
  box(blue,0,-.039,-.044,.018,.007,.06,.003);
  box(blue,0,-.022,-.073,.018,.037,.009,.003,-.1);
  box(ink,0,-.019,-.034,.012,.028,.008,.003,-.17);
  box(steel,0,-.03,-.038,.012,.007,.013,.002);
}
function smg(box,tube,stock){
  // Blued receiver with protected sights, walnut furniture and a stick magazine.
  box(ink,0,.029,-.038,.053,.058,.369,.006);
  box(blue,0,.037,-.038,.055,.039,.366,.005);
  box(steel,0,.058,-.039,.047,.005,.363,.002);
  box(ink,0,.002,-.029,.04,.023,.29,.004);
  stock(wood,.041,[[.047,-.006],[.145,-.006],[.209,-.022],[.307,-.022],[.312,-.137],[.285,-.137],[.173,-.07],[.072,-.035]]);
  box(ink,0,-.079,.313,.05,.122,.014,.005,-.04);
  box(wood,0,-.064,.011,.04,.113,.055,.009,-.28);
  box(dark,0,-.114,.028,.041,.017,.058,.006,-.28);
  guard(box);
  tube(ink,.03,-.365,.018,.315);
  tube(steel,.03,-.234,.026,.042);
  tube(blue,.03,-.36,.016,.208);
  box(wood,0,.002,-.318,.056,.042,.207,.014);
  box(amber,0,.017,-.317,.057,.01,.193,.004);
  box(ink,0,.004,-.367,.06,.044,.024,.005);
  tube(ink,.03,-.499,.022,.058);
  tube(steel,.03,-.523,.023,.018);
  tube(ink,.03,-.533,.016,.005);
  box(blue,0,.052,-.488,.014,.034,.025,.003);
  box(brass,0,.073,-.488,.006,.012,.006);
  box(ink,0,.064,.099,.05,.008,.053,.003);
  box(ink,.027,.031,-.066,.004,.029,.136,.002);
  tube(steel,.03,-.04,.009,.036,.04,'x');
  tube(blue,.03,-.04,.012,.014,.058,'x');
  for(const sign of [-1,1]){
    box(ink,sign*.018,.071,.105,.017,.021,.019,.003);
    box(brass,sign*.013,.077,.115,.005,.005,.002);
    box(edge,sign*.024,.055,-.038,.003,.003,.337);
    box(dark,sign*.028,.005,-.309,.002,.005,.115);
    box(dark,sign*.023,-.029,.198,.003,.004,.169,.001,-.072);
    box(amber,sign*.023,-.049,.22,.003,.003,.138,.001,-.084);
    tube(brass,-.065,.226,.005,.003,.024*sign,'x');
    for(const z of [.115,.051,-.185])tube(edge,.033,z,.005,.003,sign*.027,'x');
    for(let i=0;i<4;i++)box(blue,sign*.028,.024,-.137-i*.008,.003,.016,.003);
  }
  tube(ink,.032,.146,.016,.009);
  tube(steel,.032,.151,.01,.004);
  box(ink,0,.032,.154,.011,.003,.002);
}
function magazine(box,tube){
  box(blue,0,-.099,-.163,.044,.204,.058,.003);
  box(ink,0,-.2,-.163,.049,.013,.063,.003);
  for(const side of [-1,1]){
    for(const z of [-.176,-.153])box(steel,side*.022,-.101,z,.004,.168,.005);
    for(let i=0;i<5;i++)tube(ink,-.05-i*.027,-.164,.004,.003,side*.023,'x');
  }
}
function rifle(box,tube,stock){
  // Raised cheek rest, oiled wood, brass stock disc, and a two-ring scope.
  stock(wood,.04,[[.324,.001],[.126,.003],[.067,-.013],[.025,.008],[-.121,.01],[-.594,.014],[-.594,-.019],[-.184,-.027],[-.082,-.024],[-.021,-.013],[.036,-.044],[.114,-.067],[.307,-.126],[.325,-.124]]);
  box(ink,0,-.058,.328,.05,.131,.013,.005);
  box(dark,0,-.011,.22,.052,.042,.204,.012);
  box(amber,0,0,.212,.054,.025,.192,.011);
  box(amber,0,.013,-.351,.044,.019,.442,.008);
  tube(ink,.018,-.637,.013,.22);
  tube(blue,.018,-.706,.015,.045);
  tube(steel,.018,-.742,.016,.015);
  tube(ink,.018,-.751,.01,.005);
  box(blue,0,.036,-.71,.022,.027,.027,.004);
  box(ink,0,.053,-.71,.007,.014,.009);
  for(const [z,w] of [[-.59,.031],[-.43,.017],[-.25,.018],[-.116,.028]]){
    box(blue,0,.002,z,.052,.058,w,.006);
    box(steel,0,.009,z,.054,.023,w*.5,.004);
  }
  for(const side of [-1,1]){
    tube(brass,-.052,.257,.017,.003,side*.024,'x');
    tube(dark,-.052,.257,.014,.003,side*.026,'x');
    tube(brass,-.052,.257,.005,.004,side*.028,'x');
    box(grain,side*.023,-.006,-.33,.003,.004,.31,.001,-.006);
    box(dark,side*.023,-.014,-.378,.003,.003,.169,.001,.015);
    box(dark,side*.023,-.063,.224,.003,.003,.155,.001,.29);
    box(grain,side*.023,-.022,.158,.003,.003,.141,.001,.07);
    for(const z of [.085,-.212,-.494])tube(brass,-.008,z,.004,.004,side*.024,'x');
  }
  guard(box);
  box(steel,0,-.029,-.121,.038,.012,.09,.003);
  box(ink,0,.013,-.064,.044,.021,.194,.005);
  tube(blue,.025,-.158,.018,.11);
  tube(blue,.025,-.005,.019,.065);
  tube(ink,.091,-.034,.016,.314);
  for(const z of [-.136,.023]){
    box(ink,0,.053,z,.04,.049,.026,.008);
    box(steel,0,.053,z,.041,.013,.014,.002);
    tube(blue,.091,z,.023,.026);
    tube(steel,.091,z-.009,.024,.003);
    tube(brass,.056,z,.005,.047,0,'x');
  }
  tube(blue,.091,-.207,.032,.088);
  tube(steel,.091,-.24,.033,.01);
  tube(blue,.091,.104,.033,.077);
  tube(ink,.091,.112,.035,.038);
  for(let i=0;i<4;i++)tube(steel,.091,.104+.007*i,.036,.002);
  tube(ink,.091,.138,.037,.02);
  tube(brass,.091,.147,.033,.003);
  tube(ink,.091,.149,.032,.004);
  tube(0x194954,.091,.152,.029,.003);
  tube(0x207886,.093,.154,.025,.002);
  tube(0x80c6b6,.102,.156,.009,.002,-.01);
  box(blue,0,.091,-.054,.046,.045,.043,.006);
  tube(ink,.12,-.054,.019,.021,0,'y');
  tube(steel,.127,-.054,.02,.006,0,'y');
  tube(ink,.091,-.054,.019,.023,.026,'x');
  tube(steel,.091,-.054,.02,.006,.033,'x');
}
function bolt(box,tube){
  tube(edge,0,-.059,.014,.162);
  tube(steel,0,.023,.019,.037);
  tube(ink,0,.043,.013,.012);
  tube(blue,0,.008,.009,.055,.037,'x');
  box(steel,.06,-.018,.016,.015,.054,.016,.004,-.35);
  tube(blue,-.047,.023,.017,.028,.061,'x');
  tube(edge,-.047,.023,.011,.004,.076,'x');
}

// ---------------------------------------------------------------------------
// Forge treatment palette. Each add call carries the same material family
// scalar as the Blender export, so the shared custom shader treats bare steel,
// wood, rubber, brass and coated optic glass differently.
const STEEL=0,RUBBER=1,WOODF=2,FABRIC=3,LENS=4,BRASSF=5,SATIN=6,PAINT=7;
const P={
  coal:0x24282b,oxide:0x3d4a51,blue:0x48616b,iron:0x5c686b,bright:0x828888,ash:0x334045,
  satin:0x636969,chrome:0x9f9f96,gray:0x64696b,black:0x0c0e11,brass:0xbc8a4f,
  sight:0xd3e4bc,red:0xea5228,glass:0x174458,deep:0x252626,rubber:0x202223,
  slate:0x333739,sand:0x88755c,ink:0xb4b6aa,walnut:0x75422a,oak:0x9a5b33,
  honey:0xc98347,grain:0xd9a062
};
const forgeMat=new ArmouryFinish();
forgeMat.defines={FORGE_TREATMENT:1};
forgeMat.name='Forge procedural finish';

function forgePart(name,draw){
  if(!forged.has(name)){
    const pieces=[];
    function push(g,color,kind,x=0,y=0,z=0,rx=0,ry=0,rz=0){
      const geo=g.index?g.toNonIndexed():g;
      geo.deleteAttribute('uv');geo.deleteAttribute('uv1');geo.deleteAttribute('tangent');
      if(rx||ry||rz)geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'XYZ')));
      geo.translate(x,y,z);
      const c=new T.Color(color),n=geo.attributes.position.count;
      const rgb=new Float32Array(n*3),types=new Float32Array(n).fill(kind);
      for(let i=0;i<n;i++)c.toArray(rgb,i*3);
      geo.setAttribute('color',new T.BufferAttribute(rgb,3));
      geo.setAttribute('_treatment',new T.BufferAttribute(types,1));
      pieces.push(geo);
    }
    function box(c,k,x,y,z,w,h,d,r=0,rx=0,ry=0,rz=0){
      const g=r?new RoundedBoxGeometry(w,h,d,2,Math.min(r,Math.min(w,h,d)*.44)):new T.BoxGeometry(w,h,d);
      push(g,c,k,x,y,z,rx,ry,rz);
    }
    function cyl(c,k,x,y,z,rear,front,len,axis='z',seg=16){
      const g=new T.CylinderGeometry(rear,front,len,seg);
      const r=axis==='z'?[half,0,0]:axis==='x'?[0,0,half]:[0,0,0];
      push(g,c,k,x,y,z,r[0],r[1],r[2]);
    }
    function extrude(c,k,x,width,points,bevel=.0015){
      const shape=new T.Shape(points.map(([z,y])=>new T.Vector2(-z,y)));
      const g=new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:bevel>0,
        bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:4,steps:1});
      g.translate(0,0,-width/2);g.rotateY(half);
      push(g,c,k,x,0,0);
    }
    function ball(c,k,x,y,z,r,sx=1,sy=1,sz=1,seg=10){
      const g=new T.SphereGeometry(r,seg,Math.max(4,Math.round(seg*.65)));
      g.scale(sx,sy,sz);push(g,c,k,x,y,z);
    }
    function tubePath(c,k,points,r,rad=6,segments=20){
      const curve=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)));
      push(new T.TubeGeometry(curve,segments,r,rad,false),c,k);
    }
    function torus(c,k,x,y,z,r,tube,rx=0,ry=0,rz=0,seg=24){
      push(new T.TorusGeometry(r,tube,6,seg),c,k,x,y,z,rx,ry,rz);
    }
    draw({box,cyl,extrude,ball,tubePath,torus,push});
    const geometry=mergeGeometries(pieces,false);
    pieces.forEach(p=>p.dispose());
    if(!geometry)throw Error('Unable to merge armoury part '+name);
    forged.set(name,geometry);
  }
  const mesh=new T.Mesh(forged.get(name),forgeMat);mesh.name=name;return mesh;
}

function r99Body(){
  return forgePart('r99.body',({box,cyl,extrude,tubePath,torus,ball})=>{
    const S=STEEL,R=RUBBER,W=WOODF,B=BRASSF,SA=SATIN,PA=PAINT;
    // Receiver shell, exposed top cover and blued lower frame.
    extrude(P.blue,S,0,.050,[[-.163,.012],[-.158,.046],[-.120,.064],[.086,.068],[.134,.056],[.158,.040],[.158,.012],[.132,0],[.060,0],[-.015,.012],[-.108,.008]],.0025);
    box(P.oxide,S,0,.018,-.002,.053,.022,.268,.004);
    box(P.oxide,S,0,.058,-.004,.045,.017,.275,.005);
    box(P.ash,S,0,.069,-.040,.027,.006,.192,.002);
    for(let i=0;i<15;i++)box(P.coal,S,0,.0726,-.134+i*.0128,.023,.003,.006,.0008);
    box(P.ink,S,0,.067,.071,.030,.003,.028,.0008); // rail index strip
    // Ejection recess and bolt raceway on the right.
    box(P.black,S,.0255,.053,.010,.002,.016,.072,.0015);
    box(P.iron,S,.026,.066,.052,.0015,.008,.016,.001);
    // Forward handguard with walnut inlays and a lower accessory rail.
    box(P.blue,S,0,.036,-.228,.046,.034,.155,.006);
    box(P.ash,S,0,.016,-.230,.028,.008,.158,.002);
    for(let i=0;i<11;i++)box(P.iron,S,0,.0115,-.298+i*.0128,.023,.0025,.006,.0006);
    for(const s of [-1,1]){
      box(P.walnut,W,s*.0245,.036,-.233,.004,.024,.112,.003);
      box(P.oak,W,s*.0267,.040,-.235,.0015,.006,.084,.0008);
      for(let i=0;i<3;i++)box(P.black,S,s*.0272,.029,-.270+i*.034,.001,.004,.020,.0008);
      box(P.bright,SA,s*.0263,.050,-.165,.002,.011,.010,.0008);
      box(P.bright,SA,s*.0258,.059,-.018,.0012,.003,.180,.0006);
      box(P.sand,PA,s*.0262,.033,-.020,.0012,.006,.105,.001);
      cyl(P.brass,B,s*.0264,.055,.098,.0022,.0022,.0016,'x',8);
      cyl(P.brass,B,s*.0264,.050,-.098,.0022,.0022,.0016,'x',8);
      box(P.ink,PA,s*.0263,.035,.066,.0012,.004,.040,.0005);
      for(let i=0;i<7;i++)box(P.black,PA,s*.0270,.035,.048+i*.0048,.001,.0026,.002,.0003);
    }
    // Short barrel shroud, exposed bore and ported muzzle device.
    cyl(P.blue,S,0,.053,-.246,.019,.019,.156,'z',20);
    for(const z of [-.168,-.202,-.268,-.310]){
      cyl(P.iron,SA,0,.053,z,.0197,.0197,.006,'z',20);
    }
    for(const s of [-1,1])for(let i=0;i<3;i++)box(P.black,S,s*.0186,.053,-.190-i*.033,.002,.009,.022,.001);
    cyl(P.iron,S,0,.053,-.332,.0105,.0105,.062,'z',18);
    cyl(P.ash,S,0,.053,-.387,.015,.015,.040,'z',20);
    cyl(P.iron,SA,0,.053,-.407,.012,.011,.007,'z',20);
    cyl(P.black,S,0,.053,-.411,.006,.006,.002,'z',16);
    for(const s of [-1,1])box(P.black,S,s*.0148,.053,-.390,.002,.007,.020,.001);
    // Skeleton folding stock: buffer tube, paired rods, walnut cheek pad and rubber heel.
    box(P.ash,S,0,.041,.149,.051,.049,.026,.005);
    cyl(P.blue,S,0,.051,.207,.012,.012,.118,'z',18);
    for(const s of [-1,1])cyl(P.blue,S,s*.017,.021,.207,.004,.004,.118,'z',10);
    box(P.blue,S,0,.035,.264,.041,.065,.014,.004);
    box(P.ash,S,0,.029,.268,.049,.095,.008,.003);
    box(P.rubber,R,.0,.029,.275,.048,.093,.014,.005);
    box(P.walnut,W,0,.061,.225,.036,.017,.075,.005);
    box(P.oak,W,0,.069,.225,.028,.004,.061,.002);
    box(P.bright,SA,0,.083,.256,.020,.005,.012,.001);
    torus(P.iron,S,-.026,.038,.250,.012,.003,0,half,0,20);
    // Grip, trigger bow and fire controls.
    extrude(P.ash,S,0,.033,[[-.006,.012],[.030,.012],[.047,-.066],[.032,-.108],[.002,-.100],[-.012,-.044]],.004);
    extrude(P.walnut,W,0,.038,[[.000,.004],[.022,.001],[.035,-.065],[.023,-.096],[.004,-.091],[-.006,-.040]],.002);
    for(let i=0;i<4;i++)box(P.deep,W,0,-.034-i*.017,.031-i*.0035,.040,.004,.009,.001,0,-.22);
    box(P.rubber,R,0,-.058,.036,.031,.086,.008,.003,0,-.22);
    for(const s of [-1,1])cyl(P.brass,B,s*.031,.029,.050,.0032,.0032,.004,'x',10);
    tubePath(P.blue,S,[[0,.008,-.066],[0,-.017,-.071],[0,-.039,-.051],[0,-.046,-.012],[0,-.030,.005],[0,.004,.003]],.0032,6,22);
    box(P.iron,SA,0,-.027,-.033,.006,.028,.008,.0015,0,.28);
    cyl(P.ash,S,.027,.029,.025,.009,.009,.004,'x',16);
    cyl(P.iron,S,.030,.030,.044,.0035,.0035,.030,'x',8);
    cyl(P.red,S,-.029,.031,.022,.003,.003,.002,'x',10);
    box(P.blue,S,.028,.027,.080,.004,.010,.046,.002);
    box(P.iron,S,.030,.027,.090,.003,.007,.024,.001);
    // Backup irons sit inside the rail envelope; the red dot lives on top.
    box(P.ash,S,0,.076,-.140,.016,.008,.014,.002);
    box(P.iron,SA,0,.080,-.140,.005,.009,.008,.001);
    // Low-profile tube optic. The eye-space plate is added by reflexLens().
    box(P.coal,S,0,.078,-.046,.033,.010,.056,.002);
    for(const s of [-1,1]){
      box(P.ash,S,s*.016,.088,-.046,.005,.025,.050,.002);
      cyl(P.iron,SA,s*.020,.090,-.046,.007,.007,.006,'x',16);
      cyl(P.coal,S,s*.0235,.090,-.046,.0045,.0045,.002,'x',12);
      box(P.ink,PA,s*.023, .090, -.040, .0008,.006,.0024,.0004);
      box(P.red,S,s*.0185,.099,-.046,.002,.002,.004,.0005);
    }
    box(P.iron,SA,0,.1015,-.046,.039,.006,.056,.002);
    box(P.ash,S,0,.1055,-.046,.029,.004,.048,.0015);
    box(P.black,S,0,.099,-.019,.031,.004,.004,.001);
    box(P.coal,S,0,.078,.0,.037,.010,.011,.002);
    ball(P.bright,SA,-.012,.088,-.023,.0028,1,1,1,8);
    // The inner aperture stays open; the collimated point is a separate layer.
    // Side fasteners and sling eyelets.
    for(const s of [-1,1])for(const z of [-.125,-.085,.075,.125]){
      cyl(P.coal,S,s*.0262,.042,z,.0038,.0038,.0022,'x',10);
      cyl(P.gray,SA,s*.0276,.042,z,.0027,.0027,.0016,'x',8);
    }
    torus(P.iron,S,-.028,.038,-.322,.010,.0028,0,half,0,18);
  });
}

function r99Bolt(){
  return forgePart('r99.bolt',({box,cyl,ball})=>{
    box(P.ash,STEEL,.0285,.055,-.040,.0055,.014,.072,.0015);
    box(P.bright,SATIN,.0317,.055,-.042,.0014,.006,.056,.001);
    cyl(P.iron,STEEL,.041,.055,-.046,.0066,.0066,.020,'x',16);
    cyl(P.coal,STEEL,.052,.055,-.046,.0078,.0078,.005,'x',16);
    ball(P.satin,SATIN,.057,.055,-.046,.0074,.55,1,1,10);
    for(let i=0;i<5;i++)box(P.coal,STEEL,.033,.055,-.062+i*.008,.0015,.006,.003,.0005);
  });
}

function r99Magazine(){
  return forgePart('r99.magazine',({extrude,box,cyl})=>{
    extrude(P.ash,STEEL,0,.028,[[-.060,.012],[-.108,.012],[-.116,-.055],[-.132,-.118],[-.160,-.158],[-.116,-.170],[-.086,-.130],[-.068,-.065],[-.058,-.010]],.0022);
    extrude(P.oxide,PAINT,0,.030,[[-.068,.002],[-.101,.002],[-.108,-.055],[-.124,-.115],[-.144,-.150],[-.120,-.158],[-.095,-.126],[-.078,-.064],[-.069,-.012]],.0012);
    box(P.iron,STEEL,0,-.085,-.059,.020,.185,.006,.002,0,.30);
    box(P.iron,STEEL,0,-.088,-.143,.018,.150,.005,.0015,0,.30);
    for(const s of [-1,1]){
      for(const [y,z] of [[-.020,-.087],[-.050,-.097],[-.080,-.109],[-.110,-.121],[-.138,-.132]]){
        cyl(P.black,STEEL,s*.0156,y,z,.0023,.0023,.0012,'x',8);
      }
      for(let i=0;i<3;i++)box(P.bright,SATIN,s*.0158,-.062-i*.037,-.094-i*.018,.0018,.006,.026,.0008,0,-.30);
    }
    box(P.rubber,RUBBER,0,-.165,-.138,.038,.012,.066,.004,0,.29);
    box(P.brass,BRASSF,0,-.158,-.138,.035,.004,.052,.001,0,.29);
    box(P.sand,PAINT,0,-.108,-.106,.030,.013,.050,.002,0,-.24);
    box(P.black,STEEL,0,-.108,-.106,.031,.003,.040,.0006,0,-.24);
    box(P.blue,STEEL,0,.012,-.084,.026,.006,.042,.002);
  });
}

function ak47Body(){
  return forgePart('ak47.body',({box,cyl,extrude,tubePath,torus,ball})=>{
    const S=STEEL,R=RUBBER,W=WOODF,B=BRASSF,SA=SATIN,PA=PAINT;
    // Stamped receiver with a rounded dust cover, pressed ribs and rivets.
    box(P.oxide,S,0,.039,.018,.052,.038,.310,.004);
    box(P.blue,S,0,.071,.022,.047,.026,.285,.007);
    for(const x of [-.012,0,.012])box(P.iron,SA,x,.085,.035,.0028,.003,.215,.0012);
    box(P.ash,S,0,.032,.020,.054,.006,.250,.0015);
    for(const s of [-1,1]){
      box(P.ash,S,s*.0265,.040,-.060,.0025,.010,.112,.0015);
      box(P.ash,S,s*.0265,.040,.075,.0025,.010,.120,.0015);
      box(P.ink,PA,s*.0268,.035,.042,.001,.005,.048,.0006);
      for(let i=0;i<7;i++)box(P.black,PA,s*.0274,.035,.024+i*.0052,.0008,.0025,.0022,.0003);
      for(const z of [-.108,-.072,-.030,.020,.070,.118])for(const y of [.028,.047]){
        cyl(P.coal,S,s*.0272,y,z,.003,.003,.002,'x',8);
        ball(P.gray,SA,s*.0288,y,z,.0018,.4,1,1,6);
      }
    }
    box(P.black,S,.026,.071,-.032,.002,.017,.074,.002);
    box(P.iron,SA,.0265,.083,-.092,.003,.006,.022,.001);
    // Long stamped selector on the right; matching pin on the left.
    cyl(P.iron,SA,.028,.043,.056,.009,.009,.004,'x',16);
    box(P.ash,S,.030,.049,.112,.0035,.009,.125,.0012,0,-.10);
    box(P.iron,SA,.032,.054,.174,.006,.013,.018,.002,0,-.12);
    cyl(P.blue,S,-.0275,.043,.065,.006,.006,.0025,'x',12);
    cyl(P.brass,B,-.029,.026,.038,.004,.004,.003,'x',10);
    // Oil-finished walnut stock, steel heel plate, sling loop and palm swell.
    extrude(P.walnut,W,0,.041,[[.154,.066],[.180,.078],[.295,.049],[.325,.039],[.330,-.054],[.311,-.062],[.205,-.020],[.166,.004],[.151,.038]],.0045);
    for(const s of [-1,1]){
      box(P.oak,W,s*.022,.034,.247,.0022,.006,.115,.001,0,.34);
      box(P.deep,W,s*.0222,.010,.252,.0018,.004,.100,.0008,0,.34);
      box(P.honey,W,s*.0228,.051,.280,.0015,.003,.050,.0006,0,.34);
      cyl(P.brass,B,s*.0235,.030,.267,.0105,.0105,.0032,'x',16);
      cyl(P.deep,W,s*.026,.030,.267,.006,.006,.0012,'x',12);
    }
    box(P.deep,W,0,.031,.240,.042,.006,.083,.002,0,.33);
    box(P.iron,S,0,-.010,.331,.047,.102,.014,.004);
    box(P.blue,S,0,.031,.327,.044,.011,.013,.003);
    cyl(P.ash,S,0,-.010,.339,.015,.015,.004,'z',16);
    cyl(P.coal,S,0,-.010,.341,.007,.007,.002,'z',10);
    for(const s of [-1,1])for(const y of [-.042,.024])cyl(P.iron,SA,s*.015,.001,y,.0032,.0032,.0025,'z',8);
    torus(P.iron,S,-.024,.029,.292,.015,.0038,0,half,0,22);
    // Angled walnut pistol grip with shellac ridges.
    extrude(P.walnut,W,0,.034,[[-.006,.012],[.031,.012],[.053,-.060],[.043,-.107],[.010,-.099],[-.010,-.035]],.004);
    extrude(P.oak,W,0,.037,[[.000,.003],[.021,.002],[.039,-.058],[.031,-.090],[.011,-.084],[-.001,-.031]],.0018);
    for(const s of [-1,1])for(let i=0;i<4;i++){
      box(P.deep,W,s*.0195,-.022-i*.019,.026-i*.0045,.004,.004,.034,.001,0,-.22);
    }
    box(P.iron,SA,0,-.073,.040,.018,.016,.010,.003);
    // Trigger bow, curved trigger and magazine release paddle.
    tubePath(P.blue,S,[[0,.010,-.065],[0,-.016,-.071],[0,-.038,-.053],[0,-.045,-.014],[0,-.027,.004],[0,.004,.003]],.0032,6,24);
    box(P.iron,SA,0,-.026,-.034,.007,.029,.008,.0015,0,.27);
    box(P.iron,SA,0,-.007,-.063,.018,.028,.010,.002,0,-.16);
    // Two-piece walnut handguard and steel ferrules.
    extrude(P.walnut,W,0,.046,[[-.366,.067],[-.345,.084],[-.195,.085],[-.160,.079],[-.170,.062],[-.340,.060]],.005);
    extrude(P.walnut,W,0,.050,[[-.378,.062],[-.350,.066],[-.170,.065],[-.150,.055],[-.155,.035],[-.180,.026],[-.345,.027],[-.372,.040]],.006);
    for(const s of [-1,1]){
      box(P.oak,W,s*.0255,.048,-.268,.002,.004,.155,.001);
      for(let i=0;i<4;i++)box(P.deep,W,s*.0266,.044,-.215-i*.031,.0016,.004,.026,.0008);
      box(P.iron,S,s*.0263,.061,-.353,.002,.010,.012,.001);
      box(P.iron,S,s*.0263,.043,-.161,.002,.011,.010,.001);
    }
    box(P.iron,S,0,.050,-.380,.053,.034,.015,.004);
    box(P.blue,S,0,.052,-.162,.050,.030,.012,.003);
    box(P.deep,W,0,.027,-.268,.030,.008,.160,.002);
    // Gas tube, gas block, barrel, front sight, cleaning rod and slant brake.
    cyl(P.blue,S,0,.080,-.270,.0095,.0095,.240,'z',18);
    cyl(P.iron,SA,0,.080,-.382,.0104,.0104,.008,'z',18);
    cyl(P.blue,S,0,.064,-.405,.017,.019,.032,'x',16);
    for(const s of [-1,1])cyl(P.coal,S,s*.020,.065,-.405,.004,.004,.005,'x',10);
    box(P.blue,S,0,.062,-.405,.028,.058,.030,.005);
    box(P.black,S,0,.073,-.421,.012,.008,.008,.002);
    cyl(P.iron,S,0,.048,-.453,.0105,.0105,.235,'z',20);
    cyl(P.blue,S,0,.061,-.532,.013,.013,.022,'z',16);
    box(P.blue,S,0,.066,-.532,.026,.038,.026,.004);
    for(const s of [-1,1])box(P.blue,S,s*.010,.085,-.532,.005,.030,.018,.002);
    box(P.coal,S,0,.086,-.531,.004,.024,.006,.001);
    box(P.red,S,0,.097,-.531,.003,.003,.003,.0008);
    box(P.iron,SA,0,.085,-.505,.014,.008,.024,.001,0,.2);
    cyl(P.satin,SA,0,.031,-.466,.0035,.0035,.186,'z',8);
    box(P.iron,S,0,.035,-.511,.015,.016,.020,.002);
    cyl(P.blue,S,0,.048,-.564,.015,.015,.030,'z',20);
    box(P.black,S,0,.061,-.576,.016,.006,.014,.002);
    cyl(P.ash,S,0,.048,-.584,.013,.012,.008,'z',20);
    cyl(P.black,S,0,.048,-.588,.0075,.0075,.002,'z',16);
    box(P.bright,SA,0,.057,-.579,.020,.003,.006,.0008);
    // Rear tangent sight. It stays physical while the laser handles ADS.
    box(P.coal,S,0,.086,-.109,.034,.012,.034,.002);
    box(P.iron,SA,0,.094,-.112,.020,.006,.027,.0012,0,.05);
    box(P.black,S,0,.098,-.100,.005,.0025,.004,.0004);
    // Rail-mounted laser module on the left of the handguard, with a rubber
    // switch pad and a routed lead. Its red lens is the beam origin.
    box(P.coal,S,-.030,.056,-.282,.012,.036,.028,.002);
    cyl(P.rubber,R,-.031,.056,-.306,.0095,.0095,.058,'z',18);
    cyl(P.iron,SA,-.031,.056,-.337,.011,.011,.007,'z',18);
    cyl(P.black,S,-.031,.056,-.341,.007,.007,.002,'z',16);
    cyl(P.red,S,-.031,.056,-.3425,.0048,.0048,.001,'z',14);
    for(const z of [-.285,-.325])box(P.blue,S,-.031,.056,z,.022,.024,.007,.002);
    for(let i=0;i<5;i++)box(P.slate,R,-.031,.060,-.290-i*.008,.012,.002,.004,.0006);
    tubePath(P.rubber,R,[[-.031,.049,-.280],[-.034,.040,-.258],[-.031,.032,-.228],[-.022,.031,-.198],[-.011,.032,-.171]],.0019,5,18);
    box(P.rubber,R,-.0275,.037,-.188,.004,.012,.047,.002);
    for(let i=0;i<4;i++)box(P.slate,R,-.030,.037,-.205+i*.011,.0012,.008,.004,.0006);
    // Forward sling eye and underside hardware.
    torus(P.iron,S,-.029,.043,-.351,.012,.0032,0,half,0,20);
    ball(P.iron,SA,0,.038,-.502,.005,.7,1,1,8);
  });
}

function ak47Bolt(){
  return forgePart('ak47.bolt',({box,cyl,ball})=>{
    const S=STEEL,SA=SATIN;
    box(P.ash,S,.0285,.068,-.031,.006,.014,.078,.0015);
    box(P.bright,SATIN,.032,.068,-.032,.0015,.007,.063,.001);
    cyl(P.iron,SA,.040,.068,-.048,.0072,.0072,.024,'x',14);
    cyl(P.coal,S,.054,.068,-.048,.008,.008,.004,'x',14);
    ball(P.satin,SA,.059,.068,-.048,.0078,.5,1,1,10);
    for(let i=0;i<4;i++)box(P.coal,S,.032,.061,-.060+i*.010,.0012,.003,.004,.0004);
  });
}

function ak47Magazine(){
  return forgePart('ak47.magazine',({extrude,box,cyl,ball})=>{
    const S=STEEL,SA=SATIN;
    extrude(P.ash,S,0,.030,[[-.066,.012],[-.121,.012],[-.126,-.036],[-.145,-.092],[-.174,-.146],[-.190,-.182],[-.146,-.193],[-.120,-.154],[-.096,-.100],[-.078,-.048],[-.068,-.012]],.0025);
    extrude(P.oxide,PAINT,0,.032,[[-.075,.002],[-.112,.002],[-.118,-.038],[-.136,-.090],[-.164,-.144],[-.176,-.175],[-.149,-.181],[-.126,-.148],[-.104,-.096],[-.087,-.045],[-.077,-.010]],.0012);
    box(P.blue,STEEL,0,.012,-.093,.028,.007,.045,.002);
    box(P.iron,STEEL,0,-.092,-.126,.020,.160,.008,.002,0,.36);
    box(P.iron,STEEL,0,-.083,-.168,.018,.115,.006,.0015,0,.36);
    for(const s of [-1,1]){
      for(const [y,z] of [[-.030,-.108],[-.060,-.122],[-.090,-.140],[-.120,-.158]]){
        cyl(P.black,STEEL,s*.0164,y,z,.0023,.0023,.0012,'x',8);
      }
      for(const dz of [-.034,.020]){
        box(P.bright,SATIN,s*.0166,-.073,-.111+dz,.0018,.007,.093,.0008,0,-.36);
      }
      ball(P.iron,SA,s*.0166,-.114,-.166,.009,.35,.68,1,10);
      box(P.deep,PAINT,s*.0172,-.110,-.166,.001,.010,.014,.0006,0,-.55);
    }
    box(P.rubber,RUBBER,0,-.189,-.166,.037,.012,.070,.004,0,.52);
    box(P.iron,SA,0,-.180,-.168,.032,.004,.056,.001,0,.52);
    box(P.ash,STEEL,0,-.014,-.084,.030,.007,.052,.002);
    box(P.brass,BRASSF,0,-.010,-.110,.024,.004,.007,.001);
  });
}

export function makeLongArm(type){
  const asset=weaponModel(type);
  if(asset)return asset;
  const group=new T.Group();
  group.name=type;
  if(type==='r99'){
    group.add(r99Body(),r99Bolt(),r99Magazine());
  }else if(type==='ak47'){
    group.add(ak47Body(),ak47Bolt(),ak47Magazine());
  }else if(type==='smg')group.add(part('smg.body',smg),part('smg.magazine',magazine));
  else{
    const action=part('rifle.bolt',bolt);action.position.y=.025;
    group.add(part('rifle.body',rifle),action);
  }
  return group;
}
