// One tanker across all stations. The portrait shares the model's palette.
let lastPose='';
export function drawCrew(canvas,s){
  const t=s.time,steer=s.steer||Math.sin(s.lookX+s.turret)*.4;
  const bob=Math.sin(3.3*t)*1.4+Math.sin(13*t)*s.speed*.24;
  const jolt=10*s.recoil+2*s.flash;
  const blink=t%4.7>4.54||s.recoil>.59,wide=s.fault||s.transmit;
  const key=[Math.round(bob),Math.round(steer*12),blink,wide,Math.round(jolt)].join();
  if(lastPose===key)return;lastPose=key;
  const g=canvas.getContext('2d');
  g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,150,148);
  g.lineJoin='round';g.lineCap='round';
  const ink='#262320',tan='#c78348',shade='#67402f',light='#ffddb1';
  function path(d,c,w=0,stroke=ink){
    const p=new Path2D(d);
    if(c){g.fillStyle=c;g.fill(p);}
    if(w){g.lineWidth=w;g.strokeStyle=stroke;g.stroke(p);}
    return p;
  }
  function disc(x,y,w,h,c,border=0,stroke=ink){
    g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fillStyle=c;g.fill();
    if(border){g.lineWidth=border;g.strokeStyle=stroke;g.stroke();}
  }
  g.save();g.translate(75,77);
  disc(0,3,62,62,'#192727',5,'#142221');
  disc(0,2,59,59,'#f4ad38',4,'#fff3b5');
  path('M-55 -13L-30 -45L-12 -53L-34 -9L-39 10Z','#ffde6b');
  g.translate(0,bob);
  path('M-52 31L-38 20L-21 18L21 18L39 24L51 34L38 48L20 58L0 61L-26 56L-43 44Z','#708c43',4);
  path('M-48 35L-33 24L-22 30L-35 45Z M16 32L34 24L44 35L33 42Z','#9ab958');
  path('M-39 25L-27 44L-9 43L0 53L20 46L35 31L30 18Z','#ffbd35',3);
  path('M-23 45L-9 54L-32 60L-30 46Z','#ec7529',3);
  g.translate(0,-7-jolt);g.rotate(-.08+steer*.14+jolt*.009);
  // Soft helmet, ear pieces and padded seams
  path('M-50 -6L-52 -26Q-48 -56 -13 -60L16 -60Q46 -53 51 -29L50 6L38 27H-33Z',tan,4);
  path('M-44 -30Q-27 -64 14 -55L-17 -49L-28 -33Z','#f2b86e');
  path('M-11 -56L-16 -41M10 -56L16 -39',null,4,shade);
  disc(-44,3,14,21,shade,4);disc(44,3,14,21,shade,4);
  disc(-49,1,8,14,'#3d5355',2);disc(49,1,8,14,'#3d5355',2);
  path('M-40 -17L-32 -28L28 -28L39 -14L38 8L31 24L12 36H-11L-29 28L-39 13Z','#ffbd7d',4);
  path('M-36 10L-22 19L2 21L31 14L27 23L11 33L-11 34L-28 26Z','#e9965d');
  path('M-33 -14L-27 -21H-7L-23 -11L-36 -5Z',light);
  g.save();g.translate(steer*5,0);
  disc(-28,8,8,5,'#f58d60');disc(29,8,8,5,'#f58d60');
  for(const i of [-1,1]){
    const x=i*18;
    if(blink)path('M'+(x-6)+' 2l6 -3 6 3',null,4);
    else{
      disc(x,-1,wide?6.7:4.9,wide?10:7.4,ink);
      disc(x+1,-4,1.7,2,'#fff7da');
    }
    g.save();g.translate(x,wide?-16:-12);g.rotate(i*(wide?.18:-.19));
    disc(0,0,9,2.9,'#633f2a');g.restore();
  }
  if(wide)disc(0,25,7,7,ink);else path('M-7 24Q2 31 9 23',null,3);
  path('M0 12Q-11 7 -24 15L-32 13Q-28 30 -4 22L0 18L5 22Q27 29 32 12L23 16Q9 7 0 12Z','#46291d',3);
  disc(1,9,13,10,'#ed6953',3);disc(-2,6,6,3.6,'#ffad81');
  g.restore();
  // Twin blue lenses, with reflections cut on the diagonal.
  g.translate(0,-jolt*.65);
  path('M-51 -25L-48 -39L-23 -32L21 -34L50 -38L51 -25L25 -19L-29 -19Z',shade,3);
  for(const i of [-1,1]){
    g.save();g.translate(i*21,-30);g.rotate(-i*.08);
    disc(0,0,20,17,'#e6a545',4);
    disc(0,0,15.5,12.5,'#244c56',2.5);
    path('M-14 -3L-7 -10L4 -11L-7 3L-14 5Z M6 -10L11 -7L1 5L-5 6Z','#69bfc4');
    path('M-11 -5L-6 -8',null,3,'#fef1b6');
    g.restore();
  }
  g.restore();
}
