// Turret controls and radio. Each assembly is authored in its own front-facing coordinates.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {ammoName} from './sim.js';

const black=0x172327,dark=0x344440,olive=0x75894c,edge=0xaeba69,
  gold=0xf5ba47,ivory=0xffefb4,rust=0xdc5329,metal=0x788789,teal=0x32797f;
const canvasMat=(w,h,paint)=>{
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const ctx=c.getContext('2d');
  const mat=new T.MeshBasicMaterial({map:tex});
  mat.set=(...a)=>{paint(ctx,...a);tex.needsUpdate=true;};
  mat.set();return mat;
};
function dialTexture(){
  return canvasMat(256,256,c=>{
    c.fillStyle='#142627';c.fillRect(0,0,256,256);
    c.translate(128,128);
    for(let i=0;i<31;i++){
      c.save();c.rotate(-2.48+i*.165);
      c.fillStyle=i>25?'#f17942':'#ffefb4';
      c.fillRect(-2,-111,i%5?3:6,i%5?11:20);c.restore();
    }
    c.fillStyle='#f9deb4';c.textAlign='center';c.font='bold 21px monospace';c.fillText('TEMP',0,69);
  });
}
function textPanel(w,h,color,ink,caption=''){
  const width=Math.round(w/h*120);
  return canvasMat(width,120,(c,title=caption)=>{
    c.fillStyle=color;c.fillRect(0,0,width,120);
    c.fillStyle=ink;c.font='900 74px "Microsoft YaHei",sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillText(title,width/2,65,width-26);
  });
}
export function buildEquipment(root,add){
  const palette=new Map(),geos=new Map();
  const paint=c=>{
    if(c?.isMaterial)return c;
    if(!palette.has(c))palette.set(c,new T.MeshStandardMaterial({color:c,flatShading:true,roughness:.78}));
    return palette.get(c);
  };
  const geo=(key,create)=>{if(!geos.has(key))geos.set(key,create());return geos.get(key);};
  function group(parent,x,y,z,angle=0){
    const g=new T.Group();parent.add(g);g.position.set(x,y,z);g.rotation.y=angle;return g;
  }
  function solid(p,g,c,x,y,z){
    const m=new T.Mesh(g,paint(c));m.position.set(x,y,z);p.add(m);return m;
  }
  function box(p,c,x,y,z,w,h,d){
    const b=solid(p,geo('box',()=>new T.BoxGeometry()),c,x,y,z);b.scale.set(w,h,d);return b;
  }
  function disc(p,c,x,y,z,r,d,n=20){
    const b=solid(p,geo(n,()=>new T.CylinderGeometry(1,1,1,n)),c,x,y,z);
    b.scale.set(r,d,r);b.rotation.x=Math.PI/2;return b;
  }
  function ring(p,c,x,y,z,r,t){
    const b=solid(p,geo('ring'+r+'-'+t,()=>new T.TorusGeometry(r,t,6,28)),c,x,y,z);return b;
  }
  function panel(p,x,y,z,w,h,t,color='#202923',ink='#fff5c7'){
    box(p,black,x,y,z,w+.024,h+.024,.018);
    const mat=textPanel(w,h,color,ink,t);
    const b=solid(p,geo('plane',()=>new T.PlaneGeometry()),mat,x,y,z+.011);b.scale.set(w,h,1);return mat;
  }
  function cable(p,points,width=.019){
    const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
    solid(p,new T.TubeGeometry(path,24,width,6,false),black,0,0,0);
  }
  function hardware(p,w,h,z){
    for(const k of [-1,1])for(const l of [-1,1])disc(p,metal,k*w*.46,l*h*.41,z,.023,.026,6);
  }
  function rotary(p,x,y,z,r,c){
    const g=group(p,x,y,z);
    disc(g,black,0,0,0,r*1.19,.045);
    disc(g,c,0,0,.046,r,.092,12);
    disc(g,black,0,0,.096,r*.82,.011);
    box(g,ivory,0,r*.63,.107,.019,r*.64,.012);
    return g;
  }
  function wheel(p,x,y,z){
    const g=group(p,x,y,z);ring(g,black,0,0,0,.188,.025);
    for(let j=0;j<3;j++){
      const spoke=group(g,0,0,0);spoke.rotation.z=Math.PI*2*j/3;
      box(spoke,metal,0,.086,0,.044,.17,.031);
    }
    disc(g,gold,0,0,.005,.048,.075,8);disc(g,dark,.182,0,.049,.027,.10);
    disc(g,gold,.182,0,.11,.04,.09,8);
    return g;
  }
  function light(p,x,y,z){
    const m=new T.MeshBasicMaterial({color:0xffcc55});
    disc(p,black,x,y,z,.035,.054);disc(p,m,x,y,z+.034,.025,.025);return m;
  }
  // +X wall, sight looks down local -Z.
  const right=group(root,1.77,0,-.4,-Math.PI/2);
  const frame=group(right,0,.825,0);
  add('gun',frame);
  box(frame,dark,0,-.03,-.02,1.80,.79,.30);
  box(frame,olive,0,0,.123,1.72,.74,.095);
  hardware(frame,1.74,.78,.186);
  for(let j=0;j<10;j++)box(frame,black,(j-4.5)*.044,-.208,.178,.022,.15,.02);
  for(const k of [-1,1]){
    box(frame,dark,k*.58,-.595,0,.16,.44,.32);
    box(frame,metal,k*.58,-.78,0,.32,.086,.40);
    cable(frame,[[k*.68,-.22,.15],[k*.80,-.51,.09],[k*.40,-.69,.10],[k*.21,-.81,0]]);
    box(frame,black,k*.49,.08,.194,.51,.48,.05);
    for(let j=0;j<=20;j++){
      const a=-2.38+j*.238;
      box(frame,j===10?gold:ivory,k*.49+.219*Math.sin(a),.08+.219*Math.cos(a),.223,.008,.028,.014).rotation.z=-a;
    }
  }
  const leftWheel=wheel(right,-.49,.90,.30),rightWheel=wheel(right,.49,.90,.30);
  add('elevate',leftWheel);add('traverse',rightWheel);
  panel(frame,-.49,-.246,.184,.45,.094,'俯 仰');
  panel(frame,.49,-.246,.184,.45,.094,'回 转');
  panel(frame,0,.293,.18,.39,.085,'75  MM');
  const gunDisplay=panel(frame,0,.171,.181,.40,.092,'','#034236','#ffde75');
  const fire=group(right,0,.812,.23);
  disc(fire,black,0,0,0,.10,.08);disc(fire,rust,0,0,.07,.074,.08);
  add('fire',fire);
  const gunState=light(frame,.155,.004,.195);
  const sight=group(right,0,1.534,.10);add('scope',sight);
  for(const side of [-1,1]){
    box(sight,metal,side*.295,-.151,-.019,.086,.55,.18);
    disc(sight,black,side*.296,0,.091,.073,.091,8);
    disc(sight,gold,side*.296,0,.140,.049,.02,6);
    box(sight,olive,side*.296,-.298,.018,.165,.122,.21);
  }
  for(const [z,r,t,c] of [[0,.304,.038,olive],[.06,.308,.034,metal],[.113,.296,.043,black],[.18,.289,.038,dark],[.208,.278,.033,black]])ring(sight,c,0,0,z,r,t);
  const glass=group(sight,0,0,.209);
  for(const k of [-1,1])box(glass,black,k*.138,0,0,.222,.003,.004);
  box(glass,black,0,-.135,0,.003,.23,.004);
  for(let j=-6;j<=6;j++)if(j)box(glass,black,j*.034,0,0,.002,j%2?.013:.024,.004);
  for(let j=1;j<=6;j++)box(glass,black,0,-.029*j,0,j%2?.023:.044,.002,.004);
  disc(glass,rust,0,0,0,.005,.005);
  // A sealed storage box opposite the tank repair kit.
  const locker=group(root,1.74,.64,1.30,-Math.PI/2);
  box(locker,dark,0,0,0,1.38,1.17,.40);
  box(locker,olive,0,0,.18,1.28,1.05,.10);
  for(const k of [-1,1])box(locker,0x62422d,k*.42,0,.245,.085,1.16,.06);
  panel(locker,0,.13,.25,.59,.155,'车 载 物 资');
  for(const k of [-1,1]){
    box(locker,metal,k*.20,-.142,.26,.044,.096,.123);
    box(locker,gold,k*.42,0,.294,.144,.113,.049);
  }
  box(locker,black,0,-.142,.339,.44,.06,.056);
  // Rear radio shelf faces toward -Z.
  const rear=group(root,0,0,3.075,Math.PI);
  const shelf=group(rear,0,.68,-.06);
  box(shelf,olive,0,0,0,2.87,.143,.65);box(shelf,gold,0,0,.324,2.86,.026,.02);
  for(const k of [-1,1]){
    box(shelf,dark,k*1.17,-.33,0,.16,.68,.51);
    cable(shelf,[[k*1.1,0,.18],[k*.9,-.45,.22],[k*.46,-.35,.18],[0,0,.18]],.035);
  }
  const radio=group(rear,0,1.031,0);
  add('radio',radio);
  box(radio,dark,0,0,0,1.99,.555,.319);
  box(radio,olive,0,0,.152,1.94,.506,.094);
  hardware(radio,1.96,.51,.21);
  disc(radio,black,-.659,0,.213,.22,.036);
  for(let j=-5;j<=5;j++)box(radio,metal,-.659,j*.032,.241,2*Math.sqrt(.035-j*j*.001024),.014,.03);
  panel(radio,-.205,.171,.21,.36,.067,'BC - 603');
  const station=panel(radio,-.207,.037,.224,.344,.148,'','#f9d780','#24372b');
  panel(radio,-.207,-.135,.205,.336,.079,'车 载 电 台');
  const channel=rotary(radio,.144,.039,.222,.124,metal);add('channel',channel);
  panel(radio,.144,-.157,.205,.245,.066,'调 频');
  const power=rotary(radio,.402,.024,.222,.077,rust);add('power',power);
  panel(radio,.402,-.157,.205,.176,.066,'电 源');
  const led=light(radio,.402,.167,.213);
  const mic=group(radio,.71,0,.27);add('mic',mic);
  box(mic,black,0,0,0,.239,.37,.147);box(mic,metal,0,.045,.075,.194,.208,.038);
  for(let i=-2;i<=2;i++)box(mic,black,0,.047+i*.031,.098,.152,.017,.015);
  box(mic,gold,-.124,0,0,.033,.126,.097);
  cable(rear,[[.71,.874,.279],[.845,.57,.36],[1.21,.506,.323],[1.28,1.037,.03],[.99,1.11,0]]);
  const view=group(rear,0,1.375,.02);add('observe',view);
  box(view,dark,0,0,0,1.33,.105,.196);
  panel(view,0,0,.103,.625,.088,'车 长 观 察 镜');
  for(const i of [-1,1])disc(view,gold,i*.578,0,.103,.029,.03,8);
  const clock=group(rear,1.29,1.1,0);disc(clock,dark,0,0,.016,.164,.24);
  solid(clock,new T.CircleGeometry(.14,24),dialTexture(),0,0,.138);
  const needle=group(clock,0,0,.15);box(needle,rust,0,.05,0,.014,.117,.01);

  // Combine static pieces within a logical part. Keep controls as independent ray targets.
  function batch(g){
    const byColor=new Map();
    for(const child of g.children.slice()){
      if(child.isGroup)batch(child);
      if(!child.isMesh||child.userData.interact||child.material.map)continue;
      const entries=byColor.get(child.material)||[];
      entries.push(child);byColor.set(child.material,entries);
    }
    for(const [mat,arr] of byColor){
      if(arr.length<2)continue;
      const parts=arr.map(m=>{
        m.updateMatrix();const piece=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
        piece.applyMatrix4(m.matrix);g.remove(m);return piece;
      });
      const mesh=new T.Mesh(mergeGeometries(parts),mat);g.add(mesh);parts.forEach(p=>p.dispose());
    }
  }
  for(const group of [right,locker,rear])batch(group);
  // Let the clear aperture of each optical instrument receive mouse clicks too.
  const lens=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
  const aperture=new T.Mesh(new T.CircleGeometry(.26,32),lens);glass.add(aperture);
  const viewer=new T.Mesh(new T.PlaneGeometry(1.26,.36),lens);
  viewer.position.set(0,.24,.08);view.add(viewer);
  let chan=null,last=null;
  return (s,dt)=>{
    leftWheel.rotation.z=s.pitch*7;rightWheel.rotation.z=-s.turret*1.7;
    sight.position.z=.1+s.recoil*.065;fire.position.z=.23-s.recoil*.05;
    const status=s.loaded?ammoName(s.round):s.work==='load'?'装填中':'空 膛';
    if(last!==status){last=status;gunDisplay.set(status);}
    gunState.color.setHex(s.loaded?0x94ff7f:0xff7551);
    if(s.channel!==chan){chan=s.channel;station.set('CH   0'+chan);}
    power.rotation.z=s.radio?-.74:.78;
    led.color.setHex(s.transmit?0xff5c30:s.radio?0x95f08d:0x381e18);
    channel.rotation.z=2.3-s.channel*.52;
    needle.rotation.z=.84-s.rpm*.00071;
    mic.rotation.z=s.transmit?-.35:.105;
    mic.position.z=s.transmit?.38:.27;
  };
}
