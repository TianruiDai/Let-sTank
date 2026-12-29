// Build a self-contained turntable from the exact same assets as the game.
// Run "npm ci" in demo/solo, then "node art/src/gallery.mjs" from the repository.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cast,handId} from '../../demo/solo/src/cast.js';
import {createRequire} from 'node:module';
const here=dirname(fileURLToPath(import.meta.url)),art=resolve(here,'..'),solo=resolve(art,'../demo/solo');
const {build}=createRequire(resolve(solo,'package.json'))('esbuild');
const detail=process.argv.includes('--character');
const assets={},local=detail||process.argv.includes('--local');
for(const id of ['sherman','cabin','crew','hands','guns','opposition','oasis']){
  try{assets[id]=(await readFile(resolve(art,'runtime',id+'.glb.gz'))).toString('base64');}
  catch(error){if(error.code!=='ENOENT')throw error;console.warn('Omitting missing asset:',id);}
}
if(local){
  for(const id of cast.flatMap(c=>[c.id,handId(c.id)]))assets[id==='player'?'crew':id]=(await readFile(resolve(art,'local',id+'.glb.gz'))).toString('base64');
}
if(detail)for(const key of Object.keys(assets))if(['sherman','cabin','guns','opposition','oasis'].includes(key))delete assets[key];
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
      [['敬礼','salute'],['大笑','happy'],['生气','angry'],['吃惊','shock'],['呜呜呜','sad'],['点赞','wink'],['静立','neutral']]],
    hands:['双手与手套','GLOVES  /  GRIP RIG',[.47,1.65,-.8],
      [['连续动作','all'],['张开',2],['指向',3],['托弹',5],['握持',6],['手枪',7],['步枪',9],['驾驶',12],['机枪',13],['扣扳机',14]]],
    guns:['武器','ARMOURY  /  FIELD KIT',[-1,.22,.24],
      [['全部','all'],['草莓喵 · M1911','M1911'],['月兔 · 沙鹰','Eagle'],['薄荷熊 · 汤普森','Thompson'],['雪狐 · 栓狙','Scout'],['星糖 · 匕首','Knife']]],
    opposition:['敌军与载具','OPPOSITION  /  AXIS',[.9,.4,1],
      [['坦克','tank'],['战机','plane'],['步兵','rifle'],['狙击手','sniper'],['机枪手','gunner']]],
    oasis:['建筑与补给','OASIS  /  PROPS',[1,.67,1.37],
      [['民居','house'],['哨塔','tower'],['帐篷','tent'],['土墙','wall'],['沙袋','sandbags'],['木箱','crate'],['油桶','drum'],['补给堆','cache']]]
  };
  if(local){
    families.first=['第一人称','',null,[
      ['空手','idle'],['低头','down'],['行走','walk'],['跑步','run'],['交互','reach'],
      ['托弹','AP'],['维修','wrench'],['油桶','canA'],['匕首','knife'],
      ['手枪','pistol'],['沙鹰','pistol2'],['冲锋枪','smg'],['栓狙','rifle'],['瞄准','aim']
    ]];
    if(!assets.guns)families.first[3].splice(9);
    families.crew[0]='全身与表情';
    families.crew[3].push(['步行','walk'],['奔跑','run'],['蹲走','crouch']);
    families.crew[1]='明日方舟：终末地  /  角色动作';
    families.crew[2]=[.14,.038,1];
    families.hands[0]='双手与手套';
    families.hands[1]='祀  /  第一人称动作';
    families.hands[3]=[['连续动作','all'],...['放松','半握','张开','指向','推掌','托弹','抓握','手枪','手枪击发','步枪','步枪击发','托枪','驾驶','机枪','拇指按压'].map((label,i)=>[label,i])];
  }
  let person='player';
  const ids=Object.keys(families).filter(id=>assets[id]);
  if(local)ids.splice(ids.indexOf('hands')+1,0,'first');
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
    if(!model||category==='first')return;
    direction.fromArray(families[category][2]).normalize();
    if(category==='crew'&&selected==='sad')direction.set(.18,.37,1).normalize();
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
  // Keep the camera at eye level and run the game's actual view model.
  // One rig at a time, sharing the gallery's hand mesh and textures.
  const eye=new T.PerspectiveCamera(88,1,.021,20),view=new T.Scene();
  const sun=new T.DirectionalLight(0xfff3e8,1.25);
  view.add(eye,sun,new T.HemisphereLight(0xf3fbff,0xa2c1df,1.95));
  let currentHands,animate;
  function preview(){
    if(currentHands!==model){
      const old=eye.children.slice();
      eye.clear();
      animate=withPreviewHands(model,models.get('guns'),()=>buildArms(eye,makeItem));
      // Keep shared equipment and GLTF resources alive across character swaps.
      const shared=new Set();
      eye.traverse(o=>{if(o.isMesh){shared.add(o.geometry);shared.add(o.material);}});
      for(const rig of old)rig.traverse(o=>{
        o.skeleton?.dispose();
        if(!o.isMesh||o.isSkinnedMesh)return;
        if(!shared.has(o.geometry))o.geometry.dispose();
        if(!shared.has(o.material))o.material.dispose();
      });
      currentHands=model;
    }
    const item=selected==='aim'?'pistol':selected;
    const armed=isGun(item);
    const external=armed||['walk','run','knife','wrench'].includes(item);
    const kit=createKit();
    kit.active=0;kit.slots[0]=armed?item:null;kit.aim=+(selected==='aim');
    const s={time:0,seat:0,external,kit,kick:{hand:{count:0,yaw:0,pitch:0}},
      outdoor:{x:0,y:1.59,z:0,yaw:0,pitch:0},holding:['AP','wrench','canA'].includes(item)?item:null};
    if(item==='wrench')s.work='repair';
    const look={yaw:0,pitch:item==='down'?-1:0,running:item==='run'};
    const pose={stride:0,reach:+(item==='reach')};
    if(item==='canA')pose.spout=new T.Vector3(0,0,-.68);
    const pace=item==='run'?18.4:item==='walk'?8.4:0;
    eye.fov=external?76:88;eye.updateProjectionMatrix();
    sun.position.set(...(external?[-1,2,1.7]:[1,3,-1]));
    function update(dt){
      s.time+=dt;pose.stride+=dt*pace;
      if(item==='canA'){
        const time=(s.time%4)-.93;
        s.period=2.3;s.work=time>=0&&time<s.period?'refuel':null;
        s.progress=s.work?time/s.period:0;
      }
      if(item==='reach')pose.reach=+(s.time%2.6<1.55);
      if(item==='wrench')s.progress=(s.time%3)/3;
      if(item==='knife')s.melee={duration:.56,elapsed:(s.time*.52)%.56};
      animate(s,dt,look,pose);
    }
    for(let i=0;i<14;i++)update(.032);
    return {update,stopAllAction(){}};
  }
  function resize(){
    const {width,height}=room.getBoundingClientRect();
    renderer.setSize(Math.max(width,1),Math.max(height,1),false);
    cam.aspect=Math.max(width,1)/Math.max(height,1);cam.updateProjectionMatrix();reset();
    eye.aspect=cam.aspect;eye.updateProjectionMatrix();dirty=true;
  }
  new ResizeObserver(resize).observe(room);
  function draw(now){
    const dt=Math.min(.07,(now-last)*.001);last=now;
    if(playing&&mixer){mixer.update(dt);dirty=true;}
    if(category==='first'){
      if(dirty){renderer.render(view,eye);dirty=false;}
      requestAnimationFrame(draw);return;
    }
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
  // Run the same step and knee solver as the local and network actors.
  // Restore bind transforms before an expression mixer takes over again.
  function gait(mesh,action){
    const snapshot=[];
    mesh.traverse(node=>{
      if(node.isBone||node.morphTargetInfluences)snapshot.push([
        node,node.position.clone(),node.quaternion.clone(),node.morphTargetInfluences?.slice()
      ]);
    });
    mesh.userData.character=person;
    const pose=createPlayerPose(mesh);
    let time=0;
    const run=+(action==='run'),crouch=+(action==='crouch');
    const update=dt=>{
      time+=dt;
      if(action==='sad'){
        const elapsed=time%3;
        pose({mood:action,time,elapsed});
        // Follow the seat height without cancelling the user's orbit.
        const drop=cryTiming(elapsed).seat;
        rig.position.y=-center.y+.416*drop;
        shadow.position.y=-size.y*.508+.416*drop;
        cam.zoom=1+.249*drop;cam.updateProjectionMatrix();
      }else pose({time,walk:1,run,crouch,stride:time*(run?10.9:crouch?5.6:7.8)});
    };
    update(0);
    return {update,stopAllAction(){
      if(action==='sad'){
        pose();
        cam.zoom=1;cam.updateProjectionMatrix();
      }
      for(const [o,p,q,weights] of snapshot){
        o.position.copy(p);o.quaternion.copy(q);
        if(weights)weights.forEach((value,j)=>o.morphTargetInfluences[j]=value);
      }
    }};
  }
  function show(i){
    const options=families[category][3];
    index=(i+options.length)%options.length;
    selected=options[index][1];
    if(local&&['crew','hands','first'].includes(category))el('picks').children[index]?.scrollIntoView({block:'nearest'});
    [...el('picks').children].forEach((b,j)=>mark(b,index===j));
    if(!model)return;
    if(category==='first'){
      mixer=preview();el('play').hidden=false;playback(true);dirty=true;return;
    }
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
    if(local&&category==='crew'&&['walk','run','crouch','sad'].includes(selected)){
      mixer=gait(mesh,selected);
    }else if(active.length){
      mixer=new T.AnimationMixer(mesh);
      for(const clip of active){
        const action=mixer.clipAction(clip).reset();
        if(category==='hands'&&selected!=='all'){
          // Show the press at 7.0 s, not the first frame of the next loop.
          action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;
        }
        action.play();
      }
      mixer.setTime(category==='hands'&&selected!=='all'?selected*.5:0);
    }
    const loop=!!mixer&&(category!=='hands'||selected==='all');
    el('play').hidden=!loop;playback(loop);
    calculate();reset();dirty=true;
  }
  function button(parent,label,click){
    const b=document.createElement('button');b.innerHTML=label;b.onclick=click;parent.append(b);return b;
  }
  async function loadAsset(key){
    if(models.has(key))return;
    const binary=atob(assets[key]),bytes=new Uint8Array(binary.length);
    for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
    const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const result=await loader.parseAsync(raw,'');
    if(key==='crew'&&!local)adaptCrewCry(result);
    if(key==='guns'){
      const blade=steel();blade.name='Knife';
      blade.rotation.set(0,Math.PI/2,Math.PI/2,'YZX');
      blade.position.set(0,-.604,-.15);
      result.scene.add(blade);
    }
    if(local&&cast.some(c=>c.hand===key)){
      for(const [suffix,side] of [['L',-1],['R',1]]){
        const hand=result.scene.getObjectByName('Gauntlet_'+suffix);
        const arm=result.scene.getObjectByName('Sleeve_'+suffix);
        hand.position.set(.134*side,0,-.085);
        arm.position.copy(hand.position);
        arm.position.y-=.010;arm.position.z+=.067;
      }
      families.hands[2]=[.44,1.52,-1.13];
    }
    if(key==='sherman')equipSwift(result.scene);
    if(key==='cabin')dressCabin(result.scene);
    models.set(key,result);
  }
  async function choose(n,keep=false){
    const id=ids[(n+ids.length)%ids.length],serial=++sequence;
    let key=id;
    if(local){
      const actor=id==='crew'||id==='hands'||id==='first';
      controls.enabled=id!=='first';
      el('spin').hidden=el('reset').hidden=!controls.enabled;
      canvas.style.cursor=controls.enabled?'':'default';
      el('tip').textContent=controls.enabled?'拖动旋转　·　滚轮缩放　·　右键平移　·　R 复位':'实机视角　·　切换角色对比同一动作　·　暂停查看细节';
      el('cast').hidden=!actor;
      if(actor){
        const current=cast.find(c=>c.id===person);
        key=id==='crew'?(person==='player'?'crew':person):current.hand;
        const subject=current.label+'  /  '+current.look;
        families.crew[1]=subject;families.hands[1]=subject;families.first[1]=subject;
        for(const b of el('cast').children)mark(b,b.dataset.actor===person);
      }
    }
    if(mixer)mixer.stopAllAction();
    el('picks').classList.toggle('fingerPoses',local&&['crew','hands','first'].includes(id));
    category=id;
    if(!keep)index=id==='first'?families.first[3].findIndex(([,key])=>key==='AP'):
      local&&id==='crew'?families.crew[3].findIndex(([,key])=>key==='sad'):0;
    model=null;rig.clear();shadow.visible=false;dirty=true;playback(false);mixer=null;
    el('play').hidden=true;
    const [name,subtitle,,options]=families[id];
    el('title').textContent=name;el('sub').textContent=subtitle;
    [...el('rail').children].forEach((b,i)=>mark(b,ids[i]===id));
    el('picks').replaceChildren();
    options.forEach(([label],i)=>button(el('picks'),label,()=>show(i)));
    el('notice').hidden=false;el('notice').textContent='正在打开模型…';
    try{
      await loadAsset(key);
      if(id==='first'&&assets.guns)await loadAsset('guns');
      if(serial!==sequence)return;
      model=models.get(key);if(id!=='first')rig.add(model.scene);
      show(index);el('notice').hidden=true;
    }catch(e){
      console.error(e);if(serial===sequence)el('notice').textContent='模型载入失败，请使用新版桌面浏览器';
    }
  }
  if(local)for(const c of cast){
    const b=button(el('cast'),c.label+(c.id==='tide'?' · 潮汐':c.id==='ceobe'?' · 糖霜':''),()=>{
      if(person===c.id)return;
      person=c.id;choose(ids.indexOf(category),true);
    });
    b.dataset.actor=c.id;b.title=c.look;
  }
  ids.forEach((id,n)=>button(el('rail'),'<span>0'+(n+1)+'</span>'+families[id][0]+'<i>›</i>',()=>choose(n)));
  el('spin').onclick=()=>{controls.autoRotate=!controls.autoRotate;mark(el('spin'),controls.autoRotate);};
  el('play').onclick=()=>playback(!playing);
  el('reset').onclick=()=>{controls.autoRotate=false;mark(el('spin'),false);reset();};
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||el('credits')?.open)return;
    if(e.code==='ArrowLeft'||e.code==='ArrowRight')show(index+(e.code==='ArrowLeft'?-1:1));
    else if(e.code==='ArrowUp'||e.code==='ArrowDown')choose(ids.indexOf(category)+(e.code==='ArrowUp'?-1:1));
    else if(e.code==='KeyR')el('reset').click();
    else return;
    e.preventDefault();
  });
  resize();requestAnimationFrame(draw);choose(local?ids.indexOf(detail?'hands':'crew'):0);
}
const source=`import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {steel} from './src/knifeMesh.js';
import {createPlayerPose} from './src/playerPose.js';
import {cryTiming} from './src/cry.js';
import {adaptCrewCry} from './src/crewCry.js';
import {equipSwift,dressCabin} from './src/swift.js';
${local?`import {buildArms} from './src/arms.js';
import {createKit,isGun} from './src/kit.js';
import {makeItem} from './src/rack.js';
import {withPreviewHands} from './src/models.js';`:''}
const cast=${JSON.stringify(cast.map(c=>({...c,hand:handId(c.id)})))};
const detail=${detail},local=${local},assets=Object.fromEntries([...document.querySelectorAll('[data-model]')].map(x=>[x.dataset.model,x.textContent]));
try{(${gallery.toString()})();}catch(error){console.error(error);document.getElementById("notice").textContent="无法启动展台，请启用浏览器硬件加速并使用支持 WebGL 2 的浏览器";}`;
const game=await build({stdin:{contents:source,resolveDir:solo},bundle:true,platform:'browser',target:'es2020',
  format:'iife',minify:true,write:false,legalComments:'none'});
const license=await readFile(resolve(solo,'node_modules/three/LICENSE'),'utf8');
const tribute=local?(await Promise.all(cast.map(async c=>c.label+' · '+c.look+'\n'+await readFile(resolve(art,'local/Readme-'+c.credit+'.txt'),'utf8')))).join('\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'):'';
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
#picks.fingerPoses{max-height:25vh;overflow:auto;max-width:53em;scrollbar-width:thin}
#picks.fingerPoses button{padding:.46em .84em}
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
dialog{width:min(540px,90vw);max-height:84vh;margin:auto;border:1px solid #cfb37a;background:#16342f;color:#ffefc7;padding:1.5em;border-radius:1em}
dialog::backdrop{background:#0d1d1dd9}dialog pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;line-height:1.72}
dialog form{display:flex;justify-content:space-between;align-items:center;color:#fdd777;position:sticky;top:0;background:#16342f}
dialog form button{background:#fbd57a;padding:.6em 1.15em;color:#14332e;border-radius:.4em}
aside{background:linear-gradient(155deg,#162343,#222f55)}
main{background:radial-gradient(ellipse at 51% 40%,#55739b 0%,#344d77 48%,#1e335a 93%)}
#cast{position:absolute;display:flex;top:.5em;right:0;z-index:3;flex-direction:column;gap:.45em}
#cast button{color:#eefbff;font-size:.88em;line-height:1;background:#192a51bd;border:1px solid #77dfff66;padding:.68em .78em;border-radius:.8em .16em .8em .16em}
#cast [aria-pressed=true]{background:#fe6990;border-color:#ffdce4;color:#fff}
#cast button:hover{border-color:white}
@media(max-width:800px){#cast{top:0;right:0;left:0;flex-direction:row;justify-content:center}#cast button{font-size:clamp(9px,2.5vw,12px);padding:.58em .44em}}
</style></head>
<body>
${local?'<dialog id="credits"><form method="dialog">本地验收版 · 人物模型署名<button>关闭</button></form><pre>'+tribute+'</pre></dialog>':''}
<aside><div class="brand"><h1>LET'S <span>TANK <b>★</b></span></h1><small>三维模型展台</small></div>
<nav id="rail"  aria-label="模型类别"></nav>
<footer>RAIN SWIFT　/　M4A3</footer></aside>
<main>
<header><div><small id="sub"></small><h2 id="title"></h2></div>
<nav aria-label="视图控制">
${local?'<button aria-label="人物制作署名与原版说明" title="模型署名" onclick="document.querySelector(&quot;#credits&quot;).showModal()"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.6"/></svg></button>':''}
<button id="play" aria-label="播放动作" hidden><svg viewBox="0 0 24 24"><path class="pause" d="M8 5v14M16 5v14" stroke-width="3"/><path class="play" d="M7 4l13 8-13 8z"/></svg></button>
<button id="spin" aria-pressed="false" aria-label="自动旋转" title="自动旋转"><svg viewBox="0 0 24 24"><path d="M6 8C-1 10 0 17 11 17h3m-4-3 4 3-4 3M18 16C25 14 24 7 13 7h-3m4-3-4 3 4 3"/></svg></button>
<button id="reset" aria-label="复位视角" title="复位视角 · R"><svg viewBox="0 0 24 24"><path d="M4 10a8 8 0 1 1 1.4 7M4 4v6h6"/></svg></button>
</nav></header>
<div id="stage"><nav hidden id="cast" aria-label="切换角色"></nav><canvas id="objects" aria-label="三维模型"></canvas><div id="notice">正在准备展台…</div></div>
<footer><nav id="picks" aria-label="部件与动作"></nav><small id="tip">拖动旋转　·　滚轮缩放　·　右键平移　·　R 复位</small></footer>
</main>
${Object.entries(assets).map(([id,b64])=>'<script type="application/octet-stream" data-model="'+id+'">'+b64+'</script>').join('')}
<script>${game.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')}</script>
${local?'<!-- 仅供本地验收。鹰角网络 · 明日方舟：终末地 祀 / cy174 · DannTheMann #728277 · 新杨XIYAG · 死夢めぐり · PMX 绿豆qwq，完整署名见模型内附说明。 -->':''}
<!-- Three.js\n${license} -->
</body></html>`;
await mkdir(resolve(art,'generated'),{recursive:true});
await writeFile(resolve(art,detail?'generated/Character.html':'generated/Gallery.html'),html);
console.log(detail?'Character.html':'Gallery.html',Object.keys(assets),'bytes',Buffer.byteLength(html));
