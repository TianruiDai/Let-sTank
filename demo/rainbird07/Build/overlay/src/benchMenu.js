import * as T from 'three';
import {makeLongArm} from './longarm.js';
import {makePistol} from './pistol.js';
import {kitNames,isLongGun,slotCount} from './kit.js';
import {equipDrill,nearBench,starterKit} from './drill.js';

// Side elevations are rendered once from the live meshes. No network assets,
// persistent second WebGL context, or separate thumbnail models to maintain.
const rows=[
  ['pulse','三连发','1× / 2×','#c7acff'],['forge','霰弹','散布环 / 红点','#ffac67'],['halo','精确射手','3× / 6×','#8ae4ff'],
  ['r99','冲锋枪','全息 / 红点','#62efde'],['ak47','突击步枪','2× / 3×','#ff8f71'],['rifle','栓动步枪','8× / 16×','#e6c286'],
  ['pistol','手枪','机瞄','#b0c7dd'],['pistol2','重型手枪','机瞄','#ffd880'],['smg','冲锋枪','红点 / 2×','#acdaa5']
];
const shots=new Map();
function portraits(){
  if(shots.size)return;
  let render;
  try{
    render=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
    render.setSize(480,140,false);
    const stage=new T.Scene(),lens=new T.OrthographicCamera(-12,12,3.5,-3.5,.01,8);
    lens.position.z=2;
    const key=new T.DirectionalLight(0xfff4dd,1.76),fill=new T.HemisphereLight(0xf2fbff,0xadc7e5,2);
    key.position.set(-1,1.4,1.6);stage.add(key,fill);
    for(const [id] of rows){
      const actor=isLongGun(id)?makeLongArm(id):makePistol(id);
      actor.rotation.set(.11,Math.PI/2,-.035,'ZXY');
      const box=new T.Box3().setFromObject(actor),size=box.getSize(new T.Vector3());
      actor.position.sub(box.getCenter(new T.Vector3()));stage.add(actor);
      lens.zoom=Math.min(22/size.x,6.35/size.y);lens.updateProjectionMatrix();
      render.render(stage,lens);
      shots.set(id,render.domElement.toDataURL('image/png'));stage.remove(actor);
    }
  }catch{ /* The text controls still work on devices with a single context. */ }
  finally{render?.dispose();render?.forceContextLoss();}
}
export function createBenchMenu(sim,audio,resume){
  const dialog=document.createElement('dialog');
  dialog.id='benchMenu';dialog.setAttribute('aria-labelledby','rangeTitle');
  document.body.appendChild(dialog);
  let draft,at,held,cease;
  function open(){
    if(!nearBench(sim.s)||dialog.open)return false;
    cease=!!sim.s.range.ceasefire;draft=sim.s.kit.slots.slice();held=at=Math.max(0,sim.s.kit.active);
    dialog.innerHTML='<div class="bmTop"><div><small>NORTHBANK　 /　 09</small><h2 id="rangeTitle">靶场选枪桌</h2></div>'+
      '<span>∞　无限弹药 · 免换弹</span><button data-action="cancel" aria-label="取消">×</button></div>'+
      '<div class="bmCards">'+rows.map(([id,kind,scope,tint])=>
      '<button style="--tint:'+tint+'" data-gun="'+id+'"><b>'+kitNames[id]+'</b><i></i><em></em><span>'+kind+'<small>'+scope+'</small></span></button>').join('')+
      '</div><div class="bmTips"><b>随身装备</b><span>先选格子，再点枪械替换。已装备的枪会与当前格对调。</span></div>'+
      '<div class="bmSlots">'+draft.map((_,i)=>'<button data-pocket="'+i+'"><kbd>'+(i+1)+'</kbd><b></b></button>').join('')+'</div>'+
      '<div class="bmFoot"><button data-action="reset">恢复默认</button><button data-action="cease"></button><span>选枪期间暂停训练</span><button data-action="ok">装备并返回　→</button></div>';
    paint();dialog.showModal();audio.play('clunk');
    requestAnimationFrame(()=>{
      if(!dialog.open)return;
      portraits();
      for(const button of dialog.querySelectorAll('[data-gun]')){
        const src=shots.get(button.dataset.gun);
        if(src)button.querySelector('em').style.backgroundImage='url("'+src+'")';
      }
    });
    return true;
  }
  function paint(){
    const toggle=dialog.querySelector('[data-action=cease]');
    toggle.setAttribute('aria-pressed',cease);toggle.textContent=cease?'敌军停火 · 开':'敌军停火 · 关';
    for(const b of dialog.querySelectorAll('[data-pocket]')){
      const index=Number(b.dataset.pocket);
      b.setAttribute('aria-pressed',index===at);b.querySelector('b').textContent=kitNames[draft[index]];
    }
    for(const b of dialog.querySelectorAll('[data-gun]')){
      const index=draft.indexOf(b.dataset.gun);
      b.setAttribute('aria-pressed',index!==-1);
      b.querySelector('i').textContent=index===-1?'＋':index+1;
    }
  }
  function finish(commit){
    if(commit&&!equipDrill(sim,draft,held))return;
    if(commit&&sim.s.range.ceasefire!==cease){
      const r=sim.s.range;
      r.ceasefire=cease;r.incoming.length=0;r.warning='';r.warningTime=0;
    }
    dialog.close();audio.play(commit?'latch':'switch');resume(commit);
  }
  function select(index){at=held=index;audio.play('switch');paint();}
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  dialog.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    const {action,pocket,gun}=b.dataset;
    if(action==='ok'||action==='cancel')return finish(action==='ok');
    if(action==='cease'){cease=!cease;audio.play('switch');paint();return;}
    if(action==='reset'){draft=starterKit.slice();select(0);return;}
    if(pocket!==undefined)return select(Number(pocket));
    if(gun){
      const previous=draft.indexOf(gun);
      if(previous!==-1)draft[previous]=draft[at];
      draft[at]=gun;held=at;at=(at+1)%slotCount;
      audio.play('latch');paint();
    }
  };
  return {open,get active(){return dialog.open;},key(e,code){
    if(code==='Escape'){e.preventDefault();dialog.close();resume(false,true);return;}
    if(code==='KeyG'||/^Digit[1-4]$/.test(code)){
      e.preventDefault();if(e.repeat)return;
      if(code==='KeyG')finish(true);else select(+code.at(-1)-1);
    }
  }};
}
