// Cabinet and first-person versions share the same geometry. +Z faces the
// shoulder; the rest position of the web of the right hand is at the origin.
// The four original guns load from the Blender forge library. The R-99 and
// AK-47 are authored here as editable procedural meshes, using the same
// gradient paint palette and ArmouryFinish surface shader as that library.
import * as T from 'three';
import {weaponModel} from './weaponModel.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {rangeRigs,addRangeArm} from './rangeArms.js';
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

// Northbank: custom inlays use the same draw and lighting as the base metal.
const LACQUER=8, LIGHT=9, GILT=10, PRISM=11;
const tide={blue:0x103258,night:0x061932,deep:0x0b6386,foam:0xd5eeef,sea:0x10aeae,mint:0x47ffda,gold:0xedaf58};
const falcon={ink:0x191924,black:0x090c16,wine:0x6e1021,red:0xd52524,fire:0xff6a19,gold:0xfbb246,ivory:0xffe9ab};
const forgeMat=new ArmouryFinish();
forgeMat.defines={FORGE_TREATMENT:1,NORTHBANK_INLAY:1};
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
      const g=r?new RoundedBoxGeometry(w,h,d,Math.min(w,h,d)<.008?1:2,Math.min(r,Math.min(w,h,d)*.44)):new T.BoxGeometry(w,h,d);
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
    // Enamel graphics are cut in local millimetres on each side plate, so
    // curved silhouettes and gold pinstripes follow their animated parent.
    function inlay(c,k,x,points){
      const outline=new T.Shape(points.map(([z,y])=>new T.Vector2(-z*.001,y*.001)));
      const g=new T.ShapeGeometry(outline);
      g.rotateY(half);
      push(g,c,k,x*.001);
    }
    draw({box,cyl,extrude,ball,tubePath,torus,push,inlay});
    const geometry=mergeGeometries(pieces,false);
    pieces.forEach(p=>p.dispose());
    if(!geometry)throw Error('Unable to merge armoury part '+name);
    forged.set(name,geometry);
  }
  const mesh=new T.Mesh(forged.get(name),forgeMat);mesh.name=name;return mesh;
}

function r99Body(){
  return forgePart('r99.body',({box,cyl,extrude,tubePath,torus,ball,inlay})=>{
    const t=tide;
    const S=STEEL,R=RUBBER,SA=SATIN;
    // Receiver shell, exposed top cover and blued lower frame.
    extrude(t.night,LACQUER,0,.050,[[-.163,.012],[-.158,.046],[-.120,.064],[.086,.068],[.134,.056],[.158,.040],[.158,.012],[.132,0],[.060,0],[-.015,.012],[-.108,.008]],.0025);
    box(P.oxide,S,0,.018,-.002,.053,.022,.268,.004);
    box(t.blue,LACQUER,0,.058,-.004,.045,.017,.275,.005);
    for(const s of [-1,1]){
      box(t.foam,LACQUER,s*.018,.065,-.008,.009,.011,.199,.003);
      box(t.mint,LIGHT,s*.018,.0705,-.015,.002,.001,.155,.0004);
      box(t.gold,GILT,s*.018,.0685,.075,.0095,.004,.007,.001);
    }
    box(P.ash,S,0,.069,-.040,.027,.006,.192,.002);
    for(let i=0;i<15;i++)box(P.coal,S,0,.0726,-.134+i*.0128,.023,.003,.006,.0008);
    // Recessed compass rose behind the bridge.
    box(t.night,LACQUER,0,.069,.096,.033,.004,.051,.0018);
    cyl(t.gold,GILT,0,.071,.096,.012,.012,.0014,'y',24);
    cyl(t.blue,LACQUER,0,.0718,.096,.010,.010,.001,'y',24);
    for(const angle of [-.55,.55])box(t.mint,LIGHT,.003*Math.sign(angle),.0724,.096,.002,.001,.013,.0004,0,angle);
    for(const s of [-1,1])box(t.gold,GILT,s*.013,.0715,.116,.002,.001,.007,.0004);
    // Ejection recess and bolt raceway on the right.
    box(P.black,S,.0275,.053,-.011,.002,.016,.145,.0015);
    box(P.iron,S,.026,.066,.052,.0015,.008,.016,.001);
    // Pearl heat shields and the crest of a breaking wave on the receiver.
    box(t.night,LACQUER,0,.036,-.228,.046,.034,.155,.006);
    box(P.ash,S,0,.016,-.230,.028,.008,.158,.002);
    for(let i=0;i<11;i++)box(P.iron,S,0,.0115,-.298+i*.0128,.023,.0025,.006,.0006);
    for(const s of [-1,1]){
      extrude(t.foam,LACQUER,s*.024,.004,[[-.293,.031],[-.285,.048],[-.184,.048],[-.170,.037],[-.174,.026],[-.280,.026]],.001);
      inlay(t.deep,LACQUER,s*27.2,[[-286,33],[-278,44],[-204,44],[-185,40],[-239,39],[-250,33]]);
      inlay(t.mint,LIGHT,s*27.4,[[-279,40],[-274,43],[-224,42],[-242,40]]);
      for(let i=0;i<3;i++)box(t.night,S,s*.0271,.031,-.224+i*.014,.0014,.005,.009,.0008,.42);
      // The bolt travels along the upper right. Only the left crest rises above it.
      extrude(t.blue,LACQUER,s*.027,.002,[[-.153,.016],[-.146,.038],[-.124,.043],[.117,.043],[.140,.033],[.140,.019],[.125,.009],[.063,.008],[-.011,.017]],.0006);
      inlay(t.deep,LACQUER,s*28.8,[[-149,19],[-131,36],[-91,41],[-59,39],[-25,30],[17,27],[52,30],[92,41],[118,38],[132,27],[52,12],[-9,19]]);
      inlay(t.sea,LACQUER,s*29,[[-146,20],[-115,31],[-79,37],[-57,35],[-16,23],[7,24],[52,31],[84,39],[63,26],[31,19],[-6,18],[-72,26]]);
      inlay(t.foam,LACQUER,s*29.2,[[-150,19],[-123,29],[-87,36],[-70,36],[-48,32],[-76,33],[-108,29]]);
      inlay(t.mint,LIGHT,s*29.4,[[-147,17],[-99,25],[-62,26],[-21,22],[19,20],[53,26],[74,34],[56,23],[22,17],[-14,20],[-75,23]]);
      inlay(t.gold,GILT,s*29.5,[[-118,19],[-69,22],[-39,20],[-83,20]]);
      if(s<0){
        // A curling barrel of water with a dark hollow and separated foam fingers.
        inlay(t.sea,LACQUER,-29.3,[[-81,33],[-67,46],[-53,54],[-34,59],[-22,58],[-9,53],[0,45],[-15,48],[-23,47],[-32,40],[-31,34],[-23,29],[-5,25],[-34,26],[-51,32]]);
        inlay(t.foam,LACQUER,-29.5,[[-104,35],[-78,45],[-66,52],[-57,53],[-52,59],[-43,58],[-32,62],[-29,59],[-18,60],[-16,57],[-9,57],[1,51],[6,43],[-3,48],[-5,42],[-12,49],[-24,49],[-31,45],[-35,38],[-37,45],[-32,51],[-43,46],[-52,39],[-45,48],[-62,39],[-81,38]]);
        inlay(t.mint,LIGHT,-29.7,[[-81,42],[-55,52],[-34,57],[-17,55],[-6,50],[-28,53],[-54,49]]);
        inlay(t.gold,GILT,-29.6,[[-57,35],[-37,49],[-44,39],[-40,33],[-24,26],[-47,31]]);
        for(const [z,y,r] of [[-89,51,2],[-77,55,1],[-57,60,1.5],[6,55,2.1],[11,50,1.4],[-19,44,2.3],[-12,41,1.2]]){
          cyl(t.foam,LACQUER,-.028,y*.001,z*.001,r*.001,r*.001,.003,'x',10);
        }
      }
      // A rising wedge of porcelain and a brass-bound tide gauge.
      extrude(t.foam,LACQUER,s*.028,.002,[[.063,.012],[.099,.039],[.126,.041],[.139,.035],[.138,.019],[.121,.012]],.0008);
      inlay(t.night,LACQUER,s*30,[[78,15],[101,34],[121,35],[111,27],[96,26]]);
      inlay(t.mint,LIGHT,s*30.2,[[87,20],[103,32],[112,32],[105,28]]);
      for(let i=0;i<3;i++)inlay(t.gold,GILT,s*30.2,[[105+i*7,16],[110+i*7,24],[114+i*7,24],[109+i*7,16]]);
      cyl(t.gold,GILT,s*.029,.031,.047,.009,.009,.004,'x',20);
      cyl(t.night,LACQUER,s*.031,.031,.047,.007,.007,.002,'x',20);
      torus(t.mint,LIGHT,s*.032,.031,.047,.0045,.0008,0,half,0,18);
      inlay(t.foam,LACQUER,s*32.2,[[45,29],[47,34],[49,29]]);
      extrude(t.foam,LACQUER,s*.0275,.002,[[.065,.048],[.078,.062],[.111,.058],[.131,.049]],.001);
      box(t.gold,GILT,s*.029,.053,.092,.002,.003,.024,.0008);
    }
    // Short barrel shroud, exposed bore and ported muzzle device.
    cyl(t.blue,LACQUER,0,.053,-.246,.019,.019,.156,'z',20);
    for(const z of [-.168,-.202,-.268,-.310]){
      cyl(t.foam,LACQUER,0,.053,z,.020,.020,.008,'z',20);
      cyl(t.gold,GILT,0,.053,z+.005,.020,.020,.002,'z',20);
    }
    for(const s of [-1,1])for(let i=0;i<3;i++)box(P.black,S,s*.0186,.053,-.190-i*.033,.002,.009,.022,.001);
    cyl(P.iron,S,0,.053,-.332,.0105,.0105,.062,'z',18);
    cyl(t.deep,LACQUER,0,.053,-.364,.013,.013,.012,'z',18);
    cyl(t.mint,LIGHT,0,.053,-.362,.0134,.0134,.003,'z',18);
    cyl(t.night,LACQUER,0,.053,-.387,.015,.015,.040,'z',20);
    cyl(P.iron,SA,0,.053,-.407,.012,.011,.007,'z',20);
    cyl(P.black,S,0,.053,-.411,.006,.006,.002,'z',16);
    for(const s of [-1,1])box(P.black,S,s*.0148,.053,-.390,.002,.007,.020,.001);
    // Skeleton folding stock: buffer tube, paired rods, porcelain cheek pad and rubber heel.
    box(t.blue,LACQUER,0,.062,.134,.040,.007,.031,.002,.31);
    box(t.foam,LACQUER,0,.041,.149,.051,.049,.026,.005);
    cyl(P.blue,S,0,.051,.207,.012,.012,.118,'z',18);
    for(const s of [-1,1])cyl(P.blue,S,s*.017,.021,.207,.004,.004,.118,'z',10);
    box(P.blue,S,0,.035,.264,.041,.065,.014,.004);
    box(P.ash,S,0,.029,.268,.049,.095,.008,.003);
    box(P.rubber,R,.0,.029,.275,.048,.093,.014,.005);
    box(t.foam,LACQUER,0,.061,.225,.036,.017,.075,.005);
    box(t.blue,LACQUER,0,.069,.225,.028,.004,.061,.002);
    for(const s of [-1,1]){
      box(t.mint,LIGHT,s*.01,.071,.223,.002,.001,.047,.0004);
      box(t.gold,GILT,s*.018,.061,.202,.002,.013,.004,.001);
    }
    torus(P.iron,S,-.026,.038,.250,.012,.003,0,half,0,20);
    // Grip, trigger bow and fire controls.
    extrude(P.ash,S,0,.033,[[-.006,.012],[.030,.012],[.047,-.066],[.032,-.108],[.002,-.100],[-.012,-.044]],.004);
    extrude(t.deep,LACQUER,0,.038,[[.000,.004],[.022,.001],[.035,-.065],[.023,-.096],[.004,-.091],[-.006,-.040]],.002);
    for(const s of [-1,1]){
      inlay(t.night,LACQUER,s*21.2,[[1,-11],[18,-13],[31,-61],[24,-86],[7,-80],[-2,-37]]);
      inlay(t.gold,GILT,s*21.4,[[1,-13],[6,-18],[10,-75],[-1,-37]]);
      for(let i=0;i<4;i++)box(t.blue,LACQUER,s*.0214,-.025-i*.014,.011+i*.002,.002,.004,.017,.0009,.31);
    }
    box(P.rubber,R,0,-.058,.036,.031,.086,.008,.003,0,-.22);
    tubePath(P.blue,S,[[0,.008,-.066],[0,-.017,-.071],[0,-.039,-.051],[0,-.046,-.012],[0,-.030,.005],[0,.004,.003]],.0032,6,22);
    box(P.iron,SA,0,-.027,-.033,.006,.028,.008,.0015,0,.28);
    cyl(P.ash,S,.027,.029,.025,.009,.009,.004,'x',16);
    cyl(P.iron,S,.030,.030,.044,.0035,.0035,.030,'x',8);
    cyl(t.gold,GILT,-.0295,.031,.022,.003,.003,.002,'x',10);

    // Backup irons sit inside the rail envelope; the red dot lives on top.
    box(P.ash,S,0,.076,-.140,.016,.008,.014,.002);
    box(P.iron,SA,0,.080,-.140,.005,.009,.008,.001);
    // The open reflex bridge stays clear of the projected reticle.
    box(P.coal,S,0,.078,-.046,.033,.010,.056,.002);
    for(const s of [-1,1]){
      box(t.blue,LACQUER,s*.016,.088,-.046,.005,.025,.050,.002);
      box(t.foam,LACQUER,s*.018,.088,-.046,.003,.019,.034,.0015);
      cyl(t.gold,GILT,s*.020,.090,-.046,.007,.007,.006,'x',16);
      cyl(t.night,LACQUER,s*.0235,.090,-.046,.0045,.0045,.002,'x',12);
      box(t.mint,LIGHT,s*.0246,.090,-.046,.0008,.002,.006,.0003,.54);
      box(t.mint,LIGHT,s*.016,.090,-.021,.002,.012,.001,.0004);
      box(t.gold,GILT,s*.015,.099,-.021,.006,.003,.002,.0005);
    }
    box(t.night,LACQUER,0,.1015,-.046,.039,.006,.056,.002);
    box(t.foam,LACQUER,0,.1055,-.046,.029,.004,.048,.0015);
    box(t.deep,LACQUER,0,.1075,-.046,.012,.001,.045,.0004);
    box(t.mint,LIGHT,0,.108,-.046,.002,.001,.023,.0004);
    box(t.gold,GILT,0,.102,-.018,.014,.0018,.001,.0004);
    box(P.black,S,0,.099,-.019,.031,.004,.004,.001);
    box(P.coal,S,0,.078,.0,.037,.010,.011,.002);
    ball(t.mint,LIGHT,-.012,.080,.005,.0016,1,1,1,8);
    // Side fasteners and sling eyelets.
    for(const s of [-1,1])for(const z of [-.126,.122]){
      cyl(t.gold,GILT,s*.028,.043,z,.0038,.0038,.003,'x',12);
      cyl(P.coal,S,s*.0296,.043,z,.0022,.0022,.001,'x',6);
    }
    box(t.blue,LACQUER,0,.048,-.159,.041,.031,.017,.006);
    box(P.iron,S,-.022,.045,-.311,.017,.009,.019,.002);
    torus(P.iron,S,-.028,.038,-.322,.010,.0028,0,half,0,18);
  });
}

function r99Bolt(){
  return forgePart('r99.bolt',({box,cyl,ball})=>{
    box(P.ash,STEEL,.0285,.055,-.040,.0055,.014,.072,.0015);
    box(P.bright,SATIN,.0317,.055,-.042,.0014,.006,.056,.001);
    cyl(P.iron,STEEL,.041,.055,-.046,.0066,.0066,.020,'x',16);
    cyl(P.coal,STEEL,.052,.055,-.046,.0078,.0078,.005,'x',16);
    ball(tide.gold,GILT,.057,.055,-.046,.0074,.55,1,1,10);
    for(let i=0;i<5;i++)box(P.coal,STEEL,.033,.055,-.062+i*.008,.0015,.006,.003,.0005);
  });
}

function r99Magazine(){
  return forgePart('r99.magazine',({extrude,box,cyl,inlay})=>{
    const t=tide;
    extrude(P.ash,STEEL,0,.028,[[-.060,.012],[-.108,.012],[-.116,-.055],[-.132,-.118],[-.160,-.158],[-.116,-.170],[-.086,-.130],[-.068,-.065],[-.058,-.010]],.0022);
    extrude(t.blue,LACQUER,0,.031,[[-.068,.002],[-.101,.002],[-.108,-.055],[-.124,-.115],[-.144,-.150],[-.120,-.158],[-.095,-.126],[-.078,-.064],[-.069,-.012]],.0012);
    for(const s of [-1,1]){
      inlay(t.foam,LACQUER,s*16.9,[[-100,-5],[-105,-55],[-118,-110],[-141,-148],[-124,-153],[-122,-140],[-104,-93],[-92,-43],[-90,-5]]);
      inlay(t.deep,LACQUER,s*17.1,[[-98,-20],[-106,-71],[-129,-140],[-105,-87],[-96,-52]]);
      inlay(t.mint,LIGHT,s*17.2,[[-92,-65],[-114,-128],[-98,-96]]);
      for(const [y,z] of [[-.020,-.081],[-.043,-.085],[-.066,-.091],[-.089,-.097],[-.112,-.106]]){
        cyl(t.night,LACQUER,s*.0168,y,z,.0026,.0026,.001,'x',8);
      }
    }
    box(P.rubber,RUBBER,0,-.165,-.138,.038,.012,.058,.004,-.27);
    box(t.gold,GILT,0,-.158,-.138,.036,.004,.052,.001,-.27);
    box(P.blue,STEEL,0,.012,-.084,.026,.006,.042,.002);
  });
}

function ak47Body(){
  return forgePart('ak47.body',({box,cyl,extrude,tubePath,torus,ball,inlay})=>{
    const S=STEEL,R=RUBBER,W=WOODF,SA=SATIN,f=falcon;
    // Cover and trunnions. Lower frame meets both grip and magazine well.
    box(f.black,LACQUER,0,.039,.018,.052,.038,.310,.004);
    box(f.ink,LACQUER,0,.071,.022,.047,.026,.285,.007);
    box(f.black,S,0,.016,-.047,.043,.016,.174,.003);
    box(f.wine,LACQUER,0,.012,-.091,.047,.014,.084,.002);
    box(f.gold,GILT,0,.008,-.091,.0475,.002,.080,.0008);
    box(f.black,S,0,.049,-.145,.045,.042,.033,.004);
    for(const x of [-.012,0,.012])box(x?f.gold:f.red,x?GILT:LACQUER,x,.085,.035,.0028,.003,.215,.0012);
    for(const s of [-1,1]){
      // Top enamel stops short of the moving bolt on the right.
      const start=s>0?.052:-.099;
      box(f.red,LACQUER,s*.023,.070,(.147+start)/2,.003,.015,.147-start,.001);
      box(f.gold,GILT,s*.024,.065,(.146+start)/2,.002,.002,.146-start,.0005);
      for(let i=0;i<3;i++)inlay(f.ink,LACQUER,s*24.7,[[80+i*13,67],[93+i*13,76],[102+i*13,76],[88+i*13,67]]);
      // A gilt raptor with a hooked beak. The feathers trail down the
      // receiver into the walnut stock, clear of the selector lever.
      box(f.wine,LACQUER,s*.026,.039,.017,.003,.033,.29,.0014);
      inlay(f.red,LACQUER,s*27.7,[[-125,25],[-115,46],[-78,54],[150,54],[110,33],[62,24]]);
      inlay(f.black,LACQUER,s*27.9,[[-121,30],[-106,42],[-69,49],[14,39],[42,45],[145,53],[106,40],[19,24],[-44,34]]);
      inlay(f.gold,GILT,s*28.1,[[-113,51],[-63,53],[-41,51],[-74,51],[-122,46]]);
      inlay(f.gold,GILT,s*28.1,[[-124,26],[-104,31],[-50,29],[-22,26],[-89,28]]);
      inlay(f.gold,GILT,s*28.1,[[-111,36],[-85,43],[-51,43],[-40,39],[-76,41]]);
      inlay(f.gold,GILT,s*28.1,[[-68,28],[-64,38],[-55,42],[-47,50],[-36,54],[-10,54],[-18,50],[9,49],[-2,44],[25,44],[-3,37],[7,32],[-22,33],[-13,26],[-39,31],[-48,38],[-58,35]]);
      inlay(f.ivory,LACQUER,s*28.3,[[-53,42],[-45,49],[-36,52],[-22,52],[-33,49],[-38,43],[-33,39]]);
      inlay(f.black,LACQUER,s*28.5,[[-57,49],[-46,46],[-25,50],[-36,39],[-45,36]]);
      inlay(f.fire,LIGHT,s*28.7,[[-49,44],[-34,46],[-41,40],[-46,40]]);
      inlay(f.ivory,LIGHT,s*28.9,[[-46,44],[-41,44],[-44,41]]);
      inlay(f.black,LACQUER,s*28.4,[[-57,39],[-61,37],[-59,40]]);
      inlay(f.wine,LACQUER,s*28.4,[[-34,37],[-20,42],[-6,42],[-23,38],[-12,35]]);
      inlay(f.gold,GILT,s*28.1,[[11,46],[29,50],[78,52],[62,48],[34,48]]);
      for(let i=0;i<4;i++){
        const z=31+26*i;
        inlay(f.gold,GILT,s*28.1,[[z-51,25],[z-27,34],[z-14,42],[z+14,47+i*2],[z-10,39],[z-7,38],[z-23,31]]);
        inlay(f.ivory,LACQUER,s*28.3,[[z-24,34],[z-14,41],[z+6,45+i*2],[z-11,40]]);
      }
      for(const z of [-.120,.146]){
        cyl(f.gold,GILT,s*.0275,.039,z,.0045,.0045,.003,'x',14);
        cyl(f.black,S,s*.029,.039,z,.0025,.0025,.001,'x',6);
      }
    }
    box(P.black,S,.026,.071,-.032,.002,.017,.074,.002);
    box(P.iron,SA,.0265,.083,-.092,.003,.006,.022,.001);
    // Long stamped selector on the right; matching pin on the left.
    cyl(P.iron,SA,.028,.043,.056,.009,.009,.004,'x',16);
    box(f.ink,LACQUER,.030,.049,.112,.0035,.009,.125,.0012,-.10);
    box(P.iron,SA,.032,.054,.174,.006,.013,.018,.002,0,-.12);
    cyl(f.black,S,-.028,.046,.127,.005,.005,.0035,'x',12);
    cyl(f.fire,LIGHT,-.0298,.046,.127,.002,.002,.001,'x',10);
    // Oil-finished walnut stock, steel heel plate, sling loop and palm swell.
    extrude(P.walnut,W,0,.041,[[.154,.066],[.180,.078],[.295,.049],[.325,.039],[.330,-.054],[.311,-.062],[.205,-.020],[.166,.004],[.151,.038]],.0045);
    for(const s of [-1,1]){
      extrude(f.wine,LACQUER,s*.025,.002,[[.181,.069],[.219,.060],[.304,.034],[.307,.004],[.250,.016],[.206,.031],[.174,.051]],.001);
      inlay(f.red,LACQUER,s*27.2,[[178,59],[192,65],[269,39],[303,30],[298,21],[243,31]]);
      for(let i=0;i<3;i++){
        const z=181+i*27;
        inlay(f.gold,GILT,s*27.4,[[z,61-i*7],[z+48,45-i*7],[z+65,29-i*7],[z+44,39-i*7],[z+20,42-i*7],[z+32,45-i*7]]);
      }
      cyl(f.gold,GILT,s*.027,.030,.267,.0105,.0105,.0032,'x',16);
      cyl(f.black,LACQUER,s*.0285,.030,.267,.007,.007,.0012,'x',12);
      inlay(f.fire,LIGHT,s*29.3,[[264,30],[267,35],[270,30],[267,25]]);
    }
    box(f.red,LACQUER,0,.075,.174,.043,.011,.018,.004);
    box(f.gold,GILT,0,.077,.167,.043,.011,.004,.001);
    box(f.ink,LACQUER,0,.067,.208,.036,.016,.079,.005,.25);
    box(f.gold,GILT,0,.074,.208,.008,.004,.069,.001,.25);
    box(P.iron,S,0,-.010,.331,.047,.102,.014,.004);
    box(P.blue,S,0,.031,.327,.044,.011,.013,.003);
    cyl(P.ash,S,0,-.010,.339,.015,.015,.004,'z',16);
    cyl(P.coal,S,0,-.010,.341,.007,.007,.002,'z',10);
    for(const s of [-1,1])for(const y of [-.042,.024])cyl(f.gold,GILT,s*.015,y,.338,.0032,.0032,.0025,'z',8);
    torus(P.iron,S,-.024,.029,.292,.015,.0038,0,half,0,22);
    // Angled walnut pistol grip with shellac ridges.
    extrude(P.walnut,W,0,.034,[[-.006,.012],[.031,.012],[.053,-.060],[.043,-.107],[.010,-.099],[-.010,-.035]],.004);
    extrude(P.oak,W,0,.037,[[.000,.003],[.021,.002],[.039,-.058],[.031,-.090],[.011,-.084],[-.001,-.031]],.0018);
    for(const s of [-1,1]){
      inlay(f.ink,LACQUER,s*21.2,[[1,-12],[22,-9],[41,-65],[32,-91],[15,-83],[1,-31]]);
      inlay(f.red,LACQUER,s*21.4,[[8,-20],[18,-13],[34,-70],[31,-82]]);
      for(let i=0;i<4;i++)box(f.gold,GILT,s*.0214,-.028-i*.014,.013+i*.004,.001,.0025,.019,.0007,.23);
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
      extrude(f.red,LACQUER,s*.031,.002,[[-.352,.055],[-.328,.061],[-.185,.061],[-.165,.048],[-.189,.041],[-.335,.041]],.001);
      inlay(f.black,LACQUER,s*33.2,[[-350,54],[-302,58],[-181,58],[-203,48],[-284,49]]);
      inlay(f.gold,GILT,s*33.4,[[-332,51],[-263,53],[-183,57],[-248,50],[-220,47],[-296,49]]);
      for(let i=0;i<4;i++){
        const z=-322+i*37;
        inlay(f.ink,LACQUER,s*28.3,[[z,70],[z+10,80],[z+36,80],[z+24,70]]);
        inlay(f.gold,GILT,s*28.5,[[z+5,72],[z+12,78],[z+24,78]]);
      }
    }
    box(f.red,LACQUER,0,.083,-.267,.041,.015,.136,.006);
    for(const z of [-.349,-.189]){
      box(f.ink,LACQUER,0,.057,z,.065,.072,.018,.006);
      box(f.gold,GILT,0,.057,z,.066,.073,.004,.002);
    }
    box(f.black,S,0,.068,-.150,.046,.031,.029,.005);
    box(f.gold,GILT,0,.068,-.152,.047,.032,.004,.0018);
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
    cyl(f.red,LACQUER,0,.048,-.542,.014,.014,.021,'z',20);
    cyl(f.gold,GILT,0,.048,-.548,.015,.015,.004,'z',20);
    cyl(f.ink,LACQUER,0,.048,-.564,.015,.015,.030,'z',20);
    box(P.black,S,0,.061,-.576,.016,.006,.014,.002);
    cyl(P.ash,S,0,.048,-.584,.013,.012,.008,'z',20);
    cyl(P.black,S,0,.048,-.588,.0075,.0075,.002,'z',16);
    box(P.bright,SA,0,.057,-.579,.020,.003,.006,.0008);
    // Retain the folded rear tangent and original front sight below the optic.
    box(P.coal,S,0,.086,-.109,.034,.012,.034,.002);
    box(P.iron,SA,0,.094,-.112,.020,.006,.027,.0012,0,.05);
    box(P.black,S,0,.098,-.100,.005,.0025,.004,.0004);
    // Compact variable-power prism: dovetail saddle, indexed focus ring,
    // red-coated ocular and matching thumb wheels. ADS uses the HUD glass.
    box(f.black,S,0,.088,-.009,.041,.010,.123,.002);
    for(const z of [-.043,.026]){
      box(f.ink,S,0,.094,z,.046,.013,.021,.003);
      for(const s of [-1,1]){
        cyl(f.gold,GILT,s*.022,.094,z,.004,.004,.004,'x',12);
        cyl(f.black,S,s*.024,.094,z,.002,.002,.001,'x',6);
      }
    }
    const axis=.116;
    cyl(f.red,LACQUER,0,axis,-.006,.019,.019,.117,'z',32);
    cyl(f.ink,LACQUER,0,axis,-.063,.021,.023,.020,'z',32);
    cyl(f.wine,LACQUER,0,axis,.044,.022,.021,.031,'z',32);
    for(const z of [-.044,.026]){
      cyl(f.black,S,0,axis,z,.021,.021,.013,'z',32);
      cyl(f.gold,GILT,0,axis,z+.004,.0214,.0214,.003,'z',32);
    }
    for(const [z,face] of [[-.074,-1],[.064,1]]){
      cyl(f.black,R,0,axis,z,.023,.023,.010,'z',32);
      cyl(f.gold,GILT,0,axis,z-face*.005,.0232,.0232,.0018,'z',32);
      torus(f.ink,S,0,axis,z+face*.005,.020,.003,0,0,0,32);
      torus(f.gold,GILT,0,axis,z+face*.005,.017,.0008,0,0,0,32);
      cyl(f.black,PRISM,0,axis,z+face*.005,.017,.017,.0008,'z',32);
    }
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      box(i%6?f.ink:f.gold,i%6?S:GILT,-.022*Math.sin(a),axis+.022*Math.cos(a),.046,.003,.003,.016,.0006,0,0,a);
    }
    for(const s of [-1,1]){
      cyl(f.black,S,s*.019,axis,-.009,.011,.011,.012,'x',24);
      cyl(f.gold,GILT,s*.025,axis,-.009,.009,.009,.003,'x',24);
      cyl(f.ink,LACQUER,s*.027,axis,-.009,.007,.007,.002,'x',24);
      inlay(f.fire,LIGHT,s*28.2,[[-14,114],[-9,120],[-4,114],[-9,117]]);
    }
    cyl(f.ink,LACQUER,0,.137,-.009,.011,.011,.008,'y',24);
    cyl(f.gold,GILT,0,.140,-.009,.0113,.0113,.0015,'y',24);
    box(f.fire,LIGHT,0,.141,-.009,.002,.001,.012,.0004);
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
    box(P.rubber,R,-.032,.037,-.188,.004,.012,.047,.002);
    for(let i=0;i<4;i++)box(P.slate,R,-.034,.037,-.205+i*.011,.0012,.008,.004,.0006);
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
    ball(falcon.gold,GILT,.059,.068,-.048,.0078,.5,1,1,10);
    for(let i=0;i<4;i++)box(P.coal,S,.032,.061,-.060+i*.010,.0012,.003,.004,.0004);
  });
}

function ak47Magazine(){
  return forgePart('ak47.magazine',({extrude,box,cyl,inlay})=>{
    const S=STEEL,f=falcon;
    extrude(P.ash,S,0,.030,[[-.066,.012],[-.121,.012],[-.126,-.036],[-.145,-.092],[-.174,-.146],[-.190,-.182],[-.146,-.193],[-.120,-.154],[-.096,-.100],[-.078,-.048],[-.068,-.012]],.0025);
    extrude(f.ink,LACQUER,0,.033,[[-.075,.002],[-.112,.002],[-.118,-.038],[-.136,-.090],[-.164,-.144],[-.176,-.175],[-.149,-.181],[-.126,-.148],[-.104,-.096],[-.087,-.045],[-.077,-.010]],.0012);
    box(P.blue,STEEL,0,.012,-.093,.028,.007,.045,.002);
    for(const s of [-1,1]){
      // Follow the magazine curve in the plane of the stamping.
      inlay(f.wine,LACQUER,s*17.9,[[-109,-6],[-115,-41],[-132,-88],[-173,-173],[-151,-179],[-131,-148],[-106,-88],[-88,-40],[-80,-6]]);
      inlay(f.red,LACQUER,s*18.1,[[-109,-15],[-116,-53],[-136,-99],[-168,-168],[-148,-152],[-119,-95],[-101,-40]]);
      inlay(f.gold,GILT,s*18.3,[[-109,-21],[-114,-55],[-131,-103],[-153,-152],[-127,-104],[-107,-51]]);
      for(let i=0;i<5;i++){
        const z=-90-8*i-i*i;
        const y=-21-26*i;
        inlay(f.gold,GILT,s*18.3,[[z-5,y],[z+2,y-12],[z-5-i,y-29],[z-7-i,y-11]]);
      }
      for(const [y,z] of [[-.022,-.087],[-.047,-.094],[-.072,-.103],[-.097,-.111]]){
        cyl(f.black,S,s*.0183,y,z,.0023,.0023,.001,'x',8);
      }
    }
    box(P.rubber,RUBBER,0,-.189,-.166,.039,.012,.060,.004,-.25);
    box(f.gold,GILT,0,-.182,-.168,.038,.004,.053,.001,-.25);
  });
}

export function makeLongArm(type){
  const asset=weaponModel(type);
  if(asset)return asset;
  const group=new T.Group();
  group.name=type;
  if(Object.hasOwn(rangeRigs,type))addRangeArm(group,type,forgePart);
  else if(type==='r99'){
    group.userData.finish='tide';
    group.add(r99Body(),r99Bolt(),r99Magazine());
  }else if(type==='ak47'){
    group.userData.finish='falcon';
    group.add(ak47Body(),ak47Bolt(),ak47Magazine());
  }else if(type==='smg')group.add(part('smg.body',smg),part('smg.magazine',magazine));
  else{
    const action=part('rifle.bolt',bolt);action.position.y=.025;
    group.add(part('rifle.body',rifle),action);
  }
  return group;
}
