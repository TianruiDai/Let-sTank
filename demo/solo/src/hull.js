// M4A3(75)W-inspired interior. Metres, +Y up, -Z towards the bow.
// Batch the hull and revolving basket separately, leaving lid pivots free.
import * as T from 'three';

const pi=Math.PI, tau=pi*2, half=pi/2;
const ink=0x1f2b2b, seal=0x303930, shadow=0x364a3a, base=0x496344,
  olive=0x708949, leaf=0x8b9f53, sage=0xa8b37a, cream=0xe3dbad, white=0xffefbe,
  yellow=0xffbd31, ochre=0xba7325, red=0xdc5832, leather=0x7c4127, hide=0xa86239,
  steel=0x737e70, nickel=0xbdc7ad, brass=0xe89d36, rubber=0x282727;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const cube=new T.BoxGeometry();
const pin=new T.CylinderGeometry(1,1,1,6);
const pipe=new T.CylinderGeometry(1,1,1,12);
const plate=new T.CylinderGeometry(1,1,1,32);

function shop(){
  const positions=[],colors=[],palette=new Map();
  const frame=new T.Matrix4(),origin=new T.Matrix4(),mat=new T.Matrix4(),p=V(),q=new T.Quaternion();
  function basis(x=0,y=0,z=0,ry=0){
    frame.makeRotationY(ry).setPosition(x,y,z);
  }
  function piece(color,geo,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    if(rx?.isQuaternion)q.copy(rx);
    else q.setFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
    origin.compose(V(x,y,z),q,V(w,h,d));mat.multiplyMatrices(frame,origin);
    const a=geo.attributes.position,id=geo.index;
    if(!palette.has(color))palette.set(color,new T.Color(color));
    const c=palette.get(color);
    for(let j=0,n=id?id.count:a.count;j<n;j++){
      p.fromBufferAttribute(a,id?id.getX(j):j).applyMatrix4(mat);
      positions.push(p.x,p.y,p.z); colors.push(c.r,c.g,c.b);
    }
  }
  const box=(c,x,y,z,w,h,d,...a)=>piece(c,cube,x,y,z,w,h,d,...a);
  const disc=(c,x,y,z,r,h,axis='y',geo=pipe)=>piece(c,geo,x,y,z,r,h,r,axis==='z'?half:0,0,axis==='x'?half:0);
  function rod(c,r,a,b,sides=pin){
    const v=V(...a),u=V(...b),mid=u.clone().add(v).multiplyScalar(.5);
    u.sub(v);
    piece(c,sides,mid.x,mid.y,mid.z,r,u.length(),r,new T.Quaternion().setFromUnitVectors(V(0,1,0),u.normalize()));
  }
  function rim(c,x,y,z,r,t,axis='y',n=32){
    const g=new T.TorusGeometry(r,t,6,n);
    piece(c,g,x,y,z,1,1,1,axis==='y'?half:0,axis==='x'?half:0);
    g.dispose();
  }
  function annulus(c,x,y,z,inner,outer,thickness,n=48){
    const profile=[[inner,-thickness/2],[outer,-thickness/2],[outer,thickness/2],[inner,thickness/2],[inner,-thickness/2]];
    const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n);
    piece(c,g,x,y,z,1,1,1);g.dispose();
  }
  function bolt(x,y,z,r=.021,c=nickel){
    disc(ink,x,y,z,r*1.35,.009,'z',pin);
    disc(c,x,y,z+.008,r,.016,'z',pin);
  }
  function finish(parent,name,material=null){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    const m=material||new T.MeshLambertMaterial({vertexColors:true});
    const mesh=new T.Mesh(g,m);mesh.name=name;
    parent.add(mesh);return mesh;
  }
  return {box,disc,rim,bolt,piece,annulus,rod,basis,finish};
}

function insignia(b){
  const {box,disc,bolt}=b,x=0,y=0;
  for(const s of [-1,1]){
    for(let j=-1;j<=1;j++){
      const w=.168+.034*j;
      box(shadow,x+s*(.102+w/2),y+j*.057,.002,w,.053,.003);
    }
  }
  disc(base,x,y,.006,.277,.005,'z',plate);
  disc(cream,x,y,.009,.255,.004,'z',plate);
  disc(0x2d5655,x,y,.013,.24,.006,'z',plate);
  disc(0xf6a637,x-.038,y+.032,.017,.164,.003,'z',plate);
  const mark=new T.Shape();
  mark.moveTo(-.183,.145);
  for(const [a,d] of [[-.028,.060],[.012,.045],[.077,.089],[.141,.085],[.191,.054],
    [.134,.052],[.076,.011],[.048,-.014],[-.057,-.205],[-.052,-.049],
    [-.176,-.083],[-.117,-.026],[-.193,-.017],[-.058,.01]])mark.lineTo(a,d);
  const bird=new T.ShapeGeometry(mark);
  b.piece(shadow,bird,x+.012,y-.012,.022,1,1,1);
  b.piece(white,bird,x,y,.027,1,1,1);
  bird.dispose();
  disc(ink,x+.119,y+.066,.031,.009,.004,'z');
}

function lamp(root,add,x,z){
  const lamp=group(root,'Caged work light',x,1.88,z);lamp.scale.setScalar(.53);
  const frame=shop();
  frame.disc(shadow,0,.239,0,.189,.054);
  frame.disc(olive,0,.198,0,.156,.048);
  frame.disc(ochre,0,.158,0,.119,.057);
  frame.disc(ink,0,.132,0,.142,.025);
  frame.disc(steel,0,.119,0,.128,.026);
  frame.rim(steel,0,-.026,0,.111,.009,'y',14);
  frame.rim(brass,0,.068,0,.122,.008,'y',14);
  for(let i=0;i<7;i++){
    const a=tau*i/7,u=Math.sin(a),v=Math.cos(a);
    frame.rod(ink,.008,[u*.123,.126,v*.123],[u*.111,-.026,v*.111]);
    frame.rod(ink,.008,[u*.111,-.026,v*.111],[u*.037,-.081,v*.037]);
  }
  frame.disc(steel,0,-.079,0,.045,.027);
  frame.disc(brass,0,-.096,0,.024,.013,'y',pin);
  frame.finish(lamp,'Wire cage');
  const glass=new T.MeshLambertMaterial({color:0xbda372,emissive:0xffbd54});
  const profile=[[0,-.072],[.052,-.061],[.088,-.026],[.093,.082],[.078,.12],[0,.12]];
  const globe=new T.Mesh(new T.LatheGeometry(profile.map(a=>new T.Vector2(...a)),12),glass);
  lamp.add(globe);add('lamp',lamp);
  return glass;
}

const ivory=0xd5cfa8, linen=0xeee4bf, grayGreen=0x768066;
const sides=[-1,1];

// Rendered from underneath. Map the shape's y coordinate onto local z.
function ceiling(b,outline,holes,height){
  const sheet=new T.Shape(outline.map(v=>new T.Vector2(...v)));
  for(const [x,z,r] of holes){
    const hole=new T.Path();hole.absarc(x,z,r,0,tau,true);sheet.holes.push(hole);
  }
  const panel=new T.ShapeGeometry(sheet,32);
  b.piece(cream,panel,0,height,0,1,1,1,half);panel.dispose();
}

function lowerDeck(b){
  const {box,disc}=b;
  box(ink,0,-.065,-.6,2.75,.094,4.32);
  for(const side of sides){
    const x=side*.688;
    box(grayGreen,x,-.008,-1.945,1.355,.016,1.54);
    for(let r=0;r<8;r++)for(let j=-3;j<=3;j++){
      box(0x99a187,x+j*.145,.002,-1.31-r*.183,.075,.008,.021,0,((j+r)%2?.84:-.84));
    }
    // Ten recessed wet racks with capped access lids beneath the platform.
    for(let j=0;j<5;j++){
      const z=-.926+j*.538;
      box(base,x,-.011,z,1.348,.021,.529);
      box(steel,x,.001,z,1.256,.011,.477);
      box(shadow,x,.007,z,1.173,.006,.402);
      for(const k of sides){
        box(nickel,x+k*.451,.013,z,.013,.017,.40);
        disc(ochre,x+k*.522,.017,z,.028,.015,'y',pin);
      }
    }
  }
  // A low, tapered tunnel between the front two seats, with shaft couplings.
  box(shadow,0,.066,-1.85,.347,.126,1.42);
  disc(ink,0,.142,-1.855,.13,1.44,'z');
  disc(olive,0,.144,-1.847,.123,1.453,'z');
  for(const z of [-2.33,-1.84,-1.335]){
    disc(base,0,.141,z,.145,.1,'z');
    disc(steel,0,.141,z,.15,.047,'z');
    for(const s of sides){
      box(base,s*.15,.085,z,.089,.088,.118);
      disc(nickel,s*.165,.134,z,.018,.016,'y',pin);
    }
  }
  disc(shadow,0,.347,-2.505,.286,.41,'z',plate);
  disc(olive,0,.347,-2.309,.261,.095,'z',plate);
  disc(steel,0,.347,-2.247,.153,.056,'z',plate);
  disc(ink,0,.347,-2.207,.091,.066,'z',pin);
  for(let i=0;i<10;i++){
    const a=tau*i/10;
    b.bolt(.22*Math.sin(a),.347+.22*Math.cos(a),-2.261,.019);
  }
}

function bow(b){
  const {basis,box,bolt,disc}=b;
  basis(0,0,-2.70);
  box(shadow,0,.495,-.065,2.75,1.02,.13);
  box(base,0,1.263,-.065,2.75,.116,.13);
  box(ivory,0,1.105,-.065,.63,.2,.13);
  for(const side of sides){
    const x=side*.625;
    box(ivory,side*1.155,1.105,-.065,.44,.2,.13);
    for(const k of sides){
      for(const [c,t,d] of [[shadow,.072,.024],[olive,.063,.047],[ink,.041,.067],[rubber,.029,.087]]){
        box(c,x,1.105+k*(.10+t/2),d*.5,.62+2*t,t,d);
        box(c,x+k*(.31+t/2),1.105,d*.5,t,.201,d);
      }
      box(leather,x,1.105+k*.145,.075,.506,.043,.038);
      box(hide,x,1.105+k*.145,.093,.436,.027,.016);
      bolt(x+k*.357,1.105,.07,.014);
      for(const h of [.955,1.253])bolt(x+k*.277,h,.054,.012);
    }
    // Fixed roof lids and a short, protected folding handle over each bow crewman.
    disc(ink,x,1.255,.69,.361,.027,'y',plate);
    disc(olive,x,1.243,.69,.332,.031,'y',plate);
    disc(ivory,x,1.225,.69,.305,.019,'y',plate);
    disc(steel,x,1.209,.69,.084,.02,'y',pin);
    disc(shadow,x,1.19,.69,.044,.058,'y',pin);
    disc(red,x,1.158,.69,.018,.266,'x');
    for(const v of sides)disc(nickel,x+v*.27,1.203,.69,.022,.026,'y',pin);
  }
  box(olive,0,.901,.026,.154,.658,.052);
  disc(ink,0,1.105,.064,.047,.028,'z');
  box(red,0,1.055,.089,.043,.174,.035);
  bolt(0,1.109,.102,.014);
  basis();
  for(const s of sides){
    const z=-1.566;
    box(shadow,s*1.079,1.21,z,.486,.122,.117);
    box(base,s*1.084,1.149,z,.528,.029,.15);
    for(const k of sides)disc(nickel,s*1.074+k*.153,1.126,z,.014,.017,'y',pin);
  }
}

function lowerWalls(b){
  const {basis,box,disc,bolt}=b;
  // Sponsons slope inward below the driver's shoulders.
  for(const side of sides){
    basis(1.34*side,0,-.6,-side*half);
    box(ivory,0,.641,-.043,4.32,1.315,.086);
    box(shadow,0,.221,.087,4.265,.45,.178);
    box(base,0,.504,.061,4.272,.235,.125);
    box(olive,0,.595,.105,4.278,.078,.206);
    box(sage,0,.631,.105,4.28,.012,.223);
    box(ink,0,1.213,.023,4.268,.119,.05);
    box(olive,0,1.224,.038,4.268,.066,.066);
    for(let i=-3;i<=3;i++){
      const a=i*.614;
      box(grayGreen,a,.907,.014,.084,.536,.028);
      box(cream,a,.908,.028,.054,.44,.023);
      for(const y of [.696,1.137])bolt(a,y,.039,.012);
      box(base,a,1.112,.051,.047,.077,.032);
      for(const y of [.131,.556])bolt(a,y,.175,.014);
    }
    disc(rubber,0,1.112,.049,.021,4.25,'x');
    disc(ochre,0,1.066,.046,.012,4.25,'x');
    for(let j=0;j<3;j++){
      const x=side*(.06+.52*j);
      box(ink,x,.818,.061,.47,.39,.094);
      box(olive,x,.812,.124,.451,.347,.084);
      box(leaf,x,.983,.102,.457,.042,.13);
      box(shadow,x,.913,.177,.065,.135,.022);
      bolt(x,.888,.195,.015);
    }
    // Diagonal armour returns at the nose.
    box(base,-side*1.923,.939,.143,.273,.649,.069,0,-side*.7);
    box(olive,-side*1.891,.94,.166,.174,.584,.045,0,-side*.7);
    box(cream,-side*1.44,.915,.017,.558,.504,.021);
    for(const k of sides)bolt(-side*1.44+k*.222,.915,.044,.015);
  }
  basis();
  ceiling(b,[[-1.375,-2.741],[1.375,-2.741],[1.375,1.568],[-1.375,1.568]],[[0,0,1.22]],1.27);
  b.annulus(ink,0,1.267,0,1.207,1.31,.065,64);
  b.annulus(steel,0,1.225,0,1.203,1.295,.024,64);
  b.annulus(shadow,0,1.213,0,1.196,1.25,.027,64);
  for(let i=0;i<48;i++){
    const a=i*tau/48;
    disc(nickel,Math.sin(a)*1.268,1.208,Math.cos(a)*1.268,.018,.014,'y',pin);
  }
}

function firewall(b){
  const {basis,box,disc,bolt,rim,rod}=b;
  basis(0,0,1.52,pi);
  box(shadow,0,.632,-.051,2.742,1.316,.102);
  box(cream,0,.765,.011,2.538,.927,.022);
  box(base,0,.18,.011,2.66,.245,.031);
  box(steel,0,1.203,.032,2.625,.075,.063);
  for(const side of sides){
    const x=side*.89;
    disc(base,x,.814,.031,.269,.045,'z',plate);
    disc(ink,x,.814,.057,.224,.022,'z',plate);
    rim(nickel,x,.814,.078,.224,.013,'z',24);
    for(let j=0;j<8;j++){
      const a=j*tau/8;
      bolt(x+.245*Math.sin(a),.814+.245*Math.cos(a),.066,.014);
      const y=(j-3.5)*.05;
      box(steel,x,.814+y,.079,2*Math.sqrt(.216**2-y*y),.017,.033,.38);
    }
    bolt(x,.814,.111,.026);
    box(olive,.504*side,.745,.043,.07,1.013,.041);
    rod(rubber,.021,[side*1.19,.525,.053],[side*1.19,1.168,.053]);
    rod(rubber,.021,[side*1.19,1.168,.053],[.25*side,1.133,.053]);
  }
  box(ink,0,.677,.043,.868,.811,.052);
  box(base,0,.677,.066,.841,.773,.043);
  box(olive,0,.677,.091,.765,.701,.043);
  for(const x of [-.381,0,.381])for(const y of [.326,1.021])bolt(x,y,.117,.016);
  for(let i=0;i<7;i++)box(shadow,0,.455+i*.052,.119,.545,.018,.024);
  for(const s of sides){
    box(steel,s*.108,.93,.164,.035,.035,.084);
    box(brass,.342*s,1.13,.091,.044,.098,.044);
    disc(red,s*.343,1.077,.12,.021,.189,'x');
  }
  disc(rubber,0,.928,.201,.021,.244,'x');
  basis();
}

function platform(b){
  const {box,disc,annulus}=b;
  disc(ink,0,.022,0,1.16,.016,'y',plate);
  disc(steel,0,.03,0,1.135,.013,'y',plate);
  disc(0x536451,0,.036,0,1.015,.012,'y',plate);
  annulus(ochre,0,.04,0,1.018,1.046,.006,48);
  annulus(yellow,0,.043,0,1.024,1.039,.004,48);
  for(let i=0;i<32;i++){
    const a=tau*i/32,c=Math.cos(a),s=Math.sin(a);
    disc(shadow,s*1.085,.039,c*1.085,.023,.008,'y',pin);
    disc(nickel,s*1.085,.044,c*1.085,.015,.01,'y',pin);
    box(i%8?0xb8b794:yellow,s*.973,.043,c*.973,.012,.005,i%8?.036:.079,0,a);
  }
  for(const s of sides)for(const k of sides){
    const x=.383*s,z=.4*k;
    box(shadow,x,.043,z,.578,.006,.574);
    box(0x65735a,x,.049,z,.549,.012,.547);
    for(const a of sides){
      box(steel,x+.221*a,.056,z-.269,.072,.031,.03);
      for(const d of sides)disc(ink,x+.236*a,.055,z+.222*d,.011,.01,'y',pin);
    }
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      if(i===0&&j===1)continue;
      box(0x7a876a,x+.081*i,.056,z+.091*j,.054,.005,.012,0,(i+j)%2?.78:-.78);
    }
    box(ink,x,.056,z+.119,.153,.009,.047);
    box(steel,x,.062,z+.118,.135,.011,.019);
  }
  annulus(shadow,0,.051,0,.051,.103,.021);
  disc(ink,0,.058,0,.067,.029,'y',pin);
  disc(nickel,0,.075,0,.039,.01,'y',pin);
}

function basket(b){
  const {box,annulus,disc,basis,bolt}=b;
  annulus(shadow,0,1.301,0,1.191,1.29,.066,64);
  annulus(olive,0,1.271,0,1.185,1.227,.062,64);
  annulus(ink,0,1.229,0,1.158,1.214,.036,64);
  annulus(steel,0,1.182,0,1.149,1.227,.029,64);
  annulus(base,0,1.157,0,1.155,1.191,.034,64);
  annulus(ochre,0,1.134,0,1.157,1.189,.014,64);
  for(let i=0;i<100;i++){
    const a=tau*i/100,c=Math.cos(a),s=Math.sin(a);
    box(i%10?steel:brass,1.152*s,1.205,1.152*c,.033,.033,.092,0,a);
    if(i%2===0)box(i?white:red,1.2*s,1.322,1.2*c,.018,.018,.067,0,a);
  }
  // The basket is open fore and aft. Keep the centre paths, sight and rack clear.
  for(const s of sides)for(const z of sides){
    const a=Math.atan2(s*.921,z*.391);
    basis(Math.sin(a)*1.122,0,Math.cos(a)*1.122,pi+a);
    box(shadow,0,.611,0,.086,1.14,.05);
    box(olive,0,.612,.029,.065,1.125,.035);
    box(leaf,0,.642,.048,.027,.936,.008);
    for(const y of [.113,1.104]){
      box(base,0,y,.047,.127,.139,.034);
      bolt(0,y,.068,.019);
    }
  }
  basis();
}

function shell(b){
  const {basis,box,bolt,disc}=b;
  // Compound polygon follows the rounded casting, with a flat-sided radio bustle.
  const a=Math.asin(.65/1.28), outline=[[.65,1.32]];
  for(let i=0;i<=25;i++){
    const phi=a+(tau-2*a)*i/25;
    outline.push([1.28*Math.sin(phi),1.28*Math.cos(phi)]);
  }
  outline.push([-.65,1.32]);
  const length=outline.length;
  for(let i=0;i<length;i++){
    const [x,z]=outline[i],[xx,zz]=outline[(i+1)%length];
    const angle=Math.atan2(z-zz,xx-x)+pi,w=Math.hypot(xx-x,zz-z);
    basis((x+xx)*.5,0,(z+zz)*.5,angle);
    // The inner casting is slightly faceted with a chamfer towards the roof.
    box(i%4?cream:ivory,0,1.65,-.045,w+.003,.802,.09);
    box(grayGreen,0,1.345,.001,w+.014,.092,.035);
    box(sage,0,1.393,.016,w+.011,.023,.022);
    box(ivory,0,1.933,.05,w+.034,.233,.067,.711);
    box(shadow,0,1.992,.133,w+.058,.074,.089);
    box(olive,0,1.957,.124,w+.055,.046,.056);
    box(leaf,0,1.937,.128,w+.051,.012,.046);
    const n=Math.max(1,Math.round(w/.28));
    for(let j=0;j<n;j++){
      const d=(j-(n-1)*.5)*w/n;
      bolt(d,1.357,.017,.013);
      bolt(d,1.955,.151,.012);
    }
    // Electrical loom with saddle clamps and mounting bosses.
    disc(ink,0,1.818,.034,.015,w+.025,'x');
    disc(ochre,0,1.817,.047,.009,w+.02,'x');
    if(i%2===0){
      box(steel,0,1.817,.049,.035,.071,.028);
      bolt(0,1.847,.065,.008);
    }
    if([2,7,11,16,20,25].includes(i)){
      box(0xb3b688,0,1.598,.022,.094,.42,.051);
      box(cream,0,1.591,.052,.064,.341,.029);
      for(const y of [1.47,1.75])bolt(0,y,.07,.012);
    }
  }
  basis();
  // Close the upper face of the neck and the projecting corners of the bustle.
  const sill=new T.Shape(outline.map(([x,z])=>new T.Vector2(x,-z)));
  const inner=new T.Path();
  inner.absarc(0,0,1.213,0,tau,true);sill.holes.push(inner);
  const fill=new T.ShapeGeometry(sill,32);
  b.piece(grayGreen,fill,0,1.299,0,1,1,1,-half);fill.dispose();
  ceiling(b,outline,[[.46,.43,.327]],2.02);
  // A small printed swift above the observer's right shoulder.
  const badge=shop();insignia(badge);
  const parent=new T.Group();
  const bird=badge.finish(parent,'Swift insignia');
  const phi=2.26;
  bird.position.set(1.237*Math.sin(phi),1.601,1.237*Math.cos(phi));
  bird.rotation.y=pi+phi;
  bird.scale.setScalar(.705);
  return bird;
}

function turretExtras(b){
  const {basis,disc,box,bolt,rim}=b;
  // Cylindrical red extinguisher with perforated brackets and coiled hose.
  const angle=-.83;
  basis(Math.sin(angle)*1.264,0,Math.cos(angle)*1.264,pi+angle);
  box(shadow,0,1.614,.024,.197,.389,.033);
  disc(rubber,0,1.463,.127,.084,.117);
  disc(red,0,1.593,.127,.082,.323);
  disc(0xbb3e2c,0,1.754,.127,.068,.038);
  disc(brass,0,1.791,.127,.029,.058);
  box(ink,.046,1.812,.124,.158,.021,.046);
  box(white,0,1.6,.21,.09,.094,.011);
  box(red,0,1.615,.217,.072,.016,.006);
  for(const y of [1.472,1.706]){
    disc(steel,0,y,.127,.087,.032);
    box(ink,0,y,.211,.044,.047,.024);
    bolt(0,y,.227,.009);
  }
  for(const s of sides)disc(rubber,.125*s,1.59,.072,.017,.388);
  // Protected ceiling extractor in front of the turret.
  basis();
  const z=-.828;
  disc(shadow,0,1.997,z,.229,.045,'y',plate);
  disc(olive,0,1.959,z,.194,.039,'y',plate);
  disc(ink,0,1.934,z,.157,.027,'y',plate);
  rim(steel,0,1.913,z,.152,.011,'y',20);
  for(let i=0;i<6;i++)box(steel,0,1.91,z,.021,.017,.304,0,pi*i/6);
  disc(leaf,0,1.889,z,.044,.023,'y',pin);
  for(const s of sides){
    const a=s*.9;
    box(olive,a,1.968,.212,.068,.11,.049);
    box(olive,a,1.968,-.209,.068,.11,.049);
    disc(leather,a,1.91,0,.022,.468,'z');
    for(const k of sides)disc(steel,a,1.91,.204*k,.029,.054,'z');
  }
}

function group(parent,name,x=0,y=0,z=0){
  const g=new T.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;
}

function loaderLid(b){
  const {box,disc,annulus,basis}=b;
  basis(-.55,0,-.03);
  // The port-side loader's hatch stays closed.
  disc(ink,0,2.005,0,.36,.028,'y',plate);
  annulus(olive,0,1.985,0,.289,.345,.031);
  annulus(yellow,0,1.964,0,.318,.329,.013);
  disc(base,0,1.984,0,.288,.029,'y',plate);
  disc(leaf,0,1.959,0,.254,.026,'y',plate);
  for(let i=0;i<10;i++){
    const phi=i*tau/10;
    disc(nickel,.305*Math.sin(phi),1.965,.305*Math.cos(phi),.013,.016,'y',pin);
  }
  for(const s of sides){
    box(shadow,s*.129,1.936,0,.032,.101,.054);
    box(olive,0,1.936,s*.113,.368,.026,.035);
  }
  disc(red,0,1.896,0,.022,.279,'x');
  basis();
}

function splitHatch(tower,add){
  const collar=group(tower,'Command cupola',.46,2.02,.43),ring=shop();
  for(const [c,y,r,R,h] of [
    [shadow,-.013,.302,.39,.046],[olive,-.052,.302,.371,.039],
    [yellow,-.072,.312,.34,.01],[ink,.017,.301,.353,.058],
    [steel,.055,.302,.356,.024],[base,.084,.31,.352,.036]]){
    ring.annulus(c,0,y,0,r,R,h,48);
  }
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    ring.disc(nickel,.354*Math.sin(a),-.074,.354*Math.cos(a),.011,.014,'y',pin);
  }
  // The latch below the sill remains clickable with both leaves swung out.
  for(const s of sides){
    ring.box(base,s*.075,-.102,.326,.041,.088,.067);
    ring.disc(steel,.323*s,.095,0,.036,.274,'z');
    ring.disc(shadow,.323*s,.095,0,.04,.168,'z');
  }
  ring.disc(red,0,-.141,.322,.021,.236,'x');
  ring.finish(collar,'Hatch surround');
  const hinges=sides.map(s=>{
    const hinge=group(collar,'Split lid hinge',.321*s,.1);
    const halfLid=group(hinge,'Lid half',-.321*s);
    const side=shop();
    // Two rigid half-discs, each hinged outwards along its straight pivot.
    for(const [r,h,y,c] of [[.332,.056,.028,shadow],[.297,.021,-.009,olive],[.26,.017,-.02,leaf]]){
      const shape=new T.CylinderGeometry(r,r,h,20,1,false,0,pi);
      side.piece(c,shape,0,y,0,1,1,1,0,s===1?0:pi);
      shape.dispose();
    }
    side.box(base,s*.021,-.024,0,.043,.04,.56);
    side.box(steel,s*.018,-.049,0,.036,.016,.422);
    for(const k of sides){
      side.box(olive,s*.137,-.034,k*.089,.042,.069,.035);
      side.disc(nickel,s*.025,-.061,k*.172,.012,.013,'y',pin);
    }
    side.disc(hide,s*.137,-.074,0,.017,.218,'z');
    side.finish(halfLid,'Armoured hatch half');
    return hinge;
  });
  add('hatch',collar);
  let swing=0;
  return (open,dt)=>{
    swing=T.MathUtils.clamp(swing+(open?1:-1)*dt*1.61,0,1);
    hinges.forEach((hinge,i)=>hinge.rotation.z=-sides[i]*1.86*T.MathUtils.smoothstep(swing,0,1));
  };
}

export function buildHull(root,add,tower=root){
  const fixed=shop();
  lowerDeck(fixed);lowerWalls(fixed);bow(fixed);firewall(fixed);
  fixed.finish(root,'Hull, drivers and engine bulkhead');
  const b=shop();
  platform(b);basket(b);
  const badge=shell(b);
  tower.add(badge);
  turretExtras(b);loaderLid(b);
  b.finish(tower,'Cast turret, ring and revolving platform');
  const swing=splitHatch(tower,add);
  const lights=[lamp(tower,add,.56,-.58),lamp(tower,add,-.45,.69)];
  let level=0;
  return function update(s,dt){
    const elapsed=Math.max(0,dt||0);
    swing(!!s.hatch,elapsed);
    level=T.MathUtils.damp(level,s.lights?1:0,18,elapsed);
    lights.forEach((m,i)=>{m.emissiveIntensity=.018+level*(1.81+.042*Math.sin((s.time||0)*14+i));});
  };
}
