import * as T from 'three';

// The workbench is built in wall space. Local x is to the loader's right,
// y is height above the floor and +z faces out from the port wall.
export function buildRack(root,add){
  const PI=Math.PI, tau=2*PI, V=T.Vector3;
  const dark=0x263338,black=0x131c22,blue=0x455c63,light=0xb3c6bc,steel=0x839798;
  const drab=0x6a834d,green=0x91a555,deep=0x40533a,gold=0xffb63a,ivory=0xffefbd;
  const red=0xd44d2c,rust=0x843323,orange=0xff8041;
  const mount=new T.Group();
  mount.rotation.y=PI/2;mount.position.x=-1.92;root.add(mount);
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
    return {box,tube,ring,bolt,flush};
  }
  // Paint all stencils to one small atlas. Each label is a separate patch
  // so it belongs to the same pick target as the hardware behind it.
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d');
  const atlas=new T.CanvasTexture(canvas);atlas.colorSpace=T.SRGBColorSpace;
  atlas.anisotropy=4;
  const decal=new T.MeshBasicMaterial({map:atlas,transparent:true,depthWrite:false,alphaTest:.2});
  let strip=0;
  function mark(parent,text,x,y,z,w,h,color='#fff3c7'){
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
  const bench=group(mount),b=batch(bench);
  const xs=[-1.057,-.765,-.473,-.181];
  // Removable tray, retention rails, foot bolts and the reserve-ammo drawer.
  for(const x of [-1.14,-.10]){
    b.box(x,.27,.16,.11,.54,.21,deep);b.box(x,.043,.19,.175,.082,.327,blue);
    b.bolt(x,.06,.359,.026);
  }
  b.box(-.619,1.15,.063,1.252,1.37,.126,deep);
  b.box(-.619,1.76,.182,1.254,.157,.335,drab);
  b.box(-.619,1.836,.19,1.26,.026,.36,green);
  for(const x of [-1.225,-.013]){
    b.box(x,1.197,.203,.053,1.16,.205,drab);
    b.box(x,1.197,.307,.028,1.12,.012,green);
    for(const y of [.792,1.622,1.755])b.bolt(x,y,.317,.014);
  }
  b.box(-.619,.61,.21,1.25,.227,.406,drab);
  b.box(-.619,.613,.415,1.19,.175,.027,deep);
  b.box(-.619,.717,.239,1.265,.035,.445,steel);
  b.box(-.619,.508,.242,1.233,.044,.403,blue);
  for(const x of [-1.139,-.099]){
    b.box(x,.603,.448,.089,.182,.039,blue);
    b.box(x,.603,.478,.061,.151,.022,steel);
    b.bolt(x,.587,.494,.016);
  }
  plate(b,-.619,.612,.439,.76,.13);
  plate(b,-.619,1.758,.36,.805,.122);
  mark(bench,'补充弹药',-.619,.609,.45,.49,.10,'#ffdb63');
  mark(bench,'75 MM   ·   待用弹架',-.619,1.755,.371,.68,.092);
  b.flush();add('rack',bench);

  // The base plane of a cartridge is y=0. The same mesh is used in its
  // cradle and on its way into the chamber.
  function cartridge(parent,ap){
    const b=batch(parent),brass=0xe59c35,shine=0xffda63;
    const band=(y,r,h,col,ratio=1)=>b.tube(0,y,0,r,h,col,14,0,0,0,ratio);
    band(.014,.111,.028,gold);band(.037,.097,.021,0xa85c26);
    band(.246,.106,.40,brass,.93);
    band(.064,.1065,.013,shine);band(.428,.101,.023,shine);
    band(.451,.099,.018,0xa35a25);band(.468,.094,.015,0xd98539);
    const body=ap?0x344e63:0x6e943f;
    band(.535,.093,.12,body);band(.585,.094,.012,ivory);
    band(.603,.094,.024,ap?0xf45132:0xffcf27);
    band(.651,.092,.076,body,.72);
    band(.731,.066,.088,ap?ivory:body,.37);
    band(.783,.024,.018,ap?ivory:steel,.58);
    // Two short identification bars on the cartridge case.
    for(let i=0;i<(ap?1:2);i++)b.box(0,.293+i*.038,.102,.075,.018,.005,0x824622);
    return b.flush();
  }
  const slots=[];
  let plateAP,plateHE;
  for(let i=0;i<4;i++){
    const slot=group(mount,xs[i],0,0),b=batch(slot);
    b.box(0,1.22,.13,.283,.945,.04,blue);
    b.box(0,1.224,.16,.24,.885,.033,dark);
    for(const y of [1.068,1.401]){
      b.box(0,y,.202,.264,.061,.061,steel);
      for(const side of [-1,1]){
        b.box(.118*side,y,.275,.031,.079,.16,blue);
        b.box(.114*side,y,.348,.042,.058,.043,light);
        b.bolt(.115*side,y,.368,.012);
      }
    }
    b.tube(0,.837,.283,.131,.047,blue,12,0);
    b.tube(0,.851,.283,.118,.036,black,12,0);
    b.box(0,.785,.316,.281,.105,.175,dark);
    b.tube(-.094,.783,.408,.027,.01,black);
    b.flush();
    mark(slot,'0'+(i+1),-.026,.783,.411,.067,.061);
    if(i===0){
      plateAP=mark(slot,'AP',.067,.783,.411,.08,.061,'#ff9764');
      plateHE=mark(slot,'HE',.067,.783,.411,.08,.061,'#c9f27b');
    }else{
      plateAP=plateAP.clone();plateHE=plateHE.clone();slot.add(plateAP,plateHE);
    }
    const ap=cartridge(slot,true),he=cartridge(slot,false);
    for(const shell of [ap,he])shell.position.set(0,.87,.282);
    slots.push({ap,he,plateAP,plateHE,lamp:lamp(slot,-.094,.783,.42,.017)});
    add('slot'+i,slot);
  }
  const select=group(mount),sel=batch(select,ink);
  for(const a of [-1,1])for(const side of [-1,1]){
    sel.box(side*.126,1.261+a*.358,.416,.013,.087,.011,0xffdb5a);
    sel.box(side*.101,1.261+a*.401,.416,.064,.013,.011,0xffdb5a);
  }
  sel.flush();
  const breech=group(mount),gun=batch(breech);
  const mouth=group(breech,.80,1.255,.322);
  mouth.rotation.y=-.55;
  const rim=batch(mouth);
  // Angled bore. The ring is made of separate facets so the opening is
  // truly hollow. The two collar faces fall behind the moving lever.
  gun.box(.865,1.12,.061,1.536,1.349,.122,deep);
  for(const x of [.191,1.54]){
    gun.box(x,.97,.141,.112,1.828,.213,drab);
    gun.box(x,.101,.175,.19,.191,.31,blue);
    gun.box(x,1.207,.247,.07,1.19,.058,steel);
    for(const y of [.55,.64,1.651,1.761]){
      gun.box(x,y,.229,.18,.082,.169,blue);gun.bolt(x,y,.316,.025);
    }
  }
  gun.box(.862,1.242,.122,1.11,.973,.016,blue);
  gun.box(.856,1.245,.138,1.035,.91,.018,drab);
  gun.box(.863,1.761,.206,1.11,.117,.318,green);
  gun.box(.863,1.819,.205,1.115,.021,.333,drab);
  for(const x of [.415,1.29])for(const y of [.887,1.613])gun.bolt(x,y,.152,.04);
  // The near half of the slanted collar sits proud of the casting.
  rim.tube(0,0,-.02,.355,.086,blue,24);
  rim.ring(0,0,.045,.34,.252,.072,steel);
  rim.ring(0,0,.070,.29,.203,.10,blue);
  rim.ring(0,0,.123,.242,.177,.045,light);
  rim.ring(0,0,.105,.178,.135,.075,dark);
  rim.tube(0,0,.024,.175,.011,black,24);
  for(let i=0;i<10;i++){
    const a=i*tau/10;
    rim.bolt(.313*Math.cos(a),.313*Math.sin(a),.088,.018);
  }
  rim.flush();
  plate(gun,.86,1.758,.37,.77,.123);
  mark(breech,'M3   ·   炮 闩',.86,1.756,.382,.618,.088);
  gun.box(.854,.772,.286,1.116,.123,.31,dark);
  for(let i=0;i<11;i++)gun.box(.411+i*.088,.77,.45,.045,.105,.019,gold,-.43);
  gun.box(.841,.605,.213,1.082,.164,.272,drab);
  gun.box(.845,.611,.365,.589,.101,.107,deep);
  gun.box(.845,.611,.429,.518,.035,.035,light);
  for(const x of [.4,1.29])gun.bolt(x,.614,.356,.024);
  gun.tube(.346,1.34,.232,.068,.204,dark);
  const ready=lamp(breech,.346,1.34,.34,.043);
  const handle=group(breech,1.297,1.04,.362),h=batch(handle);
  h.tube(0,0,0,.087,.213,blue);
  h.tube(0,0,.11,.058,.06,steel,8);
  h.box(0,.184,.084,.057,.368,.055,light);
  h.tube(0,.36,.084,.051,.23,red,10,0);
  for(const y of [.25,.465])h.tube(0,y,.084,.062,.035,rust,10,0);
  for(let i=0;i<4;i++)h.tube(0,.28+i*.047,.084,.054,.013,orange,10,0);
  h.flush();gun.flush();
  const inGun=group(mouth,0,0,.136);
  const cap=batch(inGun);
  cap.tube(0,0,-.026,.115,.07,0xd38c2e,14);
  cap.tube(0,0,.017,.125,.023,gold,14);
  cap.tube(0,0,.03,.104,.008,0xecac42,14);
  cap.tube(0,0,.04,.028,.016,steel,10);
  cap.flush();
  const capAP=mark(inGun,'AP',0,.066,.036,.09,.045,'#402017');
  const capHE=mark(inGun,'HE',0,.066,.036,.09,.045,'#402017');
  add('breech',breech);
  const tools=group(mount,-1.588,0,0),tool=batch(tools);
  tool.box(0,1.15,.124,.615,1.18,.23,rust);
  tool.box(0,1.29,.249,.584,.86,.089,red);
  tool.box(0,1.27,.30,.509,.594,.064,0x673732);
  tool.box(0,.797,.24,.61,.297,.454,red);
  tool.box(0,.913,.258,.64,.069,.481,orange);
  tool.box(0,.68,.255,.62,.046,.46,rust);
  for(const x of [-.25,.25]){
    tool.box(x,.829,.492,.069,.172,.055,steel);
    tool.bolt(x,.82,.525,.017);
    tool.bolt(x,1.657,.298,.019);
  }
  plate(tool,0,1.663,.305,.47,.115);
  mark(tools,'履带检修',0,1.663,.317,.35,.079);
  tool.tube(0,.799,.485,.053,.047,dark);
  const warning=lamp(tools,0,.799,.514,.034);
  // Wooden mallet and a spanner hung in the lid.
  tool.box(-.111,1.232,.372,.052,.422,.058,0xeaa446,-.06);
  tool.box(-.10,1.436,.37,.206,.10,.119,steel,-.06);
  tool.box(-.204,1.444,.37,.034,.118,.13,blue,-.06);
  tool.box(-.116,1.095,.373,.062,.164,.073,0x774223,-.06);
  tool.box(-.119,1.17,.425,.155,.054,.042,0xb16d37);
  tool.bolt(-.183,1.17,.451,.011);
  const wrench=group(tools,.117,1.418,.407),sp=batch(wrench);
  sp.box(0,-.196,0,.052,.35,.051,light);
  sp.box(0,-.187,.028,.022,.213,.008,blue);
  sp.box(0,-.046,0,.131,.056,.055,light);
  for(const a of [-1,1])sp.box(a*.059,.004,0,.04,.096,.057,light,-.19*a);
  sp.ring(0,-.367,0,.067,.035,.054,light,10);sp.flush();
  tool.bolt(.117,1.427,.336,.033);
  tool.box(0,.602,.286,.544,.05,.147,dark);
  tool.flush();
  const bar=batch(tools,ink);bar.box(.237,0,0,.474,.022,.016,0x98ee7f);
  const progress=bar.flush();progress.position.set(-.237,.602,.367);
  add('tools',tools);
  const transit=group(mount),ap=cartridge(transit,true),he=cartridge(transit,false);
  const Y=new V(0,1,0),dir=new V(),end=new V(.714,1.255,.46);
  const sat=x=>Math.min(1,Math.max(0,x));
  const ease=x=>{x=sat(x);return x*x*(3-2*x)};
  const lerp=T.MathUtils.lerp;
  // The shell leaves its latch, rotates into the port, then slides out of
  // view behind the collar. Unloading plays exactly the same path backwards.
  function transfer(i,t,type){
    ap.visible=type==='AP';he.visible=type==='HE';
    const lift=ease(t/.18),swing=ease((t-.15)/.50),push=ease((t-.64)/.34);
    const remaining=1-push,length=.792*remaining;
    const inward=Math.min(Math.cos(.55),.142/Math.max(.001,length));
    const tilt=swing*PI/2;
    dir.set(Math.sin(tilt)*Math.sqrt(1-inward*inward),Math.cos(tilt),-inward*Math.sin(tilt));
    transit.quaternion.setFromUnitVectors(Y,dir);
    transit.position.set(
      lerp(xs[i],end.x-dir.x*length,swing),
      lerp(.87+.136*lift*lift,end.y,swing)+.11*Math.sin(swing*PI),
      lerp(.282+.276*lift,end.z-dir.z*length,swing)
    );
    // Trim the mesh at the rim instead of squashing the projectile. This
    // keeps the identification bands and shoulder rigid during insertion.
    const shell=type==='AP'?ap:he;
    const vertices=shell.geometry.attributes.position;
    const original=shell.userData.profile??=vertices.array.slice();
    for(let n=1;n<original.length;n+=3)vertices.array[n]=Math.min(original[n],length);
    vertices.needsUpdate=true;
  }
  for(const geo of facets.values())geo.dispose();
  cube.dispose();
  return function update(s,dt){
    const moving=s.work==='load'||s.work==='unload',i=s.slot;
    const t=moving?(s.work==='load'?s.progress:1-s.progress):s.loaded?1:0;
    const type=s.work==='load'?s.slots[i]:s.round;
    select.position.x=xs[i];select.visible=!moving;
    for(let j=0;j<4;j++){
      const a=slots[j],refilling=s.work==='refill'&&!s.slots[j];
      const filled=refilling?ease(s.progress*1.6-j*.19):1;
      const type=refilling?(j%2?'HE':'AP'):s.slots[j],show=!(j===i&&moving)&&filled>.001;
      a.plateAP.visible=a.ap.visible=show&&type==='AP';a.plateHE.visible=a.he.visible=show&&type==='HE';
      a.ap.position.y=a.he.position.y=.87-.63*(1-filled);
      a.lamp.material.color.setHex(j===i?0xffdb5a:0x443f30);
    }
    transit.visible=moving&&t<.979;
    if(transit.visible)transfer(i,t,type);
    inGun.visible=t>=.951;capAP.visible=type==='AP';capHE.visible=type==='HE';
    handle.rotation.z=.17-.665*ease((t-.85)/.15);
    ready.material.color.setHex(inGun.visible?0x95eb70:0x442d23);
    const repair=s.work==='repair',r=repair?ease(Math.min(s.progress,1-s.progress)*7):0;
    wrench.rotation.z=-.15+r*(.26+.25*Math.sin(8*PI*s.progress));
    wrench.position.z=.407+.108*r;
    warning.material.color.setHex(!s.fault?0x9ff089:(Math.sin(12*s.time)>.1?0xff4b24:0x982613));
    progress.visible=repair;progress.scale.x=Math.max(.001,s.progress);
  };
}
