// The opaque parts of the fighting compartment are painted once per station.
// Each frame we only move the needles, controls and sights over the glass.
const W=1536,H=864,CX=768,CY=350,PI=Math.PI,TAU=2*PI;
const sand='#ffebb1',rust='#ff5432';
const steel=['#baba9b','#50574d','#293c35','#555a4c','#91907a'];
const brass=['#e5c081','#987648','#4c3721','#8d6e43','#dbb47b'];
const olive=['#97a355','#758548','#43583c','#293c35'];
const cache=new Map();
let g,seed;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function stops(grad,colors){
  colors.forEach((c,i)=>{
    const at=i/(colors.length-1);
    if(i>0 && c.length===7 && colors[i-1].length===7){
      grad.addColorStop(at-.53/(colors.length-1),colors[i-1]);
      grad.addColorStop(at-.47/(colors.length-1),c);
    }
    grad.addColorStop(at,c);
  });return grad;
}
const grad=(x,y,X,Y,colors)=>stops(g.createLinearGradient(x,y,X,Y),colors);
const vertical=(y,h,colors)=>grad(0,y,0,y+h,colors);
const horizontal=(x,w,colors)=>grad(x,0,x+w,0,colors);
const radial=(x,y,r,colors)=>stops(g.createRadialGradient(x,y,0,x,y,r),colors);
function draw(p,fill,outline,width=1){
  if(fill){g.fillStyle=fill;g.fill(p);}
  if(outline){g.strokeStyle=outline;g.lineWidth=width*1.22;g.stroke(p);}
}
function rect(x,y,w,h,r,fill,outline,width){
  const p=new Path2D();p.roundRect(x,y,w,h,r);
  draw(p,fill,outline,width);return p;
}
function circle(x,y,r,fill,outline,width){
  const p=new Path2D();p.arc(x,y,r,0,TAU);draw(p,fill,outline,width);return p;
}
function poly(points,fill,outline,width){
  const p=new Path2D();p.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)p.lineTo(points[i],points[i+1]);
  if(fill)p.closePath(); draw(p,fill,outline,width);return p;
}
const line=(x,y,X,Y,color,w=1)=>poly([x,y,X,Y],null,color,w);
function label(t,x,y,size,color=sand,font='monospace',align='center'){
  g.font='bold '+size+'px '+font;g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(t,x,y);
}
function at(x,y,rotation,fn){
  g.save();g.translate(x,y);g.rotate(rotation);fn();g.restore();
}
function scuff(x,y,w,h,n){
  for(let i=0;i<n*.18;i++){
    const X=x+w*rand(),Y=y+h*rand(),L=rand()**4*18+1;
    line(X,Y,X+L,Y+L*(rand()-.45),rand()<.48?'#f5e6c337':'#0203034a',.35+rand()*1.5);
  }
}
function bolt(x,y,r=8,slot=false){
  circle(x+1,y+3,r+3,'#0008','#fff2');
  circle(x,y,r+2,'#161b15');
  circle(x,y,r,vertical(y-r,r*2,steel),'#99947b');
  at(x,y,(x*12+y*5)%PI,()=>{
    if(slot)line(-.74*r,0,.74*r,0,'#10120f',r*.35);
    else {
      let a=[];
      for(let k=0;k<6;k++)a.push(r*.67*Math.cos(k*PI/3),r*.67*Math.sin(k*PI/3));
      poly(a,'#555848','#242820',1.3);
      line(-r*.33,-r*.57,r*.33,-r*.57,'#d1c6a6',1);
    }
  });
}
function slab(x,y,w,h,r,colors=olive){
  rect(x-3,y+4,w+6,h+5,r+3,'#05070697');
  rect(x,y,w,h,r,vertical(y,h,colors),'#0c100e',3);
  rect(x+2,y+2,w-4,h-4,r-2,null,vertical(y,h,['#fff4c98c','#ffffff19','#0008']),2);
  scuff(x+10,y+6,w-20,6,w*.12);
}
function wire(d,w=24,braid=true){
  const p=new Path2D(d);
  draw(p,null,'#050706c0',w+8);
  draw(p,null,'#191c18',w);
  g.save();g.translate(-w*.14,-w*.10);
  draw(p,null,'#383a30',w*.53);draw(p,null,'#626154',w*.18);
  g.restore();
  if(braid){g.setLineDash([3,3.6]);draw(p,null,'#0c0f0ba6',w+1);g.setLineDash([]);}
}
function sides(f){
  f();g.save();g.translate(W,0);g.scale(-1,1);f();g.restore();
}
function arc(x,y,r,a,b,col,w=1){
  const p=new Path2D();p.arc(x,y,r,a,b);draw(p,null,col,w);
}
function chassis(){
  rect(0,0,W,H,0,vertical(0,H,['#101510','#758b4a','#171d18','#080a09']));
  sides(()=>{
    poly([0,96,325,120,220,614,0,786],horizontal(0,282,['#151914','#4c5240','#171d18','#252b22']),'#0a0d0b',6);
    poly([0,135,98,156,55,528,0,566],'#080d0b','#4c5145',3);
    wire('M-44 142 Q133 165 52 380 T90 645',36);
    wire('M-61 155 Q126 196 31 362 T14 657',14,false);
    poly([0,518,171,472,237,769,0,792],grad(0,495,39,646,['#77765e','#343a2f','#141b16']),'#12150f',4);
    line(0,524,165,480,'#d0c5a7',3);
    for(let i=0;i<4;i++)bolt(23+i*39,541-i*10,9);
    wire('M-52 662 Q47 557 155 624',21);
  });
  rect(0,0,W,135,0,vertical(54,76,['#0e120f','#252b21','#697d40']),'#0b100d',4);
}
function visorPath(x,y,w,h,r=42,skew=13){
  const X=x+w,Y=y+h;
  const p=new Path2D();
  p.moveTo(x+r,y);p.lineTo(X-r,y);
  p.quadraticCurveTo(X-r*.76,y,X-r*.64,y+r*.12);
  p.lineTo(X-r*.12,y+r*.68);p.quadraticCurveTo(X,y+r*.8,X,y+r);
  p.lineTo(X-skew,Y-r);p.quadraticCurveTo(X-skew,Y-r*.72,X-skew-r*.16,Y-r*.55);
  p.lineTo(X-r*.64-skew,Y-r*.12);p.quadraticCurveTo(X-skew-r*.8,Y,X-skew-r,Y);
  p.lineTo(x+skew+r,Y);p.quadraticCurveTo(x+skew+r*.8,Y,x+skew+r*.64,Y-r*.12);
  p.lineTo(x+skew+r*.16,Y-r*.55);p.quadraticCurveTo(x+skew,Y-r*.72,x+skew,Y-r);
  p.lineTo(x,y+r);p.quadraticCurveTo(x,y+r*.8,x+r*.12,y+r*.68);
  p.lineTo(x+r*.64,y+r*.12);p.quadraticCurveTo(x+r*.76,y,x+r,y);p.closePath();
  return p;
}
function glass(p,x,y,w,h,shine=true){
  g.save();g.clip(p);g.clearRect(0,0,W,H);
  rect(x,y,w,h,0,vertical(y,h,['#06272a27','#758f8b0d','#b3ceae08','#e1d9b809','#23484c22']));
  if(shine){
    poly([x+.49*w,y,x+.61*w,y,x+.35*w,y+h,x+.23*w,y+h],
      vertical(y,h,['#fff7da1e','#ffefd600']));
    line(x+w*.82,y,x+w*.56,y+h,'#fff6ca0d',7);
    for(let i=0;i<80;i++){
      const X=x+w*rand(),Y=y+h*rand();
      circle(X,Y,.2+rand()*1.35,rand()>.45?'#ece3b846':'#402d2026');
    }
  }
  for(const [width,color] of [[40,'#13201210'],[20,'#1b271d22'],[9,'#0006'],[3,'#0e1510de']])
    draw(p,null,color,width);
  g.restore();
}
function viewport(x,y,w,h,r=42,skew=13){
  const p=visorPath(x,y,w,h,r,skew),Y=y+h;
  for(const [n,c] of [[98,'#070908'],[92,vertical(y,h,olive)],[83,vertical(y,h,['#101613','#908965'])],
    [78,'#191e18'],[63,vertical(y,h,['#0a0d0b','#434737'])],[52,'#0c0f0d'],
    [38,vertical(y,h,['#242923','#a29b77'])],[32,vertical(y,h,['#050a09','#6d7362'])],
    [15,'#0b1110'],[10,'#49584c']])draw(p,null,c,n);
  glass(p,x,y,w,h);
  scuff(x+skew+r,Y+9,w-2*(r+skew),28,160);
  scuff(x+r,y-40,w-2*r,28,125);
  for(const i of [0,.18,.82,1]){
    const xx=x+skew+r+(w-2*(skew+r))*i;
    bolt(xx,Y+37,6,true);bolt(xx,y-36,6,true);
  }
}
function visorLatch(x,y,h){
  slab(x-30,y-27,60,h+54,11);
  rect(x-14,y,28,h,9,'#090d0b','#807c66',2);
  rect(x-7,y,14,h,3,horizontal(x-7,14,steel),'#10140f');
  for(const Y of [y-6,y+h-15]){
    rect(x-23,Y,46,30,6,vertical(Y,30,steel),'#101410',2);
    bolt(x,Y+15,8);
  }
  const k=y+h*.44;
  rect(x-22,k,44,49,8,horizontal(x-22,44,brass),'#0b0e0c',2);
  rect(x-17,k+9,34,31,5,'#30352b','#b39866',2);
  bolt(x,k+24,10,true);
}
function tag(x,y,w,h,txt,size=15){
  rect(x,y,w,h,4,'#171b17','#999578',1.4);
  rect(x+4,y+4,w-8,h-8,2,null,'#ada687',.8);
  bolt(x+13,y+h/2,4,true);bolt(x+w-13,y+h/2,4,true);
  label(txt,x+w/2,y+h/2,size,'#d4cea9');
}
function brow(){
  slab(497,61,542,80,18,['#241e19','#514235','#211d19']);
  rect(508,72,520,60,14,vertical(74,58,['#271e18','#524132','#372a20']),'#110c0b',2);
  g.setLineDash([6,6]);line(540,126,996,126,'#e0af6d',2);g.setLineDash([]);
  label('★   U.S.   ARMY     /     M4A3     ★',768,104,18,'#edcc87');
  for(const x of [483,1002]){
    rect(x,63,51,77,6,horizontal(x,51,olive),'#0c110e',2);
    bolt(x+25,116,8);
  }
}
function dash(){
  poly([73,540,287,506,1249,506,1463,540,1553,873,-17,873],
    vertical(510,270,['#718849','#3b5336','#0c100e']),'#0d120f',4);
  slab(457,555,622,222,20);
  for(const x of [474,1062])for(const y of [571,729])bolt(x,y,7);
}
function instrument(x,y,r,title,unit,max,step,red=.9){
  circle(x,y+4,r+7,'#0007');
  circle(x,y,r+4,'#11150f','#87846c',2);
  circle(x,y,r,grad(x-r,y-r,x+r,y+r,steel),'#141812',2);
  circle(x,y,r*.90,'#161b16','#0a0c0b',2);
  circle(x,y,r*.84,radial(x-6,y+8,r,['#32352e','#171d19','#080b09']),'#938e71',1);
  const start=PI*.744,sweep=PI*1.512;
  arc(x,y,r*.744,start,start+sweep*red,'#ccbfa1',1.3);
  arc(x,y,r*.766,start+sweep*red,start+sweep,'#c96740',r*.05);
  for(let i=0;i<=step*5;i++){
    const a=start+sweep*i/(step*5),m=i%5===0;
    at(x,y,a,()=>line(r*(m?.61:.68),0,r*.745,0,sand,m?2.4:1));
    if(m)label(String(Math.round(i*max/(step*5))),x+r*.512*Math.cos(a),y+r*.512*Math.sin(a),r*.173);
  }
  label(title,x,y+.265*r,r*.145,'#dfd3b1','sans-serif');
  label(unit,x,y+.56*r,r*.112,'#acaa99');
  arc(x,y,r*.79,PI*1.04,PI*1.67,'#cee4de15',r*.057);
}
function needle(x,y,r,frac){
  at(x,y,PI*(.744+1.512*Math.max(0,Math.min(1,frac))),()=>{
    poly([-r*.24,4,r*.71,1.8,r*.71,-1.8,-r*.24,-4],rust,'#f39f71',.55);
    line(r*.49,0,r*.71,0,'#f6dcb7',3);
    circle(0,0,r*.102,'#c3b794','#151913',2);
    circle(0,0,r*.053,'#373d34');
  });
}
function lamp(x,y,on,color='#fdad48',radius=10){
  circle(x,y,radius+4,'#11150f','#838471',1.7);
  circle(x,y,radius+1,'#080a09');
  if(on)circle(x,y,radius*3,radial(x,y,radius*3,[color+'9c',color+'00']));
  circle(x,y,radius,radial(x-radius*.24,y-radius*.32,radius*1.38,
    on?['#fff8cd',color,color+'84']:['#746747','#382e22','#191815']));
  circle(x-radius*.26,y-radius*.34,radius*.20,on?'#fffde4':'#f8e6bb89');
}
function lever(x,y,d,throwAmt){
  at(x,y,d*(.17+.13*throwAmt),()=>{
    const len=222+throwAmt*43;
    rect(-14,-len+59,28,len,4,horizontal(-14,28,steel),'#080c0b',2);
    rect(-25,-len+81,50,30,7,horizontal(-25,50,brass),'#151211',2);
    rect(-33,-len-1,66,99,15,horizontal(-33,66,['#0b0d0b','#535245','#302f29','#0a0c09']),'#090b09',3);
    for(let i=0;i<10;i++){
      const yy=-len+11+i*7;
      rect(-35,yy,70,6,3,horizontal(-35,70,['#141814','#605d4e','#292c26','#10120e']),'#080907',1.6);
    }
    rect(-22,-len-7,44,10,4,horizontal(-22,44,steel),'#090b09',2);
    bolt(0,-len+89,7,true);
  });
}
function driver(){
  viewport(209,171,1118,313,39,17);
  brow();sides(()=>{
    visorLatch(126,185,258);
    for(let i=0;i<3;i++)bolt(165+i*7,232+i*93,8);
  });
  dash();
  sides(()=>{
    slab(132,532,327,213,20);
    for(const x of [150,441])for(const y of [552,724])bolt(x,y,8,true);
    rect(48,584,71,158,16,'#101411','#5d604c',3);
    rect(53,591,61,146,13,'#060806','#252b21',3);
    for(let i=0;i<6;i++)line(61,613+19*i,106,613+19*i,'#262e23',4);
  });
  instrument(342,639,91,'KM/H','SPEED',50,5,.8);
  instrument(1194,639,91,'RPM','x 100',30,6,.86);
  instrument(197,626,52,'TEMP','°C',120,3,.8);
  instrument(1339,626,52,'OIL','PSI',80,4,.88);
  label('WATER',197,701,13,'#d6c9a2');
  label('PRESS',1339,701,13,'#d6c9a2');
  tag(650,522,236,38,'M4A3   •   75 W',18);
  for(const [x,t] of [[540,'IGN'],[608,'BRK'],[928,'OIL'],[996,'GEN']]){
    label(t,x,565,11,'#d9cfac');
    circle(x,541,16,'#25291e','#969071',2);
  }
}
function driverLive(s){
  const vib=s.engine?Math.sin(52*s.time)*.0035:0;
  needle(342,639,91,Math.abs(s.speed)*3.6/50);
  needle(1194,639,91,s.rpm/3000+vib);
  needle(197,626,52,s.engine?.57+s.rpm/25000:0);
  needle(1339,626,52,s.engine?.31+s.rpm/6700+vib:0);
  lamp(540,541,s.engine,'#a8d58b');lamp(608,541,s.brake,'#ff6c42');
  lamp(928,541,s.engine,'#e9b76a');lamp(996,541,s.engine,'#a8d58b');
  for(const d of [-1,1]){
    const amount=s.brake?-.76:Math.max(-1,Math.min(1,s.throttle*.36-d*s.steer*.64));
    lever(d===1?72:1464,795,d,amount+vib);
  }
}
function mg(){
  viewport(304,158,928,326,92,43);
  brow();sides(()=>{
    visorLatch(202,167,253);
    for(let i=0;i<6;i++){
      const y=210+i*33;
      rect(88,y,68,18,6,'#11150f','#716e59',2);
      rect(88,y,68,9,4,vertical(y,9,olive),'#161912',1);
    }
  });
  dash();
  slab(79,555,337,224,13);
  rect(106,577,279,72,6,'#0c100d','#86826d',4);
  tag(202,682,195,37,'M1919  •  .30',16);
  wire('M1250 857 Q1315 479 1590 733',43);
  wire('M1275 784 Q1418 479 1591 602',21,false);
  slab(1042,547,219,186,23);
  for(let i=0;i<9;i++){
    const x=1085+i*16;
    rect(x,569,9,88,4,'#0d100d','#737562',1.5);
  }
  tag(1083,674,147,35,'BROWNING',15);
  for(const x of [1061,1242])for(const y of [569,709])bolt(x,y);
}
function mgLive(s){
  const k=s.flash||0;
  at(CX,CY+k*6,0,()=>{
    rect(-23,104,46,117,7,horizontal(-23,46,['#232822','#616558','#2f3430','#111512']),'#0a0f0c',2);
    for(let i=0;i<6;i++)rect(-20,122+i*12,40,6,2,'#151a17');
    poly([-128,239,-55,150,55,150,128,239],vertical(145,92,['#111512','#4d5148','#1b211a']),'#0b0e0b',3);
    rect(-106,181,212,43,6,vertical(181,43,steel),'#121713',3);
    for(const x of [-78,78])bolt(x,204);
    poly([-14,151,-8,58,8,58,14,151],'#222720','#0f120e',2);
    circle(0,0,61,null,'#141914',7);
    arc(0,0,61,PI*1.05,PI*1.86,'#c2c1a8',1.6);
    circle(0,0,24,null,'#141914',1.7);
    for(let i=0;i<4;i++)at(0,0,i*PI/2,()=>line(10,0,60,0,'#151915',2));
    circle(0,0,2.8,'#111410');
    if(k>.05){
      g.globalAlpha=k*.65;
      circle(0,40,100,radial(0,40,100,['#fffde1','#ffb44ba8','#ffab3500']));
    }
  });
  const change=s.mgReload||0;
  rect(207,581,294,54,4,'#191f19','#747662',2);
  rect(435,551,34,119,7,horizontal(435,34,steel),'#171b17',2);
  bolt(452,566,7);
  bolt(452,651,7);
  g.save();
  g.translate(-Math.sin(change/1.4*PI)*103,change>0?46:0);
  g.globalAlpha=change>0?.38:1;
  const visible=Math.min(13,s.belt);
  if(visible>0){
    const endX=459-(visible-1)*23;
    wire('M477 601 L459 599 Q380 640 '+endX+' '+(600+Math.sin((visible-1)*.36)*18),22,false);
  }
  for(let i=0;i<visible;i++){
    const x=450-i*23+k*7;
    at(x,590+Math.sin(i*.36)*18+k*5,-.1+.22*Math.cos(i*.37),()=>{
      poly([-10,51,-10,-14,-6,-25,-5,-39,5,-39,6,-25,10,-14,10,51],
        horizontal(-10,20,brass),'#21190f',1.5);
      poly([-5,-39,-3,-51,0,-58,4,-51,5,-39],horizontal(-5,10,['#84452d','#e59260','#7b4730']),'#241a14');
      rect(-11,4,22,22,2,horizontal(-11,22,steel),'#111410');
      line(-9,44,9,44,'#4a321c',2);
    });
  }
  g.restore();
}
function knob(x,y,r,rot){
  circle(x+3,y+9,r+4,'#0008');
  circle(x,y,r+4,'#10150f','#89856c',1.6);
  circle(x,y,r,grad(x-r,y-r,x+r,y+r,steel),'#090d0a',2);
  for(let i=0;i<30;i++)at(x,y,i*TAU/30,()=>line(r*.75,0,r,0,'#131915',2));
  circle(x,y,r*.76,vertical(y-r*.76,r*1.52,['#474a40','#1e211c']),'#131715',2);
  at(x,y,rot,()=>line(0,-r*.35,0,-r*.73,sand,4));
  circle(x,y,r*.2,'#161b16');
}
function optic(){
  sides(()=>{
    wire('M-50 411 C275 702 149 156 442 218',29);
    slab(186,214,214,237,26);
    for(const x of [205,381])for(const y of [235,427])bolt(x,y,9);
    for(let i=0;i<14;i++){
      const x=223+i*11;
      rect(x,267,6,129,2,'#0b130f','#77775f',1);
    }
  });
  dash();
  sides(()=>{
    slab(128,524,286,226,22);
    for(const x of [151,389])for(const y of [551,717])bolt(x,y,9,true);
    const x=268,y=634;
    circle(x,y,97,'#21251d','#a39c77',3);
    for(let i=0;i<31;i++)at(x,y,TAU*i/36-.5*PI,()=>line(82,0,i%5===0?97:90,0,sand,i%5===0?3:1.5));
  });
  tag(205,443,175,36,'ELEVATION');
  tag(1156,443,175,36,'TRAVERSE');
  const ring=grad(454,92,1079,706,['#d0c491','#343b32','#171d19','#6c705b','#e1d2a8']);
  for(const [r,f] of [[352,'#0c0f0d'],[343,ring],[337,'#1c201a'],[327,ring],[319,'#2f332b'],
    [290,'#0f1411'],[284,ring],[279,'#161c18'],[270,'#30352d'],[266,'#0c100d'],[254,ring],[249,'#040b08']])
    circle(CX,CY,r,f);
  for(let i=0;i<18;i++){
    const a=i*TAU/18;
    bolt(CX+305*Math.cos(a),CY+305*Math.sin(a),8,true);
  }
  circle(CX,CY,232,'#1d2722','#405044',1.4);
  const p=circle(CX,CY,222);
  glass(p,546,128,444,444,false);
  at(CX,CY,0,()=>{
    const c='#1a231cef';
    line(-220,0,-17,0,c,1.5);line(17,0,220,0,c,1.5);
    line(0,-220,0,-19,c,1.4);line(0,5,0,220,c,1.4);
    for(let i=-9;i<=9;i++)if(i){
      line(i*23,-(i%2?5:10),i*23,i%2?5:10,c,1.5);
      if(i%2===0)label(''+Math.abs(i),i*23,-23,12,c);
    }
    for(let i=1;i<=6;i++){
      const y=i*28,dx=i%2===0?24:13;
      line(-dx,y,dx,y,c,1.6);
      if(i%2===0)label(String(i*2),dx+17,y,13,c);
    }
    poly([-7,8,0,0,7,8],null,c,2);circle(0,0,1.5,c);
  });
  rect(0,0,W,105,0,vertical(0,105,['#0b100d','#101512','#10151200']));
}
function commander(){
  viewport(368,159,800,312,25,5);
  sides(()=>{
    viewport(-93,185,351,255,30,3);
    visorLatch(316,184,241);
  });
  brow();dash();
  slab(96,521,372,241,20);
  for(const x of [117,448])for(const y of [544,730])bolt(x,y,9,true);
  circle(232,640,93,'#131912','#b3a886',3);
  circle(232,640,83,'#2b3129','#080d0a',4);
  for(let i=-7;i<=7;i++){
    const dx=Math.sqrt(77**2-(i*10)**2);
    rect(232-dx,636+i*10,2*dx,6,3,'#0b100d','#72735b',1);
  }
  label('VOLUME',383,677,14);
  knob(383,621,39,.79);
  tag(320,694,116,32,'BC-603',14);
  wire('M102 646 Q-29 732 71 891',26);
  bolt(103,646,14,true);
  slab(1074,520,375,239,19);
  for(const x of [1094,1429])for(const y of [544,731])bolt(x,y);
  rect(1112,553,171,59,7,'#1a2019','#91896e',3);
  rect(1124,563,147,38,4,'#c3b58d','#070c09',2);
  label('CH',1150,582,18,'#35332b');
  label('TUNING',1198,715,13);
  label('PWR',1333,610,12);label('TX',1386,610,12);
}
function commanderLive(s){
  if(!s.transmit){
  wire('M1361 688 Q1513 615 1458 855',26);
  at(1360,684,-.34,()=>{
    rect(-46,-50,92,111,18,vertical(-50,111,['#6a6a56','#36392d','#121713']),'#090c0a',3);
    circle(0,-8,34,'#181d17','#959079',2);
    for(let i=-3;i<=3;i++)line(-17,-8+i*6,17,-8+i*6,'#515448',3);
    bolt(0,43,6,true);
  });
  }
  knob(1198,662,37,(s.channel/9-.5)*4.9);
  lamp(1333,578,s.radio,'#acd680',13);lamp(1386,578,s.transmit,'#ff7044',13);
  label('0'+s.channel,1223,582,25,'#2b2b22');
  if(s.radio)rect(1124,563,147,38,4,'#ffbc3841');
  if(s.radio&&s.echo>0&&!s.transmit){
    for(let i=0;i<3;i++)arc(232,640,92+((s.time*24+i*6)%20),-PI*.22,PI*.22,'#ffdc8c7a',2);
  }
}
function unitMark(x,y,scale=1){
  at(x,y,-.07,()=>{
    g.scale(scale,scale);
    const pts=[];
    for(let i=0;i<10;i++){
      const r=i%2?13:33;
      pts.push(Math.sin(i*PI/5)*r,-Math.cos(i*PI/5)*r);
    }
    poly(pts,'#fff4cce0');circle(0,0,34,null,'#ffefcae0',3);
    line(-24,8,4,-6,'#56643d47',3);
  });
}
function finish(seat){
  if(seat===1){unitMark(355,91,.78);unitMark(1181,91,.78);}
  if(seat===2){unitMark(199,456,.75);}
  if(seat===3){unitMark(293,158,1);unitMark(1243,158,1);}
  // Grain and contact shade sit on the metal only. Keep the windows clear.
  g.save();g.globalCompositeOperation='source-atop';
  const tile=document.createElement('canvas');tile.width=tile.height=196;
  const t=tile.getContext('2d'),n=t.createImageData(196,196);
  for(let i=0;i<n.data.length;i+=4){
    const v=rand()>.5?236:3;
    n.data[i]=n.data[i+1]=n.data[i+2]=v;
    n.data[i+3]=rand()*4;
  }
  t.putImageData(n,0,0);
  rect(0,0,W,H,0,g.createPattern(tile,'repeat'));
  scuff(0,75,160,495,98);scuff(1372,85,150,430,110);
  g.restore();
  // Faceted painted steel and warm stencils. Apply only where the cabin is opaque.
  const px=g.getImageData(0,0,W,H),b=px.data;
  for(let i=0;i<b.length;i+=4){
    if(b[i+3]<240)continue;
    const r=b[i],v=b[i+1],z=b[i+2],k=Math.min(1,v/45);
    const light=v<27?.96:v>161?1.10:1.20;
    b[i]=r*light+5;
    b[i+1]=v*light+7+k*2;
    b[i+2]=z*light+10-k*6;
  }
  g.putImageData(px,0,0);
  rect(0,0,W,H,0,horizontal(0,W,['#04080544','#0b120c12','#00000000','#11160d0d','#04080544']));
  rect(0,0,W,121,0,vertical(0,121,['#090e0cee','#0a100cd9','#080d0b00']));
  rect(0,705,W,159,0,vertical(705,159,['#090e0800','#060b09c4','#070e0ceb']));
  if(seat!==3)rect(0,0,W,711,0,grad(0,0,595,630,['#ffca760e','#efb15105','#ffebc000']));
}
export function drawCabin(ctx,s){
  if(s.seat<1||s.seat>4)return;
  const id=s.seat;
  if(!cache.has(id)){
    seed=435+id;
    const sheet=document.createElement('canvas');sheet.width=W;sheet.height=H;
    g=sheet.getContext('2d');
    g.lineJoin='round';
    chassis();[driver,mg,optic,commander][id-1]();finish(id);
    cache.set(id,sheet);
  }
  g=ctx;g.save();g.drawImage(cache.get(id),0,0);g.lineJoin='round';
  if(id===1)driverLive(s);
  if(id===2)mgLive(s);
  if(id===3){
    knob(268,634,72,s.pitch*9);
    knob(1268,634,72,s.turret*2);
  }
  if(id===4)commanderLive(s);
  g.restore();
}
