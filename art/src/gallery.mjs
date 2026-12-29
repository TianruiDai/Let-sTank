// Build a self-contained turntable from the exact same assets as the game.
// Run "npm ci" in demo/solo, then "node art/src/gallery.mjs" from the repository.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const here=dirname(fileURLToPath(import.meta.url)),art=resolve(here,'..'),solo=resolve(art,'../demo/solo');
const {build}=createRequire(resolve(solo,'package.json'))('esbuild');
const assets={};
for(const id of ['sherman','cabin','crew','hands','guns','opposition','oasis']){
  try{assets[id]=(await readFile(resolve(art,'runtime',id+'.glb.gz'))).toString('base64');}
  catch(error){if(error.code!=='ENOENT')throw error;console.warn('Omitting missing asset:',id);}
}
if(!Object.keys(assets).length)throw Error('No GLB assets in art/runtime');

function gallery(){
  const el=id=>document.getElementById(id);
  const canvas=el('objects'),room=el('stage');
  const families={
    sherman:['雨燕号','M4A3  /  SHERMAN',[-1.32,.55,-1],
      [['标准型','stock'],['强化火力','heavy']]],
    cabin:['车舱设备','INTERIOR  /  STATIONS',[.9,1.75,-1],
      [['剖视','cut'],['完整舱体','all'],['驾驶台','drive'],['无线电','radio'],['炮尾','breech'],['车载机枪','mg'],['弹架','ammo'],['工具与燃油','tools']]],
    crew:['坦克兵','CREW  /  EXPRESSIONS',[.38,.13,1],
      [['敬礼','salute'],['大笑','happy'],['生气','angry'],['吃惊','shock'],['哭泣','sad'],['点赞','wink'],['静立','neutral']]],
    hands:['双手与手套','GLOVES  /  GRIP RIG',[.47,1.65,-.8],
      [['连续动作','all'],['张开',2],['指向',3],['托弹',5],['握持',6],['手枪',7],['步枪',9],['驾驶',12],['机枪',13],['扣扳机',14]]],
    guns:['枪械','ARMOURY  /  FIELD KIT',[-1,.22,.24],
      [['全部','all'],['M1911','M1911'],['沙漠之鹰','Eagle'],['汤普森','Thompson'],['栓动狙击枪','Scout']]],
    opposition:['敌军与载具','OPPOSITION  /  AXIS',[.9,.4,1],
      [['坦克','tank'],['战机','plane'],['步兵','rifle'],['狙击手','sniper'],['机枪手','gunner']]],
    oasis:['建筑与补给','OASIS  /  PROPS',[1,.67,1.37],
      [['民居','house'],['哨塔','tower'],['帐篷','tent'],['土墙','wall'],['沙袋','sandbags'],['木箱','crate'],['油桶','drum'],['补给堆','cache']]]
  };
  const ids=Object.keys(families).filter(id=>assets[id]);
  const loader=new GLTFLoader(),models=new Map(),scene=new T.Scene();
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  const cam=new T.PerspectiveCamera(32,1,.005,500);
  const controls=new OrbitControls(cam,canvas);
  controls.autoRotateSpeed=1.15;
  controls.enableDamping=true;controls.dampingFactor=.1;
  controls.zoomToCursor=true;
  const rig=new T.Group();
  scene.add(rig,new T.HemisphereLight(0xfff9ea,0xa7b3c5,2.06));
  const key=new T.DirectionalLight(0xffe0ac,2.05),rim=new T.DirectionalLight(0xffcf84,2.14);
  key.position.set(-2,4,-2);rim.position.set(1.9,2,2);
  const fill=new T.DirectionalLight(0xc9e3fe,.81);
  scene.add(key,rim,fill);
  const shadow=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'varying vec2 p;void main(){float d=length(p);gl_FragColor=vec4(.006,.043,.031,.69*(1.-smoothstep(.05,1.,d)));}'
  }));
  shadow.rotation.x=-Math.PI/2;scene.add(shadow);
  let sequence=0,category,selected,index,model,mixer,last=0,playing=false,dirty=true;
  const visible=new T.Box3(),center=new T.Vector3(),size=new T.Vector3();
  const direction=new T.Vector3(),temp=new T.Vector3(),point=new T.Vector3();
  const meshBounds=obj=>{
    if(obj.isSkinnedMesh)obj.computeBoundingBox();
    else if(!obj.geometry.boundingBox)obj.geometry.computeBoundingBox();
    return (obj.boundingBox||obj.geometry.boundingBox);
  };
  function calculate(){
    rig.position.set(0,0,0);scene.updateMatrixWorld(true);visible.makeEmpty();
    const bounds=new T.Box3();
    rig.traverseVisible(o=>{if(o.isMesh)visible.union(bounds.copy(meshBounds(o)).applyMatrix4(o.matrixWorld));});
    if(visible.isEmpty())throw Error('Empty category '+category+'/'+selected);
    visible.getSize(size);visible.getCenter(center);rig.position.copy(center).multiplyScalar(-1);
    shadow.scale.set(Math.max(size.x*.79,size.y*.28),Math.max(size.z*.8,size.y*.25),1);
    shadow.position.y=-size.y*.508;
    shadow.visible=!['guns','hands','cabin'].includes(category)&&selected!=='plane';
    rig.updateMatrixWorld(true);
  }
  function reset(){
    if(!model)return;
    direction.fromArray(families[category][2]).normalize();
    if(category==='opposition'&&selected==='plane')direction.set(-1,.62,1.2).normalize();
    if(category==='opposition'&&!['plane','tank'].includes(selected))direction.set(.48,.13,1).normalize();
    if(category==='cabin'){
      const view={radio:[-.34,.29,-1],ammo:[1,.27,.32],tools:[.26,.4,-1],drive:[.48,.56,.93],mg:[-.45,.48,1],breech:[.56,.37,1]};
      if(view[selected])direction.fromArray(view[selected]).normalize();
    }
    const span=Math.max(.001,size.x,size.y,size.z),halfY=Math.tan(cam.fov*Math.PI/360),halfX=halfY*cam.aspect;
    controls.target.set(0,0,0);cam.position.copy(direction);cam.lookAt(controls.target);cam.updateMatrixWorld();
    const inv=cam.quaternion.clone().invert();
    let distance=0;
    // Fit the visible silhouette instead of an inflated, world-aligned diagonal.
    rig.traverseVisible(o=>{
      if(!o.isMesh)return;
      const pos=o.geometry.attributes.position,m=o.matrixWorld;
      if(o.isSkinnedMesh)o.skeleton.update();
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i);
        if(o.isSkinnedMesh)o.applyBoneTransform(i,point);
        temp.copy(point).applyMatrix4(m).applyQuaternion(inv);
        distance=Math.max(distance,temp.z+Math.max(Math.abs(temp.x)/halfX,Math.abs(temp.y)/halfY));
      }
    });
    distance*=category==='crew'||category==='hands'?1.24:1.16;
    cam.position.copy(direction).multiplyScalar(distance);
    cam.near=span*.001;cam.far=distance*32;cam.updateProjectionMatrix();
    controls.minDistance=span*.06;controls.maxDistance=distance*6;
    controls.update();dirty=true;
  }
  function resize(){
    const {width,height}=room.getBoundingClientRect();
    renderer.setSize(Math.max(width,1),Math.max(height,1),false);
    cam.aspect=Math.max(width,1)/Math.max(height,1);cam.updateProjectionMatrix();reset();
  }
  new ResizeObserver(resize).observe(room);
  function draw(now){
    const dt=Math.min(.07,(now-last)*.001);last=now;
    if(playing&&mixer){mixer.update(dt);dirty=true;}
    controls.update(dt);
    if(dirty){fill.position.copy(cam.position);renderer.render(scene,cam);dirty=false;}
    requestAnimationFrame(draw);
  }
  controls.addEventListener('change',()=>{dirty=true;});
  function showCabin(name){
    // AP and HE variants share the slot. Match the alternating ready rack in play.
    if(/_slot[02]_2$|_slot[13]_1$/.test(name))return false;
    if(selected==='all')return true;
    if(selected==='cut')return !/Castturret|Hull|Swiftinsignia|_hatch_/.test(name);
    const filter={drive:/_(drive|left|right|brake|forward|ignition)_/,radio:/_(radio|mic|power|channel)_/,
      breech:/_fixed_0$|_(gun|breech|traverse|fire|scope|elevate)_/,mg:/_(mg|trigger|belt)_/,ammo:/_(rack|slot\d+)_/,tools:/_(tools|wrench|canRack|canA|canB|filler)_/};
    return filter[selected]?.test(name);
  }
  function mark(button,state){button.setAttribute('aria-pressed',String(state));}
  function playback(value){
    playing=value;mark(el('play'),playing);
    el('play').setAttribute('aria-label',playing?'暂停动作':'播放动作');
    el('play').title=playing?'暂停动作':'播放动作';
  }
  function show(i){
    const options=families[category][3];
    index=(i+options.length)%options.length;
    selected=options[index][1];
    [...el('picks').children].forEach((b,j)=>mark(b,index===j));
    if(!model)return;
    const {scene:mesh,animations:clips}=model;
    for(const o of mesh.children){
      if(category==='guns')o.visible=selected==='all'||o.name===selected;
      if(category==='opposition')o.visible=o.name.startsWith('Axis_'+selected+'_');
      if(category==='oasis')o.visible=o.name===selected;
      if(category==='cabin')o.visible=showCabin(o.name);
    }
    if(category==='sherman'){
      mesh.traverse(o=>{
        if(['HeavyMG','LongGun'].includes(o.name))o.visible=selected==='heavy';
        if(['BowGun','Cannon'].includes(o.name))o.visible=selected!=='heavy';
      });
    }
    if(mixer)mixer.stopAllAction();
    mixer=null;
    let active=category==='crew'?clips.filter(c=>c.name===selected):clips;
    if(active.length){
      mixer=new T.AnimationMixer(mesh);
      for(const clip of active)mixer.clipAction(clip).reset().play();
      mixer.setTime(category==='hands'&&selected!=='all'?selected*.5:0);
    }
    const loop=!!mixer&&(category!=='hands'||selected==='all');
    el('play').hidden=!loop;playback(loop);
    calculate();reset();dirty=true;
  }
  function button(parent,label,click){
    const b=document.createElement('button');b.innerHTML=label;b.onclick=click;parent.append(b);return b;
  }
  async function choose(n){
    const id=ids[(n+ids.length)%ids.length],serial=++sequence;
    if(mixer)mixer.stopAllAction();
    category=id;index=0;model=null;rig.clear();shadow.visible=false;dirty=true;playback(false);mixer=null;
    el('play').hidden=true;
    const [name,subtitle,,options]=families[id];
    el('title').textContent=name;el('sub').textContent=subtitle;
    [...el('rail').children].forEach((b,i)=>mark(b,ids[i]===id));
    el('picks').replaceChildren();
    options.forEach(([label],i)=>button(el('picks'),label,()=>show(i)));
    el('notice').hidden=false;el('notice').textContent='正在打开模型…';
    try{
      if(!models.has(id)){
        const bytes=Uint8Array.from(atob(assets[id]),c=>c.charCodeAt(0));
        const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        const result=await loader.parseAsync(raw,'');
        models.set(id,result);
      }
      if(serial!==sequence)return;
      model=models.get(id);rig.add(model.scene);
      show(index);el('notice').hidden=true;
    }catch(e){
      console.error(e);if(serial===sequence)el('notice').textContent='模型载入失败，请使用新版桌面浏览器';
    }
  }
  ids.forEach((id,n)=>button(el('rail'),'<span>0'+(n+1)+'</span>'+families[id][0]+'<i>›</i>',()=>choose(n)));
  el('spin').onclick=()=>{controls.autoRotate=!controls.autoRotate;mark(el('spin'),controls.autoRotate);};
  el('play').onclick=()=>playback(!playing);
  el('reset').onclick=()=>{controls.autoRotate=false;mark(el('spin'),false);reset();};
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='ArrowLeft'||e.code==='ArrowRight')show(index+(e.code==='ArrowLeft'?-1:1));
    else if(e.code==='ArrowUp'||e.code==='ArrowDown')choose(ids.indexOf(category)+(e.code==='ArrowUp'?-1:1));
    else if(e.code==='KeyR')el('reset').click();
    else return;
    e.preventDefault();
  });
  resize();requestAnimationFrame(draw);choose(0);
}
const source=`import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const assets=${JSON.stringify(assets)};
try{(${gallery.toString()})();}catch(error){console.error(error);document.getElementById("notice").textContent="无法启动展台，请启用浏览器硬件加速并使用支持 WebGL 2 的浏览器";}`;
const game=await build({stdin:{contents:source,resolveDir:solo},bundle:true,platform:'browser',target:'es2020',
  format:'iife',minify:true,write:false,legalComments:'none'});
const license=await readFile(resolve(solo,'node_modules/three/LICENSE'),'utf8');
const html=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>雨燕号 · 三维模型展台 | Let's Tank</title>
<style>
:root{color-scheme:dark;--gold:#ffcb72;--paper:#fff1d4;--soft:#a2beb3;--edge:clamp(18px,3.2vmin,52px)}
*{box-sizing:border-box}body{margin:0;overflow:hidden;font:600 clamp(13px,1.84vmin,23px)/1.45 system-ui,"Microsoft YaHei",sans-serif;
 background:#142c2b;color:var(--paper);user-select:none;display:grid;height:100vh;height:100dvh;grid-template-columns:clamp(184px,19vw,320px) 1fr}
[hidden]{display:none!important}
button{cursor:pointer;font:inherit;background:none;color:inherit;border:0;letter-spacing:.04em;transition:color .14s,background .14s,border-color .14s}
button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
aside{background:linear-gradient(165deg,#192e2c,#0d2020);border-right:1px solid #f8e2af24;
 display:flex;flex-direction:column;padding:var(--edge) 1.13em;gap:clamp(10px,6.2vh,100px);min-height:0}
.brand{padding-left:.8em}h1{font:italic 1000 clamp(19px,2.15vw,37px)/1.22 Arial,sans-serif;letter-spacing:-.055em;
 margin:0 0 .24em;white-space:nowrap}h1 span{color:var(--gold)}h1 b{font-size:.65em;vertical-align:top;font-style:normal}
.brand small{font-weight:700;font-size:.84em;letter-spacing:.27em;color:var(--soft)}
#rail{display:flex;flex-direction:column;gap:clamp(4px,.95vh,20px);overflow:auto;padding:3px;scrollbar-width:thin}
#rail button{display:flex;align-items:center;gap:1.12em;text-align:left;padding:.08em 1.12em;min-height:clamp(39px,6.12vh,84px);
 border:1px solid transparent;border-radius:.5em;font-weight:800;white-space:nowrap;color:#d3e0d7}
#rail span{font:700 .81em monospace;opacity:.56}#rail i{font:400 1.5em Arial;margin-left:auto;opacity:0}
#rail button:hover:not([aria-pressed=true]){background:#37554b}#rail [aria-pressed=true]{background:#ffc86b;color:#112e27;border-color:#ffde92}
#rail [aria-pressed=true] i{opacity:1}aside footer{
 margin:auto .8em 0;padding:.94em 0 .28em;border-top:1px solid #819c8959;
 color:#90aaa0;font:600 .77em monospace;letter-spacing:.11em}
main{position:relative;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:.3em;
 background:radial-gradient(ellipse at 54% 41%,#4b6e62,#1f3f3b 54%,#0e2222);
 padding:var(--edge) calc(var(--edge) * 1.2) max(1em,2.55vh);min-height:0;min-width:0}
main:before{content:"";position:absolute;inset:0;pointer-events:none;
 background:radial-gradient(circle,#faffea30 1px,transparent 1.45px) 50% / 24px 24px;
 mask-image:linear-gradient(150deg,#0005 10%,transparent 50%,#0007)}
header{display:flex;align-items:center;justify-content:space-between;gap:1em;position:relative}
header small{font:750 .84em monospace;letter-spacing:.19em;color:#ffd589}h2{margin:.14em 0 0;font-size:1.89em;letter-spacing:.04em}
header nav{display:flex;align-items:center;gap:.62em}
header button{border:1px solid #cae7d04f;border-radius:50%;width:2.88em;height:2.88em;display:grid;place-items:center;background:#0f292760}
header button svg{stroke:currentColor;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round;width:1.4em;height:1.4em}
header button:hover,#picks button:hover:not([aria-pressed=true]){background:#477065}
header button[aria-pressed=true]{color:var(--gold);border-color:#fad281b8;background:#233b36}
#play[aria-pressed=true] .play,#play[aria-pressed=false] .pause{display:none}
#stage{position:relative;min-width:0;min-height:0}
#objects{position:absolute;width:100%;height:100%;inset:0;cursor:grab;touch-action:none}
#objects:active{cursor:grabbing}
#notice{position:absolute;inset:0;display:grid;place-items:center;background:#182f2c85;color:var(--paper)}
main footer{display:flex;align-items:center;flex-direction:column;gap:1.05em;position:relative}
#picks{border:1px solid #f7dfab42;background:#0c211fb0;display:flex;align-items:center;justify-content:center;gap:.35em;
 padding:.36em;border-radius:.72em;box-shadow:0 .4em 1em #0c17152e;flex-wrap:wrap}
#picks button{display:flex;align-items:center;justify-content:center;font-size:.94em;border-radius:.42em;padding:.59em 1.25em;white-space:nowrap}
#picks [aria-pressed=true]{background:#ffcf78;color:#172d27;font-weight:800}
main footer small{font-size:.81em;font-weight:500;color:#b4cfc4;letter-spacing:.055em}
@media(max-width:950px){#picks button{padding:.5em .88em}}
@media(max-height:590px){aside{gap:1.25em}aside footer,main footer small{display:none}h2{font-size:1.5em}main{padding:14px 20px}}
@media(max-width:740px){
 body{grid-template-columns:1fr;grid-template-rows:auto 1fr}
 aside{padding:1em 12px .38em;gap:.5em}
 .brand{display:flex;align-items:center;justify-content:space-between;padding:0 .5em}
 #rail{flex-direction:row;flex-wrap:wrap;gap:.15em;justify-content:center}
 #rail button{min-height:2.38em;padding:.3em .71em;font-size:.88em}
 #rail span,#rail i,aside footer{display:none}
 main{padding:1.12em .94em}
 header small{font-size:.72em;letter-spacing:.07em}h2{font-size:1.5em}
 #picks{gap:.17em}#picks button{font-size:.89em;padding:.55em .78em}
 header button{width:2.58em;height:2.58em}
}
@media(max-height:430px) and (max-width:740px){.brand,header small{display:none}aside{padding-top:5px}main{padding:6px 12px}}
</style></head>
<body>
<aside><div class="brand"><h1>LET'S <span>TANK <b>★</b></span></h1><small>三维模型展台</small></div>
<nav id="rail" aria-label="模型类别"></nav>
<footer>RAIN SWIFT　/　M4A3</footer></aside>
<main>
<header><div><small id="sub"></small><h2 id="title"></h2></div>
<nav aria-label="视图控制">
<button id="play" aria-label="播放动作" hidden><svg viewBox="0 0 24 24"><path class="pause" d="M8 5v14M16 5v14" stroke-width="3"/><path class="play" d="M7 4l13 8-13 8z"/></svg></button>
<button id="spin" aria-pressed="false" aria-label="自动旋转" title="自动旋转"><svg viewBox="0 0 24 24"><path d="M6 8C-1 10 0 17 11 17h3m-4-3 4 3-4 3M18 16C25 14 24 7 13 7h-3m4-3-4 3 4 3"/></svg></button>
<button id="reset" aria-label="复位视角" title="复位视角 · R"><svg viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 1.4 7M4 4v6h6"/></svg></button>
</nav></header>
<div id="stage"><canvas id="objects" aria-label="三维模型"></canvas><div id="notice">正在准备展台…</div></div>
<footer><nav id="picks" aria-label="部件与动作"></nav><small>拖动旋转　·　滚轮缩放　·　右键平移　·　R 复位</small></footer>
</main>
<script>${game.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')}</script>
<!-- Three.js\n${license} -->
</body></html>`;
await mkdir(resolve(art,'generated'),{recursive:true});
await writeFile(resolve(art,'generated/Gallery.html'),html);
console.log('Gallery.html',Object.keys(assets),'bytes',Buffer.byteLength(html));
