// Bow controls share a local frame with the seated gloves (0.71 m/unit).
import * as T from 'three';
import {Enamel} from './enamel.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const pi=Math.PI, tau=pi*2;
const green=0x788957, light=0x9dad6d, olive=0x53633f, forest=0x394933;
const gun=0x394d4b, iron=0x62736a, steel=0x9caa94, black=0x212e2c, rubber=0x302d26;
const brass=0xd79a47, gold=0xffce71, red=0xe55634, brown=0x894426, leather=0xc77738;
const make=(x,y,z)=>new T.Vector3(x,y,z);

// Bake all rigid assemblies by interaction target so a whole grip or a panel
// can be highlighted without changing the colour of the other instruments.
function assembly(add){
  const parts=new Map(), registrations=[];
  function group(parent,x=0,y=0,z=0,id){
    const obj=new T.Group();obj.position.set(x,y,z);parent.add(obj);
    if(id){obj.name='front.'+id;registrations.push([id,obj]);}
    return obj;
  }
  function push(obj,shape,color,x,y,z,rx=0,ry=0,rz=0){
    if(shape.index)shape=shape.toNonIndexed();
    shape.deleteAttribute('uv');
    shape.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)));
    shape.translate(x,y,z);
    const colors=new Float32Array(shape.attributes.position.count*3);
    const c=new T.Color(color);
    for(let i=0;i<colors.length;i+=3)c.toArray(colors,i);
    shape.setAttribute('color',new T.BufferAttribute(colors,3));
    if(!parts.has(obj))parts.set(obj,[]);
    parts.get(obj).push(shape);
  }
  function box(g,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    push(g,new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
  }
  function cyl(g,c,x,y,z,r,h,n=12,axis='z',r0=r){
    push(g,new T.CylinderGeometry(r,r0,h,n),c,x,y,z,axis==='z'?pi/2:0,0,axis==='x'?-pi/2:0);
  }
  function pipe(g,c,r,points){
    const curve=new T.CatmullRomCurve3(points.map(p=>make(...p)));
    push(g,new T.TubeGeometry(curve,points.length*3,r,7),c,0,0,0);
  }
  function bolt(g,x,y,z,r=.014){
    cyl(g,black,x,y,z,r*1.22,r*.44,10);
    cyl(g,steel,x,y,z+r*.47,r,r*.7,6);
  }
  function plate(g,x,y,z,w,h,d,c=green){
    box(g,forest,x,y,z-.01,w+.024,h+.02,d);
    box(g,c,x,y,z,w,h,d);
    for(const i of [-1,1])for(const j of [-1,1])bolt(g,x+i*(w*.5-.027),y+j*(h*.5-.027),z+d*.5);
  }
  function finish(){
    for(const [g,list] of parts){
      const geo=mergeGeometries(list);
      const mat=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.76,metalness:.12});
      const m=new T.Mesh(geo,mat);
      m.receiveShadow=true;g.add(m);
    }
    for(const [id,obj] of registrations)add(id,obj);
  }
  return {group,push,box,cyl,bolt,pipe,plate,finish};
}

function text(c,s,x,y,size,color='ivory'){
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
  c.font='900 '+size+'px "Arial Black","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
  c.fillText(s,x,y);
}
function face(g,x,y,z,w,h,draw,round=false){
  const el=document.createElement('canvas');
  el.width=512;el.height=round?512:Math.round(512*h/w);
  draw(el.getContext('2d'),el.width,el.height);
  const texture=new T.CanvasTexture(el);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const geometry=round?new T.CircleGeometry(w/2,36):new T.PlaneGeometry(w,h);
  const obj=new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture}));
  obj.position.set(x,y,z);g.add(obj);
  return obj;
}
function label(g,x,y,z,w,h,words,base='#122637',ink='#aeeeff'){
  return face(g,x,y,z,w,h,(c,W,H)=>{
    c.fillStyle=base;c.fillRect(0,0,W,H);
    c.lineWidth=5;c.strokeStyle=ink;c.strokeRect(8,8,W-16,H-16);
    text(c,words,W/2,H*.52,Math.min(H*.65,W/(words.length*.88+.65)),ink);
  });
}
function dial(P,g,x,y,title,unit,divisions,multiplier){
  const {group,cyl,box}=P;
  const r=.15;
  cyl(g,black,x,y,.048,r+.014,.075,32);
  cyl(g,brass,x,y,.088,r+.008,.022,32);
  cyl(g,gun,x,y,.107,r,.022,32);
  cyl(g,steel,x,y,.118,r-.012,.008,32);
  face(g,x,y,.124,.26,.26,(c,W,H)=>{
    c.fillStyle='#081622';c.fillRect(0,0,W,H);c.translate(W/2,H/2);
    const from=pi*.75,span=pi*1.5;
    c.strokeStyle='#ffaf52';c.lineWidth=19;c.beginPath();
    c.arc(0,0,234,from+span*.825,from+span);c.stroke();
    for(let i=0;i<=divisions*5;i++){
      const a=from+span*i/(divisions*5);
      c.save();c.rotate(a);c.fillStyle='#52e6ff';
      if(i%5===0)c.fillRect(191,-5,46,10);else c.fillRect(212,-2,24,5);
      c.restore();
      if(i%5===0)text(c,String(i/5*multiplier),Math.cos(a)*149,Math.sin(a)*149,39,'#e3f2fa');
    }
    text(c,title,0,-67,39,'#6aeaee');text(c,unit,0,165,33,'#b7daea');
  },true);
  const pointer=group(g,x,y,.13);
  box(pointer,red,.047,0,0,.147,.010,.007);
  box(pointer,0xffcb6a,.107,0,.004,.026,.005,.002);
  cyl(g,brass,x,y,.14,.017,.018,12);
  return pointer;
}
function lamp(g,x,y,z,r,colorOn,colorOff){
  const material=new T.MeshStandardMaterial({flatShading:true,roughness:.54});
  const obj=new T.Mesh(new T.CylinderGeometry(r*.87,r,r*.63,12),material);
  obj.rotation.x=pi/2;obj.position.set(x,y,z);g.add(obj);
  let lit;
  return on=>{
    if(lit===on)return;
    lit=on;material.color.set(on?colorOn:colorOff);
    material.emissive.set(on?colorOn:colorOff);material.emissiveIntensity=on?.76:.09;
  };
}

// Low, backless cushions leave the crossover and the sight lines clear.
// Parent them to the station so they can also be clicked to sit down.
function cushion(P,station,side){
  const {group,box,cyl,bolt,push}=P;
  const chair=group(station,0,0,-1.75-station.position.z);
  for(const s of [-1,1]){
    box(chair,forest,.136*s,.047,0,.079,.043,.521);
    box(chair,iron,.136*s,.073,0,.061,.019,.463);
    for(const k of [-1,1])cyl(chair,steel,.136*s,.088,.203*k,.021,.019,6,'y');
  }
  cyl(chair,forest,0,.107,0,.183,.068,12,'y');
  cyl(chair,olive,0,.206,0,.084,.172,12,'y',.113);
  cyl(chair,steel,0,.313,0,.069,.142,12,'y');
  cyl(chair,gun,0,.27,0,.104,.037,12,'y');
  cyl(chair,iron,-side*.142,.27,0,.023,.145,10,'x');
  cyl(chair,leather,-side*.238,.27,0,.039,.105,10,'x');
  cyl(chair,olive,0,.381,0,.177,.059,12,'y');
  const pad=(color,y,w,h,d,r)=>push(chair,new RoundedBoxGeometry(w,h,d,2,r),color,0,y,0);
  pad(forest,.422,.557,.057,.44,.025);
  pad(0x532d20,.466,.587,.076,.473,.037);
  pad(0xd38a51,.495,.581,.026,.467,.013);
  pad(0x99532e,.523,.571,.086,.452,.041);
  for(const s of [-1,1]){
    bolt(chair,s*.211,.42,.222);
    for(const k of [-1,1])cyl(chair,brown,.133*s,.566,k*.105,.017,.004,10,'y');
  }
}
function driving(root,P){
  const {group,box,cyl,pipe,bolt,plate}=P;
  const d=group(root,-.88,0,-3.04,'drive');
  cushion(P,d,-1);
  // Two thick welded brackets, electrical conduit, and toe board.
  box(d,olive,0,.074,.402,1.49,.086,.94);
  box(d,gun,0,.13,.401,1.43,.035,.90);
  for(let i=0;i<12;i++)box(d,forest,0,.151,.01+i*.073,1.39,.009,.032);
  for(const side of [-1,1]){
    box(d,forest,.66*side,.468,.038,.116,.72,.30);
    box(d,green,.66*side,.453,.19,.079,.71,.033);
    pipe(d,rubber,.026,[[side*.597,.83,.03],[side*.626,.58,.25],[side*.683,.312,.29],[side*.666,.245,.75]]);
    for(const y of [.26,.51,.68])bolt(d,side*.66,y,.21);
  }
  box(d,olive,0,.849,-.103,1.48,.57,.23);
  box(d,light,0,1.199,-.084,1.52,.076,.234);
  plate(d,0,.961,.031,1.498,.472,.086,green);
  const panel=group(d,0,.975,.092);
  panel.rotation.x=-.17;
  plate(panel,0,0,.012,1.426,.449,.068,olive);
  box(panel,forest,0,0,.046,.91,.42,.04);
  box(panel,gun,0,0,.067,.84,.399,.035);
  const speed=dial(P,panel,-.215,0,'车速','KM/H',5,10);
  const rpm=dial(P,panel,.215,0,'转速','×100',6,5);
  for(const side of [-1,1]){
    for(let i=0;i<6;i++)box(panel,black,side*.573,-.116+i*.028,.05,.16,.014,.019);
    for(const h of [-.177,.177])bolt(panel,.39*side,h,.088);
  }
  label(panel,-.567,.122,.053,.201,.087,'M4A3');
  label(panel,.567,.122,.053,.201,.087,'驾驶');
  // Starter plunger set between the dials, accessible behind the two sticks.
  const start=group(panel,0,.041,.096,'ignition');
  cyl(start,black,0,0,.005,.067,.016);
  cyl(start,gold,0,0,.024,.06,.026);
  cyl(start,gun,0,0,.04,.05,.013);
  const starter=lamp(start,0,0,.067,.046,0x62df85,0xf44824);
  label(start,0,-.114,.013,.115,.054,'点火');
  const levers=[],pedals=[];
  for(const side of [-1,1]){
    const x=.471*side;
    box(d,green,x,.203,.46,.244,.096,.38);
    box(d,black,x,.251,.463,.152,.018,.335);
    cyl(d,brass,x,.266,.464,.093,.17,16,'x');
    cyl(d,iron,x,.266,.464,.054,.206,12,'x');
    const lever=group(d,x,.266,.464,side<0?'left':'right');
    cyl(lever,gun,0,.113,0,.054,.199,8,'y',.082);
    cyl(lever,steel,0,.414,0,.031,.557,10,'y');
    cyl(lever,black,0,.218,0,.048,.038,10,'y');
    cyl(lever,brass,0,.612,0,.053,.058,10,'y');
    cyl(lever,brass,0,.666,0,.077,.046,12,'y');
    cyl(lever,brown,0,.787,0,.065,.214,12,'y',.076);
    for(let i=0;i<5;i++)cyl(lever,i===4?leather:0xa2522b,0,.71+i*.04,0,.074,.033,12,'y');
    cyl(lever,brass,0,.893,0,.072,.026,12,'y');
    cyl(lever,red,0,.914,0,.045,.025,10,'y');
    bolt(lever,0,.666,.077,.018);
    levers.push(lever);
    const p=group(d,.183*side,.166,.562,side<0?'brake':'forward');
    cyl(p,iron,0,0,0,.037,.243,9,'x');
    box(p,gun,0,.127,0,.235,.273,.051);
    box(p,side<0?red:gold,0,.134,.028,.205,.24,.019);
    for(let i=0;i<4;i++)box(p,rubber,0,.049+i*.044,.044,.197,.023,.021);
    label(p,0,.218,.046,.178,.052,side<0?'制动':'油门');
    pedals.push(p);
  }
  return (s,dt)=>{
    speed.rotation.z=pi*(1.25-1.5*Math.min(1,Math.abs(s.speed)*3.6/50));
    rpm.rotation.z=pi*(1.25-1.5*Math.min(1,s.rpm/3000));
    starter(s.engine);
    const t=1-Math.exp(-Math.max(0,dt)*16);
    levers.forEach((stick,i)=>{
      const side=i?1:-1;
      const move=(s.brake?.028:-s.throttle*.043)-side*s.steer*.101;
      stick.rotation.x+=(move-stick.rotation.x)*t;
      pedals[i].rotation.x=-.52-(i?(s.throttle>0?.36:0):(s.brake?.34:0));
    });
  };
}

function machineGun(root,P){
  const {group,push,box,cyl,pipe,bolt,plate}=P;
  const base=group(root,.88,0,-2.68,'mg');
  cushion(P,base,1);
  const lift=1.105/.71-1.37;
  const m=group(base,0,lift,0);
  // A pedestal socket and a broad ammunition locker support the gun cradle.
  box(base,forest,0,.058,-.056,1.482,.111,.973);
  box(base,green,0,.198+lift/2,-.092,1.411,.19+lift,.77);
  plate(base,0,.204+lift/2,.309,1.395,.192+lift,.037,olive);
  for(const x of [-.54,-.28,.28,.54])box(base,iron,x,.204+lift/2,.342,.112,.073,.038);
  cyl(m,forest,0,.317,-.064,.231,.087,12,'y');
  cyl(m,olive,0,.573,-.064,.106,.478,12,'y',.157);
  cyl(m,light,0,.654,-.064,.13,.056,12,'y');
  cyl(m,iron,0,.788,-.064,.087,.181,12,'y');
  cyl(m,olive,0,.89,-.064,.182,.087,12,'y');
  for(const side of [-1,1]){
    box(m,green,.151*side,.971,-.075,.064,.23,.23);
    cyl(m,brass,.182*side,1.025,-.07,.056,.058,8,'x');
    bolt(m,.15*side,.938,.048,.021);
  }
  pipe(m,rubber,.026,[[.252,1.038,.053],[.314,.624,.165],[.465,.42,.188],[.631,.377,-.24]]);
  box(m,olive,.501,.653,-.239,.402,.693,.437);
  plate(m,.501,.66,.011,.43,.648,.056);
  for(let i=0;i<6;i++)box(m,gun,.5,.458+i*.048,.042,.245,.021,.019);
  label(m,.501,.86,.044,.311,.113,'M1919');
  // Barrel and ventilated jacket disappear into the ball mount at the bow.
  cyl(m,black,0,1.136,-.54,.129,.094,16);
  cyl(m,gun,0,1.136,-.396,.074,.297,12);
  for(let i=0;i<5;i++)cyl(m,iron,0,1.136,-.503+i*.053,.078,.032,12);
  const slide=group(m);
  box(slide,gun,0,1.087,.041,.235,.238,.61);
  box(slide,iron,0,1.222,.035,.259,.055,.615);
  box(slide,black,0,1.244,.04,.204,.021,.474);
  for(const side of [-1,1]){
    box(slide,black,.117*side,1.07,.113,.034,.154,.441);
    box(slide,steel,.117*side,1.19,.047,.041,.022,.491);
    for(let i=0;i<5;i++)bolt(slide,.075*side,.995+i*.048,.35,.011);
    for(let i=0;i<4;i++)cyl(slide,iron,side*.139,1.072,.036+i*.077,.018,.022,8,'x');
  }
  plate(slide,0,1.09,.365,.232,.239,.037,gun);
  label(slide,0,1.123,.386,.181,.075,'机枪');
  bolt(slide,0,1.023,.385,.022);
  // Ring, front post tip, bow slit and seated eye share a horizontal axis.
  box(m,gun,0,1.276,0,.037,.088,.042);
  push(m,new T.TorusGeometry(.071,.0037,6,36),black,0,1.37,0);
  for(const side of [-1,1]){
    box(m,black,.043*side,1.37,0,.056,.003,.004);
    box(m,black,0,1.37+.043*side,0,.003,.056,.004);
  }
  box(m,black,0,1.298,-.44,.009,.135,.014);
  cyl(m,black,0,1.37,-.44,.010,.013,12);
  cyl(m,red,0,1.37,-.43,.007,.008,12);
  box(m,black,0,1.218,-.44,.032,.067,.04);
  const trigger=group(m,.248,1.158,.156,'trigger');
  box(trigger,gun,-.043,0,0,.241,.093,.134);
  cyl(trigger,brass,0,-.03,0,.072,.034,12,'y');
  cyl(trigger,brown,0,-.131,0,.075,.203,12,'y',.063);
  for(let i=0;i<5;i++)cyl(trigger,leather,0,-.062-i*.037,0,.073,.025,12,'y');
  cyl(trigger,brass,0,-.245,0,.079,.036,12,'y');
  box(trigger,gun,0,.024,0,.136,.104,.132);
  cyl(trigger,brass,0,.055,.078,.059,.034);
  cyl(trigger,red,0,.055,.11,.047,.041);
  label(trigger,0,-.162,.08,.115,.055,'扳机');
  // A curved strip of cartridges feeds from the open ammo box into the tray.
  const belt=group(m,-.478,0,-.02,'belt');
  box(belt,forest,0,.582,0,.48,.589,.544);
  plate(belt,0,.669,.286,.44,.404,.049,olive);
  box(belt,light,0,.901,.0,.503,.061,.567);
  box(belt,black,0,.934,0,.421,.026,.463);
  label(belt,0,.704,.314,.351,.124,'装弹带');
  label(belt,0,.552,.314,.255,.075,'CAL .30');
  for(const side of [-1,1])box(belt,brass,.179*side,.853,.3,.041,.126,.059);
  const strand=group(belt);
  for(let i=0;i<10;i++){
    const u=i/9, a=(1-u)*pi/2;
    const x=.348-.477*Math.sin(a), y=.933+.22*Math.cos(a);
    box(strand,rubber,x,y,.012,.074,.084,.15,0,0,a);
    cyl(strand,brass,x,y,.017,.035,.304,10);
    cyl(strand,gold,x,y,.172,.041,.014,10);
    cyl(strand,0xba6330,x,y,-.177,.027,.108,9,'z',.004);
    cyl(strand,gun,x,y,-.015,.041,.048,10);
  }
  return s=>{
    slide.position.z=s.flash*.037;
    trigger.position.z=.156+s.flash*.027;
    trigger.rotation.x=-.09*s.flash;
    const swap=Math.sin(pi*s.mgReload/1.4);
    strand.position.set(.012*s.flash-.08*swap,.012*s.flash-.279*swap,.018*swap);
    strand.visible=s.belt>0||s.mgReload>0;
  };
}

export function buildFront(root,add){
  const P=assembly(add);
  const drive=driving(root,P);
  const gun=machineGun(root,P);
  P.finish();
  return (s,dt=1/60)=>{drive(s,dt);gun(s);};
}

// A wide, bevelled armour surround for the gunner's observation port. It
// sits behind the actual receiver. All dimensions below use half the height
// of the image as a unit, so leaning in never clips the top or the sill.
export function buildBowSight(camera,layer){
  const P=assembly(()=>{}),{group,box,cyl,push}=P;
  const rim=group(camera),azimuth=group(rim),elevation=group(rim);
  const half=16/9,ice=0x42dfff,amber=0xff932a,carbon=0x111d2a,inner=0x42576d;
  const pearl=0xe6ebe6,shadow=0x23364b,satin=0x8ba2b1;
  function edge(inset,z,color){
    const w=half-inset,h=.985-inset,b=-.868+inset,r=.192;
    const shape=new T.Shape();
    shape.moveTo(-2,-1.2);shape.lineTo(-2,1.2);shape.lineTo(2,1.2);shape.lineTo(2,-1.2);
    const port=new T.Path();
    port.moveTo(-w+r,b);port.lineTo(w-r,b);port.quadraticCurveTo(w,b,w,b+r);
    port.lineTo(w,h-r);port.quadraticCurveTo(w,h,w-r,h);port.lineTo(-w+r,h);
    port.quadraticCurveTo(-w,h,-w,h-r);port.lineTo(-w,b+r);port.quadraticCurveTo(-w,b,-w+r,b);
    port.closePath();shape.holes.push(port);
    push(rim,new T.ShapeGeometry(shape,8),color,0,0,z);
  }
  for(const [i,c] of [carbon,inner,satin,shadow,pearl,inner].entries())
    edge([.171,.155,.141,.134,.098,.019][i],.003*i,c);
  function pad(g,c,x,y,z,w,h,d,r){
    push(g,new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z);
  }
  pad(rim,carbon,0,-.933,.035,3.65,.34,.045,.016);
  pad(rim,satin,0,-.77,.044,3.43,.014,.01,.005);
  pad(rim,shadow,0,.947,.027,1.4,.132,.016,.008);
  for(const side of [-1,1]){
    for(const [x,y] of [[1.624,.854],[1.625,-.72],[.757,.951]]){
      cyl(rim,shadow,side*x,y,.046,.043,.02,16);
      cyl(rim,satin,side*x,y,.061,.033,.01,16);
      cyl(rim,carbon,side*x,y,.072,.019,.012,6);
    }
    pad(rim,carbon,side*1.693,.041,.045,.114,1.30,.031,.013);
    pad(rim,shadow,side*1.691,.041,.062,.091,1.276,.011,.005);
    for(let i=-7;i<=9;i++)box(rim,i?satin:amber,side*1.675,.048+i*.061,.073,i%3?.023:.046,.005,.006);
    pad(elevation,ice,side*1.677,.048,.086,.061,.015,.012,.005);
    pad(rim,carbon,side*1.168,.915,.055,.64,.078,.025,.01);
    pad(rim,ice,side*1.168,.914,.074,.507,.015,.011,.005);
    for(let i=0;i<3;i++)pad(rim,ice,side*(1.386+i*.066),-.739,.055,.043,.012,.01,.004);
    for(let i=0;i<5;i++)pad(rim,inner,side*(.414+i*.051),.93,.063,.021,.047,.01,.004);
  }
  // A servo vane with a centre mark on the lower optical rim.
  pad(rim,carbon,0,-.724,.024,.82,.068,.021,.009);
  for(let i=-16;i<=16;i++)box(rim,i?satin:amber,i*.022,-.719,.042,.005,i%4?.012:.026,.006);
  box(azimuth,ice,0,-.742,.054,.034,.009,.008);
  P.finish();
  const finish=new Enamel({roughness:.36});
  rim.traverse(o=>{o.layers.set(layer);if(o.isMesh){o.material.dispose();o.material=finish;}});
  rim.position.z=-1.95;
  return s=>{
    const unit=1.95*Math.tan(camera.fov*pi/360);
    rim.scale.set(unit*camera.aspect/half,unit,1);
    azimuth.position.x=.352*s.lookX/(65*pi/180);
    elevation.position.y=.549*s.lookY/(36*pi/180);
  };
}
