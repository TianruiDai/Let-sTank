import * as T from 'three';
import {makeBird} from './bird.js';
import {getBird,getBirdName,birdName,setBird,birdColors} from './profile.js';
const el=id=>document.getElementById(id);
const all={
  eyes:['圆眼','锐眼','困眼','惊讶'],
  hat:['呆毛','钢盔','棒球帽','礼帽','贝雷帽'],
  outfit:['原羽','战术背心','水手服','飞行夹克']
};
const colors=['奶白','柠檬','薄荷','晴空','香芋','樱粉','靛蓝','青柠','橘子','鸢尾'];
const label={eyes:'眼型',hat:'头饰',outfit:'服装'};
const hex=color=>'#'+color.toString(16).padStart(6,'0');
export function wardrobe(save){
  const host=el('hangar'),edit=el('birdEdit'),input=el('birdCall'),stage=el('birdStage');
  const start=host.querySelector('.operation');
  const state={editing:false,desired:-.31,yaw:-.31,drag:false};
  let draft={...getBird()},model,frame=0,last=-1000;
  const renderer=new T.WebGLRenderer({canvas:stage,alpha:true,antialias:true,powerPreference:'low-power'});
  const camera=new T.PerspectiveCamera(28,1,.1,16),scene=new T.Scene();
  camera.position.set(0,1.14,4.85);camera.lookAt(0,.94,0);
  const light=new T.DirectionalLight(0xfff2dc,2.05);light.position.set(-3,5,3);
  const rim=new T.DirectionalLight(0xffd797,1.6);rim.position.set(2,2,-3);
  scene.add(light,rim,new T.HemisphereLight(0xfff9f4,0xb7b1be,1.78));
  function resize(){
    if(host.hidden)return;
    const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();
    const ratio=Math.min(1.7,devicePixelRatio);
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
  }
  function replace(){
    if(model){scene.remove(model.root);model.dispose?.();}
    model=makeBird(draft,false);scene.add(model.root);
    model.root.rotation.y=state.yaw;
    for(const [id,names] of Object.entries(all))el('bird-'+id).textContent=names[draft[id]];
    for(const [n,b] of Array.from(el('birdSwatches').children).entries())b.setAttribute('aria-pressed',n===draft.color);
    last=-1000;
  }
  function tick(ms){
    frame=0;
    if(host.hidden||document.hidden)return;
    frame=requestAnimationFrame(tick);
    if(ms-last<(state.drag?12:32))return;
    last=ms;
    state.yaw+=(state.desired-state.yaw)*(state.drag?.72:.29);
    model.root.rotation.y=state.yaw;
    model.pose({time:ms*.001,phase:0,armed:false,look:.045*Math.sin(ms*.0009)});
    renderer.render(scene,camera);
  }
  const visible=()=>{
    if(!host.hidden&&!document.hidden&&!frame){
      if(!model)replace();
      resize();frame=requestAnimationFrame(tick);
    }
  };
  new MutationObserver(visible).observe(host,{attributes:true,attributeFilter:['hidden']});
  addEventListener('resize',resize);document.addEventListener('visibilitychange',visible);
  function nameplate(){
    el('birdTitle').textContent=state.editing?birdName(input.value)||'白羽':getBirdName();
    const me=el('birdSelf');
    me.textContent=getBirdName();me.style.setProperty('--plume',hex(birdColors[getBird().color]));
  }
  function show(on){
    state.editing=on;
    host.classList.toggle('editing',on);start.hidden=on;edit.hidden=!on;
    el('birdOpen').hidden=on;host.querySelector('.issueLine').hidden=on;
    draft={...getBird()};input.value=getBirdName();state.desired=-.31;replace();nameplate();
    if(on){input.focus();input.select();}else el('birdOpen').focus();
  }
  function commit(){
    el('nickname').value=getBirdName();
    nameplate();save();
  }
  for(const [n,color] of birdColors.entries()){
    const b=document.createElement('button');b.type='button';
    b.style.setProperty('--swatch',hex(color));b.title=colors[n];b.setAttribute('aria-label',colors[n]);
    b.onclick=()=>{draft.color=n;replace();};el('birdSwatches').append(b);
  }
  for(const [key,values] of Object.entries(all)){
    const row=document.createElement('div');row.className='plumeOption';
    row.innerHTML='<label>'+label[key]+'</label><button type="button" aria-label="上一种'+label[key]+'">‹</button><b id="bird-'+key+'"></b><button type="button" aria-label="下一种'+label[key]+'">›</button>';
    for(const [n,b] of row.querySelectorAll('button').entries())b.onclick=()=>{
      draft[key]=(draft[key]+(n?1:-1)+values.length)%values.length;replace();
    };
    el('birdGear').append(row);
  }
  stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);state.drag=true;state.x=e.clientX;};
  stage.onpointermove=e=>{if(state.drag){state.desired+=(e.clientX-state.x)*.016;state.x=e.clientX;}};
  stage.onlostpointercapture=()=>{state.drag=false;};
  input.oninput=nameplate;
  el('birdOpen').onclick=()=>show(true);
  el('birdCancel').onclick=()=>show(false);
  edit.onsubmit=e=>{
    e.preventDefault();setBird(draft,input.value);commit();show(false);
  };
  addEventListener('keydown',e=>{
    if(state.editing&&e.code==='Escape'&&!e.isComposing){e.preventDefault();show(false);}
  });
  nameplate();visible();
  return {commit,get editing(){return state.editing;}};
}
