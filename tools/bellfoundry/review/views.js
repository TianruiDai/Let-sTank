import {loadModels,hasModel} from './src/models.js';
import {interior} from './src/interior.js';
import {createSim} from './src/sim.js';
import {poses,mountViews} from './src/walk.js';
import {createWorld} from './src/world.js';
import {enterBellfoundry} from './src/range.js';
(async()=>{
  let seed=4251;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  await loadModels();
  for(const key of Object.keys(__ASSETS__))if(!hasModel(key))throw Error('Missing '+key);
  const canvas=document.querySelector("canvas"),world=createWorld(canvas),{renderer}=world,room=interior();
  const aspect=16/9,dt=1/60,draw=renderer.render.bind(renderer);
  world.resize(1152,648,1);renderer.shadowMap.autoUpdate=true;
  window.snap=id=>{
    const sim=createSim(()=>{},()=>{}),s=sim.s;
    sim.reset(true,true,id==='range');
    if(id!=='range')enterBellfoundry(s);
    Object.assign(s,{x:-32,z:30,yaw:0,turret:0,seat:0,external:false,atTitle:false,loaded:false,lights:true,round:null,work:'',motion:null,holding:null,time:8});
    const [x,z,yaw,pitch]=poses[id]??poses.breech;
    let vp={x,y:1.36,z,yaw,pitch,fov:59,aspect},lens;
    const gun=['smg','rifle','pistol','pistol2'].includes(id);
    if(id==='loading'){s.holding='AP';s.work='load';s.progress=.675;s.slots[0]=null;}
    if(id==='driver'){s.seat=1;vp={...mountViews[1],aspect};}
    if(id==='mg'){s.seat=2;vp={...mountViews[2],aspect};}
    if(gun||['crew','back','tank','street','range','enemy'].includes(id)){
      s.external=true;
      const units=s.range.objects.filter(o=>o.kind==='soldier');
      if(id==='crew'||id==='back'){
        const arrange=(o,x,z,yaw)=>Object.assign(o,{x,z,yaw,c:Math.cos(yaw),sn:Math.sin(yaw),aim:.7});
        arrange(units[0],-30.7,14.38,id==='back'?1.68:-1.3);
        arrange(units[1],-29.95,17.46,-1.85);
      }
      if(gun){s.kit.active=1;s.kit.slots[1]=id;s.inspection={item:id,elapsed:.81,shot:0};}
      Object.assign(s.outdoor,{x:-1.07,y:1.54,z:-15.48,yaw:Math.PI/2,pitch:-.154});
      lens=[32];
      if(id==='tank')lens=[36,-36.72,3.28,21.1,-32,1.36,29.44];
      if(id==='street')lens=[66,-28,1.55,21.8,-24.5,1.65,20.4];
      if(id==='enemy'){
        const target=s.range.objects.find(o=>o.kind==='tank');
        Object.assign(target,{x:-32,z:28,yaw:Math.PI,c:-1,sn:0});
        s.x=-11;
        lens=[39,-37.12,2.73,20.82,-32,1.21,27.15];
      }
      if(id==='range')lens=[66,0,1.59,1,0,1.5,-19];
      if(gun)lens=[76,-31,1.68,19,-27,1.45,9];
    }
    renderer.autoClear=true;renderer.setClearColor(0x657074);renderer.clear();
    renderer.info.autoReset=false;renderer.info.reset();
    if(!s.external&&['driver','mg'].includes(id))world.render(s,dt,vp);
    if(s.external){
      renderer.render=(sc,c)=>{
        if(c===world.camera){
          c.fov=lens[0];c.updateProjectionMatrix();
          if(lens.length>1){c.position.set(...lens.slice(1,4));c.lookAt(...lens.slice(4));}
        }
        draw(sc,c);
      };
      world.render(s,dt,vp);
    }
    if(!s.external||gun){
      renderer.render=()=>{};
      for(let i=0;i<20;i++)room.render(renderer,s,dt,vp,0);
      renderer.render=draw;
      room.render(renderer,s,dt,vp,0);
    }
    renderer.render=draw;
    console.info(id,renderer.info.render.calls,renderer.info.render.triangles);
    return canvas.toDataURL('image/jpeg',.964);
  };
})();
