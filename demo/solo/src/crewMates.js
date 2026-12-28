// Crew are visual replicas. Their meshes never enter device or weapon picking.
// Both render passes read the same remote poses but have different unit scales.
import * as T from 'three';
import {crewLegs,crewRig,sculpt} from './crewman.js';
import {gesturePose} from './gestures.js';
import {makePistol} from './pistol.js';
import {makeLongArm} from './longarm.js';
import {makeItem} from './rack.js';
import {hullScale} from './scale.js';

const colors=[0xf5c869,0x62dad1,0x99beff,0xff937e];
const clamp=T.MathUtils.clamp,PI=Math.PI;
const vec=()=>new T.Vector3();
const ignore=()=>{};

// Fixed canvas slots are reused on disconnect. Drawing the nickname as text
// keeps arbitrary user-provided strings out of the document markup.
function badge(root){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=72;
  const ctx=canvas.getContext('2d');
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,fog:false}));
  sprite.raycast=ignore;
  sprite.visible=false;root.add(sprite);
  let last='',ratio=1;
  function paint(m,color,size){
    const name=Array.from(m.name||'车组').slice(0,12).join('');
    if(last!==color+':'+name){
      last=color+':'+name;
      ctx.font='bold 42px system-ui,"Microsoft YaHei",sans-serif';
      const w=Math.min(380,Math.ceil(ctx.measureText(name).width)+90);
      ctx.clearRect(0,0,384,72);
      ctx.fillStyle='rgba(18,27,29,.86)';
      ctx.beginPath();ctx.roundRect(192-w/2,4,w,64,23);ctx.fill();
      ctx.fillStyle='#'+colors[color].toString(16);
      ctx.beginPath();ctx.arc(220-w/2,36,13,0,2*PI);ctx.fill();
      ctx.fillStyle='#fff4d1';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(name,205,36,w-68);
      map.repeat.x=w/384;map.offset.x=(1-map.repeat.x)*.5;
      map.needsUpdate=true;ratio=w/72;
    }
    sprite.scale.set(size*ratio,size,1);
    sprite.visible=true;
  }
  return {sprite,paint};
}

function playerSlot(root){
  const cache=new Map();
  const right=vec(),left=vec(),holder=new T.Object3D();
  const grip={body:new T.Matrix4(),head:new T.Matrix4()};
  const tag=badge(root);
  let prop=null;
  function hide(){
    if(prop)prop.visible=false;
    if(tag)tag.sprite.visible=false;
  }
  function equip(m,angle,kick,action){
    grip.pitch=clamp(angle,-.42,.35)*.66;
    grip.left=grip.right=null;
    prop=null;
    if(!m.hp||m.climb||action)return grip;
    if(m.seat){
      // Rest both hands at the levers or wheels when not gesturing.
      if(m.seat<4&&m.emote==='idle'){
        grip.right=right.set(-.33,.36,.73);
        grip.left=left.set(.33,.36,.73);
      }
      return grip;
    }
    let id=m.holding||(m.external?m.gun:null);
    if(id==='canB')id='canA';
    if(!id)return grip;
    const long=id==='rifle'||id==='smg',armed=long||id==='pistol'||id==='pistol2';
    if(armed){
      // The weapon points down local -Z. Its two hand sockets follow the
      // stock instead of sliding through it as the barrel rises.
      holder.position.set(long?-.156:-.03,.362+.053*kick,(long?.442:.598)-.06*kick);
      holder.rotation.set(clamp(angle,-.55,.44)+kick*.12,PI+(long?.24:.04),0,'YXZ');
      holder.updateMatrix();
      right.set(0,-.059,.012).applyMatrix4(holder.matrix);
      left.set(.086,-.079,long?-.278:-.036).applyMatrix4(holder.matrix);
    }else if(id==='wrench'){
      holder.position.set(-.372,.032,.344);
      holder.rotation.set(.28,0,.13);
      right.set(-.394,.183,.385);
    }else if(id==='canA'){
      holder.position.set(-.03,-.03,.5);
      holder.rotation.set(0,0,0);
      right.set(-.066,.322,.5);left.set(.129,.148,.5);
    }else if(id==='AP'||id==='HE'){
      holder.position.set(-.295,.163,.456);
      holder.rotation.set(0,0,-1.34);
      right.set(-.193,.113,.455);left.set(.189,.214,.455);
    }else return grip;
    grip.right=right;
    if(id!=='wrench')grip.left=left;
    if(!cache.has(id)){
      const mesh=long?makeLongArm(id):armed?makePistol(id):makeItem(id);
      mesh.traverse(o=>o.raycast=ignore);
      mesh.matrixAutoUpdate=false;root.add(mesh);
      cache.set(id,mesh);
    }
    prop=cache.get(id);holder.updateMatrix();
    return grip;
  }
  function attach(){
    if(!prop)return;
    prop.matrix.multiplyMatrices(grip.body,holder.matrix);
    prop.matrixWorldNeedsUpdate=true;prop.visible=true;
  }
  return {hide,equip,attach,tag};
}

// The network sends the remaining time roughly every 50 ms. Advance the
// pose between snapshots, correcting drift gently until a replay or late join.
function gesture(slot,m,dt){
  if(!m.hp||m.climb||!(m.emoteTime>0)){
    slot.mood=null;
    return null;
  }
  const elapsed=3-clamp(m.emoteTime,0,3);
  if(slot.mood!==m.emote){
    slot.mood=m.emote;
    slot.elapsed=elapsed;
  }else{
    const previous=slot.elapsed;
    slot.elapsed=Math.min(3,previous+dt);
    if(slot.sample!==elapsed){
      const error=elapsed-slot.elapsed;
      slot.elapsed=Math.abs(error)>.2?elapsed:Math.max(previous,slot.elapsed+.28*error);
    }
  }
  slot.sample=elapsed;
  return gesturePose(m.emote,slot.elapsed);
}

function build(root,inside){
  const slots=Array.from({length:3},()=>playerSlot(root));
  const meshes=[];
  const lit=new T.MeshLambertMaterial({vertexColors:true});
  const unlit=new T.MeshBasicMaterial({vertexColors:true});
  const ground=new T.MeshBasicMaterial({color:0x332115,transparent:true,depthWrite:false,opacity:.32});
  const tint=new T.Color();
  function pool(geo,n,material=lit){
    const obj=new T.InstancedMesh(geo,material,n);
    obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
    obj.raycast=ignore;obj.frustumCulled=false;
    meshes.push(obj);root.add(obj);
    return (matrix,color)=>{
      const i=obj.count++;
      obj.setMatrixAt(i,matrix);
      if(color!=null)obj.setColorAt(i,tint.setHex(color));
    };
  }
  const body=crewRig(pool,3);
  const insignia=pool(sculpt(({tube,line})=>{
    for(const side of [-1,1])tube(0xffffff,side*.517,.026,-.015,.051,.011,.051,0,0,PI/2);
    line(0xffffff,.027,[0,.49,.084],[0,.51,-.059],[0,.42,-.303],[0,.21,-.437],[0,.034,-.431]);
  }),3,unlit);
  const shadow=inside?null:pool(new T.CircleGeometry(1,16).rotateX(-PI/2),3,ground);
  const base=new T.Matrix4(),localLegs=new T.Matrix4(),lower=new T.Matrix4(),tmp=new T.Matrix4();
  const scale=vec(),head=vec(),up=vec().set(0,1,0);
  // The shared boot solver returns a hip height in the rig's rest space.
  // Transform both feet relative to the deck before positioning the torso.
  const legs=crewLegs((geo,n)=>{
    const emit=pool(geo,n);
    return matrix=>emit(tmp.multiplyMatrices(lower,matrix));
  },3);
  return function update(s,dt,camera){
    for(const mesh of meshes)mesh.count=0;
    for(const slot of slots)slot.hide();
    const cy=Math.cos(s.yaw),sy=Math.sin(s.yaw);
    for(let i=0;i<Math.min(3,s.mates.length);i++){
      const m=s.mates[i],color=colors[m.color]?m.color:i;
      const slot=slots[i],p=m.external?m.outdoor:m.view;
      if(!p)continue;
      let x=p.x,z=p.z,y=p.y,yaw=p.yaw;
      // The camera changes spaces as the head clears the rim. Show the
      // boots inside until the climber has actually pulled them through.
      if(inside&&m.external){
        if(!s.hatch||!m.climb||y<3*hullScale)continue;
        x/=.93*hullScale;z=(z/hullScale+.29)/.86;
        const rim=Math.hypot(x,z);
        if(rim>.94)continue;
        y=2.23+y/hullScale-3.11+Math.max(0,rim-.63)*3.8;
      }else if(!inside&&!m.external){
        if(!s.hatch||!m.climb||y<1.74)continue;
        x*=.93*hullScale;z=(z*.86-.29)*hullScale;
        y=(3.11+y-2.23)*hullScale;
      }
      if(inside&&m.seat){
        // The optical camera sits forward of the crew member's shoulders.
        if(m.seat<=2){
          x=m.seat===1?-.625:.625;z=-1.57;
          yaw=clamp(yaw,-.34,.34);
          y=.85;
        }else{
          const a=s.turret||0,c=Math.cos(a),d=Math.sin(a),gunner=m.seat===3;
          const right=gunner?.63:.664,rear=gunner?-.20:.494;
          x=right*c-rear*d;z=right*d+rear*c;
          yaw=a+(gunner?0:-.48);
          y=1.36;
        }
      }
      const footY=inside?.077:0,eye=inside?1.36:1.59;
      const duck=clamp((eye-y)/(inside?.57:.67),0,1);
      const unit=inside?(m.seat?.573:.641):.885;
      const width=unit*(m.climb?.83:1);
      const height=(inside?.826:1.01)-.15*duck;
      const legHeight=m.seat?(m.seat<=2?.876:1.16):(inside?1.012:1.182)-.65*duck;
      const fallen=!m.hp;
      if(slot.id!==m.id||slot.external!==m.external||slot.seat!==m.seat){
        Object.assign(slot,{id:m.id,seat:m.seat,external:m.external,x,z,y,yaw,stride:0,kick:0,fall:0,mood:null});
      }
      const blend=1-Math.exp(-dt*22);
      const dist=Math.hypot(x-slot.x,z-slot.z);
      const rate=dist>.7||m.climb?1:blend;
      slot.x+=(x-slot.x)*rate;slot.z+=(z-slot.z)*rate;
      slot.y+=(y-slot.y)*rate;
      slot.yaw+=Math.atan2(Math.sin(yaw-slot.yaw),Math.cos(yaw-slot.yaw))*rate;
      slot.kick=m.shot?1:Math.max(0,slot.kick-dt*9);
      slot.fall+=((fallen?1:0)-slot.fall)*(1-Math.exp(-dt*7));
      const moving=!m.seat&&!fallen&&dist>.004&&dist<.7;
      if(moving)slot.stride+=rate*dist*(inside?7.7:4.8);
      x=slot.x;z=slot.z;yaw=slot.yaw;
      if(!inside){
        const relativeX=x;
        x=s.x+cy*x-sy*z;z=s.z+sy*relativeX+cy*z;
        yaw+=s.yaw;
      }
      const distance=Math.hypot(camera.position.x-x,camera.position.z-z);
      if(distance<(inside?.52:.83)&&Math.abs(camera.position.y-slot.y)<1.1)continue;
      const lift=Math.max(0,slot.y-eye-.02);
      base.makeRotationY(PI-yaw).setPosition(x,footY+lift,z);
      lower.copy(base).scale(scale.set(width,legHeight,width));
      localLegs.identity();
      const action=gesture(slot,m,dt);
      const swing=legs(localLegs,slot.stride,moving,!!m.seat,moving||m.seat?null:action);
      const h=localLegs.elements[13]*legHeight;
      base.multiply(tmp.makeTranslation(0,h,localLegs.elements[14]*width));
      base.multiply(tmp.makeRotationX((m.seat?.105:.18*duck)+1.45*slot.fall));
      base.scale(scale.set(width,height,width));
      const gear=slot.equip(m,p.pitch||0,slot.kick,action);
      body(base,action?.elapsed??s.time+.86*color,fallen?'sad':m.emote,swing,gear,action);
      slot.attach();insignia(gear.head,colors[color]);
      if(shadow&&!m.climb)shadow(tmp.makeScale(.41,1,.338).setPosition(x,.017,z));
      if(slot.tag&&!m.climb&&!s.zoom&&distance>(inside?.73:1.06)&&distance<42){
        head.copy(up).multiplyScalar(.58).applyMatrix4(gear.head);
        const size=clamp(distance*Math.tan(camera.fov*PI/360)*.063,.064,inside?.122:.465);
        slot.tag.paint(m,color,size);
        slot.tag.sprite.position.copy(head);slot.tag.sprite.position.y+=size*.5;
      }
    }
    for(const mesh of meshes){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  };
}

export function crewMates(scene,inside){
  let root,draw;
  return (s,dt,camera)=>{
    const visible=s.mates?.length&&(!inside||(!s.external&&!s.seat));
    if(!visible){
      if(root)root.visible=false;
      return;
    }
    if(!root){
      root=new T.Group();root.name='crew.mates';root.userData.nonBlocking=true;
      scene.add(root);draw=build(root,inside);
    }
    root.visible=true;draw(s,dt,camera);
  };
}
