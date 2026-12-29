// Render the pause postcard once from the actual model library. Open generated/Postcard.html
// and use the save button to replace demo/solo/src/postcard.webp. No game-time WebGL context.
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const solo=new URL('../../demo/solo/',import.meta.url),art=new URL('../',import.meta.url);
const {build}=createRequire(new URL('package.json',solo))('esbuild');
const id=process.argv.find(a=>a.startsWith('--cast='))?.slice(7);
const assets={},local=!!id||process.argv.includes('--local'),person=id||'player';
for(const k of ['crew','sherman'])assets[k]=(await readFile(new URL('runtime/'+k+'.glb.gz',art))).toString('base64');
if(local){
  assets[person]=(await readFile(new URL('local/'+person+'.glb.gz',art))).toString('base64');
  delete assets.crew;
}
async function scene(){
  await loadModels();
  const cv=document.querySelector('canvas'),p=cv.getContext('2d');
  const W=cv.width=1440,H=cv.height=880;
  p.scale(2,2);
  const poly=(ink,pts)=>{
    p.fillStyle=ink;p.beginPath();for(const [x,y] of pts)p.lineTo(x,y);p.closePath();p.fill();
  };
  function oval(ink,x,y,rx,ry){p.fillStyle=ink;p.beginPath();p.ellipse(x,y,rx,ry,0,0,Math.PI*2);p.fill();}
  const gradient=(a,b,stops)=>{
    const paint=p.createLinearGradient(0,a,0,b);for(const [i,col] of stops)paint.addColorStop(i,col);return paint;
  };
  p.fillStyle=gradient(0,295,[[0,'#397fd7'],[.42,'#69c9f5'],[.86,'#ffe2d1'],[1,'#ffbaa8']]);p.fillRect(0,0,720,440);
  const halo=p.createRadialGradient(261,165,62,261,165,212);
  halo.addColorStop(0,'#ffe78599');halo.addColorStop(1,'#fff0b000');
  p.fillStyle=halo;p.fillRect(0,0,720,440);oval('#ffedac',261,165,100,100);oval('#fff4c5',261,165,95,95);
  for(const [x,y,s] of [[-25,90,1],[261,157,.7],[435,64,.67],[450,117,1.02],[143,185,.84]]){
    p.save();p.translate(x,y);p.scale(s,s);
    poly('#fffafcda',[[0,0],[8,-12],[53,-18],[76,-39],[111,-35],[126,-15],[164,-18],[188,-1],[252,5],[160,8],[110,4]]);
    poly('#fff7fdbc',[[50,19],[114,14],[169,18],[66,21]]);p.restore();
  }
  function flight(x,y,size){
    p.save();p.translate(x,y);p.rotate(-.22);p.scale(size,size);
    for(let i of [-1,1])poly('#fbf2c697',[[-6,7*i],[-315,7*i-3],[-312,7*i+2]]);
    poly('#373b67',[[-23,0],[-19,-8],[-15,-8],[-13,-2],[-3,-2],[-10,-21],[-5,-22],[8,-3],[18,-2],[22,0],[20,2],[8,3],[-5,23],[-11,23],[-4,3],[-14,2],[-18,8],[-21,7]]);
    p.restore();
  }
  flight(144,67,.74);flight(196,35,1.09);flight(242,39,.51);
  poly('#d88493',[[0,252],[67,141],[113,143],[163,214],[302,231],[320,183],[334,182],[367,119],[427,112],[474,180],[518,170],[614,206],[720,144],[720,306],[0,306]]);
  poly('#ffbc9f',[[411,115],[367,119],[334,182],[351,175],[364,141],[378,141],[369,169],[387,138],[408,133]]);
  poly('#b05a79',[[720,248],[488,201],[361,225],[222,219],[0,198],[0,390],[720,369]]);
  poly('#ffa68c',[[0,179],[227,252],[491,221],[720,241],[720,320],[0,320]]);
  function palm(x,y,s,flip){
    p.save();p.translate(x,y);p.scale(flip*s,s);
    poly('#884965',[[0,0],[-11,-93],[-31,-162],[-20,-162],[2,-97],[16,0]]);
    p.translate(-25,-160);
    for(let j=0;j<9;j++){
      p.save();p.rotate(-1.84+j*.45);p.scale(.81+.21*Math.sin(j*3.65),j%2===0?1:-1);
      poly(['#285f78','#1f8580','#50b799','#2c7997'][j%4],[[0,0],[18,-24],[42,-31],[67,-27],[93,-10],[104,6],[77,-7],[67,-21],[71,-7],[53,-10],[46,-23],[46,-10],[24,-12]]);
      p.restore();
    }
    p.restore();
  }
  palm(682,314,1.59,-1);palm(705,321,.89,1);palm(25,306,1.09,1);palm(41,302,.63,-1);
  p.fillStyle=gradient(286,440,[[0,'#ffd5ac'],[.6,'#f7998a'],[1,'#c4607a']]);
  p.fillRect(0,286,720,155);
  let seed=41;const rand=()=>((seed=seed*48271%2147483647)/2147483647);
  for(let i=0;i<180;i++){
    const x=rand()*720,y=rand()*165+285,r=rand()*27;
    poly(i%3?'#ffcc707d':'#bc6d384d',[[x,y],[x+r*.5,y-r*.16],[x+1.5*r,y-1],[x+r*.7,y+r*.12]]);
  }
  oval('#92402e88',261,345,233,23);oval('#83352ba1',227,347,158,18);
  oval('#873621b0',552,421,99,13);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(W,H);
  function stage(obj,x,y,sz,rot,tilt){
    const sc=new T.Scene(),cam=new T.OrthographicCamera(-360,360,220,-220,.1,2500);
    cam.position.z=1200;
    const pivot=new T.Group();sc.add(pivot);pivot.add(obj);
    pivot.position.set(x-360,220-y,0);pivot.scale.setScalar(sz);pivot.rotation.x=tilt;obj.rotation.y=rot;
    sc.add(new T.HemisphereLight(0xfff7dd,0xe9936c,1.91));
    for(const [x,y,z,c,i] of [[-4,6,4,0xfff2cc,2.24],[1,3,-4,0xffc95c,3.18],[4,2,1,0xa2e5f2,.87]]){
      const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);sc.add(l);
    }
    sc.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});
    renderer.render(sc,cam);p.drawImage(renderer.domElement,0,0,720,440);
  }
  const tank=instantiate('sherman').root;
  equipSwift(tank);
  for(const k of ['HeavyMG','LongGun'])tank.getObjectByName(k).visible=false;
  tank.getObjectByName('Mantlet').rotation.x=.135;
  stage(tank,259,325,73,Math.PI+.89,.152);
  const localPlayer=instantiate(person);
  const {root,clips}=localPlayer||instantiate('crew');
  const pose=localPlayer&&createPlayerPose(root);
  if(pose)pose({mood:'salute',elapsed:1.28,time:1.28});
  else{
    const mix=new T.AnimationMixer(root);
    mix.clipAction(clips.find(a=>a.name==='salute')).play();mix.setTime(1.48);
  }
  root.updateMatrixWorld(true);
  stage(root,553,416,pose?(person==='player'?201:192):188,pose?-.235:-.36,.017);
  if(pose){
    const badges={};
    const half={player:.216,ceobe:.249,tide:.252,kokoro:.243,miyabi:.261}[person];
    const sc=new T.Scene(),cam=new T.OrthographicCamera(-half,half,half,-half,.01,6);
    const key=new T.DirectionalLight(0xfff1da,2.18),rim=new T.DirectionalLight(0xffd988,2.26);
    key.position.set(-1,1.2,2.5);rim.position.set(1.4,1.3,-2);
    sc.add(root,key,rim,new T.HemisphereLight(0xfffdfc,0xffd0b3,1.86));
    renderer.setSize(320,320);
    for(const [mood,t] of Object.entries({idle:.6,happy:.97,salute:1.29,angry:.98,shock:1.05,sad:1.47,wink:.89})){
      pose({mood,elapsed:t,time:t});
      root.rotation.y=mood==='idle'?.125:0;
      const pos=root.getObjectByName('B17').getWorldPosition(new T.Vector3());
      cam.position.set(pos.x,pos.y+(person==='player'?.076:.095),3);
      renderer.render(sc,cam);
      badges[mood]=renderer.domElement.toDataURL('image/webp',.94);
    }
    window.badges=badges;
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(badges)],{type:'application/json'}));
    link.download=(person==='player'?'':person+'-')+'badges.json';link.textContent='　保存动作头像';link.style.color='#ffdc89';
    document.body.appendChild(link);
  }
  const data=cv.toDataURL('image/webp',.96);
  const a=document.querySelector('a');a.href=data;a.textContent='保存暂停页插画';renderer.dispose();
}
const js=await build({stdin:{contents:`import * as T from 'three';import {equipSwift} from './swift.js';const person='${person}';import {loadModels,instantiate} from './models.js';import {createPlayerPose} from './playerPose.js';(${scene.toString()})();`,resolveDir:fileURLToPath(new URL('src/',solo))},define:{__ASSETS__:JSON.stringify(assets)},bundle:true,minify:true,write:false});
await mkdir(new URL('generated/',art),{recursive:true});
await writeFile(new URL('generated/Postcard.html',art),`<!doctype html><meta charset="utf-8"><body style="background:#233d36"><canvas style="display:block;width:min(900px,98vw)"></canvas><a style="color:#fbda91" download="${local&&person!=='player'?person+'-':''}postcard.webp" ></a><script>${js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')}</script>`);
