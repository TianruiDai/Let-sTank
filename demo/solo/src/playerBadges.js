import {member} from './cast.js';
// Pre-rendered from the same rig as the live wheel. No extra WebGL context.
import {canSelect,getCharacter,selectCharacter} from './models.js';
const art=typeof __PLAYER_BADGES__==='undefined'?null:__PLAYER_BADGES__;
export function badges(){return art?.[getCharacter()]?.faces;}
export function characterPicker(onChange){
  if(!art)return;
  const picker=document.getElementById('characterPicker');
  const options=[...picker.querySelectorAll('button[data-character]')];
  const paint=()=>{
    const id=getCharacter(),picture=art[id];
    if(!picture)return;
    for(const b of options)b.setAttribute('aria-pressed',b.dataset.character===id);
    const choice=member(id);
    picker.querySelector('output').textContent=choice.label+'  /  '+choice.look;
    const card=document.getElementById('pauseArtwork');
    card.src=picture.card;
    card.alt=picture.label+'在雨燕号前敬礼';
    document.getElementById('crew').setAttribute('aria-label',picture.label);
  };
  for(const b of options){
    const id=b.dataset.character;
    const available=canSelect(id)&&!!art[id];
    b.disabled=!available;
    if(!available){b.title='角色资源未能加载';continue;}
    b.querySelector('img').src=art[id].faces.idle;
    b.onclick=()=>{
      if(id===getCharacter()||!selectCharacter(id))return;
      paint();onChange(id);
    };
  }
  if(!options.some(b=>!b.disabled))return;
  picker.hidden=false;
  picker.addEventListener('keydown',ev=>{
    if(!['ArrowLeft','ArrowRight'].includes(ev.key))return;
    ev.preventDefault();
    const valid=options.filter(b=>!b.disabled);
    const i=valid.findIndex(b=>b.dataset.character===getCharacter());
    const next=valid[(i+valid.length+(ev.key==='ArrowLeft'?-1:1))%valid.length];
    next?.focus();next?.click();
  });
  document.querySelector('#hangar .unit').hidden=true;
  paint();
}
const images=new Map();
export function drawBadge(canvas,mood,bob,jolt){
  const faces=badges();
  const id=faces[mood]?mood:'idle',key=getCharacter()+'.'+id;
  if(!images.has(key)){
    const image=new Image();
    images.set(key,image);
    image.src=faces[id];
  }
  const face=images.get(key);
  if(!face.naturalWidth)return;
  const g=canvas.getContext('2d');
  g.save();
  g.setTransform(2,0,0,2,0,0);
  g.clearRect(0,0,150,148);
  g.beginPath();g.arc(75,74,65,0,Math.PI*2);
  g.lineWidth=11;g.strokeStyle='#192c50';g.stroke();
  g.lineWidth=4;g.strokeStyle='#fbd485';g.stroke();
  g.clip();g.fillStyle='#47547a';g.fillRect(0,0,150,148);
  g.drawImage(face,0,-1+Math.round(bob-jolt*.3),150,150);
  g.restore();
  return true;
}
