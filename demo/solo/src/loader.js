// M4A3 • loader's eye. The rack, chamber and tool case share the same
// coordinates for drawing, pointer input and cartridge transfers.
const W=1536, H=864, CX=854, CY=345, PI=Math.PI;
const rackScale=.87, X=i=>131+117*i;
function onRack(fn){c.save();c.scale(rackScale,1);fn();c.restore()}
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(a,b,t)=>a+(b-a)*t;
let c, base, film, cartridges, seed=48329;
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const gunmetal=['#9fb9a8','#617d78','#425f60','#253b43'];
const dark=['#4b6564','#304345','#26373a','#192731'];
const steel=['#617979','#fff6c5','#9fb9b4','#647c82','#354757','#618083'];
const olive=['#c9ca76','#96a654','#718b4c','#425e3f'];
const brass=['#9f5225','#f4aa39','#ffec8e','#ffbe40','#dd862f','#b95c29','#f29c3d'];
const halo='#fff39d';
const chalk='#fff3cb';
function gradient(g,cs){
  for(let i=0;i<cs.length;i++)g.addColorStop(i/(cs.length-1),cs[i]);
  return g;
}
// Short, sharp value transitions suggest planes of a painted low-poly mesh.
function lin(x,y,w,h,cs){
  const g=c.createLinearGradient(x,y,x+w,y+h);
  if(cs.length<3||cs.some(v=>v.length!==7))return gradient(g,cs);
  for(let j=0;j<cs.length;j++){
    g.addColorStop(Math.max(0,(j-.42)/(cs.length-1)),cs[j]);
    g.addColorStop(Math.min(1,(j+.42)/(cs.length-1)),cs[j]);
  }
  return g;
}
const rad=(x,y,r,cs)=>gradient(c.createRadialGradient(x,y,0,x,y,r),cs);
const vert=(y,h,cs)=>lin(0,y,0,h,cs);
const hor=(x,w,cs)=>lin(x,0,w,0,cs);
function at(x,y,a,f){c.save();c.translate(x,y);if(a)c.rotate(a);f();c.restore()}
function path(fill,stroke,width=1){
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width*1.12;c.strokeStyle=stroke;c.stroke()}
}
function box(x,y,w,h,r,f,s,b){c.beginPath();c.roundRect(x,y,w,h,r);path(f,s,b)}
function poly(p,f,s,b,open=false){
  c.beginPath();c.moveTo(p[0],p[1]);
  for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
  if(!open)c.closePath();
  path(f,s,b);
}
const line=(p,s,b=1)=>poly(p,null,s,b,true);
function oval(x,y,rx,ry,f,s,b){c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*PI);path(f,s,b)}
function shadow(x,y,w,h,opacity=.85){
  at(x,y,0,()=>{c.scale(w,h);oval(0,0,1,1,rad(0,0,1,[`rgba(0,0,0,${opacity})`,'#0000']))})
}
function label(txt,x,y,size,fill=chalk,align='center',font='monospace'){
  c.save();c.fillStyle=fill;c.textAlign=align;c.textBaseline='middle';
  c.font='bold '+size+'px '+font;c.fillText(txt,x,y);c.restore()
}
function screw(x,y,r=7,hex=true){
  oval(x+1,y+2,r*1.2,r*1.2,'#0b0d0bbb','#ddd4a427',1.4);
  oval(x,y,r,r,lin(x-r,y-r,2*r,2*r,['#fff3b0','#8c9f79','#3d514b','#729285']),'#151811');
  const a=(x+y)%PI;
  if(hex){
    let p=[];for(let j=0;j<6;j++)p.push(x+.72*r*Math.cos(j*PI/3+a),y+.72*r*Math.sin(j*PI/3+a));
    poly(p,lin(x-r,y-r,1.4*r,2*r,['#e7e7a4','#91aa8c','#597366']),'#282a24');
  }else{
    const dx=r*.64*Math.sin(a),dy=r*.64*Math.cos(a);
    line([x-dx,y-dy+1,x+dx,y+dy+1],'#d2cead99',r*.25);
    line([x-dx,y-dy,x+dx,y+dy],'#171812',r*.24);
  }
}
function plate(x,y,w,h,r,cs=olive){
  box(x+3,y+5,w,h,r,'#070906bc');
  box(x,y,w,h,r,vert(y,h,cs),'#10120d',3);
  box(x+2,y+2,w-4,h-4,r-2,null,vert(y,h,['#fff5c4b0','#cecc9322','#080c0aa0']),2);
}
function lamp(x,y,r,on,color='#ffc252'){
  oval(x,y,r+6,r+6,vert(y-r,r*2,steel),'#151715',2);
  oval(x,y,r+3,r+3,'#171a15');
  if(on)oval(x,y,3.5*r,3.5*r,rad(x,y,3.5*r,[color+'bb',color+'00']));
  oval(x,y,r,r,rad(x-.3*r,y-.35*r,r*1.5,on?['#fff7be',color,color+'6d']:['#714028','#412317','#211a14']));
  oval(x-r*.26,y-r*.42,r*.45,r*.21,'#fffadb6a');
}
function conduit(d,w=24){
  const p=new Path2D(d);c.save();c.lineCap='round';
  for(const [dy,k,s] of [[9,1.15,'#080906aa'],[0,1,'#080c0b'],[-2,.81,'#262a22'],[-4,.47,'#383e32'],[-6,.15,'#beb59055']]){
    c.save();c.translate(0,dy*w/24);c.lineWidth=w*k;c.strokeStyle=s;c.stroke(p);c.restore()
  }
  c.setLineDash([2,9]);c.lineCap='butt';c.lineWidth=w;c.strokeStyle='#04050284';c.stroke(p);c.restore()
}
function bulkhead(){
  box(0,0,W,H,0,lin(355,75,420,640,['#b9c779','#92aa5c','#516f53','#657d54']));
  for(let i=-1;i<5;i++){
    at(i*405+91,0,.12,()=>{
      box(0,0,405,H,0,hor(0,405,['#171b15a0','#d2d39733','#11151044']),'#191c16',3);
      box(-33,0,66,H,1,hor(-33,66,['#2a3934','#d9de90','#829c58','#557048','#3b553f','#263738']),'#20251c');
      for(let y=39;y<H;y+=128)screw(-1,y,9);
    })
  }
  for(const y of [36,661])plate(-55,y,1650,72,9,dark);
  for(let y=0;y<3;y++){
    conduit('M-60 '+(220+y*27)+' Q 15 '+(123+y*30)+' 308 '+(84+y*27)+' C 603 '+(26+y*30)+' 902 128 1050 -35',25);
  }
  for(let i=0;i<2;i++)conduit('M1004 '+(267+i*46)+' C 1233 '+(262+i*40)+' 1262 '+(68+i*66)+' 1560 '+(100+i*51),34);
  conduit('M1366 -50 Q1370 339 1570 415',31);
  for(let y=0;y<3;y++)conduit('M -30 '+(800+y*33)+' C 300 620 1086 851 1590 '+(525+y*40),34);
  at(491,68,-.1,()=>{plate(-24,-54,48,118,6,olive);screw(0,45)});
  // A painted squadron patch hangs from a leather tab beside the ready rack.
  at(554,139,.08,()=>{
    box(-12,-42,24,77,6,'#9f5125','#422729',3);
    line([-6,-37,-6,19],'#f0ad57',2);
    screw(0,-23,7);
    swiftBadge(0,51,-.06,1.2);
  });
  plate(1265,187,177,113,12,dark);
  for(let i=0;i<6;i++)box(1286,199+14*i,135,8,4,'#0b0d09','#aaa6844a',1.6);
  for(const x of [1275,1432])for(const y of [199,285])screw(x,y,5,false);
  at(1460,100,-.1,()=>{
    for(let i=0;i<3;i++)box(i*16,0,14,308,4,hor(i*16,14,dark),'#1a1c15');
    for(const y of [52,171]){plate(-6,y,62,26,3,gunmetal);screw(28,y+14,6)}
  });
}
function rack(){
  shadow(318,460,410,451);
  plate(44,149,535,534,22,dark);
  plate(52,135,509,521,19,olive);
  box(78,193,458,399,13,vert(193,399,['#1a2b2e','#59714b','#344a3d','#172931']),'#b2af89',2);
  plate(131,146,346,37,5,dark);
  label('75 MM    •    READY RACK',303,165,19,'#fff5c5');
  for(const x of [75,537])for(const y of [161,631])screw(x,y,11);
  for(const x of [144,464])screw(x,164,5,false);
  for(let i=0;i<4;i++){
    const x=X(i);
    box(x-50,202,99,382,32,hor(x-50,99,['#172828','#52654f','#314b43','#182931']),'#0b0e0b',3);
    for(const y of [310,481]){box(x-52,y,105,36,8,vert(y,36,dark),'#1c1e16');screw(x,y+18)}
    oval(x,563,48,19,vert(543,41,steel),'#111310',2);
    oval(x,562,42,14,'#0d0f0a');
  }
  for(let i=0;i<3;i++){
    const x=X(i)+58;
    plate(x-8,203,16,354,5,gunmetal);
    for(const y of [218,534])screw(x,y,5,false)
  }
  plate(52,570,506,82,11,dark);
  for(let i=0;i<4;i++){
    const x=X(i);
    box(x-46,581,92,57,6,'#151914','#686e57',1.4);
    label('0'+(i+1),x+12,611,28,'#fff0ae');
  }
  for(const x of [71,539])for(const y of [588,633])screw(x,y,8);
  for(const x of [95,379]){plate(x,653,104,43,5,gunmetal);screw(x+13,676,7);screw(x+91,676,7);box(x+29,664,48,57,6,vert(664,57,steel),'#10120d',2)}
}
function cartridge(type){
  // Draw around the center of the brass base. The nose is 343 px above.
  const ap=type==='AP', body=ap?['#343e54','#7795a0','#465f73','#2e485b','#203446','#536f79']:['#366041','#acd357','#81a849','#537c3f','#386039','#769442'];
  const coat=hor(-36,72,body);
  c.beginPath();c.moveTo(-34,-191);c.lineTo(-34,-250);
  c.lineTo(-28,-292);c.lineTo(-15,-324);c.lineTo(-4,-341);c.lineTo(4,-341);
  c.lineTo(15,-324);c.lineTo(28,-292);c.lineTo(34,-250);c.lineTo(34,-191);c.closePath();
  path(coat,'#171711',1.5);
  c.save();c.clip();
  poly([-30,-278,-4,-344,3,-344,-14,-278], '#ffffdf55');
  poly([2,-343,31,-290,36,-270,12,-283], '#0f253c55');
  if(!ap){box(-25,-347,50,34,0,hor(-14,28,steel));box(-25,-316,50,9,0,hor(-20,40,brass))}
  else box(-32,-350,64,45,0,hor(-20,40,['#b5b292','#fffde8','#ebe2b7','#9b987a']));
  box(-34,-265,68,13,2,hor(-34,68,ap?['#a72326','#ff9668','#fc482e','#b02b27','#db4525']:['#db731c','#fff497','#ffd12c','#dc7c24','#f8a027']));
  box(-34,-249,68,3,0,hor(-34,68,brass));
  label(type,1,-224,26,'#1d302e');label(type,0,-227,26,ap?'#fff9e8':'#fff185');
  c.restore();
  for(const y of [-209,-201])box(-35,y,70,6,2,hor(-35,70,brass),'#402314');
  poly([-36,-193,36,-193,40,-15,38,-6,-38,-6,-40,-15],hor(-40,80,brass),'#69441c',1.7);
  box(-37,-194,74,7,1,hor(-37,74,brass),'#5f3716');
  box(-32,-183,64,159,0,vert(-183,159,['#ffedb226','#74260505','#49190023','#ffeb9116']));
  line([-29,-182,-32,-26],'#fffbd6ab',2);
  poly([-32,-174,-4,-178,-23,-141,-31,-136],'#fffbd84b');
  poly([13,-51,31,-82,36,-55,20,-31],'#99461b21');
  line([-19,-176,-19,-155],'#fff9cb',4);
  box(-39,-19,78,8,2,hor(-39,78,brass),'#503115');
  box(-42,-10,84,10,2,hor(-42,84,brass),'#503115');
  label('75 MM',0,-119,16,'#4b3119');
  label(ap?'M 61':'M 48',0,-99,15,'#53341a');
  label('LOT 44',0,-75,12,'#543719aa');
  for(let i=0;i<14;i++){
    const x=rnd()*64-32,y=-20-rnd()*165;
    line([x,y,x+rnd()*4-2,y+rnd()*8],rnd()<.5?'#3d1f1040':'#fff8b94f',.35+rnd());
  }
}
function rackFront(s,t){
  for(let i=0;i<4;i++){
    const x=X(i),sel=s.slot===i;
    c.save();
    if(sel){
      box(x-53,202,106,374,18,hor(x-53,106,['#ffb13535','#ffca5210','#ffb13535']));
      c.shadowColor='#ffba4e';c.shadowBlur=7;
      for(const a of [-1,1]){
        line([x+a*51,239,x+a*51,210,x+a*25,210],halo,3);
        line([x+a*51,532,x+a*51,563,x+a*25,563],halo,3);
      }
    }
    c.restore();
    lamp(x-26,610,7,sel);
    let type=s.slots[i], fill=1;
    if(s.work==='refill'&&!type){type=i%2?'HE':'AP';fill=ease(s.progress*1.65-i*.2)}
    if(!type||sel&&t>0||!fill)continue;
    c.save();c.beginPath();c.rect(x-50,195,100,373);c.clip();
    const y=560+360*(1-fill);
    shadow(x+11,y-152,76,238,.95);
    c.drawImage(cartridges[type],x-49,y-350);
    c.restore()
  }
  for(let i=0;i<4;i++){
    const x=X(i);
    for(const m of [-1,1]){
      at(x+m*50,382,0,()=>{
        c.scale(-m,1);
        const hold=s.slot===i?ease(t*8):0;
        const ext=26-18*hold;
        box(-8,0,ext+9,36,5,vert(0,36,gunmetal),'#141613',2);
        box(ext-6,2,10,31,3,hor(ext-6,10,steel),'#141613');
        screw(-1,18,7);
      })
    }
  }
}
function turret(){
  shadow(907,356,457,434);
  // Recoil cylinders run into the turret, above and behind the breech casting.
  for(let i=0;i<2;i++)at(671+62*i,203+276*i,-.21,()=>{
    box(0,-56,544,119,34,vert(-56,119,dark),'#171912',3);
    box(113,-45,310,91,7,vert(-45,91,steel),'#181912',3);
    for(const x of [306,327,425,514])box(x,-56,21,113,8,vert(-56,113,gunmetal),'#27271e',2);
    for(let x=11;x<112;x+=17)box(x,-46,15,96,6,vert(-46,96,steel),'#191911');
  });
  for(const x of [685,1065]){
    plate(x-37,161,97,547,13,dark);
    box(x-8,173,29,484,5,hor(x-8,29,steel),'#0d100d',2);
    for(let i=0;i<8;i++)box(x-16,557+13*i,47,12,5,hor(x-16,47,gunmetal),'#141511');
  }
  const face=[633,217,705,153,965,153,1059,225,1059,452,995,530,700,530,633,465];
  const face2=face.map((a,i)=>a+(i%2?-51:127));
  poly(face2,vert(104,377,dark),'#0c0f0b',6);
  for(let i=0;i<16;i+=2){
    const j=(i+2)%16;
    poly([face[i],face[i+1],face[j],face[j+1],face2[j],face2[j+1],face2[i],face2[i+1]],lin(face[i],face[i+1],127,-51,i===2?olive:i===4?gunmetal:dark),'#22271e',3)
  }
  poly(face,lin(686,137,227,406,['#cfdb8f','#99aa5c','#708a48','#506947','#3b5941']),'#171916',4);
  line([635,455,635,217,705,155,964,155,1054,225],'#d9d9ad87',4);
  plate(671,186,356,318,43,gunmetal);
  for(const x of [700,997])for(const y of [218,470])screw(x,y,16);
  for(const x of [650,1043])for(const y of [231,435])screw(x,y,10);
  for(let i=0;i<2;i++){
    const x=i?1026:623;
    box(x,255,51,151,12,hor(x,51,gunmetal),'#111613',2);
    for(const y of [265,381]){box(x-3,y,57,16,4,hor(x-3,57,steel),'#131411');screw(x+24,y+9,7)}
  }
  plate(748,112,220,49,8,dark);
  label('M3    75 MM',858,137,21);
  for(const x of [765,951])screw(x,136,6,false);
  at(1104,217,-.36,()=>{
    box(-22,0,117,57,5,'#171b19','#8d9075',2);
    label('U.S.A.',36,18,14);
    label('Nº 45162',36,38,13);
    for(const x of [-13,86])screw(x,29,4,false);
  });
  // Collar and the shadowed mouth of the chamber.
  at(CX,CY,0,()=>{
    c.scale(.91,1);
    for(const [r,cs] of [[148,dark],[143,steel],[136,gunmetal],[120,steel],[110,dark],[103,steel],[100,dark]]){
      oval(0,0,r,r,lin(-r*.7,-r*.86,r*1.5,r*1.72,cs),'#111512',1.5)
    }
    for(let i=0;i<12;i++)screw(128*Math.sin(i*PI/6),128*Math.cos(i*PI/6),6);
    oval(0,0,99,99,rad(17,-14,119,['#07111a','#0c1219','#15212d','#233442','#495b5d','#233b42']));
    c.save();c.clip();
    for(let i=0;i<48;i++){
      const a=i*PI/24;
      line([99*Math.cos(a),99*Math.sin(a),14+48*Math.cos(a-.07),-9+47*Math.sin(a-.07)],i%2?'#dfd7a61b':'#0305057a',2)
    }
    oval(17,-11,54,54,rad(17,-11,54,['#030503','#030503','#04060422']));
    c.restore();
  });
  plate(701,478,297,81,13,dark);
  box(717,491,265,55,5,vert(491,55,gunmetal),'#111510',2);
  for(const x of [731,968])screw(x,519,10);
  for(let i=0;i<9;i++){
    const x=762+i*19;
    poly([x,535,x+11,535,x+22,502,x+11,502],i%2?'#131713':'#ffce3e')
  }
}
function spanner(){
  at(0,0,.27,()=>{
    const steelGrad=lin(-25,-90,38,187,['#93b2b7','#fff3bc','#829fa7','#bdd7d3','#57757f']);
    const p=new Path2D('M-12 66 L-14 -45 Q-44 -73 -19 -99 L-16 -75 L4 -70 L14 -82 L10 -107 Q46 -91 16 -48 L13 66 A24 24 0 1 1 -12 66Z');
    c.shadowColor='#050806c9';c.shadowBlur=6;c.shadowOffsetX=5;c.shadowOffsetY=8;
    c.lineWidth=4;c.strokeStyle='#171b18';c.stroke(p);c.fillStyle=steelGrad;c.fill(p);
    c.shadowColor='transparent';
    box(-7,-44,14,106,7,hor(-7,14,['#323934','#666d62','#8e9382']),'#c6c1a1');
    oval(0,86,14,14,'#242922','#cdceb3',2);
    oval(0,85,10,10,'#161913','#555648',3);
  })
}
function tools(){
  // Spare tread link stored beside the toolkit.
  plate(1065,560,133,157,10,dark);
  for(const x of [1077,1166])box(x,565,22,147,8,hor(x,22,steel),'#11130f',2);
  for(const y of [560,683])box(1073,y,117,35,7,vert(y,35,gunmetal),'#161a15',2);
  plate(1085,574,93,129,8,gunmetal);
  for(const y of [584,618,651])line([1092,y+12,1131,y,1171,y+12],'#141812',9);
  for(const y of [583,617,650])line([1092,y+12,1131,y,1171,y+12],'#575e52',5);
  screw(1131,612,16);
  shadow(1360,555,235,302);
  plate(1213,331,297,388,24,dark);
  plate(1198,322,297,378,24,['#ffb063','#ec7438','#bf4830','#863634']);
  box(1222,402,249,243,12,lin(1222,405,176,227,['#41292a','#855031','#3b2f29']),'#b49269',2);
  plate(1218,340,257,51,8,dark);
  label('TOOL KIT',1334,367,22);
  for(const x of [1232,1462])screw(x,366,6,false);
  for(const x of [1224,1467])screw(x,672,9);
  for(let i=0;i<2;i++){
    const x=1252+i*122;
    plate(x,647,67,44,5,gunmetal);
    box(x-2,685,72,14,5,vert(685,14,steel),'#161713',2);
    for(const dx of [12,55])screw(x+dx,668,6)
  }
  shadow(1279,525,61,152,.87);
  at(1399,516,.16,()=>{
    box(-17,-72,34,176,12,hor(-17,34,['#834424','#f5af52','#b5662e','#6b361c']),'#151616',3);
    box(-50,-96,97,44,7,vert(-96,44,steel),'#161917',3);
    box(-56,-98,17,49,4,vert(-98,49,gunmetal),'#161917',2);
    for(let i=0;i<9;i++)box(-19,17+i*8,38,9,3,hor(-19,38,dark),'#161816');
  });
}
// The crew use a common swallow insignia on the turret and their jackets.
function swiftBadge(x,y,angle,scale=1){
  at(x,y,angle,()=>{
    c.scale(scale,scale);
    const outline=[-37,-42,37,-42,37,1,29,22,0,46,-29,22,-37,1];
    poly(outline,'#ffc65a','#243032',4);
    poly([-32,-37,32,-37,32,1,24,20,0,39,-24,20,-32,1],'#214057');
    poly([-31,-35,30,-35,30,-18,-26,18,-31,0],'#31586d');
    // Swift, diving across a rising sun.
    oval(6,-9,14,14,'#ef653d');
    poly([-30,-26,1,-7,17,-12,31,-9,15,-5,5,4,-5,28,-6,6,-22,12,-13,1,-29,0,-11,-4],'#fff0b6');
    poly([-28,-25,5,-6,-11,-4],'#e7b84e');
    poly([-5,28,-6,6,4,-2],'#ffbc47');
    oval(17,-9,1.5,1.5,'#162337');
  });
}
function sleeve(){
  // Points along local +Y from the knuckles to the elbow.
  const darkSeam='#253624';
  poly([-45,36,40,36,57,58,60,93,52,111,69,141,66,193,80,254,74,282,95,377,110,692,-112,692,-87,364,-74,280,-77,242,-62,158,-53,123,-63,102,-62,72], '#758d3e',darkSeam,4);
  poly([-44,52,1,67,-33,119,-51,100,-57,70],'#b5be5c');
  poly([-39,122,-8,136,-32,214,-72,262,-60,163],'#94aa4b');
  poly([20,80,51,63,59,90,49,113,11,130,-35,114],'#536a36');
  poly([51,121,65,143,62,192,78,254,36,221,20,197],'#425c38');
  poly([77,254,72,283,89,366,39,286,-48,237],'#506934');
  poly([-77,258,5,299,-46,287,-76,381],'#96a755');
  line([-30,122,12,134,48,112],'#344931',3);
  line([49,234,4,252,-35,241],'#445731',4);
  line([-54,92,-40,122,-57,161,-63,204],'#d3d979',2);
  at(-4,170,-.08,()=>{
    const patch=[-39,-20,0,-49,39,-20,39,32,0,4,-39,32];
    poly(patch,'#314533','#202d27',3);
    for(const dy of [-4,17]){
      poly([-34,dy-13,0,dy-38,34,dy-13,34,dy+1,0,dy-23,-34,dy+1],'#ffcf49','#7d5021',1.4);
      line([-32,dy-12,0,dy-36,31,dy-13],'#ffe591',1.8)
    }
  });
}
// Four curled finger pads, opposing thumb, bound cuff. The same grip turns
// the breech, lifts the selected round and winds the maintenance wrench.
function grip(x,y,angle,size=1,left=false){
  at(x,y,angle,()=>{
    c.scale(left?-size:size,size);
    shadow(6,17,88,108,.68);
    sleeve();
    const seam='#482620',light='#ffd481';
    poly([-47,10,-48,-20,-30,-42,18,-48,49,-26,57,9,41,53,-34,54],'#b85926',seam,4);
    poly([23,-40,45,-23,53,5,36,39,17,9],'#8c4023');
    // Chunky four-finger silhouette seen curled around a handle.
    for(let i=3;i>=0;i--){
      const x=-44+(i===3?14:i===2?5:0),y=-48+18*i;
      at(x,y,-.085,()=>{
        const w=69-i*5;
        poly([0,5,7,-2,w-7,-2,w+8,7,w+6,18,w-3,24,5,24,-2,18],i>1?'#c36d31':'#dc8236',seam,3);
        poly([1,5,8,0,w-9,0,w,6,w-19,8,5,9],i===0?'#ffc46d':'#f19b4b');
        poly([1,15,25,18,w+1,12,w,21,6,22],'#a94d26');
        line([15,1,20,10,18,14],'#93472a',1.6);
        line([3,6,9,1,23,1],light,2);
      });
    }
    poly([-50,-13,-29,-17,-17,-6,10,9,25,31,27,46,-18,49,-45,31,-58,8,-58,-3], '#cd7030',seam,3);
    poly([-56,-2,-49,-11,-29,-14,-20,-5,-34,-6,-42,9,-56,5],'#ffb45d');
    poly([-54,8,-30,20,2,19,22,42,-19,45,-42,29],'#a34e26');
    line([-47,6,-31,5,-21,15],'#713c28',2.5);
    line([29,-21,44,-4,42,16],'#ffb35d',3.5);
    poly([-47,37,-12,46,43,36,55,57,43,79,-21,80,-57,63],'#8d4126',seam,4);
    poly([-48,40,-12,49,41,39,49,51,-14,62,-52,54],'#db813d');
    line([-49,59,-13,69,45,60],'#512721',3);
    c.save();c.setLineDash([5,5]);line([-43,62,-16,73,42,64],'#ffcc76',2);c.restore();
    oval(29,52,8,8,'#e69f3d','#67361c',2);
    line([25,51,29,48,32,49],'#ffe98b',2.2);
  });
}
function hangingTool(s){
  const working=s.work==='repair';
  if(!working)at(1279,525,0,spanner);
  plate(1211,518,271,33,7,['#e8a556','#b76131','#743722']);
  for(const x of [1228,1328,1463])screw(x,535,7);
  for(const x of [1258,1375])box(x,511,46,46,7,vert(511,46,['#ffcb76','#cb7533','#8c4126']),'#2f2115',2);
  if(working){
    // A travelling wrench signals the repair cycle without leaving the seat.
    const p=s.progress, reach=ease(Math.min(p,1-p)*5);
    const turn=(1-Math.cos(8*PI*clamp((p-.2)/.6)))/2;
    const hx=mix(1301,1131,reach),hy=mix(445,612,reach)-66*Math.sin(PI*reach);
    const rot=reach*(-1.77+.66*turn),k=1+reach*.24;
    at(hx,hy,rot,()=>{
      c.scale(k,k);c.translate(-22,80);spanner()
    });
    const graspX=hx-k*(32*Math.cos(rot)+111*Math.sin(rot));
    const graspY=hy+k*(111*Math.cos(rot)-32*Math.sin(rot));
    grip(graspX,graspY,-.48+.14*turn,1.05)
  }
}
function action(s,t){
  const closed=s.loaded&&s.work!=='unload';
  const a=closed?1:ease((t-.83)/.16);
  if(a){
    at(CX,CY,0,()=>{
      c.scale(.91,1);
      c.beginPath();c.arc(0,0,99,0,PI*2);c.clip();
      c.globalAlpha=a;
      oval(0,0,96,96,lin(-66,-77,143,143,brass),'#543419',3);
      for(const r of [89,84,34,29,19])oval(0,0,r,r,r===29?vert(-29,58,steel):null,'#50331c',2);
      label(s.round||s.slots[s.slot]||'',0,-54,27,'#55331c');
      label('75 MM',0,57,19,'#55331c');
      oval(0,0,8,8,'#a29679','#514837',1.8);
    })
  }
  // Articulated handle follows the last movement of the cartridge.
  at(1114,431,0,()=>{
    oval(0,0,54,54,vert(-54,108,dark),'#101310',3);
    at(0,0,-.85+.99*a,()=>{
      poly([-19,0,-12,-119,11,-119,19,0],hor(-19,38,steel),'#161716',3);
      for(const y of [-159,-79])box(-21,y,42,14,4,hor(-21,42,steel),'#171612');
      box(-18,-155,36,78,9,hor(-18,36,['#9a2a1a','#ff9150','#fc4e2a','#b62c20']),'#191711',2);
      for(let i=0;i<8;i++)line([-16,-86-8*i,16,-86-8*i],'#100f0c80',2);
    });
    oval(0,0,35,35,vert(-35,70,steel),'#101310',2);screw(0,0,18)
  });
  const lever=-.85+.99*a;
  if(s.work!=='repair'){
    const shift=Math.sin(s.time*2)*1.6;
    grip(1114+99*Math.sin(lever)+9,431-99*Math.cos(lever)+shift,-.22+.12*a,.91);
  }
  lamp(695,405,13,a>.8,'#b6fa55');
  lamp(1429,366,10,s.fault&&Math.sin(s.time*7)>-.52,'#ff613e');
  if(s.work==='repair'){
    box(1238,623,213,6,3,'#1e150f');
    if(s.progress>0)box(1238,623,213*s.progress,6,3,halo)
  }
}
function moveRound(s,t){
  if(t<=0||t>=.99)return;
  const x=X(s.slot)*rackScale,type=s.work==='load'?s.slots[s.slot]:s.round;
  if(!cartridges[type])return;
  const pick=ease(t/.27), swing=ease((t-.10)/.59),insert=ease((t-.57)/.42);
  const ax=mix(x,625,swing)+insert*(CX-625);
  const ay=mix(560,515,swing)-66*pick-insert*(449-CY)+57*Math.sin(swing*PI);
  shadow(ax+59,ay-94,124+120*swing,264,.89);
  at(ax,ay,swing*1.15,()=>{
    const scale=1+pick*.32+.7*insert;
    // Once the projectile enters the chamber, clip the hidden part.
    const length=350*scale*(1-insert)*(1-.39*swing);
    c.beginPath();c.ellipse(0,-length,106,32*insert,0,PI,PI*2);c.lineTo(106,8);c.lineTo(-106,8);c.closePath();c.clip();
    c.scale(scale*mix(rackScale,1,pick),scale*(1-.39*swing));
    c.drawImage(cartridges[type],-49,-350);
  });
  at(ax,ay,1.15*swing*(1-insert),()=>{
    c.scale(1+pick*.32+.7*insert,.08+.49*swing+1.45*insert);
    oval(0,0,42,42,lin(-30,-30,65,65,brass),'#724323',1);
    oval(0,0,37,37,null,'#724323',1);
    oval(0,0,13,13,vert(-13,26,steel),'#56341d');
    label(type,0,-24,12,'#48311a');
  });
  const take=ease(Math.min(t,1-t)*8),tilt=1.15*swing;
  const px=ax+55*Math.sin(tilt)-20*Math.cos(tilt)-67*(1-take);
  const py=ay-51*Math.cos(tilt)+36*insert+330*(1-take);
  grip(px,py,.19+.48*swing,1.07+insert*.09,true);
}
function finish(){
  // Low-contrast patina, scratches, directional shaft of daylight, lens falloff.
  for(let i=0;i<720;i++){
    const x=rnd()*W,y=rnd()*H,u=rnd(),d=u**11*43+1;
    line([x,y,x+d*(rnd()-.75),y+d*(rnd()-.48)],rnd()<.55?'#f9f0ca29':'#08070351',.4+rnd());
  }
  const grain=document.createElement('canvas');grain.width=grain.height=240;
  const g=grain.getContext('2d'),n=g.createImageData(240,240);
  for(let i=0;i<n.data.length;i+=4){
    const b=rnd()>.49?255:0;
    n.data[i]=n.data[i+1]=n.data[i+2]=b;n.data[i+3]=rnd()*8;
  }
  g.putImageData(n,0,0);box(0,0,W,H,0,c.createPattern(grain,'repeat'));
  box(0,0,W,H,0,rad(266,0,876,['#fff4c92f','#ffd98f10','#ffdc8900']));
  for(let i=0;i<4;i++) {
    const x=[-34,129,226,456][i],w=[158,32,212,43][i];
    poly([x,0,x+w,0,x+w+645,813,x+495,813],vert(0,813,['#ffeaad14','#ffe59600']));
  }
  box(0,0,W,H,0,rad(708,390,968,['#0000','#0000','#141f3220','#11162c70']));
  box(0,0,W,H,0,vert(0,164,['#080907b5','#05090500']));
  box(0,604,W,260,0,vert(604,260,['#0e162400','#0712218a']));
}
function layer(fn,w=W,h=H){
  const out=document.createElement('canvas');
  out.width=w;out.height=h;c=out.getContext('2d');
  c.lineJoin='round';fn();return out;
}
function init(){
  base=layer(()=>{bulkhead();onRack(rack);turret();tools()});
  cartridges={};
  for(const type of ['AP','HE'])cartridges[type]=layer(()=>at(49,350,0,()=>cartridge(type)),98,356);
  film=layer(finish);
}
export function drawLoader(ctx,s){
  if(!base)init();
  c=ctx;c.save();c.lineJoin='round';
  const t=s.work==='load'?s.progress:s.work==='unload'?1-s.progress:0;
  c.drawImage(base,0,0);onRack(()=>rackFront(s,t));action(s,t);hangingTool(s);moveRound(s,t);c.drawImage(film,0,0);
  c.restore()
}
export function hitLoader(x,y){
  const rx=x/rackScale;
  if(rx>72&&rx<541&&y>190&&y<651)return Math.min(3,Math.floor((rx-72)/117));
  if(x>610&&x<1193&&y>157&&y<560)return 'breech';
  if((x>1196&&x<1507&&y>323&&y<702)||(x>1065&&x<=1196&&y>560&&y<717))return 'repair';
  return null;
}
