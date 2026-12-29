import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const pi=Math.PI,vec=(...a)=>new T.Vector3(...a);
const coat=0x82964c,trim=0x586834,khaki=0xc9a961,belt=0x683720,strap=0x9c572e;
const brass=0xf8ad39,light=0xffdf78,ink=0x301c1a,steel=0x354249,dark=0x211a24;
const chestnut=0x713923,glove=0xc96d32,honey=0xf3974e,cream=0xfff4d2;

// Shapes at each articulated joint are baked into a single vertex-colour mesh.
// Upright in Y, facing +Z. Distant soldiers use the same proportions with
// fewer polygons and no small seams, freckles or decorative fasteners.
export function sculpt(build,detail=false){
  const parts=[];
  function add(g,col,x,y,z,rx=0,ry=0,rz=0){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateX(rx).rotateY(ry).rotateZ(rz);g.translate(x,y,z);
    const normal=g.attributes.normal,c=new T.Color(col);
    const colors=new T.BufferAttribute(new Float32Array(3*normal.count),3);
    for(let i=0;i<normal.count;i++){
      const f=.94+.11*normal.getY(i);
      colors.setXYZ(i,c.r*f,c.g*f,c.b*f);
    }
    g.setAttribute('color',colors);parts.push(g);
  }
  const box=(c,x,y,z,w,h,d,...r)=>add(new T.BoxGeometry(w,h,d),c,x,y,z,...r);
  const pad=(c,x,y,z,w,h,d,r,...angles)=>add(detail?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z,...angles);
  const round=(c,x,y,z,w,h,d,...r)=>{
    const large=w>.18||h>.23;
    const n=detail?large?32:14:large?14:8;
    add(new T.SphereGeometry(1,n,n/2).scale(w,h,d),c,x,y,z,...r);
  };
  const tube=(c,x,y,z,r,h,r2=r,...angles)=>add(new T.CylinderGeometry(r,r2,h,detail?22:10),c,x,y,z,...angles);
  function line(c,r,...points){
    const path=new T.CatmullRomCurve3(points.map(p=>vec(...p)));
    add(new T.TubeGeometry(path,(points.length-1)*(detail?5:2),r,detail?8:5,false),c,0,0,0);
  }
  build({add,box,pad,round,tube,line});
  const geo=mergeGeometries(parts);
  parts.forEach(p=>p.dispose());
  return geo;
}

function tunic({round,pad,tube,line},detail,player){
  // Pea-green greatcoat, overstuffed pack, bedroll and cross-braced webbing.
  pad(0x5b4c2f,0,.295,-.296,.575,.45,.213,.065);
  pad(0x948841,0,.297,-.343,.52,.372,.172,.064);
  pad(0xb19c56,0,.325,-.39,.512,.206,.125,.036);
  tube(0xceb474,0,.508,-.34,.092,.6,.092,0,0,pi/2);
  round(trim,0,.07,0,.339,.137,.266);
  round(coat,0,.239,.008,.359,.328,.31);
  round(0x657641,0,.081,.007,.34,.083,.296);
  round(belt,0,.116,.009,.368,.123,.331);
  round(strap,0,.122,.012,.37,.088,.333);
  pad(belt,0,.121,.341,.15,.102,.031,.014);
  pad(brass,0,.121,.352,.128,.093,.032,.013);
  pad(0x96632f,0,.121,.37,.093,.062,.009,.005);
  pad(light,0,.12,.38,.041,.012,.009,.004);
  for(const side of [-1,1]){
    const x=side*.184;
    pad(belt,x,.482,-.338,.055,.245,.207,.022);
    const p=[[side*.23,.45,.105],[side*.206,.357,.238],[x,.17,.275]];
    line(0x9e7339,.041,...p);
    line(khaki,.034,...p.map(([x,y,z])=>[x,y,z+.012]));
    pad(brass,x*1.1,.314,.28,.096,.051,.017,.008,.12,.52*side);
    pad(belt,side*.231,.146,.245,.172,.171,.102,.026,0,.68*side);
    pad(strap,side*.234,.173,.259,.181,.104,.123,.025,0,.68*side);
    round(brass,side*.277,.154,.31,.017,.017,.017);
    if(detail){
      pad(0x9caa5b,side*.31,.325,.079,.105,.075,.167,.03);
      pad(brass,side*.188,.311,-.461,.042,.056,.02,.005);
    }
  }
  if(detail)for(let j=0;j<4;j++)round(brass,0,.22+j*.046,.32-j*.004,.012,.012,.009);
  // Gold neckerchief for the crewman, sky blue for friendly infantry.
  const scarf=player?0xffc237:0x44baeb,shadow=player?0xe57b18:0x186caa;
  round(shadow,0,.467,.053,.32,.124,.299);
  round(scarf,0,.495,.073,.313,.115,.307);
  pad(shadow,.156,.331,.33,.095,.171,.052,.02,.18,0,.51);
  pad(scarf,.089,.311,.358,.092,.164,.044,.015,-.11,0,.11);
  round(shadow,.116,.42,.368,.068,.059,.049);
  round(scarf,.109,.433,.379,.06,.051,.041);
}

function helmet({round,pad,tube,line},detail){
  // Leather flying helmet; raised amber rims, petrol-blue lenses, headset.
  round(0x502c1f,0,.111,-.036,.424,.385,.406);
  round(0xbf6e35,0,.147,-.041,.417,.356,.403);
  for(const s of [-1,1]){
    line(belt,.022,[s*.109,.296,.3],[s*.092,.444,.17],[s*.078,.489,-.05],[s*.092,.413,-.284],[s*.122,.126,-.404]);
    pad(chestnut,s*.355,.08,.153,.11,.295,.121,.047,-.19,.48*s);
    round(belt,s*.398,.017,-.015,.092,.177,.142);
    round(steel,s*.433,.023,-.012,.076,.146,.121);
    tube(0x222831,s*.469,.026,-.015,.084,.063,.086,0,0,pi/2);
    tube(0x64746a,s*.498,.026,-.015,.064,.028,.064,0,0,pi/2);
    round(strap,s*.343,.111,.155,.076,.155,.094,0,0,.22*s);
    line(belt,.047,[s*.282,.205,.286],[s*.419,.18,-.008],[s*.311,.196,-.293],[0,.199,-.427]);
    round(ink,s*.168,.23,.279,.184,.159,.082,0,.28*s,.1*s);
    round(brass,s*.168,.236,.30,.175,.144,.084,0,.28*s,.1*s);
    round(0x63321b,s*.169,.238,.32,.155,.124,.072,0,.28*s,.1*s);
    round(0x15303d,s*.169,.24,.337,.145,.109,.065,0,.28*s,.1*s);
    round(0x22647b,s*.17,.249,.357,.131,.092,.055,0,.28*s,.1*s);
    round(0x49b4c6,s*.17,.276,.366,.119,.063,.051,0,.28*s,.1*s);
    round(0xb5f4ec,s*.17-.025,.265,.42+.01*s,.031,.077,.008,-.06,.3*s,-.65);
    round(cream,s*.17-.061,.276,.417+.021*s,.018,.019,.009);
    if(detail){
      round(0x88dfe6,s*.17+.028,.267,.42-.008*s,.01,.067,.005,-.03,.3*s,-.65);
      for(let j=0;j<4;j++)round(0xe8a55d,s*(.138-.004*j),.41+j*.018,.196-.035*j,.005,.011,.007,-.62);
      round(light,s*.184,.364,.317,.056,.008,.01,0,.18*s,.085*s);
      tube(brass,s*.515,.026,-.015,.023,.009,.023,0,0,pi/2);
      round(0xde8f4f,s*.295,.344,.088,.09,.027,.141,.42,-.24,s*-.89);
    }
  }
  pad(belt,0,.238,.365,.065,.066,.046,.009);
  pad(brass,0,.249,.389,.057,.041,.02,.007);
  // Form the cheek and the jaw with a continuous, bottom-heavy face profile.
  round(0xf59b66,0,-.012,.072,.374,.327,.335);
  round(0xffb57e,0,-.02,.084,.367,.317,.338);
  for(const s of [-1,1]){
    round(0xff8a69,s*.245,-.081,.33,.075,.037,.01,0,.73*s);
    if(detail)for(const [x,y,z] of [[.219,-.08,.368],[.246,-.072,.352],[.234,-.099,.351]])round(0xd36648,x*s,y,z,.007,.007,.005);
  }
  round(0xc85540,0,-.061,.414,.096,.071,.069);
  round(0xff8060,0,-.052,.433,.092,.067,.068);
  round(0xffb782,-.025,-.026,.492,.028,.012,.009,0,-.15,.23);
}

function expression({round,line},m){
  const sad=m==='sad',angry=m==='angry',shock=m==='shock',happy=m==='happy',wink=m==='wink';
  const joy=happy||wink;
  for(const s of [-1,1]){
    const x=.143*s,closed=happy||m==='blink'||(wink&&s===1);
    const y=shock?.005:sad?-.01:0;
    const eyebrowY=angry?.038:shock?.088:sad?.064:.076;
    // Independent brow tilt and eye silhouette let each emotion read at HUD scale.
    round(0x64321d,x,eyebrowY,.376,.078,.021,.021,0,s*.39,s*(angry?.45:sad?-.45:happy?.23:-.08));
    if(closed){
      line(ink,.015,[s*.092,-.013,.411],[x,happy?.013:0,.4],[s*.191,-.012,.379]);
    }else{
      const h=angry?.036:shock?.078:sad?.046:.058,w=shock?.058:.038;
      round(dark,x,y,.393,w,h,.024,0,.39*s);
      round(cream,x-.009,y+h*.42,.415+.003*s,.012,.014,.009);
      round(0x9b5537,x+.009,y-h*.62,.413-.004*s,.011,.009,.006);
    }
    if(angry)round(0xff674c,.24*s,-.088,.327,.091,.059,.022,0,s*.72);
    // Two curling halves of the same moustache as the cartouche in the HUD.
    const tip=joy?-.068:sad?-.197:angry?-.148:-.105;
    round(ink,.084*s,-.115,.394,.1,.047,.042,0,.22*s,(joy?.22:sad?-.45:-.09)*s);
    line(ink,.023,[s*.09,-.116,.406],[s*.166,tip*.58-.062,.382],[s*.209,tip,.357]);
  }
  if(joy){
    round(ink,0,-.183,.353,.113,.071,.025,.52);
    round(cream,0,-.158,.381,.094,.024,.014,.52);
    round(0xff7772,0,-.219,.35,.065,.026,.014,.52);
  }else if(shock){
    round(ink,0,-.195,.358,.052,.063,.024,.48);
    round(0xe85e52,0,-.224,.349,.032,.019,.014,.5);
  }else{
    const y=angry||sad?-.208:-.179,mid=angry||sad?-.175:-.211;
    line(ink,.013,[-.061,y,.445+y*.48],[0,mid,.454+mid*.48],[.061,y,.445+y*.48]);
  }
}

function hand({round,pad},gesture,mirror=1){
  round(0x924520,0,0,0,.096,.097,.079);
  round(glove,0,.01,.01,.094,.096,.077);
  if(gesture==='palm'){
    for(let j=0;j<4;j++){
      const n=j-1.5;
      pad(j===0?honey:glove,.055*n,.102-.014*n*n,.014,.044,.172,.061,.021,0,0,-.157*n);
    }
    round(honey,.054*mirror,.009,.052,.07,.035,.028,0,0,-.25*mirror);
  }else if(gesture==='salute'){
    for(let j=0;j<4;j++){
      const y=(j-1.5)*.043;
      pad(j===3?honey:glove,.09,y,.014,.161+j*.017,.045,.077,.021,0,0,.03);
    }
    pad(honey,.032,-.063,.038,.138,.054,.081,.025,0,0,.44);
  }else{
    for(let j=0;j<4;j++)round(j===3?honey:glove,.032*mirror,(j-1.5)*.043,.052,.074,.028,.047);
    if(gesture==='wink'){
      pad(honey,.038,.128,.048,.077,.168,.08,.037,0,0,.25);
      round(glove,.049,.089,.05,.047,.045,.042);
    }else round(honey,.063*mirror,.04,.068,.045,.048,.033);
  }
}

const moods=['idle','blink','happy','salute','angry','shock','sad','wink'];
// pool(geometry, capacity) returns an instanced draw function. The same pose
// code is used by the on-foot allies and the player's emote portrait.
export function crewRig(pool,count,portrait=false){
  const make=(fn,n=1)=>pool(sculpt(fn,portrait),count*n);
  const body=make(g=>tunic(g,portrait,portrait)),head=make(g=>helmet(g,portrait));
  const faces=Object.fromEntries(moods.map(m=>[m,make(g=>expression(g,m))]));
  const tears=make(({round})=>{
    round(0x4098cc,0,0,0,.032,.054,.023);
    round(0x7ee4ff,0,.006,.006,.031,.049,.022);
    round(cream,-.009,.013,.026,.009,.018,.006);
  },2);
  const sleeve=make(({round,tube})=>{
    round(coat,0,.49,0,.134,.815,.129);
    tube(trim,0,.61,0,.136,.22,.129);
    tube(portrait?brass:0x3db4f3,0,.602,0,.139,.141,.137);
  },2);
  const forearm=make(({round,tube})=>{
    round(trim,0,.37,0,.123,.754,.122);
    round(coat,0,.42,0,.12,.619,.12);
    tube(belt,0,.821,0,.097,.269,.114);
    tube(strap,0,.826,0,.101,.118,.111);
  },2);
  const fist=make(g=>hand(g,'idle'),2);
  const salute=make(g=>hand(g,'salute')),thumb=make(g=>hand(g,'wink'));
  const right={fist,salute,thumb,palm:make(g=>hand(g,'palm'))};
  const left={fist:make(g=>hand(g,'idle',-1)),palm:make(g=>hand(g,'palm',-1))};
  const torso=new T.Matrix4(),neck=new T.Matrix4(),m=new T.Matrix4();
  const local=new T.Object3D(),up=vec(0,1,0),v=vec(),a=vec(),b=vec(),c=vec();
  function joint(parent,x,y,z,rx=0,ry=0,rz=0,size=1){
    local.position.set(x,y,z);local.scale.setScalar(size);
    local.rotation.set(rx,ry,rz,'YXZ');local.updateMatrix();
    return m.multiplyMatrices(parent,local.matrix);
  }
  function arm(mesh,from,to){
    v.subVectors(to,from);local.position.copy(from);
    local.scale.set(1,v.length(),1);
    local.quaternion.setFromUnitVectors(up,v.normalize());local.updateMatrix();
    mesh(m.multiplyMatrices(torso,local.matrix));
  }
  return function draw(base,t,emotion='idle',walk=0,gear=null,action=null){
    if(action)emotion=action.face;
    const mood=moods.includes(emotion)?emotion:'idle';
    const wave=Math.sin(t*3.7),fast=Math.sin(t*12.8),idle=mood==='idle';
    const shy=mood==='sad',puff=mood==='angry',joy=mood==='happy',scared=mood==='shock',winking=mood==='wink';
    const bounce=action?action.bob:joy?Math.abs(fast)*.036:scared?wave*.012:wave*.007;
    if(action)torso.copy(joint(base,0,bounce,0,.035+action.bend,action.turn,action.lean));
    else torso.copy(joint(base,0,bounce,0,.035+Math.abs(walk)*.15,walk*.163,walk*.087+(shy?.035*wave:0)));
    body(torso);
    const pitch=joy?-.12+.08*fast:shy?.12+.038*fast:scared?-.126:puff?.068:wave*.026;
    const tilt=winking?.155:joy?.06*wave:puff?.028*fast:wave*.03;
    if(action)neck.copy(joint(torso,0,.806+bounce,.021,action.pitch,action.yaw,action.tilt));
    else neck.copy(joint(torso,0,.806+bounce,.021,pitch-(gear?.pitch||0),(idle?.09:.02)*wave,tilt));
    // A crew mate can attach goggles, tools and a gun to the same joints.
    // Save the animated transforms, including the bob during each step.
    if(gear){gear.body.copy(torso);gear.head.copy(neck);}
    head(neck);
    faces[!action&&idle&&t%4.33>4.19?'blink':mood](neck);
    for(const s of [-1,1]){
      if(shy){
        const d=((t*1.7+s*.15)%1+1)%1;
        tears(joint(neck,s*(.193+d*.027),-.049-d*.207,.403-d*.088,.4,0,0,1-d*.56));
      }
      a.set(s*.286,.374,.02);
      b.set(s*.405,.2,.078);
      c.set(s*.403,.073,.208+s*walk*.37);
      let pose=fist,roll=s*.25,yaw=-.13*s;
      const grip=s<0?gear?.right:gear?.left;
      if(action){
        const target=s<0?action.right:action.left;
        b.set(target.ex,target.ey,target.ez);c.set(target.x,target.y,target.z);
        pose=(s<0?right:left)[target.hand];roll=target.roll;yaw=target.yaw;
      }else if(grip){
        c.copy(grip);
        const elbow=s<0?gear.rightElbow:gear.leftElbow;
        if(elbow)b.copy(elbow);
        else{
          b.lerpVectors(a,c,.46);
          b.x+=s*.135;b.y-=.163;
        }
      }else if(mood==='salute'&&s===-1){
        b.set(-.528,.53,.116);c.set(-.437,.762,.341);
        pose=salute;roll=.41;
      }else if(winking&&s===-1){
        b.set(-.451,.26,.224);c.set(-.404,.462+wave*.025,.413);
        pose=thumb;roll=.1;
      }else if(joy||puff||scared){
        b.set(s*.451,.31,.217);
        c.set(s*.396,scared?.583:joy?.512+.047*fast:.435+.021*fast,.394);
      }else if(shy){
        c.set(s*.163,.191,.364);b.set(s*.372,.157,.184);
      }
      arm(sleeve,a,b);arm(forearm,b,c);
      pose(joint(torso,c.x,c.y,c.z,.02,yaw,roll));
    }
  };
}

// Boot soles sit at the origin in the rest pose. While walking, lift the
// swinging knee and solve the hip height against the planted heel or toe.
export function crewLegs(pool,count,detail=false){
  const thigh=pool(sculpt(({tube,round})=>{
    tube(0x62673b,0,-.12,0,.143,.292,.128);
    round(0x5c6035,0,-.234,.012,.136,.092,.144);
    tube(0x80844d,0,-.18,0,.136,.034,.134);
  },detail),count*2);
  const bootShape=sculpt(({pad,tube,round})=>{
    tube(0x543226,0,-.134,0,.122,.233,.111);
    tube(0x87573b,0,-.068,0,.139,.071);
    round(0x6a3d25,0,-.217,.077,.129,.091,.164);
    pad(0x5b3526,0,-.243,.051,.248,.138,.338,.029);
    pad(0x272228,0,-.305,.051,.255,.051,.356,.015);
    if(detail){
      pad(0x251917,0,-.112,.119,.097,.086,.021,.006);
      for(const y of [-.096,-.134])pad(0xb18056,0,y,.127,.114,.017,.02,.004);
      tube(0x45261b,0,-.038,0,.143,.018);
      for(const x of [-1,1])pad(brass,x*.132,-.065,0,.021,.051,.062,.005);
    }
  },detail);
  bootShape.computeBoundingBox();
  const sole=-bootShape.boundingBox.min.y,front=bootShape.boundingBox.max.z;
  const boot=pool(bootShape,count*2),shin=new T.Matrix4();
  // Fold the rigid legs into a W, with both thighs forward and the heels
  // sweeping outwards. The boot rolls from its sole onto its toe, so use
  // that moving support point to set the hip height throughout the turn.
  function folded(base,flex){
    const turn=T.MathUtils.smoothstep(flex,.18,.97);
    const hip=-.088-1.589*flex,foot=1.562*flex*flex;
    const kneeY=-.271*Math.cos(hip),kneeZ=-.271*Math.sin(hip);
    const toe=sole*Math.cos(foot)+front*Math.sin(foot);
    base.elements[13]=toe-kneeY;
    base.elements[14]=-.096*flex-.081*Math.sin(pi*flex);
    shin.makeRotationX(foot);
    for(const side of [-1,1]){
      const x=side*(.149+.059*turn),z=.031*side*(1-turn);
      thigh(m.makeRotationX(hip).setPosition(x,0,z).premultiply(base));
      boot(m.makeRotationY(-side*1.09*turn).multiply(shin)
        .setPosition(x,kneeY,z+kneeZ).premultiply(base));
    }
    return 0;
  }
  const m=new T.Matrix4();
  return function draw(base,stride,moving,seated=false,action=null){
    if(action?.seat>0&&!seated)return folded(base,action.seat);
    const swing=moving?.46*moving*Math.sin(stride):0;
    const step=action?action.step:moving?moving*Math.cos(stride):0;
    const restHip=-.088-(action?.knees||0);
    const kick=action ? .97 : .33,ankle=action ? .21 : .49;
    // Push the hips back as the knees bend, keeping the planted soles fixed.
    if(action)base.elements[14]=.271*(Math.sin(restHip)-Math.sin(-.088));
    let height=0;
    for(const side of [-1,1]){
      const lift=Math.max(0,step*side);
      const hip=seated ? -1.39 : swing*side+restHip-kick*lift;
      const foot=swing*side*.44+ankle*lift;
      const lowest=.271*Math.cos(hip)+.331*Math.cos(foot)+(foot>0?.229:-.127)*Math.sin(foot);
      height=Math.max(lowest,height);
    }
    base.elements[13]=height;
    for(const side of [-1,1]){
      const lift=Math.max(0,step*side);
      const hip=seated ? -1.39 : swing*side+restHip-kick*lift;
      const foot=swing*side*.44+ankle*lift;
      const x=.149*side,z=.031*side;
      thigh(m.makeRotationX(hip).setPosition(x,0,z).premultiply(base));
      boot(m.makeRotationX(foot).setPosition(x,-.271*Math.cos(hip),z-.271*Math.sin(hip)).premultiply(base));
    }
    return swing;
  };
}
