import {rangeGlass} from './rangeGlass.js';
import {northGlass} from './northOptics.js';
import {armed,opticPower,forgeSpread,weaponFov} from './kit.js';

// Eye-space view of the sight at the end of the raise. The reticle is
// independently collimated: recoil can move the housing, never the zero.
const bolt=(x,y,angle)=>'<g transform="translate('+x+' '+y+') rotate('+angle+')"><circle r="9.4" fill="#080909" stroke="#424340"/><circle r="7.2" fill="url(#foSteel)" stroke="#090a0a"/><path fill="#080909" d="M-4-2 0-4 4-2 4 2 0 4-4 2Z"/></g>';
const ticks=Array.from({length:16},(_,i)=>{
  const x=18*(i+1),n=i%2?8:4;
  return 'M'+x+' -'+n+'v'+n*2+'M-'+x+' -'+n+'v'+n*2;
}).join('');
const glass='<svg class="foHood" viewBox="-222 -176 444 352" fill="none">'+
  '<defs><linearGradient id="foSteel" x1=".2" y1="0" x2=".8" y2="1">'+
  '<stop stop-color="#525652"/><stop offset=".16" stop-color="#282d2c"/><stop offset=".56" stop-color="#202320"/><stop offset="1" stop-color="#0e1110"/></linearGradient>'+
  '<linearGradient id="foCoat" x1=".2" y1="0" x2=".65" y2="1"><stop stop-color="#799caa" stop-opacity=".24"/><stop offset=".46" stop-color="#193135" stop-opacity=".04"/><stop offset="1" stop-color="#d49c53" stop-opacity=".13"/></linearGradient></defs>'+
  '<path d="M-214 91V-62Q-214-85-194-106L-154-144Q-140-158-110-158H110Q140-158 154-144L194-106Q214-85 214-62V91L199 125H-199Z M-156 92V-60Q-156-113-103-113H103Q156-113 156-60V92Z" fill-rule="evenodd" fill="url(#foSteel)" stroke="#080b0b" stroke-width="5"/>'+
  '<path d="M-202 84V-61Q-202-84-183-101L-145-137Q-137-145-109-145H108Q135-145 145-137L183-101Q202-84 202-61V84" stroke="#858883" stroke-opacity=".42" stroke-width="2"/>'+
  '<path d="M-157 97V-60Q-157-114-103-114H103Q157-114 157-60V97Z" fill="url(#foCoat)" stroke="#080c0b" stroke-width="13"/>'+
  '<path d="M-149 89V-60Q-149-107-103-107H103Q149-107 149-60V88" stroke="#586465" stroke-width="2"/>'+
  '<path d="M-115 135H115L78 171H52L42 196H-42L-52 171H-78Z" fill="url(#foSteel)" stroke="#080c0b" stroke-width="4"/>'+
  '<path d="M-202 89H-147L-130 79H130L147 89H202V124L181 148H121L106 172H-106L-121 148H-181L-202 124Z" fill="url(#foSteel)" stroke="#0b0d0c" stroke-width="5"/>'+
  '<path d="M-137 98H137M-198 34H-171M171 34H198M-195 39H-174M174 39H195" stroke="#646862" stroke-width="2"/>'+
  '<path d="M-114 113H114L98 146H-98Z" fill="#090b0b" stroke="#363833" stroke-width="3"/>'+
  '<path d="M-73 133V120M-59 129V120M-45 129V120M-31 129V120M-17 129V120M-3 133V120M11 129V120M25 129V120M39 129V120M53 129V120M67 133V120" stroke="#73756b" stroke-width="2"/>'+
  bolt(-178,-77,12)+bolt(178,-77,37)+bolt(-165,115,41)+bolt(165,115,9)+'</svg>';
const reticle='<svg class="foEtch" viewBox="-400 -400 800 800" fill="none" stroke="#111511">'+
  '<g class="foMarks"><path d="M-397 0H-7M7 0H397M0-397V-7M0 7V397" stroke-width="1.55"/>'+
  '<path d="M-397 0H-296M296 0H397M0 296V397" stroke-width="10"/>'+
  '<path d="'+ticks+'" stroke-width="1.7"/><path d="'+ticks+'" transform="rotate(90)" stroke-width="1.7"/>'+
  '<path d="M-18 72H18M-33 144H33M-48 216H48" stroke-width="2"/></g>'+
  '<g class="foAssault"><path d="M-394 47L-155 18 -36 4M394 47L155 18 36 4M0 394V43" stroke-width="2.5"/>'+
  '<path d="M-393 47L-264 31M393 47L264 31M0 394V247" stroke-width="11"/>'+
  '<path d="M-27 11A29 29 0 1 1 27 11M0 22V34M-7 52H7" stroke="#290706" stroke-opacity=".86" stroke-width="6"/><path d="M-27 11A29 29 0 1 1 27 11M0 22V34M-7 52H7" stroke="#ff4935" stroke-width="3"/></g></svg>';
const art=glass+'<div class="foTube"><i class="foDial"></i><i class="foDial foSide"></i><div class="foLens">'+reticle+'</div><span></span></div><i class="foRing"></i><i class="foZero"></i>';
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function paintOptic(el,s){
  if(!el)return;
  const k=s.kit,gun=k.slots[k.active],rifle=gun==='rifle';
  const custom=northGlass[gun]||rangeGlass[gun];
  el.hidden=(!rifle&&gun!=='smg'&&!custom)||!armed(s)||k.aim<.27||!!s.inspection;
  if(el.hidden)return;
  const family=custom?gun:'classic';
  if(el.dataset.lens!==family){
    el.dataset.lens=family;el.innerHTML=custom||art;el.setAttribute('aria-hidden','true');
  }
  const mix=smooth(k.opticBlend||0);
  const tube=rifle||gun==='ak47'||gun==='halo'?1:gun==='smg'?smooth((k.opticBlend-.22)/.56):0;
  const raise=smooth((k.aim-.27)/(rifle?.3:custom?.51:.57));
  const mode=gun==='r99'?(k.r99Dot?'reflex':'holo'):gun==='ak47'?'falcon':
    gun==='forge'?(k.forgeDot?'ember':'spread'):gun==='pulse'||gun==='halo'?gun:rifle?'long':'carbine';
  if(el.dataset.mode!==mode)el.dataset.mode=mode;
  if(custom){
    el.style.setProperty('--mix',mix.toFixed(3));
    el.style.setProperty('--dial',(mix*15).toFixed(2)+'deg');
    if(gun==='forge'){
      // Project the current pellet radius through the same vertical FOV
      // as the world. The ring remains accurate through a partial raise.
      const diameter=100*Math.tan(forgeSpread(k))/Math.tan(weaponFov(k)*Math.PI/360);
      el.style.setProperty('--pattern',diameter.toFixed(4)+'vh');
    }
    if(gun==='pulse'){
      const remaining=String(k.burstLeft||(k.delay>0?0:3));
      if(el.dataset.volley!==remaining)el.dataset.volley=remaining;
    }
    if(gun==='r99'){
      const count=el.querySelector('.nbCount');
      const drill=!!s.range?.drill;
      const digits=drill?'∞':String(k.ammo).padStart(2,'0');
      if(count.textContent!==digits){
        count.textContent=digits;
        el.dataset.low=!drill&&k.ammo<=6?'yes':'no';
        el.style.setProperty('--spent',(drill?0:100*(1-k.ammo/30)).toFixed(1)+'%');
      }
    }
  }
  const text=opticPower(k)+'×',label=el.querySelector('span');
  if(label.textContent!==text)label.textContent=text;
  const style=el.style;
  style.setProperty('--tube',tube.toFixed(3));
  style.setProperty('--raise',raise.toFixed(3));
  style.setProperty('--roll',((s.outdoor?.lean||0)*(custom?-8:8)).toFixed(2)+'deg');
  style.setProperty('--lift',((1-raise)*13-(k.kick||0)*(custom?.34:.85)).toFixed(2)+'vmin');
  style.setProperty('--size',(1-.21*(1-raise)).toFixed(3));
}
