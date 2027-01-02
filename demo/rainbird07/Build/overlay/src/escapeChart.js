import {messages} from './escapeMission.js';
// World and chart coordinates coincide. Only the origin is translated.
// No enemy positions, salvage inventories or unexplored roads on the overlay.
import {atlas,riverZ,crossings,land} from './escapeMap.js';
import {streetFoot} from './streetMission.js';
import {stockLine} from './escapeSupply.js';

const gold='#f2be6e',blue='#92d6df',chalk='#faf3e5',jade='#afe5b4',ink='#0f171b';
const tau=Math.PI*2;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const azimuth=(a,b)=>String((360+Math.round(Math.atan2(b.x-a.x,a.z-b.z)*180/Math.PI))%360).padStart(3,'0')+'°';
function disc(g,x,z,r,c){
  g.beginPath();g.arc(x,z,r,0,tau);g.fillStyle=c;g.fill();
}
function stroke(g,c,w,points){
  g.beginPath();for(const [x,z] of points)g.lineTo(x,z);
  g.strokeStyle=c;g.lineWidth=w;g.stroke();
}
function label(g,text,x,z,c,size=21,align='center'){
  g.font='bold '+size+'px Consolas,"Microsoft YaHei",sans-serif';
  g.textAlign=align;g.textBaseline='middle';g.lineJoin='round';
  g.strokeStyle='#0b1216e6';g.lineWidth=6;g.strokeText(text,x,z);
  g.fillStyle=c;g.fillText(text,x,z);
}

let sheet;
// Keep terrain and roads on a separate sheet. Clip the entire composite to the
// union of circles so neither the far bank nor a crossroads leaks through fog.
function terrain(){
  const paper=document.createElement('canvas');
  paper.width=800;paper.height=928;
  const g=paper.getContext('2d');
  g.translate(400,464);
  for(let z=-464;z<464;z+=4)for(let x=-400;x<400;x+=4){
    const h=land(x,z),slope=land(x+4,z+4)-h;
    const value=Math.floor(27+Math.min(9,h*.32)+slope*4);
    g.fillStyle='hsl(91 8% '+value+'%)';g.fillRect(x,z,4,4);
    if(Math.floor(h/4)!==Math.floor((h+slope)/4)){
      g.fillStyle='#beb08b54';g.fillRect(x,z,4,2);
    }
  }
  for(const t of atlas.trees)disc(g,t.x,t.z,t.height*.49,'#233d32b5');
  g.lineCap='round';g.lineJoin='round';
  for(const layer of [0,1])for(const road of atlas.roads)
    stroke(g,layer?'#c2b698':'#161b19',road.width*(layer?.72:.88),road.points);
  const water=[];
  for(let x=-400;x<=400;x+=4)water.push([x,riverZ(x)]);
  stroke(g,'#192e34',36,water);stroke(g,'#58818d',32,water);
  for(const x of crossings){
    const z=riverZ(x);
    if(x===240)g.setLineDash([3,3]);
    stroke(g,x===240?blue:chalk,8,[[x,z-18],[x,z+18]]);
    g.setLineDash([]);
  }
  for(const p of atlas.sites)if(p.kind==='house'||p.kind==='tower'){
    g.save();g.translate(p.x,p.z);g.rotate(-p.angle*Math.PI/180);
    g.fillStyle='#242927';g.fillRect(-3,-2.5,6,5);g.restore();
  }
  return paper;
}
function grid(g){
  for(let i=-400;i<=400;i+=100){
    stroke(g,'#f1e3bc35',1,[[i,-464],[i,464]]);
    stroke(g,'#f1e3bc35',1,[[-400,i],[400,i]]);
    if(i<400)label(g,String.fromCharCode(69+i/100),i+50,-492,'#9faeae');
    label(g,String(5+i/100),-432,i,'#9faeae');
  }
  g.strokeStyle='#9aafac88';g.lineWidth=2;g.strokeRect(-400,-464,800,928);
  label(g,'N',460,-451,chalk,26);
  g.fillStyle=gold;
  g.fill(new Path2D('M460 -428 L477 -375 L460 -386 L443 -375 Z'));
  stroke(g,chalk,4,[[-400,490],[-400,500],[-300,500],[-300,490]]);
  stroke(g,chalk,7,[[-400,497],[-350,497]]);
  label(g,'100 m',-284,498,chalk,21,'left');
}
function marker(g,p,letter,title,tint,side){
  const x=p.x+side*52;
  stroke(g,tint,2,[[p.x,p.z],[x,p.z]]);
  disc(g,p.x,p.z,7,tint);
  disc(g,x,p.z,23,ink);disc(g,x,p.z,20,tint);
  g.font='bold 28px Consolas,sans-serif';g.textAlign='center';g.fillStyle=ink;g.fillText(letter,x,p.z+1);
  label(g,title,x+side*33,p.z,tint,25,side===1?'left':'right');
}
function own(g,x,z,yaw,color,scale=1){
  g.save();g.translate(x,z);g.rotate(yaw);g.scale(scale,scale);
  const arrow=new Path2D('M0 -23 L15 14 L0 8 L-15 14 Z');
  g.lineWidth=6;g.strokeStyle=ink;g.stroke(arrow);
  g.fillStyle=color;g.fill(arrow);g.restore();
}
function plot(canvas,s,player,compact,brief){
  const g=canvas.getContext('2d'),{spawn,goal}=atlas;
  g.save();g.setTransform(canvas.width/1080,0,0,canvas.height/1080,canvas.width*.5,canvas.height*.5);
  g.fillStyle=ink;g.fillRect(-540,-540,1080,1080);
  const {known,trail}=s.range.run;
  const zones=known.map(k=>atlas.signals[k]).filter(Boolean);
  const discs=[...zones,{...player,radius:48},...trail.map(([x,z])=>({x,z,radius:48}))];
  const visible=p=>discs.some(c=>range(p,c)<=c.radius);
  g.save();g.beginPath();g.rect(-400,-464,800,928);g.clip();
  const wash=g.createLinearGradient(0,-464,0,464);
  wash.addColorStop(0,'#28383d');wash.addColorStop(1,'#192629');
  g.fillStyle=wash;g.fillRect(-400,-464,800,928);
  for(let i=-1300;i<400;i+=17)stroke(g,'#acbab517',1,[[i,464],[i+928,-464]]);
  if(brief){
    for(let radius=200;radius<=800;radius+=200){
      g.beginPath();g.arc(spawn.x,spawn.z,radius,0,tau);g.lineWidth=2;g.strokeStyle='#d6c49b55';g.stroke();
      label(g,radius+' m',-66,spawn.z-radius+3,'#b3bfb8',19,'right');
    }
  }
  g.save();g.beginPath();
  for(const {x,z,radius} of discs){g.moveTo(x+radius,z);g.arc(x,z,radius,0,tau);}
  g.clip();g.drawImage(sheet??=terrain(),-400,-464);g.restore();
  g.restore();grid(g);
  if(brief){
    g.setLineDash([10,11]);stroke(g,gold,3,[[spawn.x,spawn.z],[goal.x,goal.z]]);g.setLineDash([]);
    label(g,azimuth(spawn,goal)+'  /  '+Math.round(range(spawn,goal))+' m',82,-22,gold,29,'left');
    label(g,'直线方位',82,15,chalk,22,'left');
    label(g,'待 侦 察',-229,-75,'#b0c1bc',26);
  }
  // Never draw a shortcut through uncharted territory when old samples expire.
  for(let i=1;i<trail.length;i++){
    const [x,z]=trail[i-1],[u,v]=trail[i];
    if(Math.hypot(x-u,z-v)<48)stroke(g,'#a6dde9bb',3,[trail[i-1],trail[i]]);
  }
  if(!compact&&!brief){
    for(const p of atlas.places)if(visible(p)&&range(p,spawn)>40&&range(p,goal)>58&&range(p,s)>37){
      const post=atlas.barriers.some(w=>range(w,p)<6);
      label(g,p.name,p.x,post?p.z-28:p.z,'#e4e1d2',21);
    }
    for(const p of atlas.barriers)if(visible(p)&&s.range.objects.some(o=>o.role==='barrier'&&o.hp&&range(p,o)<5)){
      stroke(g,'#ed8368',6,[[p.x-8,p.z-8],[p.x+8,p.z+8]]);
      stroke(g,'#ed8368',6,[[p.x+8,p.z-8],[p.x-8,p.z+8]]);
    }
  }
  for(const [i,p] of atlas.signals.entries())if(visible(p)){
    const color=known.includes(i)?jade:gold;
    disc(g,p.x,p.z,16,ink);disc(g,p.x,p.z,10,color);disc(g,p.x,p.z,5,ink);
    if(!compact){
      const side=(p.x>210||p.x>-210&&p.x<0)?-1:1;
      const delta=atlas.places.some(t=>Math.abs(t.z-p.z)<30&&Math.abs(t.x-p.x)<150&&side*(t.x-p.x)>0)?28:0;
      label(g,p.name,p.x+side*24,p.z+delta,color,22,side<0?'right':'left');
    }
  }
  marker(g,spawn,'A','铸钟厂',blue,-1);marker(g,goal,'B','北岸撤离点',gold,1);
  if(!brief){
    for(const m of s.mates||[])if(m.external&&m.outdoor){
      const q=streetFoot(s,m);
      if(visible(q)){disc(g,q.x,q.z,10,ink);disc(g,q.x,q.z,7,m.hp?blue:'#ed8368');}
    }
    own(g,s.x,s.z,s.yaw,chalk,compact?1.6:1);
    if(s.external){
      // Offset just the chevron while the scout is next to the hull.
      const d=range(player,s)<25?28:0;
      own(g,player.x+d*Math.sin(player.yaw),player.z-d*Math.cos(player.yaw),player.yaw,jade,.84);
    }
  }
  if(brief)label(g,'800 × 928 m',398,496,blue,22,'right');
  else if(!compact){
    const bearing=String((360+Math.round(s.yaw*180/Math.PI)%360)%360).padStart(3,'0');
    label(g,'车首 '+bearing+'°  /  已收报 '+known.length+' 处',398,496,blue,22,'right');
  }
  g.restore();
}
export function briefChart(canvas){
  const a=atlas.spawn;
  plot(canvas,{...a,range:{run:{known:[],trail:[]}}},a,false,true);
}
export function escapeChart(canvas,s,player,compact){
  plot(canvas,s,player,compact,false);
}
export function reportStatus(s){
  const {known}=s.range.run;
  const p=s.external&&s.outdoor?streetFoot(s,s):s;
  const signal=atlas.signals.find(t=>range(t,p)<=15);
  const m=s.range.run;
  const latest=atlas.signals[s.range.run.report]||atlas.signals[known.at(-1)];
  return [
    s.range.goalReached?'已抵达北岸':s.range.run.failed?'撤离失败':('距撤离点 '+Math.ceil(range(s,atlas.goal))+' m　'+azimuth(s,atlas.goal)),
    latest?(m.operator>=0?'车组 '+(m.operator+1)+'　/　':'总部通报　/　')+latest.name:'首个信号点　/　总邮局',
    (m.call?messages[m.call]+'。':'')+(latest?.intel||(signal?'按 B 联络总部，车组共享区域图。':'从铸钟厂向北约 55 米，留意路西的黄旗天线。靠近至 15 米内按 B 收报。')),
    stockLine(s).replace(/ {2,}/g,'  ').replace(/(机枪 [0-9]+)  /,'$1\n')
  ];
}
