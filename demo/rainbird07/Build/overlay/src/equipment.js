// Turret controls and radio. Each assembly is authored in its own front-facing coordinates.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {drawMap} from './chart.js';
import {makePistol} from './pistol.js';
import {makeLongArm} from './longarm.js';
import {gunOnRack,isLongGun,kitNames,rackGuns} from './kit.js';
import {ammoName} from './sim.js';

const black=0x172327,dark=0x344440,olive=0x75894c,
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
    c.fillStyle='#0e2234';c.fillRect(0,0,256,256);
    c.translate(128,128);
    for(let i=0;i<31;i++){
      c.save();c.rotate(-2.48+i*.165);
      c.fillStyle=i>25?'#f17942':'#9ee7ff';
      c.fillRect(-2,-111,i%5?3:6,i%5?11:20);c.restore();
    }
    c.fillStyle='#bbddeb';c.textAlign='center';c.font='bold 21px monospace';c.fillText('TEMP',0,69);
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
  function panel(p,x,y,z,w,h,t,color='#122437',ink='#acddf0'){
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
  // Starboard of the breech, with the sight on the gunner's line of vision.
  const right=group(root,.56,.705,-.87);
  right.scale.setScalar(.43);
  const bracket=group(right,0,0,0);
  box(bracket,dark,-.56,1.12,-.24,.78,.24,.25);
  box(bracket,olive,-.56,1.23,-.24,.78,.055,.29);
  box(bracket,black,0,0,0,1.49,.125,.34);
  for(const k of [-1,1]){
    box(bracket,dark,k*.58,.41,-.178,.104,.83,.14);
    box(bracket,metal,k*.58,.01,.196,.21,.128,.055);
    disc(bracket,black,k*.58,.012,.225,.04,.018,6);
    box(bracket,olive,k*.58,.04,-.29,.17,.15,.47);
  }
  // Rigid tube, retaining collar and protective hood behind the moving eyecup.
  disc(bracket,dark,0,1.534,-.287,.234,.74);
  disc(bracket,olive,0,1.534,-.1,.296,.122);
  disc(bracket,black,0,1.534,.03,.28,.18);
  ring(bracket,metal,0,1.534,-.28,.231,.025);
  cable(bracket,[[.58,.15,-.12],[.72,-.075,.02],[.46,-.22,.11],[-.53,-.1,-.1],[-.63,.08,-.12]],.031);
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
  const gunDisplay=panel(frame,0,.171,.181,.40,.092,'','#092337','#57efff');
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
  const lens=new T.MeshBasicMaterial({color:0x16383d});
  const shine=new T.MeshBasicMaterial({color:0x9bc8b7});
  const reticle=new T.MeshBasicMaterial({color:0xffde87});
  disc(sight,lens,0,0,.157,.275,.049,32);
  ring(sight,teal,0,0,.179,.24,.005);
  const glass=group(sight,0,0,.197);
  for(const k of [-1,1])box(glass,reticle,k*.137,0,0,.213,.005,.004);
  box(glass,reticle,0,-.135,0,.005,.216,.004);
  for(let j=-6;j<=6;j++)if(j)box(glass,reticle,j*.034,0,0,.003,j%2?.013:.024,.004);
  for(let j=1;j<=6;j++)box(glass,reticle,0,-.029*j,0,j%2?.023:.044,.003,.004);
  disc(glass,rust,0,0,0,.012,.005);
  box(glass,shine,-.136,.134,-.008,.085,.012,.006).rotation.z=.79;

  // Radio shelf bolted into the flat rear bustle, above the rotating ring.
  const rear=group(root,0,.90,1.205,Math.PI);
  rear.scale.setScalar(.48);
  const shelf=group(rear,0,.68,.094);
  box(shelf,olive,0,0,0,2.62,.143,.61);box(shelf,gold,0,0,.307,2.6,.026,.02);
  for(const k of [-1,1]){
    box(shelf,dark,k*1.095,.312,-.246,.125,.724,.11);
    box(shelf,metal,k*1.095,.342,-.215,.052,.522,.064);
    box(shelf,dark,k*1.095,-.20,.107,.114,.422,.14);
    box(shelf,black,k*1.095,-.37,.037,.189,.17,.22);
    disc(shelf,metal,k*1.095,-.362,.157,.045,.035,6);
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
  const station=panel(radio,-.207,.037,.224,.344,.148,'','#09202d','#64ebff');
  panel(radio,-.207,-.135,.205,.336,.079,'电台');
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
  // Periscope hangs just aft of the cupola. The glass and plaque share one hit target.
  const view=group(root,.43,1.72,.965,Math.PI);add('observe',view);
  box(view,dark,0,.266,-.037,.244,.055,.193);
  box(view,olive,0,.167,-.037,.171,.205,.128);
  box(view,metal,0,.207,.031,.191,.025,.015);
  box(view,black,0,.015,-.02,.298,.198,.144);
  box(view,olive,0,.009,.038,.306,.174,.055);
  for(const k of [-1,1]){
    box(view,dark,k*.136,.045,-.024,.034,.19,.138);
    disc(view,metal,k*.134,.082,.068,.016,.023,6);
    disc(view,black,k*.057,0,.081,.06,.065);
    ring(view,dark,k*.057,0,.115,.053,.009);
    disc(view,lens,k*.057,0,.114,.044,.006);
    box(view,shine,k*.057-.015,.018,.119,.024,.005,.002).rotation.z=.67;
  }
  panel(view,0,-.099,.076,.255,.053,'观察镜');
  const clock=group(rear,1.151,1.132,.056);
  box(clock,dark,0,-.25,-.047,.112,.38,.168);
  disc(clock,dark,0,0,.016,.154,.24);
  solid(clock,new T.CircleGeometry(.14,24),dialTexture(),0,0,.138);
  const needle=group(clock,0,0,.15);box(needle,rust,0,.05,0,.014,.117,.01);

  // Short pedestal seats and a folded loader's pad leave the central passage clear.
  const furniture=group(root,0,0,0);
  const leather=0x84462e,welt=0xbd7850;
  function cushion(p){
    const pad=geo('leather',()=>new RoundedBoxGeometry(.345,.088,.307,2,.038));
    solid(p,pad,leather,0,0,0);
    solid(p,pad,welt,0,.008,0).scale.set(1.01,.15,1.01);
    box(p,black,0,-.046,0,.301,.022,.274);
    for(const k of [-1,1]){
      box(p,dark,k*.112,-.066,0,.037,.036,.276);
      for(const j of [-1,1]){
        disc(p,0x603525,k*.086,.044,j*.062,.011,.003,8).rotation.x=0;
      }
    }
  }
  for(const [x,z,yaw] of [[.625,-.197,0],[.74,.552,.55]]){
    const post=group(furniture,x,0,z,yaw);
    for(const [y,r,h,c] of [[.065,.128,.045,dark],[.178,.062,.22,olive],
      [.274,.068,.042,black],[.308,.045,.075,metal],[.349,.142,.033,dark]]){
      disc(post,c,0,y,0,r,h,12).rotation.x=0;
    }
    for(const k of [-1,1]){
      box(post,metal,k*.112,.467,.145,.026,.218,.036);
      disc(post,gold,k*.112,.404,.164,.014,.012,6);
    }
    solid(post,geo('back',()=>new RoundedBoxGeometry(.301,.112,.067,2,.027)),leather,0,.557,.124);
    cushion(group(post,0,.426,0));
  }
  const folded=group(furniture,-.397,.561,1.016,Math.PI);
  const pad=group(folded,0,0,0);pad.rotation.x=Math.PI/2;
  cushion(pad);
  for(const k of [-1,1]){
    box(folded,dark,k*.112,-.296,-.051,.039,.424,.042);
    box(folded,olive,k*.112,-.148,.011,.041,.066,.124);
    disc(folded,metal,k*.112,-.148,.078,.021,.021,6);
  }

  // An ink map and brass clips above the receiver. It shares its fog mask
  // with the folded map the player carries outside.
  const board=group(root,-.201,1.715,1.16,Math.PI);
  board.rotation.order='YXZ';board.rotation.x=-.08;add('chart',board);
  box(board,0x623525,0,0,0,.43,.361,.029);
  box(board,0xa06138,0,0,.016,.416,.347,.008);
  const paper=document.createElement('canvas');paper.width=paper.height=512;
  const paperTex=new T.CanvasTexture(paper);
  paperTex.colorSpace=T.SRGBColorSpace;paperTex.anisotropy=4;
  const page=solid(board,geo('plane',()=>new T.PlaneGeometry()),
    new T.MeshBasicMaterial({map:paperTex}),-.035,-.004,.023);
  page.scale.set(.312,.312,1);
  for(const k of [-1,1]){
    box(board,gold,k*.102-.035,.15,.032,.053,.035,.014);
    disc(board,dark,k*.102-.035,.158,.042,.008,.012,8);
  }
  panel(board,.163,.114,.026,.05,.044,'M');
  box(board,0xd48129,.162,-.044,.03,.014,.208,.012).rotation.z=.06;
  box(board,0x313536,.168,.053,.032,.017,.035,.013);
  box(board,gold,.16,-.084,.037,.054,.02,.008);
  // Keep the original wall carrier. Only the guns are live targets.
  const armory=group(root,1.085,1.462,.193,-Math.PI/2-.176);
  add('armory',armory);armory.userData.rackFixture=true;
  box(armory,dark,0,0,0,1.004,.689,.049);
  for(let j=0;j<8;j++)box(armory,j%2?0x8c5032:0x965937,0,.28-.08*j,.029,.962,.078,.018);
  for(const k of [-1,1]){
    box(armory,olive,k*.485,0,.038,.039,.69,.048);
    box(armory,olive,0,k*.326,.038,.998,.037,.048);
    box(armory,gold,0,k*.308,.056,.932,.005,.008);
    for(const b of [-1,1])disc(armory,metal,k*.483,b*.323,.064,.012,.011,6);
  }
  const slots=[];
  // Local armory coordinates, in metres. Each pair of rests follows the
  // underside of its own handguard and stock, away from the magwell.
  const mounts={
    pistol:{color:0xf6ce75,offset:.063,lift:.052,scale:.91,rests:[[-.092,.009],[.108,-.005]]},
    r99:{color:0x63ece6,offset:.033,lift:.034,scale:.50,rests:[[-.11,.005],[.135,.019]]},
    ak47:{color:0xff875e,offset:.054,lift:.030,scale:.42,rests:[[-.11,.011],[.135,-.008]]},
    rifle:{color:0xa4d4ff,offset:.081,lift:.020,scale:.38,rests:[[-.13,-.003],[.15,-.014]]}
  };
  for(const [i,id] of rackGuns.entries()){
    const {color,offset,lift,scale,rests}=mounts[id];
    // The live cabin's baked rails project 123.5 mm from the backplane.
    // Seat these trays in front of them so they never cover a pickup.
    const hook=group(armory,i%2?.232:-.232,i<2?.133:-.133,.133);
    add(id,hook);hook.userData.rackFixture=true;
    box(hook,0x152937,0,0,0,.453,.255,.021);
    box(hook,0x345060,0,0,.011,.443,.245,.006);
    box(hook,0x1e3240,0,0,.015,.428,.230,.005);
    for(const side of [-1,1]){
      box(hook,color,side*.151,-.089,.022,.083,.004,.006);
      for(const y of [-.096,.096])disc(hook,metal,side*.201,y,.019,.006,.007,6);
      // Shallow channels and paired index marks frame each weapon.
      for(let j=0;j<3;j++)box(hook,0x283e4c,side*.162,.086-j*.012,.018,.045,.004,.003);
    }
    for(const [x,dy] of rests){
      const y=lift+dy;
      box(hook,black,x,y-.040,.026,.026,.081,.016);
      disc(hook,metal,x,y-.063,.036,.006,.007,6);
      box(hook,metal,x,y-.010,.060,.019,.012,.062);
      box(hook,black,x,y-.002,.064,.021,.005,.046);
      box(hook,gold,x,y+.001,.089,.018,.026,.007);
    }
    panel(hook,0,-.089,.024,.19,.032,kitNames[id],'#091c2a','#'+color.toString(16));
    slots.push({hook,id,offset,lift,scale});
  }
  const mags=group(armory,-.10,-.399,.038);mags.scale.setScalar(.66);add('mag',mags);
  box(mags,0x5d3421,0,0,.02,.132,.207,.053);
  for(const k of [-1,1]){
    box(mags,black,k*.031,.032,.06,.05,.138,.034);
    box(mags,gold,k*.031,.104,.061,.039,.014,.02);
    box(mags,metal,k*.031,.066,.079,.015,.046,.004);
  }
  box(mags,0x99502b,0,-.042,.072,.143,.123,.04);
  box(mags,0xc88642,0,.012,.083,.143,.014,.03);
  for(const x of [-.035,.035])disc(mags,gold,x,-.03,.095,.009,.009,10);
  panel(mags,0,-.127,.042,.121,.036,'弹 匣');
  const ammo=group(armory,.10,-.399,.038);ammo.scale.setScalar(.66);add('ammo',ammo);
  box(ammo,0x585e33,0,-.038,.022,.146,.112,.063);
  box(ammo,0x898c44,0,.018,.037,.15,.024,.08);
  for(let i=-2;i<=2;i++){
    box(ammo,0xe8b357,i*.026,.046,.04,.022,.065,.022);
    box(ammo,0x974429,i*.026,.087,.04,.019,.02,.02);
  }
  panel(ammo,0,-.036,.05,.112,.035,'AMMO','#d1e2ed','#214050');
  panel(ammo,0,-.127,.04,.118,.036,'备 弹');
  // Bake paint into vertex colors within each moving or interactive assembly.
  // Leave lamp materials and lettering independent for the simulation to update.
  const painted=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.78});
  const batches=new Map();
  function collect(g,owner,transform){
    for(const m of g.children.slice()){
      m.updateMatrix();
      const local=transform.clone().multiply(m.matrix);
      if(m.isGroup){
        if(m.userData.interact||m===needle)collect(m,m,new T.Matrix4());
        else collect(m,owner,local);
      }else if(m.isMesh&&!m.material.map&&!m.userData.interact){
        const mat=m.material.isMeshStandardMaterial?painted:m.material;
        const piece=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
        piece.applyMatrix4(local);
        if(mat===painted){
          const colors=new Float32Array(piece.attributes.position.count*3);
          for(let i=0;i<colors.length;i+=3)m.material.color.toArray(colors,i);
          piece.setAttribute('color',new T.BufferAttribute(colors,3));
        }
        if(!batches.has(owner))batches.set(owner,new Map());
        const parts=batches.get(owner);
        if(!parts.has(mat))parts.set(mat,[]);
        parts.get(mat).push(piece);
        g.remove(m);
      }
    }
  }
  for(const part of [right,rear,view,furniture,armory,board])collect(part,part,new T.Matrix4());
  for(const [owner,materials] of batches)for(const [mat,parts] of materials){
    owner.add(new T.Mesh(mergeGeometries(parts),mat));
    parts.forEach(p=>p.dispose());
  }
  batches.clear();
  for(const slot of slots){
    const {hook,id,offset,lift,scale}=slot;
    const model=isLongGun(id)?makeLongArm(id):makePistol(id);
    // The hook remains a named assembly for cabin material binding. Only
    // the actual gun is a pickup: a ray between guns stops on the timber.
    add(id,model);
    hook.add(model);model.scale.setScalar(scale);
    model.position.set(offset,lift,.064);model.rotation.y=Math.PI/2;
    slot.model=model;
  }
  let chan=null,last=null,lastMap='';
  return (s,dt)=>{
    // Escape ammunition only comes from salvage. Hide the legacy free
    // supplies so an unusable item never appears on the campaign rack.
    mags.visible=ammo.visible=!s.range?.run;
    for(const slot of slots)slot.model.visible=gunOnRack(s,slot.id);
    const unit=s.intel.support;
    const version=[!!s.range,s.range?.run?.known.join(':'),s.range?.run?.trail.length,s.intel.known.join(':'),s.channel,s.radio,s.x.toFixed(0),s.z.toFixed(0),
      s.yaw.toFixed(1),unit?.id,unit?.x.toFixed(0),unit?.z.toFixed(0),unit?.arrived].join('/');
    if(version!==lastMap&&!s.seat){
      drawMap(paper,s,true);paperTex.needsUpdate=true;lastMap=version;
    }
    leftWheel.rotation.z=s.pitch*7;rightWheel.rotation.z=-s.turret*1.7;
    sight.position.z=.1+s.recoil*.10;fire.position.z=.23-s.recoil*.08;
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
