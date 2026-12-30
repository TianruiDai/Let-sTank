// Draw in CSS pixels. The WebGL target may be downsampled by adaptive quality.
import {visibleFuel,tankCapacity} from './fuel.js';
import {mgSpread} from './weapons.js';
const deg=Math.PI/180;
const clamp=x=>Math.max(0,Math.min(x,1));
const angle=x=>(Math.round(x/deg)>0?'+':'')+Math.round(x/deg)+'°';
export const aimRadius=(height,zoom,heat)=>height*.5*Math.tan(mgSpread(heat))/Math.tan((zoom?14:34)*deg);
function dial(){
  const ticks=Array.from({length:41},(_,i)=>{
    const major=i%5===0;
    return `<path d="M0 -46v${major?7:3}" transform="rotate(${i*6.5-130})" stroke="${i>=35?'#ffb264':major?'#cbfaff':'#69879b'}" stroke-width="${major?2:1.5}"/>`;
  }).join('');
  return `<svg class="rbDial" viewBox="-56 -56 112 98" fill="none">
    <g transform="rotate(140)"><circle r="51" stroke="#3d5669" stroke-width="4" pathLength="360" stroke-dasharray="260 360"/>
    <circle id="rbSweep" r="51" stroke="currentColor" stroke-width="4" pathLength="360" stroke-dasharray="0 360"/></g>
    ${ticks}<path id="rbVane" d="M-3 -54H3L0 -39Z" fill="#ffb969"/>
    <text id="rbSpeed" x="0" y="8" text-anchor="middle" fill="#fbffff" font-size="40" font-weight="bold">0</text>
    <text x="0" y="25" text-anchor="middle" fill="#a6d4e4" font-size="11" letter-spacing="1.2">KM/H</text></svg>`;
}
const meter=id=>`<div class="rbMeter"><i id="${id}"></i></div>`;
function positionGauge(){
  return `<svg class="rbPivot" viewBox="-40 -42 80 74" fill="none">
    <path d="M-32.6 -15.2A36 36 0 0 1 32.6 -15.2" stroke="#395166" stroke-width="6"/>
    ${Array.from({length:11},(_,i)=>`<path d="M0 -39v${i%5?3:7}" stroke="${i%5?'#a3c9dc':'#ffb969'}" stroke-width="1.6" transform="rotate(${i*13-65})"/>`).join('')}
    <path d="M-12 -16H12V26H-12Z" fill="#54768d"/>
    <rect x="-20" y="-17" width="6" height="44" rx="3" fill="#a7baca"/>
    <rect x="14" y="-17" width="6" height="44" rx="3" fill="#a7baca"/>
    <circle r="9" cy="9" stroke="#daedf4" stroke-width="2"/>
    <path id="rbTraverse" d="M0 -40 5 -28 2 -28 2 1H-2V-28H-5Z" fill="currentColor"/>
  </svg>`;
}
export function instruments(s){
  const layer=document.createElement('div');
  layer.id='rbConsole';layer.hidden=true;
  layer.innerHTML=`
    <div class="rbStation" id="rbDriver">
      <section class="rbPod rbPort">${dial()}<div class="rbStack">
        <div class="rbCap"><strong id="rbEngine"></strong><b id="rbGear"></b></div>
        <div class="rbData"><span id="rbRpm"></span> RPM</div>${meter('rbMotor')}
      </div></section>
      <section class="rbPod rbStarboard"><div class="rbStack">
        <div class="rbCap"><span>燃油</span><span class="rbData"><b id="rbLitres"></b> L</span></div>${meter('rbFuel')}
        <div class="rbCap rbSteer" aria-label="转向指示"><span>‹</span><span class="rbData" id="rbTurn"></span><span>›</span></div>
        <div class="rbTrack"><i id="rbMarker"></i></div>
      </div></section>
    </div>
    <div class="rbStation" id="rbGunner">
      <div id="rbRing"><i></i><i></i><i></i><i></i></div>
      <svg id="rbCross" viewBox="-100 -100 200 200" fill="none">
        <g stroke="currentColor" stroke-linecap="round" stroke-width="1.5">
          <path d="M-88 0h29m118 0h29M0 59v16M0 -59v-16"/>
          <path d="M-70 -5v10M70 -5v10M-81 -3v6M81 -3v6M-5 67H5"/>
          <path opacity=".87" d="M-54 -19a58 58 0 0 1 35 -35m38 0a58 58 0 0 1 35 35m0 38a58 58 0 0 1-35 35m-38 0a58 58 0 0 1-35 -35"/>
        </g>
        <circle r="2.8" fill="#ffb346" stroke="#172636" stroke-width="1.1"/>
      </svg>
      <section class="rbPod rbPort"><div class="rbStack">
        <div class="rbCap">车首机枪 <b id="rbBeltState"></b></div>
        <div class="rbAmmo"><b id="rbRounds"></b> / 100 <svg viewBox="0 0 32 20" fill="currentColor">${[2,11,20].map(x=>`<path transform="translate(${x} 0)" d="M0 16V6L3 0 6 6V16ZM0 17H6V19H0Z"/>`).join('')}</svg></div>
        ${meter('rbFeed')}
      </div></section>
      <section class="rbPod rbStarboard">${positionGauge()}<div class="rbStack">
        <div class="rbCap">视场 <b id="rbFov"></b></div>
        <div class="rbData rbAngles"><span id="rbYaw"></span> / <span id="rbPitch"></span></div>
        <div class="rbCap">热度</div>${meter('rbHeat')}
      </div></section>
    </div>
`;
  const game=document.getElementById('game');
  game.querySelector('header').before(layer);
  const nodes=Object.fromEntries([...layer.querySelectorAll('[id]')].map(n=>[n.id,n]));
  const label=(k,t)=>{t=String(t);if(nodes[k].textContent!==t)nodes[k].textContent=t;};
  const fill=(k,x)=>nodes[k].style.width=100*clamp(x)+'%';
  const turn=(k,theta)=>nodes[k].setAttribute('transform','rotate('+theta.toFixed(2)+')');
  let station=-1;
  function update(){
    const active=s.seat===1||s.seat===2?s.seat:0;
    if(station!==active){
      station=active;layer.hidden=!station;
      nodes.rbDriver.hidden=station!==1;nodes.rbGunner.hidden=station!==2;
      if(station!==1){label('rbLitres','');fill('rbFuel',0);}
    }
    if(!station)return;
    if(station===1){
      const fuel=visibleFuel(s),speed=Math.abs(s.speed)*3.6,rpm=clamp(s.rpm/3000);
      const forward=speed>.5?s.speed:s.throttle;
      label('rbGear',s.brake&&s.engine?'制动':forward<0?'R':forward>0?'D':'N');
      label('rbEngine',s.damage.engine?'发动机损坏':!fuel?'燃油耗尽':s.engine?'运行中':'已熄火');
      nodes.rbEngine.classList.toggle('warn',!s.engine||s.damage.engine);
      label('rbSpeed',Math.round(speed));label('rbRpm',Math.round(s.rpm));fill('rbMotor',rpm);
      nodes.rbSweep.setAttribute('stroke-dasharray',Math.round(260*clamp(speed/50))+' 360');
      turn('rbVane',260*clamp(speed/50)-130);
      label('rbLitres',fuel===null?'—':fuel.toFixed(1));
      nodes.rbFuel.closest('section').classList.toggle('warn',fuel<=15);
      fill('rbFuel',fuel/tankCapacity);
      label('rbTurn',s.steer<0?'左转':s.steer>0?'右转':'·');
      nodes.rbMarker.style.left=50+s.steer*46+'%';
    }else{
      const heat=s.kick.heat,empty=!!s.damage.mg||s.belt<20;
      const edge=Math.abs(s.lookX)>64*deg||s.lookY>35*deg||s.lookY< -27*deg;
      const warn=empty||s.mgReload>0;
      label('rbRounds',s.belt);fill('rbFeed',s.mgReload?1-s.mgReload/1.4:s.belt/100);
      label('rbBeltState',s.damage.mg?'损坏':s.mgReload?'换带 '+s.mgReload.toFixed(1)+' s':s.belt<20?'余弹低':'');
      nodes.rbRounds.closest('section').classList.toggle('warn',warn);
      label('rbYaw',angle(s.lookX));label('rbPitch',angle(s.lookY));
      label('rbFov',s.zoom?'28°':'68°');turn('rbTraverse',s.lookX/deg);
      nodes.rbYaw.closest('section').classList.toggle('warn',edge);
      fill('rbHeat',heat);nodes.rbHeat.classList.toggle('warn',heat>.65);
      nodes.rbRing.classList.toggle('warn',warn||heat>.65);
      const radius=aimRadius(innerHeight,s.zoom,heat);
      // Always leave room for a visible dot when the cone is sub-pixel.
      nodes.rbRing.style.setProperty('--radius',Math.max(7,radius).toFixed(1)+'px');
    }
  }
  return {update};
}
