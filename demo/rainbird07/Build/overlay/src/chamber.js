// A common set of four meshes for the bundled cabin and its fallback. Their
// pivot frames and station indices match the other equipment in the cabin.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const pi=Math.PI,turn=2*pi;
const iron=0x424848,oil=0x24292b,blue=0x363f40,steel=0x797e7b,rub=0x919088,
      khaki=0x595e51,black=0x101415,bronze=0x926231,ochre=0xc3843c;
const built=new Map();

function casting(){
  const xyz=[],rgb=[],normals=[];
  const v=new T.Vector3(),color=new T.Color(),transform=new T.Matrix4(),normal=new T.Matrix3();
  function add(g,tint,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    transform.makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z);
    normal.getNormalMatrix(transform);color.setHex(tint);
    const {position:p,normal:n}=g.attributes,ix=g.index;
    for(let k=0;k<(ix?ix.count:p.count);k++){
      const i=ix?ix.getX(k):k;
      v.fromBufferAttribute(p,i).applyMatrix4(transform);xyz.push(v.x,v.y,v.z);
      v.fromBufferAttribute(n,i).applyNormalMatrix(normal);normals.push(v.x,v.y,v.z);
      rgb.push(color.r,color.g,color.b);
    }
    g.dispose();
  }
  function box(x,y,z,w,h,d,tint,edge=0,angle=0){
    add(edge?new RoundedBoxGeometry(w,h,d,1,edge):new T.BoxGeometry(w,h,d),tint,x,y,z,0,0,angle);
  }
  function rod(x,y,z,r,length,tint,n=24,angle=pi/2){
    add(new T.CylinderGeometry(r,r,length,n),tint,x,y,z,angle);
  }
  // A revolved section, never a capped cylinder across the projectile path.
  function profile(points,tint,x=0,y=0){
    const path=points.map(([r,z])=>new T.Vector2(r,z));
    add(new T.LatheGeometry(path,64),tint,x,y,0,pi/2);
  }
  function ring(r,R,a,b,tint,x=0,y=0){
    const bevel=Math.min(.0025,(R-r)/3,(b-a)/3);
    profile([[r,a],[R,a],[R,b-bevel],[R-bevel,b],[r+bevel,b],[r,b-bevel],[r,a]],tint,x,y);
  }
  function stud(x,y,z,r=.012){
    rod(x,y,z,r*1.35,.006,oil,18);
    rod(x,y,z+.005,r,.011,steel,6);
    rod(x,y,z+.011,r*.38,.002,blue,6);
  }
  function solid(){
    const g=new T.BufferGeometry();
    for(const [name,data] of [['position',xyz],['normal',normals],['color',rgb]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,3));
    g.computeBoundingSphere();
    return g;
  }
  return {add,box,rod,profile,ring,stud,solid};
}

function cradle({ring,box,rod}){
  ring(.141,.239,-1.27,-.425,blue);
  for(const z of [-1.18,-.994,-.81,-.63,-.51])ring(.238,.272,z-.038,z+.02,iron);
  for(const s of [-1,1]){
    box(.212*s,.018,-.752,.08,.378,.62,khaki,.019);
    rod(.188*s,.118,-.745,.054,.906,steel);
    ring(.045,.073,-.95,-.62,oil,s*.188,.118);
  }
}
function receiver({add,ring,box,rod,stud,profile}){
  // The casting itself has an open extrusion. The plug at the far end lies
  // beyond even the long fallback cartridge at maximum recoil.
  const shell=new T.Shape();
  const contour=[[-.229,-.153],[-.229,.156],[-.172,.214],[.172,.214],
    [.229,.156],[.229,-.153],[.163,-.202],[-.163,-.202]];
  for(const [i,p] of contour.entries())i?shell.lineTo(...p):shell.moveTo(...p);
  shell.closePath();
  const hole=new T.Path();hole.absarc(0,0,.119,0,turn,false);shell.holes.push(hole);
  add(new T.ExtrudeGeometry(shell,{depth:.385,bevelThickness:.009,bevelSize:.011,
    bevelSegments:3,bevelEnabled:true,curveSegments:24}),iron,0,0,-.425);
  ring(.082,.136,-.83,-.38,oil);
  rod(0,0,-.816,.083,.012,0x050607,48);
  // Turned steel throat with a bright leading chamfer, a short burnished
  // shoulder, then a progressively darker lining. Radial steps remain open.
  ring(.106,.154,-.084,-.023,oil);
  ring(.103,.147,-.026,-.014,steel);
  ring(.101,.141,-.015,-.009,blue);
  ring(.099,.126,-.012,-.003,rub);
  ring(.100,.108,-.003,0,bronze);
  profile([[.101,0],[.094,-.004],[.086,-.015],[.081,-.031]],steel);
  profile([[.081,-.031],[.081,-.052],[.082,-.054],[.082,-.071]],blue);
  profile([[.082,-.071],[.081,-.075],[.081,-.128]],0x282825);
  profile([[.081,-.128],[.080,-.134],[.080,-.245]],0x171b1b);
  profile([[.080,-.245],[.079,-.312],[.079,-.74]],0x090c0d);
  for(const z of [-.045,-.08,-.128,-.204,-.332,-.461]){
    ring(.078,.083,z-.002,z,z>-.1?0x474a45:0x212625);
  }
  for(let i=0;i<12;i++){
    const a=(i+.5)*turn/12;
    rod(.133*Math.cos(a),.133*Math.sin(a),-.008,.006,.004,black,8);
  }
  // Separate rails frame the opening while the slide is parked underneath.
  for(const s of [-1,1]){
    box(.224*s,.017,-.244,.073,.283,.286,blue,.016);
    box(.206*s,.032,-.18,.089,.25,.235,khaki,.016);
    rod(.243*s,-.116,-.567,.035,.958,steel);
    for(let i=0;i<3;i++){
      const z=-.09-i*.132;
      rod(.243*s,-.116,z-.036,.062,.124,oil);
      ring(.035,.068,z-.011,z+.013,i?iron:bronze,.243*s,-.116);
    }
    box(.156*s,-.122,.007,.044,.529,.099,blue,.009);
    box(.157*s,-.124,.057,.032,.521,.012,iron,.004);
    box(.134*s,-.122,.046,.008,.513,.04,steel,.002);
    for(const y of [.091,-.16,-.341])stud(s*.158,y,.065,.009);
    for(const y of [.159,-.149])stud(s*.204,y,-.019,.014);
    // Extractor tips are inset in the rim. All points clear the cartridge lip.
    box(.111*s,0,-.001,.026,.047,.012,black,.004);
    box(.1*s,0,.005,.019,.032,.014,steel,.003);
    box(.099*s,0,.012,.012,.024,.003,bronze);
  }
  box(0,.171,-.263,.455,.126,.44,khaki,.028);
  for(let i=-2;i<=2;i++)box(.074*i,.231,-.269,.043,.012,.271,oil,.005);
  box(0,.183,-.026,.278,.061,.027,oil,.006);
  for(const s of [-1,1])stud(.119*s,.183,-.011,.009);
  box(0,-.397,.009,.357,.033,.113,blue,.006);
  for(let i=-3;i<=3;i++)box(.04*i,-.397,.066,.015,.024,.004,bronze,0,-.36);
  rod(-.204,.02,-.013,.032,.058,oil);
  ring(.019,.028,.016,.021,steel,-.204,.02);
}
function lever({box,rod,stud}){
  rod(.017,0,.006,.038,.072,oil);
  box(.055,0,.051,.112,.032,.024,steel,.008);
  box(.104,.122,.051,.03,.262,.029,iron,.008);
  rod(.104,.218,.051,.023,.141,0x582e1e,20,0);
  for(let i=0;i<6;i++)rod(.104,.158+i*.024,.051,.026,.019,0x974928,20,0);
  for(const y of [.145,.291])rod(.104,y,.051,.025,.008,oil,18,0);
  stud(.015,0,.045,.016);
}
function slide({box,rod,stud}){
  // A solid sliding block with a rectangular service plate. The face cannot
  // be mistaken for a second loading port when the block drops.
  box(0,0,.029,.253,.235,.063,blue,.01);
  box(0,.007,.063,.214,.158,.018,iron,.008);
  box(0,.012,.073,.14,.065,.01,oil,.003);
  box(0,.109,.022,.246,.009,.054,steel,.003);
  for(const s of [-1,1]){
    box(s*.117,0,.064,.012,.212,.008,steel,.002);
    for(const y of [-.052,.061])stud(.087*s,y,.075,.01);
  }
  for(let i=-3;i<=3;i++)box(i*.024,-.088,.063,.017,.008,.005,black);
  rod(0,-.05,.076,.013,.012,bronze,12);
}

const shapes={Station_fixed_0:cradle,Station_breech_0:receiver,Station_breech_1:lever,Station_breech_2:slide};
export function cannonGeometry(name){
  if(!Object.hasOwn(shapes,name))return;
  if(!built.has(name)){
    const b=casting();shapes[name](b);built.set(name,b.solid());
  }
  return built.get(name);
}
