import * as T from 'three';
import {makeLongArm} from '../src/longarm.js';
import {celFinish} from '../src/flockArt.js';
import {createKit,weaponFov,stepSight,toggleOptic,gunTitles,gunModels,kitNames,isLongGun,hasOptics} from '../src/kit.js';
import {paintOptic} from '../src/optic.js';
import {createBenchMenu} from '../src/benchMenu.js';
import {starterKit} from '../src/drill.js';
import {makePistol} from '../src/pistol.js';
import {loadModels} from '../src/models.js';

async function boot(){
await loadModels();
const el=id=>document.getElementById(id),cv=el('stage'),scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,12);
const fit=new T.Group(),p=new T.Group();
cam.position.z=3;scene.add(fit);fit.add(p);
celFinish(T.ShaderChunk);
const sun=new T.DirectionalLight(0xfff5eb,1.67),rim=new T.DirectionalLight(0x99edff,1.6);sun.position.set(-1,2,1.5);rim.position.set(1,1,-1);
scene.add(new T.HemisphereLight(0xf3fbff,0x96afc4,1.75),sun,rim);
// Only the presentation text is local. The names and in-game sights
// come from the same modules as the desktop player.
const info={
 pulse:{mark:'01　/　PULSE',ads:183,mode:'三连发',selector:'pulseZoom',
   optics:['1× 全息','2× 分划'],
   notes:['浅紫陶瓷搭配荧光绿线路。三段指示灯对应一轮三连发，适合跟踪近距离移动靶。','放大至 2 倍，收紧中心分划。瞄准中距离靶兵时，在两轮点射之间修正落点。']},
 forge:{mark:'02　/　FORGE',ads:165,mode:'霰弹',selector:'forgeDot',
   optics:['1× 散布环','广角红点'],
   notes:['黑色机匣嵌入熔铜色导槽。橙色开口环标出举镜后的霰弹散布范围。','红点保留更宽的周边视野，便于盯住侧向移动的近距离靶兵。']},
 halo:{mark:'03　/　HALO',ads:232,mode:'半自动',selector:'haloZoom',
   optics:['3× 望远镜','6× 望远镜'],
   notes:['珍珠白外壳配金色饰边。冰蓝色分划便于捕捉中距离移动目标。','切至 6 倍观察远处靶心，利用细刻度估计目标横向位移。']},
 r99:{mark:'04　/　SMG',ads:156,mode:'全自动',selector:'r99Dot',
   optics:['1× 全息','红点'],
   notes:['青色断环便于持续跟枪，靶场镜座显示无限弹药标记。','细框红点保留周边视野，适合近距离追踪。']},
 ak47:{mark:'05　/　ASSAULT RIFLE',ads:214,mode:'全自动',selector:'akZoom',
   optics:['2× 开口环','3× 细十字'],
   notes:['红黑护板和金色饰纹呼应镜框。开口环下方留空，便于观察目标移动。','细十字与侧向刻度露出更多目标细节，适合中远距离短点射。']},
 rifle:{mark:'06　/　BOLT ACTION',ads:272,mode:'栓动',selector:'rifleZoom',
   optics:['8× 望远镜','16× 望远镜'],
   notes:['用十字线对准远处目标。每次射击后会短暂放下瞄具，完成拉栓。','16 倍镜的视野较窄。先在 8 倍镜中找到目标，再切换倍率。']},
 pistol:{mark:'07　/　SIDEARM',ads:169,mode:'半自动',
   optics:['机瞄'],notes:['这把手枪使用机械瞄具。此处仅展示举枪视野，无光学镜可切换。']},
 pistol2:{mark:'08　/　HEAVY PISTOL',ads:196,mode:'半自动',
   optics:['机瞄'],notes:['重型手枪使用机械瞄具。此处仅展示举枪视野，无光学镜可切换。']},
 smg:{mark:'09　/　SMG',ads:214,mode:'全自动',selector:'smgZoom',
   optics:['红点','2× 望远镜'],
   notes:['红点便于迅速跟随左右移动的靶兵。','放大至 2 倍，便于在中距离观察并修正落点。']}
};
const models=Object.fromEntries(Object.keys(info).map(type=>{const gun=isLongGun(type)?makeLongArm(type):makePistol(type);gun.rotation.y=Math.PI/2;const box=new T.Box3().setFromObject(gun);gun.position.sub(box.getCenter(new T.Vector3()));gun.userData.size=box.getSize(new T.Vector3());p.add(gun);return [type,gun]}));
const k=createKit(),s={kit:k,external:true,hp:100,x:0,yaw:0,z:16,outdoor:{x:0,z:-16},range:{drill:{loadout:starterKit.slice()},incoming:[]}};
k.slots=starterKit.slice();k.aiming=true;k.aim=1;
const id=()=>k.slots[k.active];
let renderer,zoom=1,down,animation;
try{renderer=new T.WebGLRenderer({canvas:cv,alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));}catch{el('oops').hidden=false;}
function paint(){renderer?.render(scene,cam)}
function resize(){
 const w=cv.clientWidth,h=cv.clientHeight;
 if(!w||!h||!renderer)return;
 renderer.setSize(w,h,false);cam.left=-w/2;cam.right=w/2;cam.top=h/2;cam.bottom=-h/2;cam.updateProjectionMatrix();
 const size=models[id()].userData.size;
 cam.zoom=Math.min(w*.91/size.x,h*.52/size.y)*zoom;cam.updateProjectionMatrix();paint();
}
function reset(){zoom=1;fit.rotation.set(.13,-.27,-.087,'XYZ');resize()}
el('reset').onclick=cv.ondblclick=reset;
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);down=[e.clientX,e.clientY]};
cv.onpointermove=e=>{if(!down)return;fit.rotation.y+=(e.clientX-down[0])*.010;fit.rotation.x=T.MathUtils.clamp(fit.rotation.x+(e.clientY-down[1])*.010,-1.5,1.5);down=[e.clientX,e.clientY];paint()};
cv.onpointerup=cv.onlostpointercapture=()=>down=null;
cv.onwheel=e=>{e.preventDefault();zoom=T.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.001),.65,2.7);resize()};
const high=()=>!!k[info[id()].selector];
function lens(){
 paintOptic(el('fieldOptic'),s);
 if(id()==='forge'){
  const st=el('fieldOptic').style;st.setProperty('--pattern',parseFloat(st.getPropertyValue('--pattern'))/1.65+'cqh');
 }
 const half=300*Math.tan(weaponFov(k)*Math.PI/360)/Math.tan(76*Math.PI/360);
 el('back').setAttribute('viewBox',[300-half,300-half,2*half,2*half].join(' '));
}
function options(){
 el('low').setAttribute('aria-pressed',!high());el('high').setAttribute('aria-pressed',high());el('desc').textContent=info[id()].notes[+high()]
}
function toggle(){
 if(!toggleOptic(s))return;cancelAnimationFrame(animation);options();
 let then=performance.now();
 function frame(t){stepSight(k,Math.max(0,t-then)*.001);then=t;lens();if(k.opticBlend!==+high())animation=requestAnimationFrame(frame)}
 animation=requestAnimationFrame(frame);
}
function select(i){
 cancelAnimationFrame(animation);k.active=i;for(const [j,m] of Object.entries(models))m.visible=j===id();
 const {mark,ads,mode:swap,optics:[low,upper='']}=info[id()];
 const name=gunTitles[id()],gun=gunModels[id()];
 document.body.className=id();
 document.querySelectorAll('[data-slot]').forEach((b,j)=>{
   const type=k.slots[j];
   b.setAttribute('aria-pressed',j===i);
   b.setAttribute('aria-label',(j+1)+' '+kitNames[type]);
   b.title=kitNames[type];
   b.innerHTML='<kbd>'+(j+1)+'</kbd><b>'+gunTitles[type]+'</b><span>'+gunModels[type]+'</span>';
 });
 document.querySelector('.tabs').hidden=el('zHint').hidden=!hasOptics(id());
 el('lensTitle').textContent=hasOptics(id())?'瞄具对比':'机瞄视野';
 for(const [key,value] of Object.entries({mark,name,gun,low,high:upper,swap}))el(key).textContent=value;
 el('ads').innerHTML=ads+'<span> ms</span>';
 k.opticBlend=+high();lens();options();reset();
}
for(let i=0;i<18;i++){
 const t=(i+.5)/18,x=t*600,y=115+302*t*(1-t)-t*t;
 el('flags').insertAdjacentHTML('beforeend','<path fill="'+['#eb643d','#ffbf42','#38a9a0'][i%3]+'" transform="translate('+x+' '+y+') rotate('+((.5-t)*49)+')" d="M-12 0H12L0 23Z"/>')
}
for(let j=0;j<10;j++){
 const i=j%5,dir=j<5?1:-1,x=300+(52+i*49)*dir,y=340+i*18+(j%2)*17;
 el('runners').insertAdjacentHTML('beforeend','<g transform="translate('+x+' '+y+') scale('+dir+' 1)"><g class="runner" style="--speed:'+(1.3+j*.13)+'s;--delay:-'+j*3.13+'s"><use href="#duck" transform="scale('+(.7+i*.13)+')"/></g></g>');
}
el('pause').onclick=()=>{el('pause').textContent=el('back').classList.toggle('paused')?'继续移动':'暂停移动'};
const menu=createBenchMenu({s,kit:{cancel(){}}},{play(){}},ok=>{if(ok)select(k.active)});
el('bench').onclick=()=>{
 if(!menu.open())return;
 const dlg=el('benchMenu');
 dlg.querySelector('.bmFoot span').textContent='仅用于本页预览';
 dlg.querySelector('[data-action=ok]').textContent='预览组合　→';
};
document.querySelectorAll('[data-slot]').forEach((b,i)=>b.onclick=()=>select(i));
el('low').onclick=()=>high()&&toggle();el('high').onclick=()=>!high()&&toggle();
addEventListener('keydown',e=>{
 if(menu.active){menu.key(e,e.code);return}
 if(e.repeat)return;
 if(e.code==='KeyZ')toggle();
 if(e.code==='KeyG')el('bench').click();
 if(/^Digit[1-4]$/.test(e.code))select(+e.code.at(-1)-1);
 if(e.key==='0')reset()
});
select(0);new ResizeObserver(resize).observe(cv);
if(matchMedia('(prefers-reduced-motion:reduce)').matches)el('pause').click();
}
boot().catch(error=>{
 document.getElementById('oops').hidden=false;
 console.error(error);
});
