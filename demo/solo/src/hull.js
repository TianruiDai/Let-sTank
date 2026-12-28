// Walkable M4 cabin, measured in metres. The front wall faces local -Z.
// Everything bolted down is batched into one mesh, including the trim.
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

function deck(b){
  const {box,disc,annulus}=b;
  box(ink,0,-.05,0,4,.08,6.7);
  for(let j=0;j<6;j++){
    const z=(j-2.5)*1.094;
    for(let i=-1;i<=1;i++){
      const x=i*1.292;
      box((i+j)%2?0x5a6754:0x596956,x,-.012,z,1.273,.024,1.077);
      for(const u of [-1,1]){
        for(const v of [-1,1])disc(0x344339,x+u*.584,.001,z+v*.479,.024,.005,'y',pin);
        box(0x819074,x+u*.622,.001,z,.009,.003,.95);
      }
      // Raised, staggered checker plate. Leave the central turntable clear.
      for(let v=-3;v<=3;v++)for(let u=-3;u<=3;u++){
        const a=x+u*.149,d=z+v*.129;
        if(a*a+d*d<1.08)continue;
        box(0x738168,a,.002,d,.083,.008,.025,0,(u+v)%2?.81:-.81);
      }
    }
  }
  // A painted centre line on each side of the aisle and direction arrows.
  for(const s of [-1,1]){
    for(const end of [-1,1]){
      box(ochre,s*.633,.004,end*2.034,.059,.007,2.11);
      box(0xf4c457,s*.633,.008,end*2.034,.052,.004,2.11);
      for(let i=0;i<8;i++)box(yellow,s*.723,.008,end*(1.09+i*.273),.078,.005,.143,0,-.43*s*end);
      for(let i=0;i<2;i++)box(0xe7dba5,s*.091,.008,end*1.37+.164*i,.239,.006,.049,0,-.542*s);
    }
  }
  disc(ink,0,.005,0,1.049,.018,'y',plate);
  disc(0x66765d,0,.013,0,1.018,.019,'y',plate);
  disc(0x495846,0,.019,0,.897,.014,'y',plate);
  disc(0x53634f,0,.024,0,.836,.011,'y',plate);
  annulus(0xf2bd49,0,.033,0,.802,.824,.003);
  for(let i=0;i<24;i++){
    const a=tau*i/24,s=Math.sin(a),c=Math.cos(a);
    disc(shadow,s*.962,.025,c*.962,.041,.009,'y',pin);
    disc(nickel,s*.962,.032,c*.962,.026,.011,'y',pin);
    box(i%3?0xa5ae80:yellow,s*.757,.033,c*.757,.019,.004,i%3?.042:.079,0,a);
  }
  // Allied recognition mark, painted on the rotating basket floor.
  const star=new T.Shape();
  for(let i=0;i<10;i++){
    const a=tau*i/10,r=i%2?.219:.552;
    if(i)star.lineTo(r*Math.sin(a),r*Math.cos(a));else star.moveTo(0,r);
  }
  const insignia=new T.ShapeGeometry(star);
  b.piece(0xd6d8ac,insignia,0,.034,0,1,1,1,-half);
  insignia.dispose();
  annulus(0xd6d8ac,0,.033,0,.574,.6,.003);
}

function port(b,x,bottom,w,h){
  const {box,bolt,disc}=b,y=bottom+h/2,top=bottom+h;
  // All framing grows outwards from the optical opening. No glass mesh or
  // hidden face crosses the sightline, even along the edges.
  for(const side of [-1,1]){
    for(const [c,t,d] of [[shadow,.115,.025],[olive,.098,.044],[leaf,.084,.056],[ink,.056,.070],[seal,.04,.078]]){
      box(c,x,y+side*(h+t)/2,d*.5,w+2*t,t,d);
      box(c,x+side*(w+t)/2,y,d*.5,t,h,d);
    }
    for(const j of [-1,1])bolt(x+side*(w*.5+.076),y+j*(h*.5+.06),.057,.015);
    bolt(x+side*(w*.5+.076),y,.058,.016);
    for(let k=-1;k<=1;k++)bolt(x+.251*k*w,y+side*(h*.5+.073),.058,.013);
  }
  box(ink,x,top+.123,.035,w*.813,.121,.07);
  box(leather,x,top+.139,.056,w*.791,.108,.057);
  box(hide,x,top+.143,.076,w*.773,.068,.022);
  for(const s of [-1,1]){
    box(steel,x+s*w*.304,top+.127,.073,.058,.119,.039);
    bolt(x+s*w*.304,top+.128,.093,.013);
    disc(ink,x+s*w*.31,bottom-.094,.056,.033,.168,'x');
    disc(nickel,x+s*w*.31,bottom-.094,.058,.035,.095,'x');
    box(olive,x+s*w*.31,bottom-.134,.029,.078,.081,.036);
  }
}
function bulkhead(b,width,openings,ribs){
  const {box,disc,bolt}=b;
  const bottom=openings.length?openings[0][1]:1.31;
  const top=openings.length?bottom+openings[0][3]:1.94;
  box(base,0,.583,-.042,width,.946,.084);
  box(shadow,0,.069,-.042,width,.138,.084);
  box(cream,0,(bottom+1.056)/2,-.042,width,bottom-1.056,.084);
  box(cream,0,(top+2.47)/2,-.042,width,2.47-top,.084);
  let start=-width/2;
  for(const a of openings){
    const [x,y,w,h]=a,u=x-w/2;
    box(cream,(u+start)/2,y+h/2,-.042,u-start,h,.084);
    port(b,x,y,w,h);
    start=x+w/2;
  }
  box(cream,(start+width/2)/2,(top+bottom)/2,-.042,width/2-start,top-bottom,.084);
  box(shadow,0,.126,.009,width,.184,.018);
  box(olive,0,.169,.019,width,.066,.038);
  box(sage,0,.211,.009,width,.019,.018);
  box(shadow,0,1.044,.01,width,.137,.02);
  box(olive,0,1.061,.022,width,.097,.028);
  box(yellow,0,1.091,.036,width,.019,.012);
  for(const x of ribs){
    box(shadow,x,1.172,.017,.149,2.338,.034);
    box(olive,x,1.215,.035,.105,2.21,.034);
    box(leaf,x,1.217,.053,.056,2.209,.012);
    for(let j=0;j<6;j++)bolt(x,.27+.371*j,.061,.018);
    box(base,x,.112,.042,.201,.147,.077);bolt(x,.114,.081,.028);
  }
  // Angled shoulder where the side armour meets the roof.
  box(shadow,0,2.311,.089,width,.365,.13,.86);
  box(olive,0,2.295,.14,width,.32,.074,.86);
  box(leaf,0,2.191,.059,width,.057,.043);
  box(ink,0,2.4,.282,width,.086,.092);
  box(sage,0,2.407,.29,width,.052,.087);
  for(let i=-width/2+.29;i<width/2-.14;i+=.343){
    bolt(i,.161,.038,.015);bolt(i,2.193,.081,.017);
    box(base,i,2.315,.177,.072,.293,.038,.86);
  }
  // Woven wiring, clipped into saddle brackets below the headliner.
  disc(ink,0,2.145,.077,.025,width,'x');
  disc(ochre,0,2.136,.096,.014,width,'x');
  for(let i=-width/2+.32;i<width/2;i+=.625){
    box(steel,i,2.149,.095,.042,.078,.035);
    bolt(i,2.173,.114,.011);
  }
}

// Painted, not interactive. A fork-tailed swift on the crew's insignia.
function insignia(b){
  const {box,disc,bolt}=b,x=-2.421,y=1.63;
  for(const s of [-1,1]){
    for(let j=-1;j<=1;j++){
      const w=.301+.047*j;
      box(shadow,x+s*(.102+w/2),y+j*.075,.002,w,.053,.003);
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
  // Reinforced webbing strips over the rear cable channels.
  for(const a of [2.13,2.66]){
    box(shadow,a,1.633,.015,.099,.617,.03);
    box(hide,a,1.632,.037,.076,.563,.023);
    for(const end of [-1,1]){
      box(steel,a,1.633+end*.282,.043,.118,.072,.035);
      bolt(a,1.633+end*.282,.065,.017);
    }
  }
  for(let j=-1;j<=1;j++){
    disc(ink,2.391,1.627+j*.094,.021,.036,.825,'x');
    disc(j?steel:ochre,2.391,1.627+j*.094,.032,.029,.822,'x');
    for(const edge of [-1,1])disc(base,2.391+edge*.414,1.627+j*.094,.034,.044,.062,'x');
    for(const a of [2.13,2.66])box(leather,a,1.627+j*.094,.069,.078,.122,.021);
  }
}

function walls(b){
  const {basis,box,disc,bolt,rim}=b;
  basis(0,0,-3.30);
  bulkhead(b,3.9,[[-.88,1.28,1.38,.66],[.88,1.28,1.38,.66]],[-1.79,0,1.79]);
  // A painted central locking catch separates the two forward prisms.
  box(shadow,0,1.619,.064,.114,.281,.026);
  disc(ink,0,1.688,.074,.051,.025,'z');
  box(red,0,1.616,.087,.047,.167,.021);
  disc(nickel,0,1.69,.095,.022,.011,'z',pin);
  basis(1.95,0,0,-half);
  bulkhead(b,6.6,[[-.4,1.27,1.3,.72]],[-2.98,-1.851,-1.28,.471,1.76,2.98]);
  insignia(b);
  basis(0,0,3.3,pi);
  bulkhead(b,3.9,[[0,1.34,2.25,.60]],[-1.74,-1.348,1.348,1.74]);
  for(const x of [-1.549,1.549]){
    box(base,x,1.628,.016,.228,.55,.032);
    box(ink,x,1.628,.034,.185,.489,.01);
    for(let i=-4;i<=4;i++)box(olive,x,1.631+i*.05,.05,.174,.021,.027,.39);
    for(const end of [-1,1])bolt(x,1.627+end*.26,.031,.014);
  }
  basis(-1.95,0,0,half);
  bulkhead(b,6.6,[],[-2.98,-1.71,-.695,.697,1.79,2.98]);
  for(const x of [-2.37,2.396]){
    disc(shadow,x,1.739,.012,.345,.024,'z',plate);
    disc(olive,x,1.739,.031,.328,.021,'z',plate);
    disc(ink,x,1.739,.045,.271,.014,'z',plate);
    rim(steel,x,1.739,.06,.279,.017,'z',22);
    for(let j=0;j<8;j++){
      const a=tau*j/8;
      bolt(x+.307*Math.sin(a),1.739+.307*Math.cos(a),.043,.013);
    }
    for(let i=-4;i<=4;i++){
      const y=i*.052;
      box(olive,x,1.739+y,.063,Math.sqrt(.263**2-y*y)*2,.021,.021,.4);
    }
    disc(base,x,1.739,.073,.059,.025,'z');
    bolt(x,1.739,.085,.021);
  }
  basis();
  for(const x of [-1,1])for(const z of [-1,1]){
    const a=pi*.25*x*z;
    box(shadow,x*1.878,1.16,z*3.222,.303,2.35,.073,0,a);
    disc(ink,x*1.844,1.162,z*3.194,.052,2.325);
    disc(z<0?ochre:steel,x*1.822,1.175,z*3.198,.034,2.32);
    for(let j=0;j<4;j++)disc(base,x*1.841,.334+j*.539,z*3.193,.071,.062);
  }
}

function headliner(b){
  const {box,annulus,disc,rod}=b;
  // Four armour plates around an actual opening. The circular ring overlaps
  // their hidden upper faces so there are no gaps at the square corners.
  for(const s of [-1,1]){
    box(cream,0,2.494,s*2.29,3.915,.088,2.04);
    box(cream,s*1.61,2.494,0,.68,.088,2.54);
    for(const j of [-1,1]){
      box(shadow,j*.674,2.447,s*2.25,1.278,.018,1.762);
      box(sage,j*.674,2.434,s*2.25,1.233,.018,1.725);
      box(cream,j*.674,2.422,s*2.25,1.179,.012,1.669);
      box(white,j*.674,2.415,s*2.25,1.152,.008,1.617);
    }
    for(let i=0;i<2;i++){
      const z=s*(2.34+i*.531);
      box(base,0,2.393,z,3.283,.115,.121);
      box(olive,0,2.342,z,3.305,.034,.189);
      for(let j=-4;j<=4;j++)disc(nickel,j*.331,2.318,z,.022,.018,'y',pin);
    }
    for(let i=-1;i<=1;i++){
      const x=(1.456+i*.071)*s;
      const c=[steel,shadow,ochre][i+1],r=i?.022:.035;
      rod(c,r,[x,2.314,-2.992],[x,2.314,2.992],pipe);
      for(const j of [-1,1])rod(c,r,[x,2.314,j*2.992],[x,2.165,j*3.227],pipe);
    }
    for(let i=-3;i<=3;i++){
      const z=.776*i;
      box(base,1.455*s,2.352,z,.245,.154,.063);
      box(steel,1.455*s,2.273,z,.276,.025,.096);
      for(const end of [-1,1])disc(nickel,1.454*s+end*.097,2.257,z,.016,.015,'y',pin);
    }
    // The wiring to the two warm dome lamps runs along the ceiling.
    const z=-1.67*s;
    rod(rubber,.019,[s*1.444,2.316,z],[s*1.262,2.379,z]);
    rod(rubber,.019,[s*1.269,2.379,z],[s*.671,2.379,z]);
    box(steel,s*1.061,2.388,z,.051,.061,.063);
  }
  annulus(cream,0,2.49,0,1.123,1.829,.075);
  annulus(ink,0,2.419,0,1.12,1.285,.085);
  annulus(base,0,2.374,0,1.111,1.266,.086);
  annulus(olive,0,2.325,0,1.094,1.297,.046);
  annulus(sage,0,2.302,0,1.245,1.284,.016);
  annulus(shadow,0,2.435,0,1.075,1.123,.225);
  annulus(leaf,0,2.572,0,1.009,1.118,.089);
  annulus(cream,0,2.624,0,.573,1.13,.069);
  annulus(base,0,2.596,0,.554,.657,.121);
  annulus(ink,0,2.652,0,.557,.677,.021);
  annulus(olive,0,2.528,0,.547,.689,.045);
  annulus(yellow,0,2.507,0,.547,.587,.012);
  for(let j=0;j<32;j++){
    const a=tau*j/32,s=Math.sin(a),c=Math.cos(a);
    disc(shadow,s*1.181,2.295,c*1.181,.034,.017,'y',pin);
    disc(nickel,s*1.181,2.277,c*1.181,.023,.027,'y',pin);
    if(j%2===0)disc(steel,s*.623,2.498,c*.623,.021,.018,'y',pin);
    if(j%4===0){
      box(base,s*.842,2.581,c*.842,.089,.063,.353,0,a);
      box(sage,s*.842,2.548,c*.842,.044,.012,.312,0,a);
    }
  }
}

function group(parent,name,x=0,y=0,z=0){
  const g=new T.Group();g.name=name;g.position.set(x,y,z);parent.add(g);
  return g;
}

function race(root){
  const rotor=group(root,'Turret traverse'),b=shop();
  b.annulus(ink,0,2.413,0,.965,1.079,.103);
  b.annulus(olive,0,2.355,0,.936,1.024,.094);
  b.annulus(leaf,0,2.303,0,.926,1.049,.036);
  for(let i=0;i<72;i++){
    const a=tau*i/72,s=Math.sin(a),c=Math.cos(a);
    b.box(i%9===0?brass:steel,s*1.063,2.338,c*1.063,.042,.052,.095,0,a);
    if(i%3===0)b.box(i?white:red,s*.982,2.28,c*.982,.033,.012,.084,0,a);
  }
  // A red-and-white index tab above the gun's direction.
  b.box(red,0,2.264,-.966,.188,.046,.115);
  b.box(white,0,2.239,-.966,.036,.008,.113);
  b.finish(rotor,'Ring gear');
  return rotor;
}

function hatch(root,add){
  const body=group(root,'Hatch handle and latch',0,2.684,.653);
  const leafPivot=group(body,'Hinge');
  const hatchLid=group(leafPivot,'Hatch lid',0,0,-.653);
  const socket=shop(),lid=shop();
  // Fixed handle remains reachable from below even with the lid swung clear.
  socket.annulus(yellow,0,-.197,-.653,.579,.617,.029);
  socket.disc(shadow,0,0,0,.064,.454,'x');
  for(const s of [-1,1]){
    socket.disc(nickel,s*.172,0,0,.069,.105,'x');
    socket.box(base,s*.17,-.069,.026,.118,.134,.118);
    socket.box(ochre,s*.132,-.178,.081,.045,.089,.074);
  }
  socket.disc(red,0,-.219,.082,.034,.316,'x');
  socket.finish(body,'Hatch sill');
  lid.disc(shadow,0,.042,0,.638,.082,'y',plate);
  lid.disc(olive,0,.011,0,.589,.049,'y',plate);
  lid.disc(base,0,-.011,0,.508,.037,'y',plate);
  lid.disc(leaf,0,-.035,0,.457,.036,'y',plate);
  for(let j=0;j<8;j++){
    const a=tau*j/8,s=Math.sin(a),c=Math.cos(a);
    lid.box(olive,s*.281,-.057,c*.281,.078,.033,.342,0,a);
    lid.disc(steel,s*.492,-.039,c*.492,.028,.021,'y',pin);
  }
  lid.disc(ink,0,-.064,0,.138,.061,'y');
  lid.disc(steel,0,-.111,0,.076,.148,'y');
  lid.finish(hatchLid,'Armoured lid');
  const hub=group(hatchLid,'Locking wheel',0,-.171,0),wheel=shop();
  wheel.rim(ochre,0,.008,0,.221,.034,'y',20);
  wheel.rim(yellow,0,-.006,0,.221,.028,'y',20);
  for(let i=0;i<3;i++){
    const a=tau*i/3;
    wheel.box(yellow,Math.sin(a)*.114,0,Math.cos(a)*.114,.036,.032,.188,0,a);
  }
  wheel.disc(yellow,0,0,0,.073,.073);
  wheel.disc(red,0,-.041,0,.042,.024,'y',pin);
  wheel.disc(rubber,0,-.044,.219,.028,.102);
  wheel.disc(red,0,-.091,.219,.041,.108);
  wheel.finish(hub,'Wheel and red crank');
  add('hatch',body);
  let movement=0;
  return (open,dt)=>{
    movement=T.MathUtils.clamp(movement+(open?1:-1)*dt*1.42,0,1);
    hub.rotation.y=1.52*T.MathUtils.smoothstep(movement,0,.27);
    leafPivot.rotation.x=1.94*T.MathUtils.smoothstep(movement,.23,1);
  };
}

function lamp(root,add,x,z){
  const lamp=group(root,'Caged work light',x,2.16,z);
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

export function buildHull(root,add){
  const b=shop();
  deck(b);walls(b);headliner(b);
  b.finish(root,'Painted cabin shell');
  const ring=race(root),swing=hatch(root,add);
  const glass=[lamp(root,add,.68,-1.67),lamp(root,add,-.68,1.67)];
  let level=0;
  return function update(s,dt){
    const elapsed=Math.max(0,dt||0);
    ring.rotation.y=-(s.turret||0);
    swing(!!s.hatch,elapsed);
    level=T.MathUtils.damp(level,s.lights?1:0,18,elapsed);
    glass.forEach((m,i)=>{m.emissiveIntensity=.018+level*(1.81+.042*Math.sin((s.time||0)*14+i));});
  };
}
