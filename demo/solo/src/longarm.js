// Cabinet and first-person versions share the same geometry. +Z faces the
// shoulder; the rest position of the web of the right hand is at the origin.
import * as T from 'three';
import {weaponModel} from './weaponModel.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const ink=0x152329,steel=0x425553,edge=0x8ba79c,blue=0x293c43,brass=0xe1ae5b;
const dark=0x5b3022,wood=0x9d4e29,amber=0xcc7534,grain=0xf0a355;
const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.15});
const shapes=new Map();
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
export function makeLongArm(type){
  const asset=weaponModel(type);
  if(asset)return asset;
  const group=new T.Group();
  group.name=type;
  if(type==='smg')group.add(part('smg.body',smg),part('smg.magazine',magazine));
  else{
    const action=part('rifle.bolt',bolt);action.position.y=.025;
    group.add(part('rifle.body',rifle),action);
  }
  return group;
}
