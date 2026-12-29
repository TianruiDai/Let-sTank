import {badges} from './playerBadges.js';
import {createPortrait} from './portrait.js';

export const expressions=[
  ['happy','哈哈大笑'],['salute','敬礼'],['angry','气鼓鼓'],
  ['shock','吓一跳'],['sad','呜呜呜'],['wink','干得漂亮']
];
// Clockwise sectors start at twelve. Keep a dead zone for a clean cancel.
export const sector=(x,y)=>Math.hypot(x,y)<21?-1:
  (Math.round(Math.atan2(x,-y)*3/Math.PI)+6)%6;
const paths={
  happy:'<path d="M19 35q5-10 11 0m10 0q6-10 11 0"/><path fill="#552c24" d="M23 42q12 5 24 0c-3 17-21 17-24 0Z"/><path stroke="#ff8878" d="M31 51q4-2 8 0"/>',
  salute:'<path d="M22 33h5m14 0h5m-16 12q6 4 11-1"/><path fill="#cd843a" d="M46 24l18-10 3 4-10 8 3 6-4 2Z"/>',
  angry:'<path d="M18 28l13 6m8 0 13-6M29 48q6-6 12 0"/><path stroke="#ec5841" d="M49 1v6h6m7 0h5m-6-6v3m-6 11h-6m6 1v6"/>',
  shock:'<g fill="white"><circle cx="25" cy="33" r="7"/><circle cx="45" cy="33" r="7"/></g><path d="M25 33v1m20-1v1"/><ellipse fill="#5c3029" cx="35" cy="49" rx="5" ry="7"/>',
  sad:'<path d="M19 34l10-5m12 0 10 5M28 49q7-6 14 0"/><path stroke="#75d6eb" stroke-width="6" d="M23 37l-4 10m28-10 4 10"/>',
  wink:'<path d="M20 36l9-3-9-4m24 1v5M27 44q8 10 17-2"/><path fill="#ffda62" d="M58 16l3 9 8 3-8 3-3 9-3-9-8-3 8-3Z"/>'
};
const emoji=id=>`<svg viewBox="0 0 70 65" fill="none" stroke="#3c241e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
 <path fill="#79462b" d="M8 44Q0 6 35 6T62 44Z"/>
 <ellipse cx="35" cy="38" rx="26" ry="22" fill="${id==='angry'?'#ff9464':'#ffc066'}"/>
 <path fill="#e56946" stroke="none" d="M12 41a6 4 0 1 1 12 0a6 4 0 1 1-12 0M46 41a6 4 0 1 1 12 0a6 4 0 1 1-12 0"/>
 <path fill="#704328" d="M10 25Q8-2 35 3Q61 1 60 23Q33 15 10 25Z"/>
 <g fill="#8ad5d1"><ellipse cx="24" cy="14" rx="10" ry="8"/><ellipse cx="46" cy="14" rx="10" ry="8"/></g>
 <path stroke="#fff9ce" d="M20 15l4-5m18 5 4-5"/>${paths[id]}</svg>`;
const el=id=>document.getElementById(id);
export function createWheel(s,audio){
  const wheel=el('moodWheel'),disc=el('moodDisc'),preview=el('preview');
  let draw,choice=-1,x=0,y=0,last=-1;
  const tiles=expressions.map(([id,name],i)=>{
    const a=i*Math.PI/3;
    const tile=document.createElement('div');
    tile.innerHTML=(badges()?'<img alt="">':emoji(id))+'<span>'+name+'</span>';
    tile.style.left=50+35.7*Math.sin(a)+'%';tile.style.top=50-35.7*Math.cos(a)+'%';
    el('moods').appendChild(tile);
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d','M-97 -187 A211 211 0 0 1 97 -187 Q105 -183 102 -176 L55 -100 Q51 -93 43 -96 A105 105 0 0 0 -43 -96 Q-51 -93 -55 -100 L-102 -176 Q-105 -183 -97 -187Z');
    path.setAttribute('transform','rotate('+60*i+')');el('slices').appendChild(path);
    return {tile,path};
  });
  function highlight(next){
    choice=next;
    tiles.forEach(({tile,path},i)=>{
      tile.classList.toggle('chosen',i===choice);path.classList.toggle('chosen',i===choice);
    });
    el('needle').hidden=choice<0;
    el('needle').style.transform='rotate('+60*choice+'deg)';
    preview.lastElementChild.textContent=expressions[choice]?.[1]||'选择动作';
    if(choice>=0)audio.play('switch');
  }
  function open(){
    const faces=badges();
    if(faces)tiles.forEach(({tile},i)=>{tile.querySelector('img').src=faces[expressions[i][0]];});
    x=y=0;wheel.hidden=false;preview.className='live';highlight(-1);
  }
  function close(confirm){
    if(wheel.hidden)return;
    wheel.hidden=true;
    if(confirm&&choice>=0){
      s.emote=expressions[choice][0];s.emoteTime=3;audio.play('latch');
    }
  }
  function move(dx,dy,absolute=false){
    if(absolute){
      const rect=disc.getBoundingClientRect();
      x=dx-rect.x-rect.width/2;y=dy-rect.y-rect.height/2;
    }else{
      x+=dx;y+=dy;
      const r=Math.max(1,Math.hypot(x,y)/85);
      x/=r;y/=r;
    }
    const next=sector(x,y);
    if(next!==choice)highlight(next);
  }
  function paint(){
    const live=!wheel.hidden;
    preview.hidden=!live;
    if(!live)return;
    // Lazy portrait renderer. No portrait frame cost during normal movement.
    if(s.time>last&&s.time-last<1/30)return;
    last=s.time;
    draw??=createPortrait(el('portrait'));
    draw(expressions[choice]?.[0]||'idle',s.time);
  }
  return {open,close,move,paint,get active(){return !wheel.hidden;}};
}
