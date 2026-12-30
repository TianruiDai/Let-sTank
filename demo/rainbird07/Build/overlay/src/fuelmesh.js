import {portable} from './models.js';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {canSockets,fillPoint,onRack} from './fuel.js';

const ink=0x15201f,olive=0x768434,leaf=0xa7af52,deep=0x39492e,slate=0x455f58;
const nickel=0x98aea5,brass=0xda8622,gold=0xffbf44,ivory=0xffefbf,red=0xdf4e22;
const enamel=new T.MeshStandardMaterial({vertexColors:true,metalness:.12,roughness:.68});
const cache=new Map(),half=Math.PI*.5;

// Bake the paint into a single mesh for each movable or selectable piece.
function part(name,build){
  if(!cache.has(name)){
    const components=[];
    function paint(shape,color,x,y,z,rz=0,rx=0){
      const g=shape.index?shape.toNonIndexed():shape;
      g.deleteAttribute('uv');
      g.rotateZ(rz).rotateX(rx).translate(x,y,z);
      const tint=new T.Color(color),colors=new Float32Array(3*g.attributes.position.count);
      for(let j=0;j<colors.length;j+=3)tint.toArray(colors,j);
      g.setAttribute('color',new T.BufferAttribute(colors,3));components.push(g);
    }
    function box(c,x,y,z,w,h,d,r=0,rz=0,rx=0){
      paint(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z,rz,rx);
    }
    function disc(c,x,y,z,r,d,n=20,rx=half,rz=0){
      paint(new T.CylinderGeometry(r,r,d,n),c,x,y,z,rz,rx);
    }
    function drop(x,y,z,size,c){
      const shape=new T.Shape();
      shape.moveTo(0,1);
      shape.lineTo(-.53,.07);
      shape.absarc(0,-.23,.61,2.63,Math.PI*2+.51,false);
      shape.lineTo(0,1);
      paint(new T.ShapeGeometry(shape,7).scale(size,size,size),c,x,y,z);
    }
    build(box,disc,drop);
    cache.set(name,mergeGeometries(components));
    for(const g of components)g.dispose();
  }
  const obj=new T.Mesh(cache.get(name),enamel);obj.name=name;return obj;
}

// Ground, grip and spout pivots are shared by the two wall mounts, deck
// drops and the hand rig. The spout points up and to the left.
export function makeCan(id='canA'){
  const asset=portable(id);
  if(asset)return asset;
  const can=new T.Group();
  can.add(part('can.body',(box,disc,drop)=>{
    box(olive,0,.146,0,.228,.29,.14,.022);
    box(deep,0,.01,0,.233,.02,.145,.007);
    box(leaf,0,.022,0,.23,.009,.144,.004);
    box(deep,0,.268,0,.231,.015,.144,.005);
    box(gold,0,.26,0,.23,.013,.142,.004);
    for(const side of [-1,1]){
      for(const dir of [-1,1]){
        box(deep,0,.144,side*.068,.018,.25,.008,.003,dir*.727);
        box(leaf,0,.144,side*.071,.012,.248,.008,.002,dir*.727);
      }
      box(deep,0,.144,side*.074,.087,.073,.009,.005);
      box(olive,0,.144,side*.078,.075,.061,.005,.002);
      box(ink,0,.222,side*.07,.089,.041,.004,.002);
    }
    // Tank capacity is intentionally absent. The stencil denotes the can size.
    for(const x of [-.024,0]){
      for(const y of [.21,.234])box(ivory,x,y,.073,.017,.004,.002);
      if(x){
        box(ivory,x,.222,.073,.017,.004,.002);
        for(const i of [-1,1])box(ivory,x+.0065*i,.222+.006*i,.073,.004,.012,.002);
      }else{
        for(const i of [-1,1])box(ivory,x+.0065*i,.222,.073,.004,.024,.002);
      }
    }
    box(ivory,.022,.222,.073,.005,.027,.002);
    box(ivory,.028,.21,.073,.014,.004,.002);
    drop(0,.142,.082,.027,gold);
    box(deep,.021,.291,0,.166,.013,.092,.006);
    for(const i of [-1,0,1]){
      box(olive,.023,.35,i*.031,.15,.019,.02,.007);
      for(const side of [-1,1])box(olive,.023+side*.067,.318,i*.031,.02,.074,.02,.006,side*.23);
    }
    const nozzle=(c,t,r,h)=>disc(c,-.099+.438*t,.345-.899*t,0,r,h,14,0,.454);
    nozzle(deep,.05,.033,.037);nozzle(nickel,.028,.028,.038);
    nozzle(brass,.007,.03,.013);nozzle(ink,0,.022,.003);
  }));
  can.add(part('can.cap',(box,disc)=>{
    disc(red,-.101,.35,0,.033,.015,12,0,.454);
    box(brass,-.105,.359,0,.076,.012,.015,.002,.454);
    box(gold,-.107,.363,0,.059,.008,.009,.002,.454);
  }));
  return can;
}

function plaque(parent,text,x,y,z,w,h){
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=96;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#102438';ctx.fillRect(0,0,384,96);
  ctx.lineWidth=4;ctx.strokeStyle='#6995af';ctx.strokeRect(5,5,374,86);
  ctx.fillStyle='#cdeeff';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='900 64px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';
  ctx.fillText(text,192,48,340);
  const art=new T.CanvasTexture(canvas);art.colorSpace=T.SRGBColorSpace;art.anisotropy=4;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:art}));
  mesh.position.set(x,y,z);parent.add(mesh);
}

export function buildFuelStation(tower,add){
  const rack=new T.Group(),a=canSockets.canA,b=canSockets.canB;
  tower.add(rack);rack.rotation.y=Math.PI;
  rack.position.set((a.x+b.x)*.5,a.y,a.z);add('canRack',rack);
  rack.add(part('fuel.cradle',(box,disc)=>{
    box(ink,0,.179,-.097,.567,.413,.037,.012);
    box(slate,0,.18,-.086,.552,.388,.025,.009);
    box(slate,0,-.017,0,.563,.034,.207,.006);
    box(ink,0,.006,.094,.563,.053,.019);
    box(brass,0,.028,.106,.56,.009,.006);
    for(const side of [-1,1]){
      box(ink,.14*side,.174,-.072,.226,.304,.011,.005);
      for(const h of [.06,.157,.255])box(slate,.14*side,h,-.057,.20,.021,.02,.004);
      box(slate,.272*side,.18,0,.018,.37,.18,.006);
      for(const x of [.035,.246])disc(nickel,side*x,.005,.106,.008,.012,6);
    }
    box(deep,0,.145,0,.021,.32,.185,.005);
    box(ink,0,.392,-.054,.56,.058,.128,.008);
    for(const x of [-.26,-.03,.03,.26])disc(nickel,x,.393,.012,.008,.009,6);
  }));
  const cans=[];
  for(const [id,anchor] of Object.entries(canSockets)){
    const x=rack.position.x-anchor.x;
    const item=makeCan(id);
    item.position.set(x,0,0);rack.add(item);add(id,item);
    plaque(rack,id==='canA'?'油桶 A':'油桶 B',x,.392,.011,.169,.046);
    const lamp=new T.Mesh(new T.CircleGeometry(.01,12),new T.MeshBasicMaterial());
    lamp.position.set(x,.006,.106);rack.add(lamp);
    cans.push({id,item,lamp});
  }

  const filler=new T.Group();
  filler.position.copy(fillPoint);filler.rotation.y=Math.PI;
  tower.add(filler);add('filler',filler);
  filler.add(part('fuel.tube',(box,disc)=>{
    box(ink,0,-.008,-.133,.231,.395,.058,.018);
    box(slate,0,-.014,-.112,.214,.372,.046,.009);
    disc(deep,0,-.131,-.061,.068,.17,16,0);
    disc(ink,0,-.196,-.061,.077,.024,16,0);
    box(slate,0,-.188,-.038,.233,.076,.16,.008);
    disc(deep,0,-.055,-.052,.091,.116,20,half-.66);
    for(const x of [-.087,.087])disc(nickel,x,.139,-.088,.01,.014,6);
  }));
  plaque(filler,'加油口',0,-.188,.043,.216,.064);
  const throat=new T.Group();
  throat.rotation.x=-.67;filler.add(throat);
  throat.add(part('fuel.inlet',(box,disc)=>{
    disc(ink,0,0,-.03,.13,.038);
    disc(brass,0,0,-.009,.122,.013);
    disc(gold,0,0,-.002,.112,.011);
    disc(ink,0,0,.003,.087,.009);
    for(let j=0;j<8;j++){
      const t=.39+j*Math.PI/4;
      disc(ink,.102*Math.sin(t),.102*Math.cos(t),.007,.009,.009,6);
    }
    box(nickel,0,.097,.022,.124,.025,.031,.004);
  }));
  const lid=new T.Group();
  lid.position.set(0,.097,.02);throat.add(lid);
  lid.add(part('fuel.lid',(box,disc,drop)=>{
    disc(ink,0,-.097,0,.091,.021);
    disc(red,0,-.097,.013,.086,.014);
    disc(ink,0,-.097,.022,.057,.008);
    drop(0,-.096,.027,.044,ivory);
    box(ink,0,-.01,.013,.078,.028,.033,.004);
    box(brass,0,-.186,.017,.063,.021,.026,.004);
    box(gold,0,-.187,.033,.061,.011,.008,.003);
  }));
  const ripple=new T.Mesh(new T.RingGeometry(.038,.043,24),new T.MeshBasicMaterial({color:gold}));
  ripple.position.z=.010;throat.add(ripple);
  return (s,dt=1/60)=>{
    for(const {id,item,lamp} of cans){
      item.visible=onRack(s,id);
      lamp.material.color.setHex(!item.visible?0x25312a:s.cans[id]>0?0xace089:0xff8443);
    }
    const pouring=s.work==='refuel';
    lid.rotation.x=T.MathUtils.damp(lid.rotation.x,pouring?-2.12:0,21,dt);
    ripple.visible=pouring;
    if(pouring)ripple.scale.setScalar(.25+1.52*((s.time*4)%1));
  };
}
