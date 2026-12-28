// Stylised service pistol. Both the rack and the player's hands use the same model.
// Origin at the web of the grip, with the muzzle pointing along -Z.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const ink=0x172123,blue=0x384a50,steel=0x586c72,rim=0x91a29d;
const walnut=0x773c24,oak=0xaa6236,gold=0xeaa338,brass=0xffdd89;
const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.19});
const geometry={};
function part(id,draw){
  if(!geometry[id]){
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
    draw(box,cyl);
    geometry[id]=mergeGeometries(pieces);
    pieces.forEach(g=>g.dispose());
  }
  const mesh=new T.Mesh(geometry[id],metal);
  mesh.name='sidearm.'+id;
  return mesh;
}
export function makePistol(){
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
