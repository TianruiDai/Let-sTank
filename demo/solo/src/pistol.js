// Stylised service pistol. Both the rack and the player's hands use the same model.
// Origin at the web of the grip, with the muzzle pointing along -Z.
import * as T from 'three';
import {weaponModel} from './weaponModel.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const ink=0x172123,blue=0x384a50,steel=0x586c72,rim=0x91a29d;
const walnut=0x773c24,oak=0xaa6236,gold=0xeaa338,brass=0xffdd89;
const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.19});
const satin=new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.33});
const geometry={};
function part(id,draw,heavy=false){
  const key=heavy?'heavy.'+id:id;
  if(!geometry[key]){
    const pieces=[];
    const add=(geo,c,x,y,z,rx=0,ry=0,rz=0)=>{
      if(geo.index)geo=geo.toNonIndexed();
      geo.deleteAttribute('uv');
      geo.rotateX(rx);geo.rotateY(ry);geo.rotateZ(rz);geo.translate(x,y,z);
      const color=new T.Color(c),n=geo.attributes.position.count,data=new Float32Array(n*3);
      for(let i=0;i<n;i++)color.toArray(data,3*i);
      geo.setAttribute('color',new T.BufferAttribute(data,3));
      pieces.push(geo);
    };
    const box=(c,x,y,z,w,h,d,r=0,rx=0,ry=0,rz=0)=>
      add(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
    const cyl=(c,x,y,z,r,len,ry=0,n=12)=>add(new T.CylinderGeometry(r,r,len,n),c,x,y,z,Math.PI/2,ry);
    const prism=(c,front,rear,profile)=>{
      const shape=new T.Shape(profile.map(([x,y])=>new T.Vector2(x,y)));
      add(new T.ExtrudeGeometry(shape,{depth:rear-front,bevelEnabled:false}),c,0,0,front);
    };
    draw(box,cyl,prism);
    geometry[key]=mergeGeometries(pieces);
    pieces.forEach(g=>g.dispose());
  }
  const mesh=new T.Mesh(geometry[key],heavy?satin:metal);
  mesh.name='sidearm.'+id;
  return mesh;
}
export function makePistol(type='pistol'){
  const asset=weaponModel(type);
  if(asset)return asset;
  if(type==='pistol2')return heavyPistol();
  const group=new T.Group();
  group.name='sidearm';
  group.add(part('frame',(box,cyl)=>{
    // Web, receiver, trigger guard and the knurled hammer.
    box(ink,0,.001,-.046,.034,.022,.185,.005);
    box(blue,0,.002,-.039,.035,.018,.166,.004);
    box(steel,0,.009,-.05,.036,.003,.17);
    box(ink,0,-.052,.008,.032,.123,.050,.009,-.24);
    box(ink,0,-.012,.034,.030,.024,.048,.008,-.37);
    box(blue,0,.000,.040,.030,.011,.035,.004,.28);
    box(steel,0,.014,.043,.013,.033,.013,.004,.59);
    cyl(ink,0,.028,.052,.009,.015,Math.PI/2);
    for(let i=-2;i<=2;i++)box(steel,0,.028+i*.002,.060-Math.abs(i)*.0006,.015,.001,.002);
    box(ink,0,-.040,-.042,.016,.006,.057,.002,.03);
    box(ink,0,-.024,-.068,.015,.036,.006,.002,-.20);
    box(steel,0,-.022,-.036,.010,.027,.007,.002,-.26);
    box(blue,0,-.032,-.041,.011,.009,.013,.002,-.12);
    for(const side of [-1,1]){
      // Diamond-pattern walnut scales, fasteners, slide catch.
      box(walnut,side*.015,-.063,.011,.011,.089,.044,.005,-.24);
      box(oak,side*.018,-.063,.011,.007,.084,.037,.003,-.24);
      for(let n=-3;n<=3;n++){
        const y=n*.0082;
        for(const d of [-1,1])
          box(walnut,side*.0215,-.063+y,.011-y*.235,.0007,.002,.030,0,d*.56-.24);
      }
      for(const y of [-.034,.034]){
        cyl(ink,side*.021,-.063+y,.011-y*.235,.0045,.002,Math.PI/2);
        cyl(rim,side*.022,-.063+y,.011-y*.235,.0031,.0013,Math.PI/2);
      }
      cyl(rim,side*.017,-.008,-.020,.004,.003,Math.PI/2);
      box(ink,side*.019,.004,-.023,.005,.008,.044,.002);
      box(steel,side*.021,.005,-.023,.003,.005,.040,.001);
    }
    cyl(ink,0,.024,-.18,.012,.023);
    cyl(rim,0,.024,-.191,.009,.002);
    cyl(ink,0,.024,-.192,.0068,.001);
  }));
  group.add(part('slide',(box,cyl)=>{
    box(blue,0,.022,-.074,.035,.029,.225,.006);
    box(steel,0,.033,-.074,.026,.010,.221,.004);
    box(ink,0,.039,-.145,.009,.003,.075);
    box(ink,0,.030,-.064,.031,.017,.040,.003);
    cyl(rim,.002,.026,-.064,.013,.034);
    box(ink,0,.028,.034,.034,.017,.011,.004);
    for(const side of [-1,1]){
      box(rim,side*.0167,.030,-.079,.0018,.002,.198);
      for(let i=0;i<8;i++)
        box(ink,side*.0177,.022,.030-i*.0048,.002,.020,.0028,0,.20);
      box(ink,side*.016,.0182,-.144,.0036,.003,.057);
      box(gold,side*.0181,.021,-.107,.001,.006,.009);
      // Rear notch. The paired dots bracket a single bead on the front post.
      box(ink,side*.010,.041,.018,.012,.014,.012,.0015);
      cyl(brass,side*.009,.044,.024,.0025,.0015);
    }
    box(ink,0,.041,-.173,.007,.014,.009,.0015);
    cyl(gold,0,.044,-.168,.0027,.0015);
  }));
  group.add(part('magazine',(box)=>{
    box(blue,0,-.070,.012,.025,.081,.035,.002,-.24);
    box(ink,0,-.113,.023,.038,.011,.05,.003,-.24);
    box(steel,0,-.115,.024,.039,.003,.049,0,-.24);
  }));
  return group;
}

// Sandbox bonus sidearm. A fixed, faceted silver barrel sits in front of the
// moving slide. All three meshes keep the service pistol's animation pivots.
const nickel=0xc4d1d2,chrome=0xe7efea,gunmetal=0x576575,graphite=0x293340;
const rubber=0x171c26,red=0xff582d;
function heavyPistol(){
  const group=new T.Group();
  group.name='sidearm.heavy';
  group.add(part('frame',(box,cyl,prism)=>{
    box(graphite,0,.002,-.065,.043,.024,.229,.005);
    box(nickel,0,.001,-.065,.044,.018,.229,.004);
    box(gunmetal,0,-.007,-.147,.041,.014,.084,.005);
    // Front octagon with angled shoulders, interrupted sight rib, dark bore.
    prism(nickel,-.234,-.068,[[-.023,.010],[-.023,.032],[-.012,.049],[.012,.049],
      [.023,.032],[.023,.010],[.014,.002],[-.014,.002]]);
    cyl(graphite,0,.028,-.235,.017,.003,0,18);
    cyl(chrome,0,.028,-.237,.012,.002,0,18);
    cyl(rubber,0,.028,-.238,.009,.001,0,18);
    cyl(gunmetal,0,.007,-.235,.006,.003);
    box(gunmetal,0,.050,-.146,.022,.003,.144);
    for(let i=0;i<10;i++)box(chrome,0,.052,-.082-i*.014,.022,.003,.009);
    box(graphite,0,.055,-.223,.008,.015,.009,.0015);
    cyl(red,0,.059,-.217,.003,.002);
    box(rubber,0,.027,-.048,.036,.033,.048,.006);
    cyl(gunmetal,0,.030,-.047,.016,.044);
    // Dark beavertail, checkered backstrap and a broad square guard.
    box(graphite,0,-.052,.008,.039,.138,.059,.009,-.225);
    box(rubber,0,-.067,.013,.044,.106,.058,.009,-.225);
    box(nickel,0,-.009,.043,.04,.019,.044,.006,.31);
    box(gunmetal,0,.008,.048,.019,.037,.019,.004,.54);
    cyl(graphite,0,.027,.058,.011,.018,Math.PI/2);
    cyl(nickel,0,.027,.058,.005,.019,Math.PI/2);
    for(let i=-3;i<=3;i++){
      box(graphite,0,-.071+i*.01,.044-i*.00225,.028,.004,.004,0,-.225);
      box(nickel,0,.027+i*.002,.069-Math.abs(i)*.0006,.017,.001,.002);
    }
    box(gunmetal,0,-.048,-.051,.021,.009,.065,.003,.085);
    box(nickel,0,-.028,-.081,.021,.044,.01,.003,-.11);
    box(graphite,0,-.022,-.043,.012,.031,.009,.002,.14);
    box(steel,0,-.037,-.046,.013,.008,.014,.002,.34);
    for(const d of [-1,1]){
      box(chrome,d*.022,.031,-.149,.0026,.002,.161);
      box(gunmetal,d*.023,.024,-.157,.001,.004,.123);
      for(let j=0;j<5;j++)box(graphite,d*.022,.003,-.166+j*.012,.003,.009,.006);
      box(graphite,d*.021,-.066,.012,.008,.094,.049,.004,-.225);
      for(let j=-4;j<=4;j++)box(rubber,d*.025,-.067+j*.009,.012-j*.002,.002,.004,.038,.0007,-.22);
      // A small raised brass lozenge on each grip.
      cyl(gold,d*.026,-.059,.011,.011,.003,Math.PI/2,8);
      cyl(ink,d*.028,-.059,.011,.008,.002,Math.PI/2,8);
      box(brass,d*.029,-.059,.011,.002,.007,.007,0,Math.PI/4);
      cyl(chrome,d*.026,-.098,.019,.004,.002,Math.PI/2);
      box(graphite,d*.023,.002,-.033,.004,.009,.043,.002);
      box(gunmetal,d*.026,.004,-.03,.003,.005,.023);
      cyl(graphite,d*.022,-.009,-.021,.005,.006,Math.PI/2);
    }
  },true));
  group.add(part('slide',(box,cyl,prism)=>{
    prism(gunmetal,-.068,.047,[[-.024,.011],[-.024,.034],[-.013,.048],[.013,.048],[.024,.034],[.024,.011]]);
    box(nickel,0,.031,-.030,.045,.018,.036,.003);
    box(graphite,0,.043,-.043,.029,.012,.046,.003);
    box(chrome,0,.045,-.045,.025,.011,.037,.002);
    box(graphite,0,.046,.022,.041,.007,.035,.002);
    box(ink,0,.026,.048,.027,.022,.004,.002);
    cyl(gunmetal,0,.026,.051,.009,.004);
    cyl(nickel,0,.026,.054,.004,.002);
    for(const d of [-1,1]){
      box(nickel,d*.023,.022,-.01,.003,.022,.108,.001);
      box(chrome,d*.019,.041,-.011,.002,.015,.103,0,0,0,d*.66);
      for(let j=0;j<7;j++)box(graphite,d*.025,.023,.039-j*.006,.002,.022,.003,0,-.24);
      cyl(rubber,d*.026,.035,.028,.008,.003,Math.PI/2);
      box(graphite,d*.029,.035,.023,.005,.009,.024,.002,-.22);
      cyl(red,d*.028,.033,.008,.0025,.002,Math.PI/2);
      box(rubber,d*.012,.055,.035,.014,.016,.012,.002);
      cyl(brass,d*.011,.059,.042,.0026,.0015);
    }
  },true));
  group.add(part('magazine',box=>{
    box(gunmetal,0,-.072,.014,.035,.104,.046,.003,-.225);
    box(rubber,0,-.125,.027,.048,.013,.059,.004,-.225);
    box(nickel,0,-.131,.028,.046,.004,.056,.001,-.225);
  },true));
  return group;
}
