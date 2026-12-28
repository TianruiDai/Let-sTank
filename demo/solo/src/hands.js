// First-person crewman. Local right points toward the thumb; the other hand
// mirrors this pose. Each station uses the same palms but a different grip.
const paths = new Map();
const dark='#29291f', edge='#552f20', gold='#ffd674';
function paint(c,d,fill,stroke,width=2) {
  let p=paths.get(d);
  if(!p){p=new Path2D(d);paths.set(d,p);}
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
}
function place(c,x,y,rotation,scaleX,scaleY,draw) {
  c.save();
  c.translate(x,y);
  c.rotate(rotation);
  c.scale(scaleX,scaleY);
  draw();
  c.restore();
}
function dot(c,x,y,r,color) {
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function sleeve(c) {
  // The forearm widens toward the camera. Broken, broad folds suggest wool.
  paint(c,'M-33 -2 L32 -4 L53 17 L56 35 L46 49 L61 64 L58 93 L73 116 L94 258 L98 412 L-127 412 L-83 157 L-70 104 L-59 77 L-65 54 L-55 34 L-60 16 Z','#71804c',dark,4);
  paint(c,'M-55 17 L-27 23 L-33 55 L-9 112 L-50 143 L-32 203 L-79 233 L-81 162 L-69 104 L-57 76 L-63 55 L-53 35 Z','#8f9b60');
  paint(c,'M-48 24 L-39 33 L-46 74 L-55 72 L-60 57 Z M-52 87 L-27 118 L-52 124 L-66 112 Z','#b3b96d');
  paint(c,'M27 8 L48 17 L53 33 L43 50 L59 65 L56 93 L71 116 L91 256 L52 243 L14 153 L27 114 L-8 72 L-34 51 L12 55 Z','#455438');
  paint(c,'M-59 17 L-17 31 L39 14 L50 30 L17 47 L-28 46 Z M31 104 L55 92 L38 123 L66 132 L45 136 Z M-70 109 L-40 135 L-60 133 Z','#334432');
  paint(c,'M-58 75 L-37 84 L-21 109 M46 50 L29 56 L4 57 M-60 135 L-39 143 M31 126 L51 136',null,'#334532',2.8);
  // Double cloth chevron. A broad flat patch reads even in the small view.
  paint(c,'M-36 66 L-6 48 L24 63 L23 96 L-4 106 L-34 99 Z','#344632','#263025',2);
  paint(c,'M-35 67 L-6 49 L22 64',null,'#b1a676',1.6);
  for(const y of [0,14])place(c,-5,y,0,1,1,()=>{
    paint(c,'M-24 69 L-1 55 L23 67 L23 77 L-1 65 L-24 79 Z',gold,'#79532c',1.4);
  });
  // Knitted cuff and a pressed brass snap.
  paint(c,'M-45 -13 Q-20 -19 29 -18 L43 -8 L43 16 L33 25 L-22 29 L-48 20 L-51 0 Z','#434835',dark,3);
  paint(c,'M-44 -9 L23 -14 L21 19 L-22 24 L-46 17 Z','#87895a');
  paint(c,'M-42 -8 L-38 17 M-33 -9 L-30 20 M-24 -10 L-21 22 M-15 -9 L-13 23 M-6 -10 L-6 21 M3 -12 L3 21 M12 -13 L11 20',null,'#565c3b',4);
  paint(c,'M-49 16 L-25 24 L37 18 L29 27 L-25 30 L-49 22 Z','#303828');
}
function glove(c) {
  // Back of a padded work glove, folded seam, curled fingers and thumb.
  paint(c,'M-61 -25 L-51 -39 L-25 -42 Q-3 -39 9 -18 L16 3 L9 37 L6 52 L-9 61 L-45 57 L-58 41 L-68 19 L-68 -9 Z','#bc6836',dark,3.8);
  paint(c,'M-65 -9 L-50 -22 L-31 -17 L-33 16 L-17 39 L-16 51 L-48 48 L-63 22 Z','#de8545');
  paint(c,'M-59 -22 L-49 -34 L-24 -36 L-38 -23 L-48 13 L-63 6 Z','#f2aa59');
  paint(c,'M-60 24 L-52 33 L-28 28 L-15 4 L8 -16 L14 -1 L7 43 L2 54 L-27 54 L-47 48 Z','#894229');
  const finger='M-48 -10 L-38 -14 L-5 -13 Q6 -12 7 -3 L6 4 L-3 9 L-30 11 L-44 7 L-50 1 Z';
  for(let i=3;i>=0;i--){
    place(c,-4-i*2,-32+i*19,-.14+i*.02,1.02-i*.05,1-i*.038,()=>{
      paint(c,finger,i===3?'#ae5f34':'#d9823b',edge,2.3);
      paint(c,'M-46 -7 L-34 -12 L-6 -11 L2 -8 L-10 -5 L-37 -3 Z',i===0?'#ffce83':'#efaa58');
      paint(c,'M-42 4 L-19 4 L5 0 L2 6 L-19 9 L-32 9 Z','#924729');
      paint(c,'M-31 -9 L-36 -4 L-34 1 M-20 -11 L-17 -6',null,'#af592f',1.5);
    });
  }
  paint(c,'M-6 31 Q-17 12 -12 -3 L3 -24 L16 -32 L25 -31 L31 -23 L30 -13 L14 4 L12 20 L5 31 Z','#d67a39',edge,3);
  paint(c,'M-9 -5 L3 -23 L17 -30 L24 -29 L28 -23 L16 -19 L2 0 L-3 14 Z','#ffba64');
  paint(c,'M-5 29 L-3 15 L7 5 L17 -9 L29 -17 L27 -11 L12 5 L10 23 L5 28 Z','#9c4929');
  paint(c,'M6 -16 L13 -10 L20 -10 M-8 4 L-2 4 L3 9',null,'#ac572f',2);
  paint(c,'M-60 31 L-33 36 L7 31 L13 49 L5 59 L-30 64 L-57 56 L-66 43 Z','#8d4328',dark,3);
  paint(c,'M-61 34 L-32 39 L7 34 L8 41 L-33 46 L-61 41 Z','#d68039');
  paint(c,'M-57 50 L-33 56 L-3 52',null,'#cb8854',1.5);
  paint(c,'M-30 42 L3 39 L7 54 L-25 59 L-35 51 Z','#703b27','#50321f',1.5);
  dot(c,-25,49,6,'#492d1d');dot(c,-25,48,4.5,'#cf903d');dot(c,-26,46,2,'#ffe696');
}
function hand(c,x,y,side,angle,slant,size=1) {
  place(c,x,y,angle*side,size*side,size,()=>{
    place(c,-26,51,slant-angle,1,1,()=>sleeve(c));
    glove(c);
  });
}
function peg(c,x,y,angle,scale=1) {
  place(c,x,y,angle,scale,scale,()=>{
    paint(c,'M-22 -51 L-13 -58 L12 -58 L21 -50 L19 45 L13 50 L-16 50 L-22 45 Z','#252c24','#171e1d',3);
    paint(c,'M-19 -51 L-11 -55 L10 -56 L17 -52 L11 -46 L-16 -46 Z','#9b9a76');
    paint(c,'M9 -44 L14 -46 L15 39 L8 40 Z','#484e40');
    for(let i=0;i<8;i++)place(c,0,10*i-37,0,1,1,()=>paint(c,'M-20 0 L17 0',null,'#66705b',2));
  });
}
function driver(c,s,t){
  for(const side of [1,-1]){
    const wobble=s.engine?Math.sin(52*t)*.0035:0;
    const amt=(s.brake?-.76:Math.max(-1,Math.min(1,s.throttle*.36-side*s.steer*.64)))+wobble;
    const angle=.17+.13*amt;
    const length=176+43*amt;
    const x=(side===1?72:1464)+side*length*Math.sin(angle);
    const y=795-length*Math.cos(angle);
    const slant=-.12+.024*Math.sin(t*2.5+side*.3)+side*s.steer*.1;
    hand(c,x,y,side,angle,slant,1.05);
  }
}
function assistant(c,s,t){
  const k=s.flash,change=Math.sin(Math.PI*s.mgReload/1.4);
  const x=1366+Math.sin(t*2.5)*2-k*4, y=614+12*k;
  paint(c,'M1243 559 L1358 586 L1367 641 L1234 644 Z','#444a3e','#1c241e',4);
  paint(c,'M1248 564 L1351 590 L1352 597 L1257 581 Z','#7e8468');
  peg(c,x,y,-.17);
  hand(c,x,y,-1,.17+k*.1,-.2,1.02);
  // Left hand guides the belt into the feed; changing it draws the arm back.
  hand(c,168-42*change+7*k,595+95*change+7*k,1,.38-k*.09,-.03+change*.28,.96);
}
function gunner(c,s){
  for(const side of [1,-1]){
    const phase=side===1?s.pitch*9:s.turret*2;
    const angle=phase+side*.4;
    const x=(side===1?268:1268)-side*(70+17*Math.cos(angle));
    const y=650-side*47*Math.sin(angle)+s.recoil*10;
    const turn=.22+.14*Math.cos(angle);
    peg(c,x,y,turn*side,.92);
    hand(c,x,y,side,turn,-.24+side*.12*Math.sin(angle),.92);
  }
}
function commander(c,s,t){
  // Rest on the left cupola rim. The view can pan independently of both arms.
  const x=105+7*Math.sin(s.lookX);
  hand(c,x,482+2*Math.cos(t*2),1,.25,-.02,.86);
  if(!s.transmit){
    const phase=(s.channel/9-.5)*4.9;
    hand(c,1242+8*Math.cos(phase),676+12*Math.sin(phase),-1,.5,-.91,.78);
    return;
  }
  const lift=Math.min(1,Math.max(0,(1.55-s.echo)*8),Math.max(0,(s.echo-.90)*8));
  const mx=1360-68*lift,my=684-237*lift+3*Math.sin(t*14);
  const cable=new Path2D();
  cable.moveTo(1475,867);cable.quadraticCurveTo(1519,635,mx,my+35);
  c.strokeStyle='#131914';c.lineWidth=17;c.stroke(cable);
  c.strokeStyle='#414839';c.lineWidth=9;c.stroke(cable);
  place(c,mx,my,-.34,1+lift*.28,1+lift*.28,()=>{
    paint(c,'M-47 -30 L-33 -50 L32 -50 L45 -36 L45 44 L31 59 L-33 59 L-46 39 Z','#454e42',dark,4);
    paint(c,'M-46 -30 L-30 -47 L31 -47 L39 -37 L-29 -34 L-41 7 Z','#8f9170');
    dot(c,0,-10,32,'#93906d');dot(c,0,-10,29,'#17211d');
    for(let i=-3;i<=3;i++)place(c,0,-10+i*6,0,1,1,()=>paint(c,'M-16 0 L16 0',null,'#596255',3));
    dot(c,7,38,5,'#a1956a');
  });
  hand(c,mx+11,my+41,-1,.34,-.35,.95+lift*.2);
}
export function drawHands(ctx,s){
  if(s.external||s.seat===5)return;
  ctx.save();
  ctx.lineJoin='round';ctx.lineCap='round';
  const f=[null,driver,assistant,gunner,commander][s.seat];
  if(f)f(ctx,s,s.time);
  ctx.restore();
}
