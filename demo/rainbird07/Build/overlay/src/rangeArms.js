// Northbank test-bench series. Same three merged passes as Tide and Falcon.
// Each drawing uses local millimetres (z toward the stock, y up). All contact
// offsets below are in metres, in the same grip frame as the other long arms.
export const rangeRigs={
  pulse:{height:.051,end:-.473,weight:.68,lift:.029,flash:1.36,stroke:.031,port:.060,grip:-.265},
  forge:{height:.050,end:-.444,weight:1.33,lift:.034,flash:2.20,stroke:.049,port:.060,grip:-.273},
  halo:{height:.047,end:-.725,weight:.97,lift:.058,flash:1.69,stroke:.042,port:.060,grip:-.299}
};
const STEEL=0,RUBBER=1,SATIN=6,PAINT=8,LIGHT=9,GILT=10,GLASS=11;
const ink=0x101722,dark=0x202c3b,steel=0x526378,rubber=0x141821,silver=0xb1c7dd;
const palette={
  pulse:{shell:0x6836bb,base:0x28194c,edge:0xe7ddff,metal:0xb086ff,light:0xc1ff3e,spot:0x86f03e},
  forge:{shell:0xb93d13,base:0x301c20,edge:0xff8737,metal:0xd97633,light:0xffc146,spot:0xff4512},
  halo:{shell:0xeaf8ff,base:0x153050,edge:0x83d8ee,metal:0xffbd50,light:0x60faff,spot:0x208cb8}
};

// Keep emissive inlay polygons on the component they decorate. No transparent
// cards, texture fetches or floating decals are needed at the weapon table.
function drawing(g){
  function plate(c,k,x,w,pts,b=1){
    g.extrude(c,k,x*.001,w*.001,pts.map(([z,y])=>[z*.001,y*.001]),b*.001);
  }
  function block(c,k,x,y,z,w,h,d,b=0,rx=0,ry=0,rz=0){
    g.box(c,k,x*.001,y*.001,z*.001,w*.001,h*.001,d*.001,b*.001,rx,ry,rz);
  }
  function tube(c,k,x,y,z,r,d,axis='z',front=r,n=16){
    g.cyl(c,k,x*.001,y*.001,z*.001,r*.001,front*.001,d*.001,axis,n);
  }
  function ring(c,k,x,y,z,r,t,side=false,n=24){
    g.torus(c,k,x*.001,y*.001,z*.001,r*.001,t*.001,0,side?Math.PI/2:0,0,n);
  }
  function wire(c,k,r,points,steps=16){
    g.tubePath(c,k,points.map(pt=>pt.map(x=>x*.001)),r*.001,6,steps);
  }
  function pin(x,y,z,r=3,c=silver){
    const side=Math.sign(x);
    tube(c,SATIN,x,y,z,r,1.6,'x',r,10);
    tube(ink,STEEL,x+side*.8,y,z,r*.55,.6,'x',r*.55,6);
  }
  return {plate,block,tube,ring,wire,pin,mark:g.inlay};
}
const sides=[-1,1];
function grip(g,p){
  const {block,plate,wire,mark,pin}=g;
  plate(ink,RUBBER,0,33,[[-16,10],[25,7],[44,-84],[39,-104],[1,-107],[-14,-45]],3);
  plate(p.base,PAINT,0,37,[[-11,2],[18,0],[37,-79],[32,-96],[6,-96],[-11,-40]],1.6);
  for(const s of sides){
    mark(p.shell,PAINT,s*20.25,[[-8,-9],[17,-10],[30,-64],[24,-89],[7,-86],[1,-68],[16,-65]]);
    mark(p.metal,GILT,s*20.48,[[0,-14],[7,-15],[20,-63],[15,-61]]);
    for(let i=0;i<4;i++)block(dark,RUBBER,s*20,-27-i*11,4+i*2,3,4,15,.6,.36);
    pin(s*20.4,-81,15,3.6);
  }
  block(dark,RUBBER,0,-102,22,40,10,40,2,-.06);
  wire(steel,STEEL,3.1,[[0,8,-73],[0,-16,-73],[0,-37,-58],[0,-41,-13],[0,-30,0],[0,5,1]]);
  wire(p.metal,GILT,3.4,[[0,2,-38],[0,-10,-34],[0,-23,-39],[0,-27,-45]],8);
}

// Side-loading raceway with clearance for the slide throughout the kick.
function receiver(g,p){
  const {block,plate,mark,pin}=g;
  plate(dark,STEEL,0,48,[[-182,14],[-162,52],[-142,66],[91,66],[119,43],[102,9],[43,-2],[20,-8],[-34,4],[-151,-5]],2);
  block(ink,STEEL,0,61,-33,49,16,232,3);
  block(ink,STEEL,25,60,-7,4,17,156,1.8);
  for(const s of sides){
    // Side panels below the ejection slot, with a separate lower seam.
    plate(p.base,PAINT,s*25,4,[[-165,15],[-151,44],[-136,49],[92,49],[109,38],[98,15],[65,8],[-39,11],[-141,6]],1);
    mark(p.metal,GILT,s*28.2,[[-146,11],[-91,13],[-66,13],[-43,16],[67,13],[92,17],[64,10],[-54,13],[-133,9]]);
    pin(s*28,23,-151);pin(s*28,27,94);
    block(steel,SATIN,s*18,67,4,4,5,150,.6);
    block(p.light,LIGHT,s*18,69.8,7,2,1.2,114);
  }
  // Raised folded spine and a heel light visible when looking down the bore.
  block(ink,STEEL,0,70,-40,29,5,211,1);
  for(let i=0;i<9;i++)block(steel,SATIN,0,73,-139+i*11,26,3.5,6,.5);
  block(p.shell,PAINT,0,72,44,31,5,34,1);
  for(let i=0;i<3;i++)block(p.light,LIGHT,0,75,35+i*7,15-i*3,1,3);
  grip(g,p);
}
function shuttle({block,tube},p){
  block(steel,STEEL,28.4,60,-27,4.5,12,72,1);
  block(silver,SATIN,30.6,60,-29,1.3,7,48,.5);
  for(let i=0;i<4;i++)block(ink,STEEL,31.5,60,-49+i*8,1,7,3,0,.34);
  tube(p.metal,GILT,38,60,-21,5,19,'x');
  tube(dark,RUBBER,49,60,-21,7,11,'x');
  tube(p.light,LIGHT,55,60,-21,4,2,'x',4,8);
}
function windowSight({block,wire,plate,tube,pin},p,round){
  const z=round?-22:-41,w=round?24:22;
  block(dark,STEEL,0,77,z,44,11,68,3);
  block(p.metal,GILT,0,82,z,44,2,52,.6);
  block(p.base,PAINT,0,86,z,47,7,46,1);
  for(const s of sides){
    plate(p.shell,PAINT,s*w,5,[[z-24,82],[z-23,99],[z-16,107],[z+12,107],[z+22,98],[z+22,82]],1);
    tube(ink,STEEL,s*(w+3),95,z,10,5,'x');
    tube(p.metal,GILT,s*(w+6),95,z,7,3,'x');
    pin(s*(w+8),95,z,4);
    block(p.light,LIGHT,s*w,94,z+23,3,11,1.6);
  }
  // Keep the eye box open. The two hoops meet through a covered top rail.
  for(const h of [-13,13]){
    const pts=round?Array.from({length:13},(_,i)=>{
      const a=Math.PI*i/12;return [w*Math.cos(a),101+16*Math.sin(a),z+h];
    }):[[-w,97,z+h],[-w+3,108,z+h],[-13,115,z+h],[13,115,z+h],[w-3,108,z+h],[w,97,z+h]];
    wire(p.base,PAINT,3.8,pts,24);
  }
  block(p.shell,PAINT,0,round?118:117,z,round?16:29,6,34,2);
  block(round?p.edge:p.light,round?GILT:LIGHT,0,round?121:120,z,5,1.5,21);
  block(ink,RUBBER,0,79,z+32,28,7,6,1);
  for(let i=-1;i<=1;i++)block(p.light,LIGHT,i*7,79,z+35.6,4,2,1);
}

// L-27: trussed stock, three ports and a triple chevron enclosing a pulse trace.
function pulse(g,p){
  const {block,plate,mark,ring,tube,pin}=g;
  receiver(g,p);
  plate(p.shell,PAINT,0,44,[[-359,26],[-345,54],[-285,64],[-146,61],[-136,12],[-168,-2],[-300,-3],[-340,6]],2);
  block(dark,RUBBER,0,1,-249,44,14,135,3);
  tube(steel,STEEL,0,51,-361,14,95);
  for(let i=0;i<3;i++){
    tube(p.edge,PAINT,0,51,-355-i*15,18,10);
    tube(p.light,LIGHT,0,51,-361-i*15,15,3);
  }
  tube(p.base,PAINT,0,51,-435,20,63,'z',17,8);
  tube(p.metal,GILT,0,51,-409,20.8,4,'z',20.8,8);
  tube(steel,STEEL,0,51,-467,16,6);
  tube(ink,STEEL,0,51,-471,10,4);
  block(p.edge,PAINT,0,62,-226,28,9,150,2);
  for(const s of sides){
    plate(p.edge,PAINT,s*23,4,[[-345,25],[-337,48],[-292,57],[-166,58],[-156,44],[-213,39],[-260,22]],1);
    mark(p.metal,GILT,s*26.2,[[-337,29],[-296,51],[-210,51],[-258,44],[-298,44]]);
    mark(p.base,PAINT,s*26.3,[[-305,27],[-254,45],[-195,47],[-245,40],[-265,28]]);
    for(let i=0;i<3;i++){
      block(ink,STEEL,s*17,51,-420-i*14,3,10,6,.7,.32);
      block(p.base,RUBBER,s*24,16,-226+i*16,3,17,8,.8,.40);
      block(p.light,LIGHT,s*25.5,16,-226+i*16,1.3,12,3,0,.40);
    }
    plate(p.shell,PAINT,s*28,2,[[-140,43],[-96,46],[-72,41],[-29,41],[5,29],[53,27],[77,17],[-54,20],[-117,15]],.6);
    mark(p.edge,PAINT,s*29.9,[[-139,41],[-95,44],[-66,34],[-94,37],[-127,33]]);
    mark(p.light,LIGHT,s*30.2,[[-147,24],[-110,25],[-105,31],[-92,30],[-77,19],[-65,33],[-54,33],[-45,27],[46,23],[58,18],[-49,24],[-58,30],[-64,30],[-77,15],[-93,27],[-103,28],[-108,22]]);
    for(let i=0;i<3;i++){
      const z=-46+i*19;
      mark(p.edge,PAINT,s*30.5,[[z,42],[z+10,42],[z-3,30],[z+5,18],[z-5,18],[z-16,30]]);
    }
    plate(p.edge,PAINT,s*28,2,[[34,32],[52,47],[85,47],[89,31],[75,26]],.6);
    mark(p.shell,PAINT,s*29.9,[[49,34],[55,44],[78,43],[65,40],[61,34]]);
    tube(p.metal,GILT,s*30,35,21,10,4,'x',10,8);
    tube(p.base,PAINT,s*32,35,21,7,1.5,'x',7,8);
    mark(p.light,LIGHT,s*33,[[17,37],[23,41],[21,36],[26,36],[18,29],[21,34]]);
  }
  // Distinct negative space between butt rails.
  plate(ink,STEEL,0,37,[[85,62],[237,53],[275,30],[275,-56],[252,-56],[249,9],[104,27]],2);
  plate(p.edge,PAINT,0,43,[[107,64],[192,66],[246,51],[220,36],[137,42]],2);
  plate(p.base,PAINT,0,23,[[80,21],[117,23],[248,-36],[257,-52],[200,-35],[92,2]],1);
  for(const s of sides){
    mark(p.shell,PAINT,s*23.8,[[129,57],[195,63],[230,51],[165,53],[143,46]]);
    mark(p.light,LIGHT,s*24.1,[[167,47],[222,45],[217,40]]);
    ring(steel,SATIN,s*20,10,261,8,2,true);
    pin(s*20,10,261,4);
  }
  block(p.shell,PAINT,0,-10,272,45,111,16,4);
  block(rubber,RUBBER,0,-11,284,45,111,11,4);
  windowSight(g,p,false);
}
function pulseCell({plate,block,mark},p){
  plate(dark,STEEL,0,35,[[-146,14],[-90,14],[-94,-43],[-114,-159],[-168,-150],[-149,-44]],2);
  plate(p.shell,PAINT,0,39,[[-145,-17],[-95,-22],[-115,-148],[-161,-141]],1);
  for(const s of sides){
    mark(p.edge,PAINT,s*20.8,[[-140,-28],[-125,-36],[-146,-129],[-157,-135]]);
    for(let i=0;i<6;i++)block(p.light,LIGHT,s*21,-43-i*15,-112-i*2.4,1.5,5,14,0,-.19);
  }
  block(ink,RUBBER,0,-155,-142,44,14,62,3,-.15);
  block(p.metal,GILT,0,-147,-142,45,4,61,1,-.15);
}

// K-8: charcoal cage enclosing an amber heat exchanger, paired upper and
// lower cylinders and a removable rotary drum with an eight-spoke turbine.
function furnace(g,p){
  const {plate,mark,block,tube,pin,ring}=g;
  receiver(g,p);
  tube(dark,STEEL,0,50,-299,24,243,'z',24,24);
  tube(p.spot,LIGHT,0,50,-306,24.6,190);
  tube(dark,STEEL,0,10,-274,17.5,244);
  tube(p.metal,GILT,0,10,-389,19,20);
  tube(ink,RUBBER,0,10,-401,17,7);
  // Segmented barrel sleeve. Front face has a recessed dark bore.
  tube(ink,STEEL,0,50,-404,28,65,'z',28,12);
  for(const [z,r,d,c,k] of [[-431,29,12,steel,SATIN],[-437,23,10,ink,STEEL],[-441,20,4,p.metal,GILT],[-443,17,2,ink,STEEL],[-376,29,7,p.shell,PAINT],[-363,25,7,ink,STEEL]]){
    tube(c,k,0,50,z,r,d,'z',r,12);
  }
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    block(p.metal,GILT,-Math.sin(a)*27,50+Math.cos(a)*27,-402,7,4,31,.8,0,0,a);
    block(ink,RUBBER,-Math.sin(a)*29,50+Math.cos(a)*29,-401,3,1,17,0,0,0,a);
  }
  block(dark,RUBBER,0,11,-256,55,36,155,5);
  for(let i=0;i<7;i++)block(ink,RUBBER,0,-5,-317+i*20,53,7,12,1);
  for(let i=0;i<6;i++){
    const z=-351+i*24;
    tube(dark,STEEL,0,50,z,27,18,'z',27,12);
    block(ink,STEEL,0,72,z,29,14,18,2);
  }
  block(steel,SATIN,0,77,-274,13,7,154,1);
  plate(dark,STEEL,0,58,[[-237,10],[-220,70],[-192,77],[-104,65],[-93,0],[-180,-3]],2);
  for(const s of sides){
    plate(p.shell,PAINT,s*28,4,[[-352,24],[-338,43],[-257,38],[-213,51],[-192,9],[-309,3]],1.2);
    mark(p.edge,PAINT,s*31.5,[[-345,26],[-331,37],[-286,35],[-270,28],[-324,31]]);
    for(let i=0;i<4;i++){
      block(dark,STEEL,s*32,20,-298+i*21,4,23,10,1,-.25);
      block(steel,SATIN,s*34.2,22,-298+i*21,1,14,3,0,-.25);
    }
    plate(ink,PAINT,s*30,4,[[-223,61],[-187,70],[-125,58],[-64,44],[-41,19],[-101,7],[-213,15]],1.1);
    mark(p.shell,PAINT,s*33.4,[[-218,46],[-192,67],[-103,49],[-58,26],[-135,41],[-160,32],[-155,43]]);
    mark(p.edge,GILT,s*33.6,[[-214,56],[-193,61],[-138,49],[-171,49]]);
    for(let i=0;i<4;i++){
      const z=-191+i*21;
      mark(p.spot,LIGHT,s*34,[[z,49],[z+9,46],[z+1,21],[z-11,19]]);
      mark(p.light,LIGHT,s*34.2,[[z-3,36],[z+2,38],[z-1,23],[z-8,22]]);
    }
    // A fractured seam flows out of the forge disc toward the shoulder.
    plate(p.shell,PAINT,s*28,2,[[-54,43],[20,47],[88,40],[78,20],[34,13],[-42,17]],.8);
    mark(ink,PAINT,s*30.1,[[-44,40],[14,41],[30,33],[83,38],[60,26],[39,22],[18,25],[5,17],[-42,21]]);
    mark(p.edge,GILT,s*30.4,[[-30,36],[-5,33],[26,29],[7,24],[67,30],[43,24],[9,18],[2,25],[-25,26]]);
    mark(p.light,LIGHT,s*30.6,[[-8,41],[6,33],[44,36],[13,30],[23,27],[4,29]]);
    tube(dark,STEEL,s*32,34,-44,23,9,'x',23,12);
    tube(p.shell,PAINT,s*36.5,34,-44,20,3,'x',20,12);
    tube(p.base,PAINT,s*38.3,34,-44,15,1,'x');
    ring(p.metal,GILT,s*39,34,-44,18,1.4,true);
    mark(p.spot,LIGHT,s*39.1,[[-44,21],[-55,31],[-53,39],[-49,33],[-43,47],[-41,37],[-36,42],[-34,31]]);
    mark(p.light,LIGHT,s*39.3,[[-44,22],[-49,29],[-44,37],[-42,32],[-39,30]]);
    pin(s*33.2,28,-211);pin(s*30,30,75);
  }
  // Armoured shoulder housing with exposed spring and vented upper pad.
  tube(ink,STEEL,0,29,171,21,163);
  for(let i=0;i<7;i++)tube(p.metal,GILT,0,29,112+i*11,24,5);
  plate(dark,STEEL,0,46,[[173,53],[242,46],[263,18],[257,-63],[204,-52],[176,-20]],2);
  plate(p.shell,PAINT,0,50,[[130,67],[202,65],[246,53],[247,31],[192,39],[169,54],[124,52]],2);
  for(const s of sides){
    mark(ink,RUBBER,s*27.2,[[141,62],[200,61],[239,52],[193,48],[175,56],[144,56]]);
    for(let i=0;i<3;i++)block(p.edge,GILT,s*24,-16,199+i*14,3,39,6,.6,.25);
    pin(s*25,-40,239,4);
  }
  block(ink,RUBBER,0,-17,263,57,110,21,7,.03);
  block(p.metal,GILT,0,-17,253,58,101,4,.8);
  windowSight(g,p,true);
}
function drum({block,tube,ring,pin},p){
  block(steel,STEEL,0,-21,-129,41,72,56,3);
  tube(dark,RUBBER,0,-85,-129,62,69,'x',62,32);
  for(const s of sides){
    tube(p.metal,GILT,s*35,-85,-129,61,4,'x',61,32);
    tube(p.base,PAINT,s*38,-85,-129,57,4,'x',57,32);
    tube(ink,STEEL,s*40,-85,-129,48,3,'x',48,32);
    for(let i=0;i<8;i++){
      const a=Math.PI*i/4,z=-129+Math.sin(a)*32,y=-85+Math.cos(a)*32;
      block(p.shell,PAINT,s*42,y,z,4,27,17,.8,a+.19);
      block(p.edge,GILT,s*44,y,z,2,25,6,.6,a+.19);
      pin(s*40,-85+Math.cos(a)*52,-129+Math.sin(a)*52,3);
    }
    tube(p.metal,GILT,s*42,-85,-129,21,5,'x',21,12);
    tube(p.base,PAINT,s*45,-85,-129,16,4,'x',16,12);
    ring(p.spot,LIGHT,s*47,-85,-129,12,2,true);
    pin(s*48,-85,-129,8,p.light);
  }
}

// H-6: a long, pearl-white floating spine with orbital medallions on the side
// plates. Two clamps carry the prismatic scope above the bolt's travel.
function halo(g,p){
  const {plate,mark,block,tube,ring,pin}=g;
  receiver(g,p);
  tube(steel,SATIN,0,47,-461,11,510);
  tube(p.base,PAINT,0,47,-637,16,111);
  tube(p.shell,PAINT,0,47,-650,18,124,'z',18,12);
  for(const [z,r,l,c,k] of [[-602,19,8,p.metal,GILT],[-690,19,4,p.spot,PAINT],[-703,19,5,p.metal,GILT],[-714,18,11,p.base,PAINT],[-722,14,4,steel,STEEL],[-724,9,2,ink,STEEL]])tube(c,k,0,47,z,r,l);
  for(let j=0;j<6;j++){
    const a=Math.PI*j/3;
    block(p.base,PAINT,-17*Math.sin(a),47+17*Math.cos(a),-648,6,3,62,.6,0,0,a);
    block(p.light,LIGHT,-18.6*Math.sin(a),47+18.6*Math.cos(a),-649,2,1,42,0,0,0,a);
  }
  plate(p.base,PAINT,0,42,[[-530,48],[-463,64],[-144,62],[-118,45],[-121,8],[-333,0],[-426,14],[-531,29]],2);
  block(ink,RUBBER,0,0,-295,44,14,128,3);
  block(p.shell,PAINT,0,64,-284,30,6,310,1);
  block(p.light,LIGHT,0,67,-293,4,2,235);
  for(const z of [-554,-537,-499,-371])tube(p.metal,GILT,0,47,z,17,5);
  for(const s of sides){
    plate(p.shell,PAINT,s*23,4,[[-538,46],[-433,67],[-341,61],[-256,65],[-177,53],[-143,35],[-176,20],[-325,16],[-422,24]],1.3);
    mark(p.edge,PAINT,s*26.5,[[-525,45],[-438,60],[-363,54],[-403,40],[-331,37],[-385,29],[-469,34]]);
    mark(p.spot,PAINT,s*26.7,[[-492,43],[-393,52],[-434,42],[-388,35],[-458,39]]);
    mark(p.metal,GILT,s*26.9,[[-497,44],[-403,47],[-439,43],[-413,39]]);
    for(let i=0;i<5;i++)block(p.base,PAINT,s*26.5,42,-352+i*20,3,19,8,.8,-.55);
    plate(p.shell,PAINT,s*27,4,[[-242,28],[-200,60],[-142,60],[-95,46],[4,45],[29,21],[95,24],[61,8],[-136,1]],1);
    mark(p.base,PAINT,s*30.2,[[-236,29],[-195,52],[-160,42],[-111,46],[-88,34],[-11,39],[16,20],[-86,26],[-153,9]]);
    mark(p.edge,PAINT,s*30.4,[[-225,31],[-195,44],[-158,35],[-124,41],[-171,28],[-127,19],[-191,25]]);
    mark(p.metal,GILT,s*30.6,[[-189,32],[-154,38],[-96,28],[-132,23],[-126,26],[-161,30]]);
    // Four-point stars and an offset lunar crest on a dark enamel field.
    for(const [z,y,r] of [[-98,32,6],[-77,29,3],[-19,35,4],[0,30,5]]){
      mark(p.light,LIGHT,s*30.8,[[z-r,y],[z-1,y+1],[z,y+r],[z+1,y+1],[z+r,y],[z+1,y-1],[z,y-r],[z-1,y-1]]);
    }
    tube(p.metal,GILT,s*31,31,-51,24,4,'x',24,28);
    tube(p.base,PAINT,s*33,31,-51,21,2,'x',21,28);
    ring(p.edge,PAINT,s*34,31,-51,17,1,true);
    tube(p.light,LIGHT,s*34.4,31,-51,13,1,'x',13,24);
    tube(p.base,PAINT,s*35,34,-46,12,.7,'x',12,24);
    mark(p.metal,GILT,s*35.7,[[-56,35],[-48,37],[-46,47],[-44,37],[-36,35],[-44,33],[-46,26],[-48,33]]);
    pin(s*30,16,-153);pin(s*28,34,48);
  }
  plate(p.base,PAINT,0,42,[[72,55],[303,47],[309,-66],[278,-60],[251,0],[157,8],[104,-4],[60,9]],2);
  plate(p.shell,PAINT,0,47,[[87,64],[172,73],[272,62],[297,41],[277,7],[122,21]],2);
  plate(p.shell,PAINT,0,32,[[53,9],[153,-33],[288,-48],[291,-72],[131,-51],[50,-19]],1);
  for(const s of sides){
    mark(p.base,PAINT,s*25.8,[[112,56],[201,66],[281,49],[208,46],[239,29],[127,40]]);
    mark(p.edge,PAINT,s*26.1,[[130,54],[210,59],[178,50],[206,38],[153,47]]);
    mark(p.metal,GILT,s*26.4,[[144,53],[206,54],[175,49],[190,44]]);
    pin(s*26,32,148);pin(s*26,34,265);
  }
  block(ink,RUBBER,0,-10,310,52,135,15,5);
  // Raised clamps, textured turrets and asymmetric lens hoods.
  tube(p.base,PAINT,0,119,-52,17,278,'z',17,24);
  for(const z of [-102,22]){
    block(dark,STEEL,0,91,z,37,39,25,4);
    tube(p.shell,PAINT,0,119,z,22,27,'z',22,24);
    tube(p.metal,GILT,0,119,z+9,23,4);
    for(const s of sides)pin(s*19,88,z,5);
  }
  tube(p.shell,PAINT,0,119,-180,19,79,'z',33,24);
  tube(p.base,PAINT,0,119,-224,34,23,'z',34,24);
  tube(p.metal,GILT,0,119,-232,35,5);
  tube(p.spot,GLASS,0,119,-236,29,2);
  tube(p.shell,PAINT,0,119,57,29,42,'z',18,24);
  tube(p.base,PAINT,0,119,83,30,25,'z',30,24);
  for(const z of [72,77,82,87])tube(steel,SATIN,0,119,z,31,2,'z',31,24);
  tube(p.metal,GILT,0,119,96,31,5,'z',31,24);
  tube(ink,STEEL,0,119,99,28,3,'z',28,24);
  tube(p.spot,GLASS,0,119,101,25,2,'z',25,32);
  ring(p.light,LIGHT,0,119,102,24,1);
  for(const axis of ['x','y']){
    tube(p.base,PAINT,0,119,-39,17,57,axis);
    for(const s of sides){
      const x=axis==='x'?s*28:0,y=axis==='y'?119+s*28:119;
      tube(p.metal,GILT,x,y,-39,16,6,axis);
      tube(dark,STEEL,x*1.1,119+(y-119)*1.1,-39,12,4,axis);
      tube(p.light,LIGHT,x*1.18,119+(y-119)*1.18,-39,6,1,axis);
    }
  }
}
function haloCell({plate,mark,block},p){
  plate(p.base,PAINT,0,34,[[-149,13],[-87,13],[-81,-106],[-145,-113]],2);
  plate(p.shell,PAINT,0,37,[[-143,-9],[-89,-17],[-87,-98],[-140,-107]],1.4);
  for(const s of sides){
    mark(p.edge,PAINT,s*20.2,[[-139,-21],[-127,-39],[-112,-92],[-138,-99]]);
    mark(p.base,PAINT,s*20.4,[[-133,-18],[-101,-32],[-93,-91],[-114,-78]]);
    mark(p.metal,GILT,s*20.6,[[-127,-25],[-108,-37],[-103,-80],[-112,-53]]);
    for(let i=0;i<3;i++)block(p.light,LIGHT,s*21,-58-i*9,-128,2,4,10,.4,-.07);
  }
  block(ink,RUBBER,0,-110,-113,42,15,71,3,.1);
}
const plans={pulse:[pulse,pulseCell],forge:[furnace,drum],halo:[halo,haloCell]};
export function addRangeArm(group,type,part){
  const [body,mag]=plans[type],p=palette[type];
  group.userData.finish=type;
  for(const [suffix,draw] of [['body',body],['bolt',shuttle],['magazine',mag]]){
    group.add(part(type+'.'+suffix,g=>draw(drawing(g),p)));
  }
}
