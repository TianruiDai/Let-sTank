// Same grid, fog and reports on the paper beside the radio and the expanded chart.
import {stations,sectorName} from './intel.js';

const ink='#233933', navy='#125161', paper='#fff0c5', red='#ad4029', gold='#ffce64';
const pi=Math.PI, full=pi*2, mono='Consolas, "Liberation Mono", monospace';
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const channel=n=>String(n).padStart(2,'0');
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}

export function survey(s){
  const {x,z,yaw}=s, p=s.external?s.outdoor:null;
  const player=p?{
    x:x+p.x*Math.cos(yaw)-p.z*Math.sin(yaw),
    z:z+p.z*Math.cos(yaw)+p.x*Math.sin(yaw),yaw:yaw+p.yaw
  }:{x,z,yaw};
  const support=s.intel.support,units=stations.filter(t=>s.intel.known.includes(t.id));
  const extent=Math.max(146,Math.abs(x),Math.abs(z),Math.abs(player.x),Math.abs(player.z),
    Math.abs(support?.x||0),Math.abs(support?.z||0));
  const span=Math.ceil((extent+14)/40)*80;
  return {player,units,support,span};
}

// Terrain and cloud fields use independent seeds. The cloud covers unknown
// areas opaquely; contours, roads and units are never drawn through it.
function noise(seed){
  const rand=random(seed),grid=Float32Array.from({length:65536},rand);
  const sample=(x,y)=>grid[((y&255)<<8)+(x&255)];
  return (x,y)=>{
    const a=Math.floor(x),b=Math.floor(y);
    x-=a;y-=b;x=x*x*(3-2*x);y=y*y*(3-2*y);
    return (sample(a,b)*(1-x)+sample(a+1,b)*x)*(1-y)+(sample(a,b+1)*(1-x)+sample(a+1,b+1)*x)*y;
  };
}
function surface(size){
  const c=document.createElement('canvas');c.width=c.height=size;
  return c.getContext('2d');
}
function dot(g,x,y,r,c){
  g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,full);g.fill();
}
function line(g,c,w,x,y,u,v){
  g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
function type(g,string,x,y,size,color,align='center'){
  g.textAlign=align;g.font='bold '+size+'px '+mono;g.fillStyle=color;g.fillText(string,x,y);
}

function clouds(){
  const n=512,g=surface(n),img=g.createImageData(n,n),f=noise(387),rng=random(47);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(y*n+x);
    const a=x/58,b=y/58,t=f(a*1.7,b*1.7),u=a+t,v=b+f(b,a);
    const mass=.48*f(u,v)+.29*f(u*2.3,v*2.3)+.14*f(u*5,v*5)+.09*f(u*12,v*12);
    const c=clamp((mass-.21)*1.5,0,1),grain=(rng()-.5)*15;
    img.data[i]=23+70*c+grain;img.data[i+1]=44+75*c+grain;
    img.data[i+2]=46+65*c+grain;img.data[i+3]=255;
  }
  g.putImageData(img,0,0);
  for(let i=-512;i<512;i+=4)line(g,'#ebd8a01a',.6,i,512,i+512,0);
  const shade=g.createRadialGradient(256,256,92,256,256,358);
  shade.addColorStop(0,'#0c242100');shade.addColorStop(1,'#081d20a8');
  g.fillStyle=shade;g.fillRect(0,0,n,n);
  return g.canvas;
}

function terrain(){
  const n=1152,g=surface(n),f=noise(79),rng=random(1944);
  g.fillStyle='#dfcf98';g.fillRect(0,0,n,n);
  // Cropland and pasture in many small, inked parcels.
  g.save();g.translate(490,600);g.rotate(-.3);
  for(let x=-850;x<1100;){
    const w=60+rng()*102;
    for(let y=-860;y<850;){
      const h=30+rng()*105;
      g.fillStyle=['#dccb89','#c6bf84','#d8d097','#c1c28e','#ead9a6','#dec58c'][Math.floor(rng()*6)];
      g.fillRect(x+2,y+2,w-4,h-4);
      if(rng()<.52)for(let d=6;d<w-3;d+=5)line(g,'#6459302a',1,x+d,y+2,x+d,y+h-2);
      g.strokeStyle='#635c3545';g.lineWidth=1;g.strokeRect(x+1,y+1,w-2,h-2);
      y+=h;
    }
    x+=w;
  }
  g.restore();
  // Soft woodland wash with clusters of individual cartographic trees.
  for(let i=0;i<13500;i++){
    const x=rng()*n,y=rng()*n;
    if(f(x/143,y/143)*.7+f(x/49,y/49)*.3<.55)continue;
    dot(g,x,y,10+10*rng(),'#718c6080');
    if(rng()<.39){
      g.beginPath();g.moveTo(x-4,y+4);g.lineTo(x,y-5);g.lineTo(x+4,y+4);
      g.strokeStyle='#2a4e396c';g.lineWidth=1.5;g.stroke();
    }
  }
  // Survey contours are traced in the same fixed coordinate system as the roads.
  const h=(x,y)=>f(x/228,y/228)*.76+f(y/97,x/97)*.2+f(x/37,y/37)*.04;
  const step=8,row=new Float32Array(n/step+1);
  for(let i=0;i<row.length;i++)row[i]=h(i*step,0)*19;
  g.beginPath();
  for(let y=step;y<=n;y+=step){
    let a=row[0],b=row[0]=h(0,y)*19;
    for(let i=1;i<row.length;i++){
      const x=i*step,c=row[i],d=row[i]=h(x,y)*19;
      for(let level=Math.ceil(Math.min(a,b,c,d));level<=Math.max(a,b,c,d);level++){
        let start=true;
        function visit(px,py){if(start)g.moveTo(px,py);else g.lineTo(px,py);start=!start;}
        if((a<level)!==(b<level))visit(x-step,y-step+step*(level-a)/(b-a));
        if((a<level)!==(c<level))visit(x-step+step*(level-a)/(c-a),y-step);
        if((c<level)!==(d<level))visit(x,y-step+step*(level-c)/(d-c));
        if((b<level)!==(d<level))visit(x-step+step*(level-b)/(d-b),y);
      }
      a=c;b=d;
    }
  }
  g.strokeStyle='#88542b83';g.lineWidth=1.4;g.stroke();
  const roads=new Path2D('M-30 840 Q210 838 354 680 T579 577 C701 552 586 334 843 276 L1170 165 M340 -15 L362 169 Q375 237 533 255 T710 354 M448 1170 Q458 897 545 817 T579 577 M515 864 C765 850 769 1030 982 1016 L1180 988');
  for(const [w,c] of [[14,'#695634'],[10,'#f9e9b8'],[2,'#c18e56']]){
    g.strokeStyle=c;g.lineWidth=w;g.stroke(roads);
  }
  g.setLineDash([7,5]);g.lineWidth=2;g.strokeStyle='#785832';
  g.stroke(new Path2D('M0 264 L194 338 L293 651 L368 671 M571 578 Q845 667 1066 529 L1170 509 M890 1160 L983 1015 Q988 688 864 583 L767 300'));
  return g.canvas;
}
function patina(){
  const n=1000,g=surface(n),rng=random(456);
  // Deckled edges, thin cross-grain fibres and raised ridges along each fold.
  const edge=g.createLinearGradient(0,0,0,n);
  for(const [at,c] of [[0,'#86572c4a'],[.052,'#a37a3000'],[.948,'#a37a3000'],[1,'#86572c4a']])edge.addColorStop(at,c);
  g.fillStyle=edge;g.fillRect(0,0,n,n);
  for(let i=0;i<13000;i++){
    const x=rng()*n,y=rng()*n,d=rng()*10;
    line(g,i%2?'#3e341918':'#fffada24',.9,x,y,x+(i%3?d:.23),y+(i%3?.3:d));
  }
  for(let i=0;i<31000;i++){
    g.fillStyle=i%3?'#422e1631':'#fff7ce49';
    g.fillRect(rng()*n,rng()*n,.6+rng()*2,.6+rng());
  }
  for(let i=0;i<2;i++){
    for(const x of i?[500]:[250,500,750]){
      const shade=g.createLinearGradient(x-21,0,x+21,0);
      for(const [at,c] of [[0,'#583c1c00'],[.45,'#583c1c20'],[.5,'#583c1c44'],[.54,'#fff9db42'],[1,'#fff9db00']])shade.addColorStop(at,c);
      g.fillStyle=shade;g.fillRect(x-21,0,42,n);
    }
    g.translate(n,0);g.rotate(pi/2);
  }
  return g.canvas;
}

// A pre-battle survey shows the road, runway and village, never hostile
// positions. It goes beneath the same radio-reveal mask as the cabin chart.
function oasisPlan(range){
  const n=1152,g=surface(n),rng=random(1942);
  g.fillStyle='#e9cf96';g.fillRect(0,0,n,n);
  g.translate(n/2,n/2);g.scale(n/320,n/320);
  for(let i=0;i<320;i++){
    const x=rng()*340-170,z=rng()*340-170;
    if(x>-61&&x<49&&z>-78&&z<40)continue;
    for(let j=0;j<4;j++){
      g.strokeStyle='#a5703761';g.lineWidth=.31;
      g.beginPath();g.ellipse(x,z+2*j,8+1.1*j,4+j,.38,3.24,6.06);g.stroke();
    }
  }
  g.fillStyle='#957747';g.fillRect(16,-90,14,140);
  g.setLineDash([4,3]);line(g,'#fff2bc',.68,23,-89,23,49);
  g.setLineDash([3,2]);g.strokeStyle='#814f36';g.lineWidth=.43;g.strokeRect(-75,-95,150,150);
  g.setLineDash([]);
  for(const o of range.objects){
    const {kind,x,z,yaw,w,d}=o;
    if(kind==='palm'){dot(g,x,z,1.54,'#688049');continue;}
    if(!['house','tower','tent','gate','wall','sandbags','wire','flak'].includes(kind))continue;
    g.save();g.translate(x,z);g.rotate(-yaw);
    g.fillStyle=kind==='house'?'#874832':kind==='tent'?'#646339':'#524233';
    g.fillRect(-w/2,-d/2,w,Math.max(.98,d));g.restore();
  }
  return g.canvas;
}
let cloudSheet,landSheet,desertSheet,grainSheet;
function reveal(g,x,y,r){
  // Keep the whole soft transition inside the reported range.
  const grad=g.createRadialGradient(x,y,.76*r,x,y,r);
  grad.addColorStop(0,'#000');grad.addColorStop(.66,'#000d');grad.addColorStop(1,'#0000');
  dot(g,x,y,r,grad);
}
function compass(g){
  g.save();g.translate(866,148);
  dot(g,2,4,54,'#0d1d2175');
  dot(g,0,0,54,'#1b322e');g.strokeStyle='#d8b97c';g.lineWidth=2;g.stroke();
  dot(g,0,0,42,'#2e4842');g.lineWidth=1;g.stroke();
  for(let i=0;i<40;i++){g.rotate(pi/20);line(g,paper,i%5?1.3:2,0,50,0,i%5?47:43);}
  for(let i=0;i<8;i++){
    const r=i%2?27:41,w=i%2?5:8;
    g.fillStyle=!i?'#ff9365':paper;g.beginPath();g.moveTo(-w,-7);g.lineTo(0,-r);g.lineTo(0,0);g.fill();
    g.fillStyle=!i?'#cc492b':'#ba9a65';g.beginPath();g.moveTo(w,-7);g.lineTo(0,-r);g.lineTo(0,0);g.fill();
    g.rotate(pi/4);
  }
  dot(g,0,0,8,ink);dot(g,0,0,4,paper);
  type(g,'N',0,-60,24,paper);g.restore();
}
function paintGrid(g,span){
  for(let i=0;i<=8;i++){
    const k=60+i*110;
    line(g,'#1e322c73',3,k,60,k,940);line(g,'#1e322c73',3,60,k,940,k);
    line(g,'#efe4b15c',1.3,k,60,k,940);line(g,'#efe4b15c',1.3,60,k,940,k);
    if(i===8)break;
    type(g,'ABCDEFGH'[i],k+55,45,23,ink);
    type(g,''+(i+1),32,k+63,23,ink);
    type(g,''+(i+1),968,k+63,23,ink);
    for(let j=0;j<8;j++){
      const y=60+j*110;
      line(g,'#f7e9bb9e',1.3,k-5,y,k+5,y);line(g,'#f7e9bb9e',1.3,k,y-5,k,y+5);
    }
  }
  for(let i=0;i<4;i++){
    g.fillStyle=i%2?paper:ink;g.fillRect(62+i*55,962,55,10);
  }
  g.lineWidth=2;g.strokeStyle=ink;g.strokeRect(62,962,220,10);
  type(g,(span/4)+' m',296,976,23,ink,'left');
  type(g,'M4A3   /   1944',937,976,23,ink,'right');
  g.lineWidth=3;g.strokeRect(59,59,882,882);
  g.lineWidth=1.5;g.strokeRect(53,53,894,894);
  for(let i=0;i<4;i++){
    g.save();g.translate(500,500);g.rotate(i*pi/2);g.translate(-500,-500);
    for(let j=0;j<=32;j++){
      const x=60+j*27.5;
      line(g,ink,j%4?1.6:3,x,59,x,j%4?53:43);
    }
    for(let j=0;j<8;j++)line(g,ink,4,60+j*110,56,115+j*110,56);
    dot(g,32,32,7,ink);dot(g,32,32,3,paper);
    g.restore();
  }
  compass(g);
}

function friendly(g,x,y,id,active,compact){
  g.save();g.translate(x,y);
  if(compact)g.scale(1.38,1.38);
  if(active){
    // Double pencil ellipse matches the circled channel in the radio log.
    g.strokeStyle='#943718';g.lineWidth=3;
    g.beginPath();g.ellipse(0,0,47,34,-.28,0,full);g.stroke();
    g.lineWidth=1.7;g.beginPath();g.ellipse(0,-1,49,32,-.19,1.81,7.11);g.stroke();
  }
  g.fillStyle='#1b282a59';g.fillRect(-31,-17,67,46);
  g.fillStyle=ink;g.fillRect(-34,-23,68,46);
  g.fillStyle=active?gold:paper;g.fillRect(-32,-21,64,42);
  g.fillStyle=active?'#76351c':navy;g.fillRect(-28,-17,56,34);
  type(g,channel(id),0,11,31,active?gold:paper);g.restore();
}
function own(g,x,y,yaw,dismounted=false){
  g.save();g.translate(x,y);g.rotate(yaw);
  dot(g,0,0,22,paper);g.strokeStyle=ink;g.lineWidth=3;g.stroke();
  if(dismounted){
    g.fillStyle=red;g.fill(new Path2D('M0 -25 L14 14 L0 7 L-14 14Z'));
  }else{
    g.fillStyle=red;g.fillRect(-14,-14,28,28);
    g.fillStyle=paper;g.fillRect(-9,-8,18,16);g.fillRect(-3,-25,6,20);
    g.strokeStyle=red;g.lineWidth=3;g.strokeRect(-3,-25,6,18);
    dot(g,0,0,5,red);
  }
  g.restore();
}

// Keep tactical symbols legible if the player drives to a reporting unit,
// or if reinforcements arrive right next to the hull.
function markers(g,s,px,player,compact){
  const occupied=[[px(s.x),px(s.z),24],[866,148,56]];
  if(s.external)occupied.push([px(player.x),px(player.z),24]);
  return (u,backup=false)=>{
    const x=px(u.x),y=px(u.z),r=backup?27:compact?49:36;
    const overlap=(a,b)=>occupied.find(([p,q,w])=>Math.hypot(a-p,b-q)<r+w+2);
    const free=(a,b)=>a>60+r&&b>60+r&&a<940-r&&b<940-r&&!overlap(a,b);
    let a=x,b=y;
    if(!free(a,b)){
      const [cx,cy,w]=overlap(x,y)||[x,y,30],bearing=Math.atan2(y-cy,x-cx);
      for(let i=0;i<16;i++){
        const angle=bearing+i*pi/4,dist=(i<8?1:1.6)*(r+w+8);
        const tx=cx+Math.cos(angle)*dist,ty=cy+Math.sin(angle)*dist;
        if(free(tx,ty)){
          a=tx;b=ty;
          line(g,ink,5,x,y,a,b);line(g,backup?'#ffca5b':paper,2,x,y,a,b);dot(g,x,y,4,ink);
          break;
        }
      }
    }
    occupied.push([a,b,r]);
    return [a,b];
  };
}

export function drawMap(canvas,s,compact=false){
  const {player,units,support,span}=survey(s),g=canvas.getContext('2d');
  const px=m=>500+880*m/span;
  g.save();g.setTransform(canvas.width/1000,0,0,canvas.height/1000,0,0);
  g.fillStyle='#ecdcab';g.fillRect(0,0,1000,1000);
  g.save();g.beginPath();g.rect(60,60,880,880);g.clip();
  // The fog is the base layer. Destination-out cannot leave even a hint
  // of terrain outside the reporting area.
  g.drawImage(cloudSheet??=clouds(),60,60,880,880);
  g.globalCompositeOperation='destination-out';
  // Player and hull markers are always visible, but only a report unveils terrain.
  for(const u of units)reveal(g,px(u.x),px(u.z),u.radius*880/span);
  g.globalCompositeOperation='destination-over';
  const side=880*320/span;
  g.drawImage(s.range?(desertSheet??=oasisPlan(s.range)):(landSheet??=terrain()),500-side/2,500-side/2,side,side);
  g.fillStyle='#cfc898';g.fillRect(60,60,880,880);
  g.globalCompositeOperation='source-over';
  g.restore();
  paintGrid(g,span);
  g.drawImage(grainSheet??=patina(),0,0,1000,1000);
  g.save();g.beginPath();g.rect(60,60,880,880);g.clip();
  if(!units.length){
    g.strokeStyle='#f0d9a455';g.lineWidth=2;g.setLineDash([6,8]);
    for(const r of [84,165,248]){
      g.beginPath();g.arc(px(player.x),px(player.z),r,0,full);g.stroke();
    }
    g.setLineDash([]);
  }
  const mark=markers(g,s,px,player,compact);
  if(support&&!support.arrived){
    const base=units.find(u=>u.id===support.id);
    if(base){
      g.setLineDash([8,5]);
      line(g,'#ffca5b',3,px(base.x),px(base.z),px(support.x),px(support.z));
      g.setLineDash([]);
    }
  }
  // Draw all the leader lines first, so none can strike through a channel number.
  const labels=units.map(u=>mark(u));
  const backup=support&&mark(support,true);
  units.forEach((u,j)=>friendly(g,...labels[j],u.id,s.radio&&s.channel===u.id,compact));
  if(support){
    g.save();g.translate(...backup);g.rotate(pi/4);
    g.fillStyle=ink;g.fillRect(-20,-20,40,40);g.fillStyle='#ffca5b';g.fillRect(-17,-17,34,34);
    g.rotate(-pi/4);g.fillStyle=ink;
    g.fill(new Path2D('M-12 -3 L0 -12 L12 -3 L12 3 L0 -6 L-12 3 Z M-12 7 L0 -2 L12 7 L12 13 L0 4 L-12 13 Z'));
    g.restore();
  }
  own(g,px(s.x),px(s.z),s.yaw);
  if(s.external){
    // Separate two nearly coincident symbols without changing either position.
    if(Math.hypot(player.x-s.x,player.z-s.z)*880/span<45){
      g.save();g.translate(px(player.x),px(player.z));g.rotate(player.yaw);
      g.fillStyle='#ffd063';g.strokeStyle=ink;g.lineWidth=2;
      const pointer=new Path2D('M0 -46 L11 -27 L0 -31 L-11 -27Z');g.fill(pointer);g.stroke(pointer);g.restore();
    }else own(g,px(player.x),px(player.z),player.yaw,true);
  }
  g.restore();g.restore();
}

const styles=`
#fieldChart{
  --size:min(86vh,61vw,1080px);--blue:#0d5261;--wine:#9b3824;--olive:#253e34;
  --serif:"Noto Serif CJK SC","Songti SC",SimSun,serif;
  position:fixed;inset:0;z-index:15;display:grid;place-content:center;justify-items:stretch;gap:.85em;
  font-size:calc(var(--size)/46);line-height:1.2;cursor:pointer;color:var(--olive);
  background:repeating-linear-gradient(125deg,#fbedc303 0 1px,transparent 1px 4px),radial-gradient(ellipse,#20352bc9,#071714f5 86%);
  backdrop-filter:blur(4px)
}
#fieldChart .plot{
  position:relative;display:flex;background:#ecdcab;
  box-shadow:0 .08em .12em #44321480,0 .21em #ac935e,.07em .28em #dcc798,-.06em .37em #8e754a,0 1.3em 3em #010b0abe;
  outline:1px solid #6c57377a;outline-offset:-1px
}
#fieldChart .plot:before,#fieldChart .plot:after{
  position:absolute;content:"";width:6.5em;height:1.78em;z-index:1;
  background:repeating-linear-gradient(90deg,#e4c68b05 0 1px,#f4e6ba4d 1px 2px),#c5a465b5;
  border-inline:1px dashed #ad985d;box-shadow:0 .08em .16em #3f342431
}
#fieldChart .plot:before{left:-1.65em;top:.4em;transform:rotate(-34deg)}
#fieldChart .plot:after{right:-1.65em;bottom:.7em;transform:rotate(-32deg)}
#fieldChart canvas{width:var(--size);height:var(--size);display:block}
#fieldChart .report{
  position:relative;width:22.6em;height:var(--size);display:flex;flex-direction:column;
  justify-content:space-between;padding:1.55em 1.57em 1.8em 1.8em;
  background:linear-gradient(90deg,#60402290,#7c5a3048 2%,transparent 7%),
    repeating-linear-gradient(179deg,#725a2b08 0 1px,transparent 1px 4px),
    repeating-linear-gradient(94deg,#fff9d40e 0 1px,transparent 1px 3px),
    radial-gradient(ellipse at 52% 31%,#f8ebc4,#e9d6a6 74%,#c8ae78);
  box-shadow:inset -.15em .1em 1.25em #5c43282e
}
#fieldChart .report:before{
  content:"";position:absolute;inset:0 auto 0 .18em;width:.21em;opacity:.54;
  background:repeating-linear-gradient(177deg,transparent 0 .28em,#f8e7b2 .32em .82em,transparent .94em 1.23em);
  filter:drop-shadow(.07em .08em .04em #473416)
}
#fieldChart .heading{position:relative}
#fieldChart .label,#fieldChart .fig,#fieldChart .receive,#fieldChart .keys,#fieldChart .keys span{display:flex;align-items:center}
#fieldChart .label{gap:.65em;font:bold 1.02em/1.55 ${mono};letter-spacing:.11em}
#fieldChart .label svg{width:3.25em;height:1.44em;fill:currentColor}
#fieldChart .label i{
  position:absolute;right:.15em;top:.6em;font:900 1.23em/1.32 var(--serif);font-style:normal;
  padding:.12em .23em .12em .5em;letter-spacing:.3em;color:var(--wine);
  border:.14em solid;outline:.06em solid;outline-offset:-.31em;transform:rotate(8deg);opacity:.88
}
#fieldChart .name{
  font:900 2.28em/1.42 var(--serif);letter-spacing:.12em;border-bottom:.12em double currentColor;
  padding:0 0 .18em;text-shadow:.02em .035em #70522626
}
#fieldChart .fig{
  justify-content:space-between;padding:.48em .67em;background:var(--olive);color:#f9e9c3;
  box-shadow:inset 0 0 .48em #13271973;letter-spacing:.08em;font-weight:700;font-size:1.1em
}
#fieldChart .fig span{display:flex;align-items:center;gap:.47em}
#fieldChart .fig svg{display:block;width:1.55em;height:1.55em;stroke:currentColor;stroke-width:1.75;fill:none;stroke-linecap:round}
#fieldChart .fig strong{color:#ffd276;font:bold 1.12em/1 ${mono}}
#fieldChart .fig.off{background:#37493e}
#fieldChart .fig.off strong{color:#f6e9c9;opacity:.8}
#fieldChart .fig.off svg{opacity:.67}
#fieldChart .receive{justify-content:space-between;gap:.82em;letter-spacing:.08em;font-weight:700;font-size:1.02em}
#fieldChart .receive i{font:bold 1.13em ${mono};letter-spacing:.025em}
#fieldChart .strips{display:flex;flex:1;gap:.15em;height:.62em}
#fieldChart .strips span{flex:1;background:#8a754c45;box-shadow:inset 0 .06em #62441f4d}
#fieldChart .strips .on{background:var(--blue)}
#fieldChart .strips .listening{background:transparent;box-shadow:inset 0 0 0 .11em var(--wine)}
#fieldChart .log{display:grid;border-block:.12em solid #535846bd;position:relative}
#fieldChart .log div{
  display:flex;align-items:center;gap:.6em;position:relative;height:2.22em;padding:0 .28em;
  border-bottom:1px solid #66543361;color:#776c4f;font-size:1.077em;letter-spacing:.05em
}
#fieldChart .log div:last-child{border:0}
#fieldChart .log div:after{content:"";order:2;flex:1;border-bottom:1px dotted currentColor;opacity:.58;transform:translateY(.2em)}
#fieldChart .log span:first-child{font:bold 1.07em/1.19 ${mono};text-align:center;width:2.28em;letter-spacing:.03em;position:relative}
#fieldChart .log span:last-child{order:3;text-align:right;font-size:.95em;letter-spacing:.055em}
#fieldChart .log span:nth-child(2):empty{display:none}
#fieldChart .log .known{color:var(--blue)}
#fieldChart .known span:first-child{background:var(--blue);color:#fff1cc}
#fieldChart .log .tuned{
  color:#80311d;
  background:linear-gradient(92deg,#eac062b0,#f2b4417d 58%,#e5ac3b75 97%,transparent 100%);
  box-shadow:inset .18em 0 0 var(--wine)
}
#fieldChart .tuned span:first-child{color:#ffe49e;background:#76351c}
#fieldChart .tuned span:first-child:before{
  content:"";position:absolute;inset:-.22em -.28em;border:.12em solid #a53720;
  border-radius:50% 48% 53% 44%;transform:rotate(-11deg);opacity:.88
}
#fieldChart .order{
  display:flex;align-items:center;gap:.72em;color:#813421;font-size:1.02em;line-height:1.48;
  min-height:3.3em;letter-spacing:.035em;padding-right:.3em
}
#fieldChart .order svg{flex:0 0 1.84em;width:1.84em;fill:currentColor}
#fieldChart .order span{white-space:pre-line}
#fieldChart .keys{
  position:relative;justify-content:space-between;gap:1em;
  font-weight:700;letter-spacing:.07em;color:#f9e7bc;padding:.69em 1.15em;
  border-block:1px solid #dbc38d65;background:linear-gradient(90deg,#1d342eff,#1d312ae8 66%,#172c27ff)
}
#fieldChart .keys span{gap:.5em;white-space:nowrap;font-size:1.08em}
#fieldChart .keys svg{width:1.64em;height:1.64em}
#fieldChart .keys .return{margin-left:1.5em;border-left:1px solid #cbb68c75;padding-left:1.6em;color:#ffdb8d}
#fieldChart .keys kbd{background:#ffdc85;color:#273629;box-shadow:0 .14em #ab874d;font:bold 1em/1 ${mono};border-radius:.19em;padding:.17em .5em}
@media(max-width:940px),(max-height:580px){
 #fieldChart{--size:min(85vh,61.5vw)}
 #fieldChart .keys span{font-size:1.22em}
 #fieldChart .report{padding:1.3em 1.42em 1.55em 1.58em}
 #fieldChart .log div{font-size:1.17em;height:2.14em}
 #fieldChart .order{font-size:1.1em}
}
@media(max-height:510px) and (min-aspect-ratio:3/2){
 #fieldChart{--size:min(83vh,59vw)}
 #fieldChart .report{width:min(29.8em,94vw - var(--size));padding:1.2em 1.6em}
 #fieldChart .label{position:absolute;right:0;top:.3em;font-size:1.11em;justify-content:flex-end}
 #fieldChart .label i{display:none}
 #fieldChart .name{font-size:2em}
 #fieldChart .fig,#fieldChart .receive,#fieldChart .order{font-size:1.32em}
 #fieldChart .log div{font-size:1.47em;height:1.81em}
 #fieldChart .keys span{font-size:1.54em}
}
@media(max-aspect-ratio:1/1){
 #fieldChart{--size:min(91vw,55vh)}
 #fieldChart .plot{display:block}
 #fieldChart .report{
  width:var(--size);height:25em;padding:1.55em 1.77em 1.72em;gap:.63em;
  display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto auto 1fr auto;
  align-items:center;background:linear-gradient(#bca574,#f4e5b8 11%,#e2cb96)
 }
 #fieldChart .report:before{display:none}
 #fieldChart .label{display:none}
 #fieldChart .heading{grid-area:1/1}
 #fieldChart .name{border:0;padding:0;font-size:2.11em}
 #fieldChart .fig{grid-area:1/2;font-size:1.22em;padding:.41em .77em}
 #fieldChart .receive{grid-area:2/1/auto/3;font-size:1.32em}
 #fieldChart .log{grid-area:3/1/auto/3;grid-template-rows:repeat(5,1fr);grid-auto-flow:column;grid-template-columns:1fr 1fr;column-gap:1.25em;font-size:1.24em}
 #fieldChart .log div{height:1.86em;gap:.42em;font-size:1.05em}
 #fieldChart .log div:nth-child(5){border-bottom:0}
 #fieldChart .order{grid-area:4/1/auto/3;min-height:0;font-size:1.22em}
 #fieldChart .order span{white-space:normal}
 #fieldChart .keys{font-size:.98em;gap:.6em}
 #fieldChart .keys .return{padding-left:.84em;margin-left:0}
 #fieldChart .keys span{font-size:1.18em;gap:.34em}
}
@media(max-aspect-ratio:3/5){
 #fieldChart .report{height:30em}
 #fieldChart .log div{font-size:1.18em;height:2.08em}
 #fieldChart .fig,#fieldChart .receive,#fieldChart .order{font-size:1.36em}
 #fieldChart .keys span{font-size:1.32em}
}
`;

// Reuse the field symbols in the legend so the page reads before the first report.
const icon=(path,view='0 0 24 24')=>'<svg viewBox="'+view+'" aria-hidden="true">'+path+'</svg>';
const insignia=icon('<path d="M24 0l2.65 7.5H35L28.3 12l2.5 8L24 15.3 17.2 20l2.5-8L13 7.5h8.35zM0 4h18l1.4 2H2zm48 0H30l-1.4 2H46zM3 8h8l3 2H5zm42 0h-8l-3 2h9zM7 12h9l1 2H9zm34 0h-9l-1 2h8z"/>','0 0 48 21');
const receiver=icon('<path d="M13 13v8m-3 0h6M7.5 4a9 9 0 0 0 0 13m11-13a9 9 0 0 1 0 13M10 7a5 5 0 0 0 0 7m6-7a5 5 0 0 1 0 7"/><circle cx="13" cy="10.5" r="1.4"/>');
const note=icon('<path d="M4 1h12l5 5v16H4zM6 3v17h13V8h-5V3zm10 .8V6h2.2zM8 7h4v1.7H8zm0 4h9v1.7H8zm0 4h7v1.7H8z" fill-rule="evenodd"/>');
const legend=`
  <span>${icon('<circle cx="12" cy="12" r="11" fill="#fbedbe"/><path d="M5 5h5V1h4v4h5v14H5z" fill="#b34329"/><path d="M8 8h8v8H8z" fill="#fbedbe"/><circle cx="12" cy="12" r="2.5" fill="#b34329"/>')}我车</span>
  <span>${icon('<rect x="1" y="5" width="22" height="14" stroke="#fff0c5" stroke-width="2" fill="#15596a"/><path d="M10 8.5H6v7h4m3-8v9m5-9v9m-5-4.5h5" fill="none" stroke="#fff0c5" stroke-width="1.6"/>')}友军频道</span>
  <span>${icon('<path d="M12 0 24 12 12 24 0 12Z" fill="#ffcd67"/><path d="m7 12 5-4 5 4m-10 4 5-4 5 4" stroke="#24352e" stroke-width="2" fill="none"/>')}增援</span>
  <span>${icon('<circle cx="12" cy="12" r="10" stroke="#c7d1b9" stroke-width="1.5" fill="#52675f"/><path d="M3 15 15 3M5 18 18 5M8 20 20 8M12 22 22 12" stroke="#c7d1b9" stroke-width="1.4"/>')}未侦明</span>
  <span class="return"><kbd>M</kbd>返回</span>`;

function logText(s){
  const {support,known,listen,pending}=s.intel;
  if(support){
    const name=stations[support.id].name+'班';
    return support.arrived?name+'已到位，正在掩护。':name+'正在赶来，\n预计 '+Math.ceil(support.eta)+' 秒后抵达。';
  }
  if(!s.radio)return known.length?'电台已关闭，\n已收情报仍保留在图上。':'打开炮塔后方的电台，\n收听友军位置通报。';
  if(listen>0||pending==='report')return '正在收听友军通报，\n收报后地图将自动更新。';
  if(pending==='backup')return '增援请求已发出，\n等待回音。';
  return '切换频道收听更多情报，\n或用话筒呼叫增援。';
}

export function createChart(closeCallback){
  const el=document.createElement('section');
  el.id='fieldChart';el.hidden=true;el.role='dialog';
  el.setAttribute('aria-label','战地态势图，按 M 返回');
  el.innerHTML=`
    <style>${styles}</style>
    <div class="plot">
      <canvas width="1152" height="1152" role="img" aria-label="电台情报地图"></canvas>
      <div class="report">
        <div class="heading">
          <div class="label">${insignia} M4A3 / 雨燕号 <i>机密</i></div>
          <div class="name">战地态势图</div>
        </div>
        <div class="fig"><span>${receiver} 车载电台</span><strong></strong></div>
        <div class="receive">已收报<div class="strips" aria-hidden="true"></div><i></i></div>
        <div class="log"></div>
        <div class="order">${note}<span></span></div>
      </div>
    </div>
    <div class="keys">${legend}</div>`;
  const find=q=>el.querySelector(q),canvas=find('canvas'),log=find('.log'),strips=find('.strips');
  const rows=stations.map(u=>{
    const row=document.createElement('div');
    row.innerHTML='<span>'+channel(u.id)+'</span><span></span><span></span>';
    log.append(row);strips.append(document.createElement('span'));
    return row;
  });
  document.body.append(el);
  el.onclick=()=>closeCallback();
  let last='';
  function paint(s){
    if(el.hidden)return;
    const i=s.intel,p=i.support,o=s.outdoor;
    const key=[!!s.range,s.x,s.z,s.yaw,s.external,o?.x,o?.z,o?.yaw,s.channel,s.radio,
      i.known.join(','),i.listen>0,i.pending,p?.id,p?.arrived,Math.ceil(p?.eta),Math.round(p?.x*3),Math.round(p?.z*3)].join('|');
    if(last===key)return;
    last=key;
    drawMap(canvas,s);
    find('.name').textContent=s.range?'绿洲机场':'战地态势图';
    find('.fig').classList.toggle('off',!s.radio);
    find('.fig strong').textContent=s.radio?'CH '+channel(s.channel):'已关闭';
    find('.receive i').textContent=channel(i.known.length)+' / '+stations.length;
    for(const u of stations){
      const row=rows[u.id],known=i.known.includes(u.id),active=s.radio&&s.channel===u.id;
      row.className=(known?'known':'')+(active?' tuned':'');
      strips.children[u.id].className=known?'on':active?'listening':'';
      row.children[1].textContent=known?u.name+'班':active?'收听中':'';
      row.children[2].textContent=known?sectorName(s,u):'—';
    }
    find('.order span').textContent=logText(s);
  }
  return {open(s){el.hidden=false;last='';paint(s);},close(){el.hidden=true;},paint};
}
