import {portable} from './models.js';
import * as T from 'three';
import {makeCan} from './fuelmesh.js';
import {isCan} from './fuel.js';
import {mouth,socket,hook} from './cargo.js';

const PI=Math.PI, tau=2*PI, V=T.Vector3;
const dark=0x263338,black=0x131c22,blue=0x455c63,light=0xb3c6bc,steel=0x839798;
const drab=0x6a834d,green=0x91a555,deep=0x40533a,gold=0xffb63a,ivory=0xffefbd;
const red=0xd44d2c,rust=0x843323,orange=0xff8041;
const group=(parent,x=0,y=0,z=0)=>{
  const node=new T.Group();node.position.set(x,y,z);parent.add(node);return node;
};
const surface=new T.MeshStandardMaterial({vertexColors:true,roughness:.73,metalness:.1,flatShading:true});
const ink=new T.MeshBasicMaterial({vertexColors:true});
const cube=new T.BoxGeometry(1,1,1);
const facets=new Map();
// A whole collection of painted metal pieces is baked to one mesh per
// interactive part, with flat face normals and per-vertex paint colors.
function batch(parent,material=surface){
  const pos=[],rgb=[],normal=[];
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),nmat=new T.Matrix3(),v=new V(),color=new T.Color();
  function paint(g,x,y,z,sx,sy,sz,hex,rx=0,ry=0,rz=0){
    m.compose(new V(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),new V(sx,sy,sz));
    nmat.getNormalMatrix(m);color.setHex(hex);
    const {position:p,normal:n}=g.attributes,ix=g.index;
    for(let i=0,len=ix?ix.count:p.count;i<len;i++){
      const j=ix?ix.getX(i):i;
      v.fromBufferAttribute(p,j).applyMatrix4(m);pos.push(v.x,v.y,v.z);
      v.fromBufferAttribute(n,j).applyNormalMatrix(nmat);normal.push(v.x,v.y,v.z);
      rgb.push(color.r,color.g,color.b);
    }
  }
  function box(x,y,z,w,h,d,col,rz=0,ry=0,rx=0){paint(cube,x,y,z,w,h,d,col,rx,ry,rz)}
  function tube(x,y,z,r,h,col,n=12,rx=PI/2,ry=0,rz=0,ratio=1){
    const key=n+':'+ratio;
    if(!facets.has(key))facets.set(key,new T.CylinderGeometry(ratio,1,1,n));
    paint(facets.get(key),x,y,z,r,h,r,col,rx,ry,rz);
  }
  function ring(x,y,z,r,inner,h,col,n=24,angle=0){
    const d=tau/n;
    for(let i=0;i<n;i++){
      const a=i*d,dx=Math.cos(a),dy=Math.sin(a),rr=(r+inner)/2;
      box(x+dx*rr*Math.cos(angle),y+dy*rr,z-dx*rr*Math.sin(angle),
        r-inner,2*r*Math.tan(d/2),h,col,a,angle);
    }
  }
  function bolt(x,y,z,r=.018){
    tube(x,y,z,r*1.32,.013,dark,10);tube(x,y,z+.011,r,.019,steel,6);
  }
  function flush(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);parent.add(mesh);return mesh;
  }
  return {box,tube,ring,bolt,paint,flush};
}

// Every item uses a foot pivot on the local Y axis. World and first-person
// versions are identical, including all markings and the two brass bands.
const prototypes=new Map();
export function makeItem(type){
  if(isCan(type))return makeCan(type);
  const asset=portable(type);
  if(asset)return asset;
  if(!prototypes.has(type)){
    const part=new T.Group(),b=batch(part);
    if(type==='wrench'){
      b.ring(0,.039,0,.039,.018,.026,steel,12);
      b.ring(0,.042,.012,.037,.021,.007,light,12);
      b.box(0,.159,0,.043,.204,.022,steel);
      b.box(0,.161,.01,.037,.177,.008,light);
      b.box(0,.161,.015,.017,.151,.005,blue);
      for(const y of [.135,.152,.169])b.box(0,y,.018,.035,.009,.004,red,-.2);
      b.box(0,.27,0,.088,.043,.028,light);
      for(const k of [-1,1]){
        b.box(k*.04,.302,0,.026,.072,.03,light,-k*.19);
        b.box(k*.034,.31,.016,.012,.039,.004,steel,-k*.19);
      }
    }else{
      const ap=type==='AP',caseColor=0xe39a40,shine=0xffda70,body=ap?0x385366:0x719437;
      const band=(bottom,top,r,color,end=r)=>b.tube(0,(bottom+top)/2,0,r,top-bottom,color,18,0,0,0,end/r);
      band(.002,.015,.069,gold);band(.015,.026,.061,0xa55728);band(.026,.032,.066,shine);
      band(.032,.348,.066,caseColor,.061);
      band(.047,.055,.0664,shine);band(.331,.347,.0617,shine);
      band(.348,.36,.061,0xa45b29);band(.36,.372,.061,0xe37c32);
      band(.372,.443,.059,body);band(.443,.451,.060,ivory);
      band(.451,.47,.060,ap?0xff5737:0xffca25);
      band(.47,.514,.059,body,.051);band(.514,.565,.051,ap?ivory:body,.03);
      band(.565,.596,.03,ap?ivory:steel,.012);band(.596,.6,.012,ap?ivory:light,.004);
      // Primer and contrasting headstamp are visible when looking along the shell.
      band(.001,.004,.051,0xaa6530);band(0,.004,.021,steel);
      for(const s of [-1,1]){
        for(let i=0;i<(ap?1:2);i++)b.box(0,.234+i*.023,s*.063,.039,.010,.003,0x784922);
        b.box(0,.198,s*.064,.036,.004,.002,0x8c5923);
      }
    }
    const mesh=b.flush();mesh.name='item.'+type;
    mesh.material=surface.clone();mesh.material.metalness=.23;mesh.material.roughness=.47;
    prototypes.set(type,mesh);
  }
  return prototypes.get(type).clone();
}

export function buildRack(tower,add){
  // Paint all stencils to one small atlas. Each label is a separate patch
  // so it belongs to the same pick target as the hardware behind it.
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d');
  const atlas=new T.CanvasTexture(canvas);atlas.colorSpace=T.SRGBColorSpace;
  atlas.anisotropy=4;
  const decal=new T.MeshBasicMaterial({map:atlas,transparent:true,depthWrite:false,alphaTest:.2});
  let strip=0;
  function mark(parent,text,x,y,z,w,h,color='#baebff'){
    const i=strip++,u=(i%2)/2,v=Math.floor(i/2)/8;
    const size=Math.min(54,54*w/h/Math.max(1,text.length*.78));
    ctx.save();ctx.translate((i%2)*512+256,Math.floor(i/2)*64+32);
    ctx.scale(512*h/(w*64),1);
    ctx.fillStyle=color;ctx.font='900 '+size+'px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,0,1,61*w/h);ctx.restore();
    const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,u+uv.getX(j)/2,1-v-(1-uv.getY(j))/8);
    const mesh=new T.Mesh(g,decal);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  const plate=(b,x,y,z,w,h)=>{
    b.box(x,y,z,w,h,.018,dark);b.box(x,y+h*.46,z+.01,w-.008,.005,.005,steel);
    for(const side of [-1,1])b.bolt(x+side*(w/2-.026),y,z+.009,.009);
  };
  const lamp=(parent,x,y,z,r)=>{
    const b=batch(parent,ink);b.tube(0,0,0,r,.018,0xffffff);const l=b.flush();
    l.material=new T.MeshBasicMaterial({color:0xf99527});l.position.set(x,y,z);return l;
  };
  const slots=[];
  const rack=group(tower,-1,0,.04),base=batch(rack);
  rack.rotation.y=PI/2;
  // The narrow ready rack sits on the port edge of the rotating floor.
  base.box(0,.127,0,.82,.167,.264,deep);
  base.box(0,.138,.133,.80,.132,.021,drab);
  base.box(0,.22,0,.829,.020,.285,steel);
  base.box(0,.053,0,.844,.042,.283,blue);
  base.box(0,.51,-.105,.821,.612,.037,deep);
  for(const side of [-1,1]){
    base.box(side*.403,.548,-.063,.023,.661,.121,drab);
    base.box(side*.36,.148,.143,.059,.14,.024,blue);
    base.bolt(side*.36,.152,.161,.015);
    base.box(side*.33,.495,-.137,.045,.958,.039,blue);
  }
  base.box(0,.876,-.081,.825,.098,.092,drab);
  plate(base,0,.881,-.03,.629,.083);
  mark(rack,'75 MM    /    AP   HE',0,.881,-.019,.517,.065);
  plate(base,0,.139,.148,.455,.084);
  mark(rack,'补充弹药',0,.139,.159,.325,.064,'#74eeff');
  base.flush();add('rack',rack);
  for(let i=0;i<4;i++){
    const slot=group(rack,(i-1.5)*.2,0,0),b=batch(slot);
    add('slot'+i,slot);
    b.box(0,.539,-.081,.189,.599,.021,dark);
    b.box(0,.532,-.068,.155,.551,.009,black);
    for(const y of [.364,.615]){
      b.box(0,y,-.063,.187,.041,.021,blue);
      for(const k of [-1,1]){
        b.box(k*.079,y,-.012,.016,.043,.115,steel);
        b.box(k*.072,y,.046,.027,.036,.021,blue);
        b.bolt(k*.072,y,.058,.009);
      }
    }
    b.tube(0,.229,0,.082,.013,black,18,0);
    b.box(0,.257,.103,.186,.055,.051,blue);
    b.box(0,.257,.132,.177,.045,.012,dark);
    b.flush();
    mark(slot,'0'+(i+1),-.026,.259,.14,.066,.043);
    const ap=makeItem('AP'),he=makeItem('HE');
    slot.add(ap,he);
    slots.push({ap,he,light:lamp(slot,.043,.257,.14,.011)});
  }

  // A cast cradle and a pair of recoil cylinders run into the front wall.
  // Only the carriage moves under recoil. The bore is modelled all the way
  // back to its dark end so it can receive an actual three-dimensional round.
  const mount=group(tower,mouth.x,mouth.y,mouth.z),frame=batch(mount);
  frame.box(0,.101,-1.277,.822,.51,.16,deep);
  frame.box(0,.129,-1.181,.68,.371,.048,drab);
  frame.tube(0,0,-1.096,.246,.259,blue,20);
  for(const k of [-1,1]){
    frame.box(k*.238,.052,-.97,.07,.36,.476,deep);
    frame.box(k*.228,.033,-.755,.081,.333,.082,drab);
    for(const v of [-1,1])frame.bolt(k*.235,.034+v*.119,-.708,.021);
    frame.tube(k*.278,.034,-.886,.13,.06,steel,16,0,0,PI/2);
    frame.tube(k*.308,.034,-.886,.097,.041,blue,14,0,0,PI/2);
    frame.tube(k*.171,.15,-.82,.073,.641,deep,14);
    frame.tube(k*.171,.15,-.76,.069,.465,drab,14);
    for(const z of [-.973,-.862,-.54]){
      frame.tube(k*.171,.15,z,.082,.047,blue);
      frame.tube(k*.171,.15,z+.016,.083,.015,steel);
    }
    frame.tube(k*.171,.15,-.428,.041,.27,light);
    frame.box(k*.193,-.144,-.672,.066,.045,.694,blue);
    frame.box(k*.194,-.139,-.656,.075,.011,.643,light);
  }
  frame.flush();
  const carriage=group(mount),gun=batch(carriage);
  add('breech',carriage);
  // Reach is measured to the lip, not the dark back wall of the chamber.
  const clear=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
  carriage.add(new T.Mesh(new T.CircleGeometry(.091,28),clear));
  const bore=(radius,outer,z1,z2,paint,n=28)=>{
    const points=[[radius,z1],[outer,z1],[outer,z2],[radius,z2],[radius,z1]].map(([x,y])=>new T.Vector2(x,y));
    const g=new T.LatheGeometry(points,n);
    gun.paint(g,0,0,0,1,1,1,paint,PI/2);g.dispose();
  };
  bore(.08,.178,-1.07,-.335,steel);
  for(const z of [-.927,-.521,-.406])bore(.081,.198,z-.028,z+.028,blue);
  gun.tube(0,0,-.765,.101,.013,black,24);
  // The octagonal casting has a real negative space at its centre.
  const casting=new T.Shape();
  const outline=[[-.229,-.155],[-.229,.155],[-.173,.211],[.173,.211],[.229,.155],[.229,-.155],[.154,-.193],[-.154,-.193]];
  for(const [i,[x,y]] of outline.entries())i?casting.lineTo(x,y):casting.moveTo(x,y);
  casting.closePath();
  const hole=new T.Path();hole.absarc(0,0,.118,0,tau,false);casting.holes.push(hole);
  const cast=new T.ExtrudeGeometry(casting,{depth:.298,bevelEnabled:true,bevelThickness:.01,bevelSize:.012,bevelSegments:1,curveSegments:12});
  gun.paint(cast,0,0,-.366,1,1,1,0x596f69);cast.dispose();
  for(const k of [-1,1]){
    gun.box(k*.218,.015,-.19,.066,.277,.204,blue);
    gun.box(k*.244,.015,-.199,.022,.207,.169,steel);
    for(const z of [-.245,-.149])gun.tube(k*.258,.018,z,.024,.026,dark,6,0,0,PI/2);
    gun.box(k*.169,.158,-.318,.139,.122,.09,deep);
    gun.bolt(k*.164,.165,-.268,.024);
    gun.bolt(k*.181,-.119,-.057,.017);
    gun.bolt(k*.188,.109,-.058,.015);
    gun.box(k*.151,-.186,-.13,.048,.264,.132,blue);
    gun.box(k*.151,-.189,-.06,.032,.238,.026,steel);
  }
  bore(.084,.111,-.368,-.041,0x162329);
  bore(.087,.162,-.055,-.024,blue);
  bore(.087,.142,-.025,-.012,light);
  bore(.087,.113,-.014,-.003,steel);
  bore(.088,.097,-.004,0,0xeeb34d);
  for(let i=0;i<8;i++){
    const a=(i+.5)*tau/8;
    gun.tube(.127*Math.cos(a),.127*Math.sin(a),-.009,.009,.01,dark,6);
  }
  gun.box(0,-.29,-.12,.351,.049,.19,deep);
  gun.box(0,-.30,-.012,.355,.033,.036,blue);
  for(let i=-3;i<=3;i++)gun.box(i*.045,-.30,.007,.023,.03,.004,gold,-.36);
  plate(gun,0,.176,-.045,.281,.063);
  mark(carriage,'M3  ·  75 MM',0,.176,-.033,.209,.044);
  gun.tube(-.173,.021,-.03,.029,.072,dark);
  const ready=lamp(carriage,-.173,.021,.014,.019);
  gun.flush();
  const handle=group(carriage,.193,-.096,.022),h=batch(handle);
  h.tube(0,0,-.039,.041,.106,blue);
  h.box(0,.112,0,.032,.224,.028,light);
  h.tube(0,.218,0,.026,.12,rust,12,0);
  for(let i=0;i<5;i++)h.tube(0,.171+.021*i,0,.03,.018,i%2?red:orange,12,0);
  h.bolt(0,0,.022,.019);
  h.flush();
  const block=group(carriage,0,0,.02),gate=batch(block);
  gate.box(0,0,0,.249,.211,.031,blue);
  gate.box(0,0,.018,.226,.178,.015,steel);
  gate.tube(0,0,.032,.081,.017,dark,14);
  gate.tube(0,0,.046,.067,.014,0xc78836,14);
  gate.tube(0,0,.056,.055,.007,gold,14);
  for(const side of [-1,1])gate.bolt(side*.091,0,.028,.014);
  gate.flush();
  const capAP=mark(block,'AP',0,0,.061,.08,.045,'#402017');
  const capHE=mark(block,'HE',0,0,.061,.08,.045,'#402017');

  // A spanner clips to an inclined tool locker on the left rear of the basket.
  const tools=group(tower,-.86,0,.62),tool=batch(tools);
  tools.rotation.y=Math.atan2(.8,-.6);add('tools',tools);
  tool.box(0,.515,-.062,.408,.704,.106,rust);
  tool.box(0,.627,-.004,.377,.506,.04,red);
  tool.box(0,.617,.022,.313,.421,.03,0x653b2d);
  tool.box(0,.269,.039,.439,.237,.253,red);
  tool.box(0,.362,.051,.453,.041,.267,orange);
  for(const side of [-1,1]){
    tool.box(side*.174,.082,-.025,.074,.16,.093,blue);
    tool.box(side*.172,.269,.172,.037,.153,.027,steel);
    tool.bolt(side*.172,.281,.189,.012);
    tool.bolt(side*.173,.838,.02,.011);
  }
  plate(tool,0,.269,.18,.243,.071);
  mark(tools,'履带测试',0,.269,.191,.159,.047);
  tool.box(-.106,.605,.053,.036,.303,.029,0xc88242);
  tool.box(-.106,.729,.06,.087,.067,.056,steel);
  tool.box(-.106,.529,.066,.041,.131,.034,0x68391c);
  for(const y of [.518,.708])tool.box(0,y,.057,.106,.034,.037,steel);
  tool.tube(.114,.565,.051,.028,.054,dark);
  tool.flush();
  const warning=lamp(tools,.114,.565,.085,.018);
  const wrench=makeItem('wrench');tools.add(wrench);wrench.position.set(0,.45,.10);
  add('wrench',wrench);
  // Catch a click in the spanner's open jaw, also from an oblique view.
  const target=new T.Mesh(new T.BoxGeometry(.093,.346,.036),clear);
  target.position.y=.17;wrench.add(target);
  let closed;
  return function update(s,dt=1/60){
    const target=s.motion?.reverse?s.motion.anchor:null;
    for(let j=0;j<4;j++){
      const a=slots[j],refilling=s.work==='refill'&&!s.slots[j];
      const filled=refilling?T.MathUtils.smoothstep(s.progress*1.6-j*.19,0,1):1;
      const type=refilling?(j%2?'HE':'AP'):s.slots[j],show=filled>.001&&(!target||target.x!==-1||Math.abs(target.z-socket(j).z)>.001);
      a.ap.visible=show&&type==='AP';a.he.visible=show&&type==='HE';
      a.ap.position.y=a.he.position.y=.23-.62*(1-filled);
      a.light.material.color.setHex(!type?0xf5be50:type==='AP'?0xff7855:0x9ee669);
    }
    if(closed===undefined)closed=+s.loaded;
    closed=T.MathUtils.damp(closed,+s.loaded,23,dt);
    carriage.position.z=.115*s.recoil;
    block.position.y=-.213*(1-closed);
    capAP.visible=s.round==='AP';capHE.visible=s.round==='HE';
    handle.rotation.z=-.62+closed*.84;
    ready.material.color.setHex(s.loaded?0x9ff089:0xffad30);
    wrench.visible=!s.claimed?.includes('wrench')&&s.holding!=='wrench'&&!s.kit.slots.includes('wrench')&&!s.loose?.some(x=>x.type==='wrench')&&target!==hook;
    warning.material.color.setHex(!s.fault?0x9ff089:(Math.sin(12*s.time)>.1?0xff4b24:0x982613));
  };
}
