// Same grid, fog and reports on the paper beside the radio and the expanded chart.
import {stations} from './intel.js';

const ink='#283d39', navy='#135564', paper='#f8e9bd', red='#ac402a';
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
    img.data[i]=32+74*c+grain;img.data[i+1]=51+72*c+grain;
    img.data[i+2]=54+61*c+grain;img.data[i+3]=255;
  }
  g.putImageData(img,0,0);
  for(let i=-512;i<512;i+=4)line(g,'#ebd8a014',.6,i,512,i+512,0);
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

let cloudSheet,landSheet,grainSheet;
function reveal(g,x,y,r){
  // Keep the whole soft transition inside the reported range.
  const grad=g.createRadialGradient(x,y,.76*r,x,y,r);
  grad.addColorStop(0,'#000');grad.addColorStop(.66,'#000d');grad.addColorStop(1,'#0000');
  dot(g,x,y,r,grad);
}
function compass(g){
  g.save();g.translate(885,139);
  dot(g,0,0,40,'#26372fce');
  g.strokeStyle=paper;g.lineWidth=1.6;g.stroke();
  for(let i=0;i<16;i++){g.rotate(pi/8);line(g,paper,1.5,0,34,0,i%4?38:46);}
  g.fillStyle='#e97e4d';g.fill(new Path2D('M0 -34 L12 8 L0 2 L-12 8Z'));
  g.fillStyle=paper;g.fill(new Path2D('M0 32 L10 11 L0 6 L-10 11Z'));
  type(g,'N',0,-50,24,paper);g.restore();
}
function paintGrid(g,span){
  for(let i=0;i<=8;i++){
    const k=60+i*110;
    line(g,'#273c344c',3,k,60,k,940);line(g,'#273c344c',3,60,k,940,k);
    line(g,'#efe4b141',1,k,60,k,940);line(g,'#efe4b141',1,60,k,940,k);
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
  compass(g);
}

function friendly(g,x,y,id,active,compact){
  g.save();g.translate(x,y);
  if(compact)g.scale(1.38,1.38);
  if(active){
    g.strokeStyle=navy;g.lineWidth=3;g.setLineDash([7,5]);
    g.beginPath();g.arc(0,0,40,0,full);g.stroke();g.setLineDash([]);
  }
  g.fillStyle='#19291e4d';g.fillRect(-30,-17,64,45);
  g.fillStyle=active?'#ffcb63':paper;g.fillRect(-32,-21,64,42);
  g.fillStyle=navy;g.fillRect(-28,-17,56,34);
  type(g,channel(id),0,10,29,active?'#ffcf66':paper);g.restore();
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
  const occupied=[[px(s.x),px(s.z),24],[885,139,43]];
  if(s.external)occupied.push([px(player.x),px(player.z),24]);
  return (u,backup=false)=>{
    const x=px(u.x),y=px(u.z),r=backup?27:compact?45:34;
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
    if(!backup)friendly(g,a,b,u.id,s.radio&&s.channel===u.id,compact);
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
  g.drawImage(landSheet??=terrain(),500-side/2,500-side/2,side,side);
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
  for(const u of units)mark(u);
  if(support){
    g.save();g.translate(...mark(support,true));g.rotate(pi/4);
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
#fieldChart{--size:min(88vh,64vw,940px);--blue:#145665;--wine:#9b3927;position:fixed;inset:0;z-index:15;display:grid;place-content:center;justify-items:center;gap:.86em;background:radial-gradient(ellipse,#16221bb8,#091915e8);font-size:calc(var(--size)/46);cursor:pointer}
#fieldChart .plot{position:relative;display:flex;color:#273d36;background:#e6d6a6;box-shadow:0 .8em 2.5em #050b0b9e,.1em .32em 0 #8c744e;outline:.15em solid #6c5737;outline-offset:-.18em}
#fieldChart .plot:before,#fieldChart .plot:after{position:absolute;content:"";width:6.5em;height:1.75em;background:repeating-linear-gradient(90deg,#e4c68b05 0 1px,#f4e6ba40 1px 2px),#b89e62ba;border-inline:1px dashed #ad985d;box-shadow:0 .08em .16em #3f342431}
#fieldChart .plot:before{left:-1.65em;top:.4em;transform:rotate(-34deg)}
#fieldChart .plot:after{right:-1.65em;bottom:.46em;transform:rotate(-30deg)}
#fieldChart canvas{width:var(--size);height:var(--size);display:block}
#fieldChart .report{width:20em;display:flex;flex-direction:column;justify-content:space-between;gap:.45em;padding:1.5em 1.45em 2em;background:linear-gradient(90deg,#755e42a1 0,#8c754b45 2%,transparent 7%),repeating-linear-gradient(176deg,#9c8c5e05 0 1px,transparent 1px 5px),linear-gradient(99deg,#ccb883,#e3d2a5 72%,#d6c593);box-shadow:inset 0 0 1em #5c432821}
#fieldChart .label,#fieldChart .fig{font:bold .95em ${mono};letter-spacing:.08em}
#fieldChart .label,#fieldChart .receive,#fieldChart .fig{display:flex;align-items:center;justify-content:space-between}
#fieldChart .label i{font-style:normal;color:var(--wine);font-size:.99em;border:2px solid currentColor;padding:.14em .34em;transform:rotate(5deg)}
#fieldChart .name{font:900 2em/1.15 "SimSun","Noto Serif CJK SC",serif;letter-spacing:.08em;border-bottom:.09em double currentColor;padding-bottom:.3em}
#fieldChart .fig{font-size:1.04em}
#fieldChart .fig strong{color:var(--wine)}
#fieldChart .receive{font-size:.98em}
#fieldChart .receive i{font:700 1.1em ${mono}}
#fieldChart .log{display:grid;border-top:1px solid #534a3d76;margin:.15em 0}
#fieldChart .log div{display:grid;grid-template-columns:2.5em 1fr 5.8em;gap:.4em;align-items:center;height:2.16em;padding:0 .15em;border-bottom:1px solid #534a3d55;color:#756b50}
#fieldChart .log span:first-child{font:bold 1.08em ${mono};text-align:center;letter-spacing:.05em}
#fieldChart .log span:last-child{text-align:right;font-size:.91em}
#fieldChart .log .known{color:var(--blue)}
#fieldChart .known span:first-child{background:var(--blue);color:#f5e9be}
#fieldChart .log .tuned{color:#762e23;background:#e6ae53a6;box-shadow:inset .2em 0 0 var(--wine)}
#fieldChart .tuned span:first-child{color:#f8e5ac;background:var(--wine)}
#fieldChart .order{color:var(--wine);font-size:.98em;line-height:1.55;min-height:3em}
#fieldChart .keys{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.58em .85em;font-size:clamp(11px,1em,20px);letter-spacing:.035em;text-shadow:0 .08em .2em #000}
#fieldChart .keys span{display:inline-flex;align-items:center;gap:.4em}
#fieldChart .keys i{width:.89em;height:.89em;display:inline-block;border:.12em solid #f8e9bd}
#fieldChart .keys .our{background:#bd4c31}
#fieldChart .keys .ally{width:1.35em;background:#145665}
#fieldChart .keys .cover{width:.75em;height:.75em;background:#ffd16b;transform:rotate(45deg)}
#fieldChart .keys .fog{background:repeating-linear-gradient(135deg,#354e49 0 .13em,#b3c7b9 .13em .2em)}
#fieldChart .keys kbd{text-shadow:none}
@media(max-aspect-ratio: 1/1){
 #fieldChart{--size:min(91vw,58vh)}
 #fieldChart .plot{display:block}
 #fieldChart .report{width:var(--size);height:20em;padding:1.1em 1.7em 1.4em;gap:.45em;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto auto 1fr auto;align-items:center;background:linear-gradient(#bca574,#e3d2a5 12%,#d6c593)}
 #fieldChart .label{display:none}
 #fieldChart .name{border:0;padding:0;font-size:1.8em;grid-area:1/1}
 #fieldChart .fig{grid-area:1/2;justify-content:end;gap:1em;font-size:1.27em}
 #fieldChart .receive{grid-area:2/1/auto/3;font-size:1.2em}
 #fieldChart .log{grid-area:3/1/auto/3;grid-template-rows:repeat(5,1fr);grid-auto-flow:column;grid-template-columns:1fr 1fr;column-gap:1.5em;font-size:1.18em}
 #fieldChart .log div{height:1.85em}
 #fieldChart .order{grid-area:4/1/auto/3;min-height:0;font-size:1.12em}
 #fieldChart .keys{max-width:95vw}
}`;

function logText(s){
  const {support,known,listen}=s.intel;
  if(support){
    const name=stations[support.id].name+'班';
    return support.arrived?name+'已到位，正在掩护。':name+'增援途中，约 '+Math.ceil(support.eta)+' 秒抵达。';
  }
  if(!s.radio)return known.length?'电台已关闭，保留上次抄收的情报。':'到炮塔后方打开电台，接收各班位置。';
  if(listen>0||s.intel.pending==='report')return '正在收听当前频道。收到通报后，地图会自动更新。';
  if(s.intel.pending==='backup')return '增援请求已发出，等待回音。';
  return '在电台上切换频道，或用话筒呼叫当前频道的援军。';
}

export function createChart(closeCallback){
  const el=document.createElement('section');
  el.id='fieldChart';el.hidden=true;el.role='dialog';
  el.setAttribute('aria-label','战地态势图，按 M 返回');
  el.innerHTML='<style>'+styles+'</style>'+
    '<div class="plot"><canvas width="1152" height="1152" role="img" aria-label="电台情报地图"></canvas>'+
    '<div class="report"><div class="label">1944 / M4A3 <i>机 密</i></div><div class="name">战地态势图</div>'+
    '<div class="fig"><span>雨燕号</span><strong></strong></div><div class="receive">已收报 <i></i></div>'+
    '<div class="log"></div><div class="order"></div></div></div>'+
    '<div class="keys"><span><i class="our"></i>我车</span><span><i class="ally"></i>友军频道</span><span><i class="cover"></i>增援</span><span><i class="fog"></i>未侦明</span><span><kbd>M</kbd>返回</span></div>';
  const find=q=>el.querySelector(q),canvas=find('canvas'),log=find('.log');
  const rows=stations.map(u=>{
    const row=document.createElement('div');
    row.innerHTML='<span>'+channel(u.id)+'</span><span></span><span></span>';
    log.append(row);return row;
  });
  document.body.append(el);
  el.onclick=()=>closeCallback();
  let last='';
  function paint(s){
    if(el.hidden)return;
    const i=s.intel,p=i.support,o=s.outdoor;
    const key=[s.x,s.z,s.yaw,s.external,o?.x,o?.z,o?.yaw,s.channel,s.radio,
      i.known.join(','),i.listen>0,i.pending,p?.id,p?.arrived,Math.ceil(p?.eta),Math.round(p?.x*3),Math.round(p?.z*3)].join('|');
    if(last===key)return;
    last=key;
    drawMap(canvas,s);
    find('.fig strong').textContent=s.radio?'CH '+channel(s.channel):'电台关闭';
    find('.receive i').textContent=channel(i.known.length)+' / '+stations.length;
    for(const u of stations){
      const row=rows[u.id],known=i.known.includes(u.id),active=s.radio&&s.channel===u.id;
      row.className=(known?'known':'')+(active?' tuned':'');
      row.children[1].textContent=known?u.name+'班':active?'收听中':'······';
      row.children[2].textContent=known?u.sector:'—';
    }
    find('.order').textContent=logText(s);
  }
  return {open(s){el.hidden=false;last='';paint(s);},close(){el.hidden=true;},paint};
}
