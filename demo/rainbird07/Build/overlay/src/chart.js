import {signalAt} from './escapeMission.js';
import {escapeChart,reportStatus} from './escapeChart.js';
// The receiver display and full screen use the same coordinates and radio reports.
import {stations,sectorName,stationRange} from './intel.js';
import {switches,streetFoot,unlocked} from './streetMission.js';
import streetMap from './bellfoundry-front.json' with {type:'json'};

const ink='#0f0f0f',ice='#84b7c6',white='#f8f7ed',mint='#a1b397',amber='#d7b27a',danger='#df7359';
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
  if(s.range?.street)return {player,units:[],support:null,span:s.range.run?1080:streetSpan};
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

// The unreported layer is a separate, opaque texture. Its patterns are
// independent of the location of roads, buildings and hostile units.
function clouds(){
  const n=512,g=surface(n),img=g.createImageData(n,n),f=noise(387);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4,a=x/140,b=y/140;
    const t=(.60*f(a,b)+.26*f(a*2.8,b*2.8)+.14*f(a*6,b*6));
    const l=1-Math.hypot(x-256,y-256)/345;
    img.data[i]=8+9*t+3*l;img.data[i+1]=22+19*t+11*l;
    img.data[i+2]=37+22*t+16*l;img.data[i+3]=255;
  }
  g.putImageData(img,0,0);
  for(let i=-n;i<n;i+=7)line(g,'#d8b57d09',.65,i,n,i+n,0);
  return g.canvas;
}

// Quantized relief and narrow contour lines under the surveyed road network.
// Generate once per environment; only the radio reveal mask is dynamic.
function relief(desert=false){
  const n=768,g=surface(n),img=g.createImageData(n,n),f=noise(desert?1942:79);
  const row=new Float32Array(n);
  for(let y=0;y<n;y++){
    let prev=0;
    for(let x=0;x<n;x++){
      const i=(y*n+x)*4,a=(x+y*.2)/130,b=(y-x*.2)/(desert?68:130);
      const h=f(a,b)*.72+f(a*2.3,b*2.3)*.23+f(a*5,b*5)*.05;
      const edge=(h*12)%1,shade=x&&y?clamp((prev+row[x]-h*2)*1050,-13,15):0;
      const q=Math.floor(h*12)*3.65+shade+(edge<.048?21:0);
      img.data[i]=20+.84*q;img.data[i+1]=61+q*1.42;img.data[i+2]=84+q*1.22;img.data[i+3]=255;
      prev=row[x]=h;
    }
  }
  g.putImageData(img,0,0);
  return g.canvas;
}
function terrain(){
  const n=1152,g=surface(n);
  g.drawImage(relief(),0,0,n,n);
  const roads=new Path2D('M-30 840 Q210 838 354 680 T579 577 C701 552 586 334 843 276 L1170 165 M340 -15 L362 169 Q375 237 533 255 T710 354 M448 1170 Q458 897 545 817 T579 577 M515 864 C765 850 769 1030 982 1016 L1180 988');
  for(const [w,c] of [[12,'#292927'],[7,'#d8b57d']]){
    g.strokeStyle=c;g.lineWidth=w;g.stroke(roads);
  }
  g.setLineDash([9,6]);g.lineWidth=3;g.strokeStyle='#dcdbd299';
  g.stroke(new Path2D('M0 264 L194 338 L293 651 L368 671 M571 578 Q845 667 1066 529 L1170 509 M890 1160 L983 1015 Q988 688 864 583 L767 300'));
  return g.canvas;
}
function oasisPlan(range){
  const n=1152,g=surface(n);
  g.drawImage(relief(true),0,0,n,n);
  g.translate(n/2,n/2);g.scale(n/320,n/320);
  // Static site plan only. No live enemy or projectile coordinates.
  g.fillStyle='#222220';g.fillRect(16,-90,14,140);
  g.strokeStyle='#c6c5bd';g.lineWidth=.68;g.strokeRect(16,-90,14,140);
  for(const z of [-88,44])for(let x=18;x<29;x+=2)line(g,'#d8b57d',.8,x,z,x,z+4);
  g.setLineDash([4,3]);line(g,'#d8d7ce',.9,23,-80,23,41);
  g.strokeStyle='#d8d7ce88';g.lineWidth=.55;g.strokeRect(-75,-95,150,150);
  g.setLineDash([]);
  for(const {kind,x,z,yaw,w,d} of range.objects){
    if(kind==='palm'){dot(g,x,z,1.5,'#84837e');continue;}
    if(!['house','tower','tent','gate','wall','sandbags','wire','flak'].includes(kind))continue;
    g.save();g.translate(x,z);g.rotate(-yaw);
    g.fillStyle=kind==='house'?'#cecdc5':kind==='tent'?'#d8b57d':'#282826';
    g.fillRect(-w/2,-d/2,w,Math.max(1.1,d));g.restore();
  }
  return g.canvas;
}
let cloudSheet,landSheet,desertSheet;
function reveal(g,x,y,r){
  const grad=g.createRadialGradient(x,y,.88*r,x,y,r);
  grad.addColorStop(0,'#000');grad.addColorStop(1,'#0000');
  dot(g,x,y,r,grad);
}
function ring(g,x,y,r,c,w=1.5,start=0,end=full){
  g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(x,y,r,start,end);g.stroke();
}
const col='ABCDEFGH';
const bearing=yaw=>String((Math.round(yaw*360/full)%360+360)%360).padStart(3,'0')+'°';
function grid(g,span,player,compact){
  const small=compact?31:25;
  for(let i=0;i<=16;i++){
    const k=60+i*55,c=i%2?'#d8b57d19':'#d8b57d46';
    line(g,c,1.45,k,60,k,940);line(g,c,1.45,60,k,940,k);
    if(i%2){
      type(g,col[(i-1)/2],k,43,small,'#b8b7b0');
      type(g,String((i+1)/2),31,k+8,small,'#b8b7b0');
    }else for(let j=0;j<=8;j++){
      const y=60+j*110;
      line(g,'#d8b57d8c',1.75,k-5,y,k+5,y);line(g,'#d8b57d8c',1.75,k,y-5,k,y+5);
    }
  }
  // A fixed north indicator lives in the margin, never covering a unit.
  type(g,'N',967,39,small+4,ice);
  g.fillStyle=ice;g.fill(new Path2D('M967 48 L981 87 L967 79 L953 87 Z'));
  line(g,'#84b7c6',3,60,968,170,968);
  for(const x of [60,115,170])line(g,'#84b7c6',3,x,959,x,972);
  type(g,span/8+' m',187,978,small,white,'left');
  const cell=m=>clamp(Math.floor(m*8/span+4),0,7);
  const location=col[cell(player.x)]+(cell(player.z)+1);
  type(g,location+'   /   '+bearing(player.yaw),940,978,small+2,ice,'right');
}
function radar(g,x,y){
  g.save();g.translate(x,y);
  for(let i=1;i<=3;i++)ring(g,0,0,i*110,'#d8b57d39',1.7);
  for(let i=0;i<72;i++){
    if(i%18)line(g,i%3?'#d8b57d55':'#d8b57dac',2,0,-330,0,i%3?-325:-318);
    g.rotate(full/72);
  }
  for(const [label,x,y] of [['N',0,-330],['E',330,0],['S',0,330],['W',-330,0]]){
    dot(g,x,y,21,ink);type(g,label,x,y+8,24,label==='N'?ice:'#c2c1b9');
  }
  g.restore();
}
// Use the same warning that the HUD already reports. Its bearing gives a
// direction, never the actual distance or location of a hidden adversary.
function warning(s){
  const r=s.range;
  return r?.combat&&!r.ceasefire&&s.hp!==0?r.warning||'':'';
}
function direction(g,x,y,yaw,color,r,half,alert=false){
  g.save();g.translate(x,y);g.rotate(yaw);
  const light=g.createRadialGradient(0,0,12,0,0,r);
  light.addColorStop(0,color+'a1');light.addColorStop(1,color+'00');
  g.fillStyle=light;g.beginPath();g.moveTo(0,0);
  g.arc(0,0,r,-pi/2-half,-pi/2+half);g.closePath();g.fill();
  if(alert){
    ring(g,0,0,79,color,8,-pi/2-half,-pi/2+half);
    g.fillStyle=color;g.fill(new Path2D('M0 -89 L14 -112 H-14 Z'));
  }else ring(g,0,0,62,color+'bf',4,-pi/2-half,-pi/2+half);
  g.restore();
}
function own(g,x,y,yaw,dismounted=false){
  g.save();g.translate(x,y);g.rotate(yaw);
  const mark=new Path2D(dismounted?'M0 -24 L14 14 L0 8 L-14 14 Z':'M0 -33 L22 20 L0 12 L-22 20 Z');
  g.lineJoin='round';g.strokeStyle=ink;g.lineWidth=8;g.stroke(mark);
  g.fillStyle=dismounted?mint:white;g.fill(mark);
  if(!dismounted)dot(g,0,-1,5,ink);
  g.restore();
}
function friendly(g,x,y,id,active,compact){
  g.save();g.translate(x,y);
  if(compact)g.scale(1.36,1.36);
  g.beginPath();g.roundRect(-31,-21,62,42,8);
  g.lineWidth=7;g.strokeStyle='#10100fa3';g.stroke();
  g.fillStyle=active?ice:'#1d1d1c';g.fill();
  g.strokeStyle=ice;g.lineWidth=2.6;g.stroke();
  type(g,channel(id),0,11,32,active?ink:ice);g.restore();
}
// Keep tactical symbols legible if the player drives to a reporting unit,
// or if reinforcements arrive right next to the hull.
function markers(g,s,px,player,compact){
  const occupied=[[px(s.x),px(s.z),24]];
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
          line(g,ink,5,x,y,a,b);line(g,backup?amber:ice,2,x,y,a,b);dot(g,x,y,4,ink);
          break;
        }
      }
    }
    occupied.push([a,b,r]);
    return [a,b];
  };
}

// The workbench and the top-down canvas both have north along negative Z.
// Centre the view between the playable limits (-76 m and +40 m).
const streetCentre=-18,streetSpan=144;
function streetPlan(g,s,compact){
  const scale=880/streetSpan;
  const px=x=>500+x*scale,pz=z=>500+(z-streetCentre)*scale;
  const {goalX,goalZ,goalRadius,spawnX,spawnZ,roads}=streetMap;
  const finish=s.range.goalReached?mint:unlocked(s.range)?amber:'#b6b5ae';
  g.save();
  g.translate(px(0),pz(0));g.scale(scale,scale);
  g.fillStyle='#212120';g.fillRect(-64,-76,128,116);
  g.lineJoin=g.lineCap='round';
  for(const edge of [true,false]){
    for(const road of roads){
      g.strokeStyle=edge?'#71706b':'#333331';
      g.lineWidth=road.width+(edge?.56:0);g.beginPath();
      for(const p of road.points)g.lineTo(p.x,p.z);
      g.stroke();
    }
  }
  // Static cover only. The map does not disclose enemy positions.
  const colors={house:'#766e60',tower:'#b7b4a5',wall:'#a39a82',truck:'#6e6d69',sandbags:'#74736e'};
  for(const o of s.range.objects){
    if(!o.hp||!colors[o.kind])continue;
    g.save();g.translate(o.x,o.z);g.rotate(-o.yaw);
    g.fillStyle=colors[o.kind];
    g.fillRect(-o.w/2,-o.d/2,o.w,Math.max(.7,o.d));
    g.restore();
  }
  // Mark pedestrian passages and the destructible connector separately.
  const alley=roads[3].points;
  line(g,ice,1,alley[0].x,alley[0].z,alley.at(-1).x,alley.at(-1).z);
  const route=roads[0].points;
  g.setLineDash([1.6,1.1]);g.strokeStyle=amber;g.lineWidth=.57;
  g.beginPath();g.moveTo(spawnX,spawnZ);
  for(const p of route.slice(1))g.lineTo(p.x,p.z);
  g.stroke();g.setLineDash([]);
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i];
    g.save();g.translate((a.x+b.x)/2,(a.z+b.z)/2);
    g.rotate(Math.atan2(b.x-a.x,a.z-b.z));
    g.fillStyle=amber;g.beginPath();g.moveTo(0,-2.4);g.lineTo(1.65,1);
    g.lineTo(0,.35);g.lineTo(-1.65,1);g.closePath();g.fill();g.restore();
  }
  dot(g,goalX,goalZ,goalRadius,finish+'38');
  ring(g,goalX,goalZ,goalRadius,finish,.88);
  ring(g,spawnX,spawnZ,4.7,ice,.52);
  g.restore();
  for(const post of switches){
    const x=px(post.x),z=pz(post.z),progress=s.range.mission?.[post.key]||0;
    const colour=progress===1?mint:amber;
    dot(g,x,z,27,ink);ring(g,x,z,23,colour,3);
    type(g,progress===1?'✓':post.key.toUpperCase(),x,z+10,30,colour);
    if(progress>0&&progress<1){
      g.beginPath();g.arc(x,z,28,-pi/2,-pi/2+progress*full);
      g.strokeStyle=mint;g.lineWidth=5;g.stroke();
    }
  }
  if(s.range.objects.some(b=>b.kind==='wall'&&b.x===13.5&&b.z===-24&&b.hp)){
    const x=px(13.5),y=pz(-24);
    dot(g,x,y,16,ink);line(g,danger,5,x-8,y-8,x+8,y+8);line(g,danger,5,x-8,y+8,x+8,y-8);
  }
  for(const mate of s.mates||[])if(mate.external&&mate.outdoor&&mate.hp){
    const q=streetFoot(s,mate);
    dot(g,px(q.x),pz(q.z),11,ink);dot(g,px(q.x),pz(q.z),8,mint);
  }
  for(const [name,x,z,c] of [
    ['电车总站',-12,30,ice],['后街',-42,-13],['钟楼巷',-11,-5],
    ['铸钟厂',-6,-31],['锅炉房',30,-15],['海关闸口',20,-68,finish]
  ]){
    if(compact&&!c)continue;
    const size=compact?31:25,w=size*name.length+18;
    g.fillStyle='#0f0f0fe8';g.beginPath();
    g.roundRect(px(x)-w/2,pz(z)-size*.78,w,size*1.48,6);g.fill();
    type(g,name,px(x),pz(z)+size*.33,size,c||white);
  }
}

export function drawMap(canvas,s,compact=false){
  const {player,units,support,span}=survey(s),g=canvas.getContext('2d');
  if(s.range?.street&&s.range.run)return escapeChart(canvas,s,player,compact);
  const street=s.range?.street,centre=street?streetCentre:0;
  const px=m=>500+880*m/span,x=px(player.x),y=px(player.z-centre);
  const clip=()=>{g.save();g.beginPath();g.rect(60,60,880,880);g.clip();};
  g.save();g.setTransform(canvas.width/1000,0,0,canvas.height/1000,0,0);
  g.fillStyle='#121211';g.fillRect(0,0,1000,1000);
  clip();
  if(street)streetPlan(g,s,compact);
  else g.drawImage(cloudSheet??=clouds(),60,60,880,880);
  if(units.length){
    g.globalCompositeOperation='destination-out';
    for(const u of units)reveal(g,px(u.x),px(u.z),u.radius*880/span);
    g.globalCompositeOperation='destination-over';
    const side=880*320/span;
    g.drawImage(s.range?(desertSheet??=oasisPlan(s.range)):(landSheet??=terrain()),500-side/2,500-side/2,side,side);
    g.fillStyle='#363634';g.fillRect(60,60,880,880);
  }
  g.restore();
  grid(g,span,{...player,z:player.z-centre},compact);
  clip();
  if(!units.length&&!street)radar(g,x,y);
  direction(g,x,y,player.yaw,s.external?mint:ice,205,.46);
  const angle=warning(s).match(/(\d{1,3})°/);
  if(angle)direction(g,x,y,Number(angle[1])*full/360,danger,200,.27,true);
  const mark=markers(g,s,px,player,compact);
  if(support&&!support.arrived){
    const base=units.find(u=>u.id===support.id);
    if(base){
      g.setLineDash([8,5]);
      line(g,amber,3,px(base.x),px(base.z),px(support.x),px(support.z));
      g.setLineDash([]);
    }
  }
  const labels=units.map(u=>mark(u));
  const backup=support&&mark(support,true);
  units.forEach((u,j)=>friendly(g,...labels[j],u.id,s.radio&&s.channel===u.id,compact));
  if(support){
    g.save();g.translate(...backup);
    const shape=new Path2D('M0 -28 L28 0 L0 28 L-28 0Z');
    g.strokeStyle=ink;g.lineWidth=5;g.stroke(shape);g.fillStyle=amber;g.fill(shape);
    g.fillStyle=ink;
    g.fill(new Path2D('M-12 -3 L0 -12 L12 -3 L12 3 L0 -6 L-12 3 Z M-12 7 L0 -2 L12 7 L12 13 L0 4 L-12 13 Z'));
    g.restore();
  }
  own(g,px(s.x),px(s.z-centre),s.yaw);
  if(s.external){
    if(Math.hypot(player.x-s.x,player.z-s.z)*880/span<52){
      g.save();g.translate(x,y);g.rotate(player.yaw);
      g.fillStyle=mint;g.strokeStyle=ink;g.lineWidth=3;
      const pointer=new Path2D('M0 -51 L12 -29 L0 -33 L-12 -29Z');g.fill(pointer);g.stroke(pointer);g.restore();
    }else own(g,x,y,player.yaw,true);
  }
  g.restore();g.restore();
}

const styles=`
#fieldChart{
  --size:min(82dvh,60vw,1370px);--wing:max(22em,var(--size)*.545);
  --aqua:#84b7c6;--grey:#bcbbb3;
  position:fixed;inset:0;z-index:15;display:grid;place-content:center;cursor:pointer;
  font-size:clamp(12px,calc(var(--size)/40),33px);line-height:1.26;
  color:#f6f4ea;background:#090909c9;backdrop-filter:blur(6px)
}
#fieldChart .plot{
  display:grid;grid-template-columns:var(--size) var(--wing);isolation:isolate;
  background:linear-gradient(135deg,#262624,#181817 87%);border-radius:.88em;overflow:hidden;
  box-shadow:0 0 0 1px #d8b57d61,0 1.4em 5em #060606b5
}
#fieldChart canvas{display:block;width:var(--size);height:var(--size)}
#fieldChart .report{padding:1.65em 1.48em;height:var(--size);display:flex;flex-direction:column;min-width:0}
#fieldChart :is(.label,.fig,.receive,.order,.keys,.keys span,.return,.log div){display:flex;align-items:center}
#fieldChart svg{display:block;flex:none;width:1.32em;height:1.32em;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
#fieldChart .label{gap:.54em;color:var(--aqua);letter-spacing:.08em;font-size:.98em}
#fieldChart .label b{color:var(--aqua);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#fieldChart .name{color:#f5f4ea;font-size:1.82em;font-weight:820;letter-spacing:.07em;margin:.25em 0 0}
#fieldChart .fig{gap:.58em;margin:1.47em 0 .8em;padding-top:1.1em;border-top:1px solid #d8b57d33;letter-spacing:.04em}
#fieldChart .fig svg{color:var(--aqua)}
#fieldChart .fig strong{margin-left:auto;font:bold 1.03em/1.3 ${mono};color:var(--aqua)}
#fieldChart .fig.off strong,#fieldChart .fig.off svg{color:var(--grey)}
#fieldChart .receive{gap:.78em;font-size:.91em;color:var(--grey)}
#fieldChart .receive b{font:700 1.07em ${mono};letter-spacing:.02em;color:var(--aqua)}
#fieldChart .strips{display:flex;gap:.26em;flex:1}
#fieldChart .strips span{flex:1;height:.32em;background:#343432;border-radius:.1em}
#fieldChart .strips .on{background:#d8b57d}
#fieldChart .strips .listening{background:#d7b27a}
#fieldChart .log{flex:1;min-height:0;display:grid;grid-auto-rows:minmax(0,2.3em);align-content:start;gap:.17em;margin:1.1em 0}
#fieldChart .log div{padding:0 .36em;gap:.62em;font-size:.96em;white-space:nowrap}
#fieldChart .log span:first-child{
  border-radius:.29em;min-width:2.15em;text-align:center;font:750 1.03em/1.49 ${mono};
  color:#d8b57d;background:#2c2c2a
}
#fieldChart .log span:nth-child(3){color:#c7c6be}
#fieldChart .log span:last-child{font:700 .97em ${mono};margin-left:auto;color:#cccbc2}
#fieldChart .log .tuned{border-radius:.41em;background:#343432}
#fieldChart .log .tuned span{color:#f9f7ed}
#fieldChart .tuned span:first-child{background:var(--aqua);color:#111110}
#fieldChart .noData{display:grid;place-content:center;justify-items:center;flex:1;color:var(--grey);gap:1.1em;margin-bottom:1em}
#fieldChart .noData svg{width:14em;height:7em}
#fieldChart .order{gap:.65em;color:#cccbc3;font-size:.96em;min-height:1.6em}
#fieldChart .order svg{color:var(--aqua)}
#fieldChart .order.support,#fieldChart .order.support svg{color:#d7b27a}
#fieldChart .keys{
  grid-column:1/-1;gap:1.6em;min-height:4.1em;padding:0 1.53em;color:#e6e5dc;
  background:#191817;border-top:1px solid #d8b57d27;font-size:.96em
}
#fieldChart .keys span,#fieldChart .return{gap:.52em;white-space:nowrap}
#fieldChart .keys svg{width:1.53em;height:1.53em}
#fieldChart .keys .alert{color:#df7359}
#fieldChart .return{margin-left:auto;color:var(--aqua);background:none;box-shadow:none;border:none;padding:0;height:2.48em}
#fieldChart .return kbd{font:700 1em/1.4 ${mono};color:#161615;background:#e8e7dd;border-radius:.21em;padding:.06em .46em}
#fieldChart .return:hover kbd{background:var(--aqua)}
#fieldChart:not(.street) :is(.journey,.routeKey),#fieldChart.street .report>:not(.chartTitle,.journey),#fieldChart.street .radioKey{display:none}
#fieldChart .journey{border-top:1px solid #d8b57d33;margin-top:1.45em;padding-top:1em}
#fieldChart .journey strong{color:#d7b27a;font-size:1.15em}
#fieldChart .journey p{margin:1em 0;color:#dcdbd2;line-height:1.65}
#fieldChart .journey b{display:block;color:#fff;font-size:1.06em}
#fieldChart .routeKey svg{color:#d7b27a}

@media(max-height:575px),(max-width:970px){
 #fieldChart .report{padding:1em 1.24em}
 #fieldChart .name{font-size:1.58em}
 #fieldChart .fig{margin:.9em 0 .56em;padding-top:.79em}
 #fieldChart .log{margin:.75em 0}
 #fieldChart .keys{min-height:3.66em;gap:1.18em}
}
@media(max-height:425px) and (orientation:landscape){
 #fieldChart{font-size:clamp(9px,2.73dvh,12px)}
 #fieldChart .log{gap:0}
}
@media(max-aspect-ratio:11/10),(max-width:625px){
 #fieldChart{--size:min(92vw,55dvh);font-size:clamp(11px,calc(var(--size)/32),24px)}
 #fieldChart .plot{display:block}
 #fieldChart .report{width:var(--size);height:min(33dvh,24em);padding:1.1em;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto auto 1fr auto;gap:.55em 1em}
 #fieldChart .chartTitle{min-width:0}
 #fieldChart.street .report{display:block;height:auto}
 #fieldChart.street .journey{display:grid;grid-template-columns:1fr 1fr;gap:.6em;margin-top:.5em;padding-top:.6em}
 #fieldChart.street .journey strong{grid-column:1/-1}
 #fieldChart.street .journey p{margin:0;line-height:1.35}

 #fieldChart .name{font-size:1.46em}
 #fieldChart .fig{margin:0;padding:0;border:0}
 #fieldChart .receive{grid-column:span 2}
 #fieldChart .log{grid-column:span 2;grid-template-columns:1fr 1fr;column-gap:.8em;margin:0}
 #fieldChart .log div{font-size:1em;gap:.4em;justify-content:space-between}
 #fieldChart .log span:last-child{display:none}
 #fieldChart .order{grid-column:span 2}
 #fieldChart .noData{grid-column:span 2;margin:0;gap:.25em}
 #fieldChart .noData svg{height:min(8dvh,5em)}
 #fieldChart .keys{width:var(--size);padding:.8em 1em;gap:.55em 1em;flex-wrap:wrap}
 #fieldChart .keys span,#fieldChart .return{gap:.26em}
 #fieldChart .keys .alert{order:1}
 #fieldChart .return{height:1.6em}
}
@media(max-aspect-ratio:11/10) and (max-height:665px){
 #fieldChart{--size:min(92vw,48dvh);font-size:min(11px,1.93dvh)}
 #fieldChart .report{height:37dvh}
}
`;

const icon=(path,view='0 0 24 24')=>'<svg viewBox="'+view+'" aria-hidden="true">'+path+'</svg>';
const tank=icon('<rect x="2" y="13" width="20" height="7" rx="3.5"/><path d="M4 10h15l2 3M7 10l1.8-6h6L17 10m-1-3h6M7 16.5h.2m4.5 0h.2m4.5 0h.2"/>');
const receiver=icon('<path d="M12 12v8m-3 1h6M6 4a9 9 0 0 0 0 13M18 4a9 9 0 0 1 0 13M9 7a5 5 0 0 0 0 7m6-7a5 5 0 0 1 0 7"/><circle cx="12" cy="10.5" r="1"/>');
const info=icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>');
const antenna=icon(`
  <path stroke="#53534f" d="M8 96 24 82 40 86 66 62 89 77 110 60 135 77 159 63 204 96 M23 96 62 79 68 66 M66 79 84 85 89 77 M131 81 154 88 160 67 186 96 M4 96H218"/>
  <g stroke="#d8b57d" stroke-width="2.4">
    <path d="M110 29 95 96 M110 29 125 96 M100 74 122 87 M120 74 98 87 M100 74 116 58H104L120 74Z M95 96H125"/>
    <circle cx="110" cy="29" r="4" fill="#d8b57d"/>
    <path d="M100 18Q88 29 100 40 M120 18Q132 29 120 40 M93 11Q73 29 93 47 M127 11Q147 29 127 47"/>
  </g>`,'0 0 220 108');
const directionIcon=c=>icon('<path d="M12 2 20 21 12 18 4 21Z" fill="'+c+'" stroke="none"/>');
const legend=`
  <span>${directionIcon(white)}我车</span>
  <span class="foot" hidden>${directionIcon(mint)}步行</span>
  <span class="radioKey">${icon('<rect x="2" y="5" width="20" height="14" rx="3" stroke="#84b7c6"/><path d="M8 9v6m5-6h3v6h-3z" stroke="#84b7c6"/>')}友军</span>
  <span class="radioKey">${icon('<rect x="3" y="3" width="18" height="18" rx="2" stroke="#807f7a"/><path d="M3 12 12 3M3 18 18 3M6 21 21 6M12 21 21 12" stroke="#807f7a"/>')}未侦明</span>
  <span class="routeKey">${icon('<circle cx="12" cy="12" r="6" stroke-width="4"/>')}信号点</span>
  <span class="routeKey">${icon('<path d="M4 4l16 16M4 20 20 4" stroke="#ed8368" stroke-width="3"/>')}路障</span>
  <span class="alert" hidden>${icon('<path d="M12 3 22 20H2ZM12 9v4m0 3v.4"/>')}<strong></strong></span>
  <button class="return" type="button"><kbd>M</kbd>返回</button>`;

function logText(s){
  const {known,listen,pending}=s.intel;
  if(!s.radio)return known.length?'电台关闭，保留已收情报':'在炮塔后方开启电台';
  if(listen>0||pending==='report')return '正在接收友军通报…';
  return known.length===stations.length?'区域图已接收':'在电台调频收听更多通报';
}

export function createChart(closeCallback){
  const el=document.createElement('section');
  el.id='fieldChart';el.hidden=true;el.role='dialog';
  el.innerHTML=`
    <style>${styles}</style>
    <div class="plot">
      <canvas width="1152" height="1152" role="img" aria-label="电台情报地图"></canvas>
      <div class="report">
        <div class="chartTitle">
          <div class="label">${tank}<b data-tank-name>雨燕号</b></div>
          <h2 class="name">战地态势图</h2>
        </div>
        <div class="journey">
          <strong></strong>
          <p><b class="reportName"></b><span class="reportBody"></span></p>
          <p><b>车组物资</b><span class="stock"></span></p>
          <p class="escapeTips">黄旗天线 15 米内按 B 收报<br>G 搜寻或交接　·　H 灭火或修灯<br>靠近队友按住 Y 包扎</p>
        </div>
        <div class="fig">${receiver}车载电台<strong></strong></div>
        <div class="receive">友军通报<div class="strips" aria-hidden="true"></div><b></b></div>
        <div class="log"></div>
        <div class="noData">${antenna}尚未收到通报</div>
        <div class="order">${info}<span></span></div>
      </div>
      <div class="keys">${legend}</div>
    </div>`;
  const find=q=>el.querySelector(q),canvas=find('canvas'),log=find('.log'),strips=find('.strips');
  const rows=stations.map(u=>{
    const row=document.createElement('div');
    row.innerHTML='<span>'+channel(u.id)+'</span><span></span><span></span><span></span>';
    log.append(row);strips.append(document.createElement('span'));
    return row;
  });
  document.body.append(el);
  el.onclick=()=>closeCallback();
  let last='';
  function paint(s){
    if(el.hidden)return;
    const i=s.intel,p=i.support,o=s.outdoor,alert=warning(s);
    const m=s.range?.mission,run=s.range?.run;
    const status=run?reportStatus(s):null;
    const team=s.mates?.map(p=>p.external&&p.outdoor?[p.hp>0,Math.round(p.outdoor.x*3),Math.round(p.outdoor.z*3)]:null);
    const key=[m?.a,m?.b,status,run?.known,run?.trail.length,team,!!s.range,s.range?.street,s.range?.goalReached,s.x,s.z,s.yaw,s.external,o?.x,o?.z,o?.yaw,s.channel,s.radio,alert,
      i.known.join(','),i.listen>0,i.pending,p?.id,p?.arrived,Math.ceil(p?.eta),Math.round(p?.x*3),Math.round(p?.z*3)].join('|');
    if(last===key)return;
    last=key;
    drawMap(canvas,s);
    find('.name').textContent=s.range?.street?'国王大道':s.range?'射击场':'战地态势图';
    el.classList.toggle('street',!!s.range?.street);
    canvas.setAttribute('aria-label',s.range?.street?'国王大道路线图':'电台情报地图');
    el.classList.toggle('escape',!!run);
    if(run){
      find('.journey strong').textContent=status[0];
      find('.reportName').textContent=status[1];
      find('.reportBody').textContent=status[2];
      find('.stock').textContent=status[3];
      if(s.multiplayer)find('.escapeTips').textContent=signalAt(s)>=0?
        '电台已连接  /  1 敌情　2 补给　3 救护　4 撤回。按数字键向车组发报。':'靠近黄旗天线后按 B 收报，打开地图按 1–4 向车组发报。';
      else find('.escapeTips').textContent='黄旗天线 15 米内按 B 收报。G 搬运或交接，H 灭火或修灯。';
    }
    find('.fig').classList.toggle('off',!s.radio);
    find('.fig strong').textContent=s.radio?'CH '+channel(s.channel):'已关闭';
    find('.receive b').textContent=i.known.length+' / '+stations.length;
    find('.foot').hidden=!s.external;
    find('.alert').hidden=!alert;
    find('.alert strong').textContent=alert;
    log.hidden=!i.known.length;
    find('.noData').hidden=!!i.known.length;
    for(const u of stations){
      const row=rows[u.id],known=i.known.includes(u.id),active=s.radio&&s.channel===u.id;
      strips.children[u.id].className=known?'on':active?'listening':'';
      row.hidden=!known;
      row.className=active?'tuned':'';
      if(!known)continue;
      row.children[1].textContent=u.name+'班';
      row.children[2].textContent=sectorName(s,u);
      row.children[3].textContent=stationRange(s,u)+' m';
    }
    find('.order').classList.toggle('support',!!p);
    find('.order span').textContent=logText(s);
  }
  function open(s){
    // The HUD keycap is updated by settings, including restored WebView2 bindings.
    const cap=document.querySelector('#mapKey kbd')?.textContent||'M';
    find('.return kbd').textContent=cap;
    el.setAttribute('aria-label','战地态势图，按 '+cap+' 返回');
    el.hidden=false;last='';paint(s);
  }
  return {open,close(){el.hidden=true;},paint};
}
