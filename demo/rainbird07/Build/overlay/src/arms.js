import {wingSleeve} from './wingSleeve.js';
import {cyclePulse,viewImpulse,turnForCheck,reflexLens} from './forgeMotion.js';
import {laserSight} from './laserSight.js';
import {handling,muzzleBloom} from './viewHandling.js';
// First person wing sockets. Distances are metres, in the player's eye frame.
import * as T from 'three';
import {gunGrip} from './gunGrip.js';
import {ejection} from './ejection.js';
import {knifeRig} from './knifeMesh.js';
import {armMotion,elbowSolver} from './armMotion.js';
import {glovePair} from './riggedHands.js';
import {makeMitt} from './mitt.js';
import {carryCan} from './carry.js';
import {fuelCans,isCan} from './fuel.js';
import {makePistol} from './pistol.js';
import {makeLongArm} from './longarm.js';
import {rangeRigs} from './rangeArms.js';
import {armed as gunReady,isGun,isLongGun,reloadPeriod,isAutomatic,kickRecovery} from './kit.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const Q=()=>new T.Quaternion();
const {smoothstep,clamp,lerp}=T.MathUtils;
const up=V(0,1,0),back=V(0,0,1);
// The Eagle's fixed front blade is 1.5 mm lower than the rear notch,
// 256 mm ahead. Rotate the whole assembly so their top edges coincide
// at the centre of the picture, including when rolled to either side.
const eaglePitch=Math.atan2(.0015,.256);
const eagleSight=.064*Math.cos(eaglePitch)-.035*Math.sin(eaglePitch);

// One vertex-coloured mesh per rigid part, with pivot at the proximal joint.
function form(draw){
  const parts=[];
  function add(g,color,x,y,z,rx=0,ry=0,rz=0){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);
    g.translate(x,y,z);
    const rgb=new T.Color(color),n=g.attributes.position.count,a=new Float32Array(n*3);
    for(let i=0;i<n;i++)rgb.toArray(a,i*3);
    g.setAttribute('color',new T.BufferAttribute(a,3));parts.push(g);
  }
  const pad=(c,x,y,z,w,h,d,r=.006,...rot)=>add(new RoundedBoxGeometry(w,h,d,3,r),c,x,y,z,...rot);
  const snap=(c,x,y,z)=>add(new T.CylinderGeometry(.013,.014,.009,24),c,x,y,z,0,0,-1.04);
  // Tapered cross sections for soft sleeves and the leather wrist strap.
  function loft(c,rings,facets=12){
    const v=[],ix=[];
    for(const [z,rx,ry,x=0,y=0] of rings)for(let j=0;j<facets;j++){
      const a=j*2*Math.PI/facets;
      v.push(x+rx*Math.cos(a),y+ry*Math.sin(a),z);
    }
    for(let i=1;i<rings.length;i++)for(let j=0;j<facets;j++){
      const a=(i-1)*facets+j,b=(i-1)*facets+(j+1)%facets;
      ix.push(a,b,b+facets,a,b+facets,a+facets);
    }
    const last=(rings.length-1)*facets;
    for(let j=1;j<facets-1;j++)ix.push(0,j+1,j,last,last+j,last+j+1);
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.Float32BufferAttribute(v,3));
    shape.setIndex(ix);shape.computeVertexNormals();add(shape,c,0,0,0);
  }
  draw(pad,snap,loft,add);
  const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());return g;
}
// The recovered field case uses two offset steel grips. Grip sockets,
// webbing, latch plates and the body share a single eye-space transform.
const caseHandle=.277;
export function fieldCase(){
  const geometry=form((pad,snap,loft,add)=>{
    const iron=0x343932,rim=0x75735f,web=0x6d603d,paint=0x5e6346;
    const block=(c,x,y,z,w,h,d,r=.001)=>add(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z);
    block(0x4e553c,0,-.016,0,.423,.143,.244,.009);
    block(iron,0,.055,0,.426,.006,.248);
    block(paint,0,.071,0,.434,.026,.254,.005);
    for(const side of [-1,1]){
      const u=side*.138;
      block(web,u,.086,0,.031,.005,.259);
      block(web,u,-.002,.127,.031,.174,.006);
      block(iron,u,.052,.132,.044,.055,.007);
      block(rim,u,.055,.137,.023,.042,.008);
      block(0x898165,u,.071,.14,.034,.008,.009);
      block(iron,side*.213,.008,0,.009,.170,.048);
      for(const end of [-1,1]){
        const v=end>0?.092:-.078;
        block(rim,side*.244,v,0,.079,.012,.024,.003);
        add(new T.CylinderGeometry(.005,.005,.003,8),iron,u+.009*end,.089,.103);
        block(0x383f30,side*.056,.085,end*.091,.102,.004,.009);
      }
      add(new T.CylinderGeometry(.011,.011,.170,16),iron,caseHandle*side,.007,0);
      block(0xc8ad64,side*.074,.085,0,.014,.003,.116);
    }
    // Stencilled contents marking on the lid. The breaks follow the stencil.
    for(const side of [-1,1]){
      block(0xd4c9a5,0,.085,.026*side,.025,.003,.021);
      block(0xd4c9a5,.019*side,.085,0,.035,.003,.025);
    }
  });
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.74,metalness:.19
  }));
  mesh.name='crew.salvage';mesh.visible=false;return mesh;
}
function binding(){
  return form((pad,snap,loft)=>{
    loft(0x653827,[[.022,.032,.056,-.002,-.004],[.027,.046,.073,-.001,-.004],
      [.041,.047,.070,-.002,-.006],[.056,.044,.064,-.002,-.008],[.069,.039,.055,-.002,-.010],[.074,.034,.045,-.002,-.010]],24);
    loft(0x84402a,[[.032,.048,.073,-.001,-.004],[.046,.048,.070,-.002,-.006],
      [.062,.043,.061,-.002,-.01]],24);
    pad(0x653827,.034,.037,.048,.024,.043,.038,.012,0,0,.52);
    snap(0xf5ac47,.046,.043,.048);
  });
}
function forearm(){
  return form((pad,snap,loft)=>{
    loft(0x435134,[[-.010,.041,.043],[.007,.055,.055],[.06,.060,.06],[.1,.053,.053]],24);
    for(let i=0;i<3;i++){
      const t=.01+i*.014,r=.056+i*.0018;
      loft(0x58663c,[[t-.008,r-.007,r-.007],[t-.005,r,r],[t+.001,r+.001,r+.001],[t+.008,r-.004,r-.004]],20);
    }
    loft(0x78864d,[[.042,.054,.056],[.046,.066,.065],[.059,.074,.076],[.082,.079,.08],
      [.119,.081,.083],[.158,.082,.082],[.177,.079,.080],[.196,.086,.083],
      [.244,.093,.093],[.302,.099,.1],[.35,.097,.102],[.41,.084,.084]],24);
    for(const z of [.103,.13])for(const side of [-1,1])
      pad(0xffd271,.014*side,.081,z,.034,.007,.010,.003,-.04,-side*.48,-side*.15);
  });
}
function makeHand(parent,side,geometry,material,rig){
  const joint=new T.Group();joint.scale.x=rig?1:side;parent.add(joint);
  const {skin,bend}=rig??makeMitt(joint,material);
  if(rig)joint.add(skin);
  else skin.add(new T.Mesh(geometry.binding,material));
  const sleeve=rig?.sleeve??new T.Mesh(geometry.jacket,material);parent.add(sleeve);
  // Keep the original rig's attachment points for the breech, recoil
  // and shell contacts; draw only the chosen bird's articulated feathers.
  const wing=wingSleeve(parent,side);
  skin.visible=sleeve.visible=false;
  const bracelet=sleeve.getObjectByName(side>0?'Bracelet_R':'Bracelet_L');
  const origin=V(),end=V(),elbow=V(side*.47,-.535,-.058),inv=Q();
  const elbowTarget=elbowSolver(side);
  const thumb=rig?.skin.getObjectByName(side>0?'Thumb1_R':'Thumb1_L');
  const spread=Q(),curl=Q();
  return function place(pos,rot,grip,radius,point,gun=0,trigger=0,flex=0,brace=0,press=0,shell=0){
    joint.position.copy(pos);joint.quaternion.copy(rot);
    const offset=lerp(rig?.pmx ? .039 : .049,radius+(rig?.pmx ? .019 : .026),grip);
    skin.position.x=rig?offset*side:offset;
    skin.position.z=rig?.pmx&&!gun?grip*(1-press)*((skin.userData.shellInset??0)
      +.009*(1-smoothstep(radius,.044,.069))):0;
    // Leave space for the full casing. Once the palm turns, splay the
    // thumb away from the primer instead of folding it through the shell.
    // A free gloved hand curls loosely towards the palm as the elbow
    // folds. Keep this local to the finger rig, away from pickup sockets.
    const relax=thumb&&!gun&&!press&&!shell&&!brace?
      (1-point)*smoothstep(flex,.032,.085)*(1-smoothstep(grip,0,.16)):0;
    bend(grip*(1-press)*(1-.23*shell)+.73*relax,lerp(radius,.019,relax),point,gun,trigger,flex,brace+(1-brace)*shell,side);
    if(thumb&&shell){
      spread.setFromAxisAngle(back,side*.64*shell).slerp(curl.setFromAxisAngle(up,side*.94),press);
      thumb.quaternion.premultiply(spread);
    }
    const sidearm=gun==='pistol'||gun==='pistol2',long=isLongGun(gun);
    if(rig?.fit){
      // Exact centre of the shared skin ring. The hand and forearm have
      // the same parent-space frame, bend and reach happen inside the rig.
      origin.set(offset*side,-.010,.067+skin.position.z).applyQuaternion(rot).add(pos);
      sleeve.position.copy(origin);
      sleeve.quaternion.copy(rot);
      elbowTarget(origin,end,sidearm,long);
      wing.place(pos,rot,radius,grip,origin,end,gun);
      end.applyQuaternion(inv.copy(rot).invert());
      rig.fit(end,end.length()/.35);
      return;
    }
    origin.set((offset-.002)*side,-.010,.067).applyQuaternion(rot).add(pos);
    if(gun)elbowTarget(origin,end,sidearm,long);
    else end.copy(elbow).sub(origin);
    wing.place(pos,rot,radius,grip,origin,end,gun);
    sleeve.position.copy(origin);
    sleeve.scale.z=end.length()/.35;
    // Scale cloth through the reach, keep solid beads round at the wrist.
    if(bracelet)bracelet.scale.z=1/Math.max(.1,sleeve.scale.z);
    sleeve.quaternion.setFromUnitVectors(back,end.normalize());
  };
}

export function buildArms(camera,makeItem){
  const group=new T.Group();
  group.name='crew.arms';group.userData.nonBlocking=true;camera.add(group);
  const pair=glovePair(),pmx=!!pair?.[1].pmx;
  const fieldGlove=pair?.[1].skin.getObjectByName('Thumb1_R');
  const gripDepth=pair?.[1].skin.userData.shellInset??0;
  const geometry=pair?null:{binding:binding(),jacket:forearm()};
  const cloth=pair?null:new T.MeshStandardMaterial({vertexColors:true,roughness:.89,flatShading:false});
  const hands=[-1,1].map((side,i)=>makeHand(group,side,geometry,cloth,pair?.[i]));
  const knife=knifeRig(group),motion=armMotion();
  const carriedCan=carryCan(group),items={},carryTypes=['AP','HE','wrench',...fuelCans];
  for(const type of carryTypes){
    const o=makeItem(type);o.visible=false;group.add(o);items[type]=o;
  }
  const pistol=makePistol(),eagle=makePistol('pistol2');
  const pistols=[pistol,eagle].map(model=>({
    slide:model.getObjectByName('sidearm.slide'),mag:model.getObjectByName('sidearm.magazine')
  }));
  const smg=makeLongArm('smg'),stick=smg.getObjectByName('smg.magazine');
  const rifle=makeLongArm('rifle'),bolt=rifle.getObjectByName('rifle.bolt');
  const r99=makeLongArm('r99'),r99Mag=r99.getObjectByName('r99.magazine'),r99Bolt=r99.getObjectByName('r99.bolt');
  const ak47=makeLongArm('ak47'),akMag=ak47.getObjectByName('ak47.magazine'),akBolt=ak47.getObjectByName('ak47.bolt');
  group.add(pistol,eagle,smg,rifle,r99,ak47);
  // Only a player who equips a bench weapon needs its viewmodel. Each
  // clone shares immutable geometry with the table but owns its slide.
  const rangeModels=new Map();
  let shown=null;
  function benchModel(id){
    if(!rangeModels.has(id)){
      const model=makeLongArm(id);
      model.visible=false;group.add(model);
      rangeModels.set(id,{model,mag:model.getObjectByName(id+'.magazine'),bolt:model.getObjectByName(id+'.bolt')});
    }
    return rangeModels.get(id);
  }
  const brass=ejection(group);
  const moveStock=handling(),flare=muzzleBloom(),muzzle=V();
  group.add(flare);
  const carrier=smg.getObjectByName('Thompson_bolt'),sightPoint=reflexLens(smg);
  const r99Sight=reflexLens(r99,'r99'),laser=laserSight(camera);
  const laserEmitter=V(-.031,.056,-.343),laserStart=V();
  let recoilAge=1,pack=null,raised=0;
  const grips=gunGrip(pair);
  const gunPose=Q(),gunLocal=Q();
  let draw=0,carried=null,shotCount=0;
  let exchange=0,pull=0,cycling=false,lastFrame=0;
  const pickup=hands.map(()=>({point:V(),rotation:Q(),grip:0,radius:.069,ready:false}));
  const held=V(-.86,.118,-.497).normalize(),wrench=V(-.10,.965,-.23).normalize();
  const jaw=V(),torque=V();
  let repairReach=0,turn=0,lift=0;
  const base=V(),axis=V(),p=V(),target=V(),z=V(),x=V(),y=V();
  const rot=Q(),grasp=Q(),swing=Q(),identity=Q(),pushRot=Q(),basis=new T.Matrix4(),angles=new T.Euler();
  const last=hands.map(()=>({point:V(),rotation:Q(),grip:0,radius:.069,ready:false}));
  let swayX=0,swayY=0,lastYaw,lastPitch,reach=0,oldStep=0,march=0;
  return function update(s,dt,v,pose={}){
    const yaw=v.yaw||0,pitch=v.pitch||0,t=s.time||0,phase=pose.stride||0;
    const smooth=1-Math.exp(-13*dt);
    const count=s.kick?.hand.count??0,fresh=count>shotCount;
    shotCount=count;
    group.visible=s.seat===0&&!s.climb;
    group.rotation.set(0,0,s.external?-(s.outdoor.lean||0)*Math.PI/22.5:0,'ZXY');
    const dx=yaw-(lastYaw??yaw),dy=pitch-(lastPitch??pitch);
    lastYaw=yaw;lastPitch=pitch;
    if(!group.visible){laser(0,laserStart,group.quaternion,null);motion.reset();brass(s,null);draw=swayX=swayY=repairReach=turn=lift=0;for(const hand of last)hand.ready=false;return;}
    march+=((phase===oldStep?0:1)-march)*smooth;oldStep=phase;
    swayX=clamp(swayX*Math.exp(-23*dt)-Math.sin(dx)*.018,-.010,.010);
    swayY=clamp(swayY*Math.exp(-23*dt)-Math.sin(dy)*.014,-.008,.008);
    motion.update(s,v,pose,dt);
    reach=motion.reach;
    const bob=.002*Math.sin(t*2.6)+.007*march*Math.sin(phase*2);
    const type=pose.item||s.holding,tool=type==='wrench',active=items[type];
    const blend=clamp(pose.blend||0,0,1),push=clamp(pose.push||0,0,1);
    const shell=fieldGlove&&(type==='AP'||type==='HE');
    // Retain the last stroke during release, even when the sim clears progress.
    if(!tool||!s.external)repairReach=turn=lift=0;
    else if(s.work==='repair'&&s.holding==='wrench'){
      // Four strokes, allowing time to extend the arms before the first pull.
      const stroke=(clamp((s.progress-.07)/.90,0,1)*4)%1;
      const pull=smoothstep(stroke,0,.56)-smoothstep(stroke,.61,.96);
      const reset=smoothstep(stroke,.52,.70)-smoothstep(stroke,.85,1);
      // Limit wrist speed when the player releases and immediately clicks again.
      turn+=clamp(pull-turn,-7*dt,7*dt);
      lift+=clamp(reset-lift,-15*dt,15*dt);
      repairReach=Math.min(1,repairReach+dt*5);
    }else repairReach=Math.max(0,repairReach-dt*4);
    const contact=smoothstep(repairReach,0,1);
    // Shorten the first-person view model about the eye when carrying close
    // to the body. Keep its on-screen scale and restore real-world units at contact.
    group.scale.setScalar(lerp(.52,1,blend));
    const narrow=clamp(camera.aspect/1.3,.66,1),depth=(1-narrow)*.29;
    for(const k of carryTypes)items[k].visible=k===type;
    const can=isCan(type);
    carriedCan.place(can?active:null,s,dt,pose,blend,bob+swayY,swayX+.007*march*Math.cos(phase),depth);
    if(active&&!can){
      base.set(tool?.217:.222,tool?-.283:-.187,tool?-.446:-.429);
      base.x+=swayX+.008*march*Math.cos(phase);base.y+=swayY+bob;base.z-=depth+(s.extension||0);
      if(blend&&pose.base)base.lerp(pose.base,blend);
      axis.copy(tool?wrench:held);
      if(tool){
        axis.x+=.025*Math.sin(t*2.3)+.045*march*Math.cos(phase);
        axis.normalize();
        if(contact){
          // Rotate about the open jaw. Lift it clear on the return stroke,
          // then settle back onto the same pin at the crosshair.
          const angle=.14+.81*turn;
          torque.set(-Math.sin(angle),Math.cos(angle),-.23-.11*lift).normalize();
          jaw.copy(base).addScaledVector(axis,.316);
          target.set(0,0,-.59-depth+.045*lift).addScaledVector(torque,-.04*lift);
          jaw.lerp(target,contact);
          axis.lerp(torque,contact).normalize();
          base.copy(jaw).addScaledVector(axis,-.316);
        }
      }
      if(blend&&pose.dir){
        swing.setFromUnitVectors(axis,pose.dir);
        swing.slerp(identity,1-blend);
        axis.applyQuaternion(swing).normalize();
      }
      active.position.copy(base);
      active.quaternion.setFromUnitVectors(up,axis);
    }
    const kit=s.kit;
    const weapon=kit?.slots[kit.active],armed=!active&&kit&&(gunReady(s)||s.external&&!!s.melee&&isGun(weapon));
    const sniping=weapon==='rifle',automatic=isAutomatic(weapon),laserGun=weapon==='ak47',long=isLongGun(weapon);
    const rig=armed?rangeRigs[weapon]:null;
    if(shown)shown.model.visible=false;
    shown=rig?benchModel(weapon):null;
    const heavy=weapon==='pistol2';
    const gun=shown?shown.model:sniping?rifle:weapon==='smg'?smg:weapon==='r99'?r99:weapon==='ak47'?ak47:heavy?eagle:pistol;
    if(!armed||!draw||carried!==weapon){exchange=pull=0;cycling=false;recoilAge=1;}
    // An empty click has a cooldown too. Only a real shot leaves a case
    // to extract when the bolt opens, including just before a reload.
    cycling=armed&&sniping&&kit.delay>0&&(cycling||fresh);
    if(armed&&(!draw||carried!==weapon)){
      draw=0;
      // Snapshot the last visible pose once, including a half-finished
      // switch. Never chase a target with a frame-dependent percentage.
      for(let i=0;i<2;i++){
        const from=pickup[i],prev=last[i];
        from.point.copy(prev.point);from.rotation.copy(prev.rotation);
        from.grip=prev.grip;from.radius=prev.radius;from.ready=prev.ready;
      }
    }
    carried=weapon;
    draw=armed?Math.min(1,draw+dt/.273):0;
    const latch=smoothstep(draw,0,.44),drawLift=smoothstep(draw,.12,1);
    const slashing=knife(s,hands,narrow,depth);
    if(s.pack!=null&&!s.holding&&!s.melee){
      if(!pack){pack=fieldCase();group.add(pack);}
      pack.visible=true;
      raised=Math.min(1,raised+dt*4.2);
      const hoist=1-smoothstep(raised,0,1);
      pack.position.set(swayX+.008*march*Math.cos(phase),-.319+swayY+bob-.19*hoist,-.545-depth-.028*hoist);
      pack.rotation.set(.064+.03*hoist,swayX*.9,-.016*march*Math.cos(phase)+swayX*.65,'YXZ');
      // The glove's closed fingers form a slightly oblique channel.
      rot.copy(pack.quaternion).multiply(grasp.setFromEuler(angles.set(fieldGlove?.291:0,0,0)));
      for(let i=0;i<2;i++){
        p.set((i?1:-1)*caseHandle,0,0).applyQuaternion(pack.quaternion).add(pack.position);
        hands[i](p,rot,.97,.020,0);
        last[i].ready=false;
      }
      brass(s,null);laser(0,laserStart,group.quaternion,null);
      rifle.visible=smg.visible=pistol.visible=eagle.visible=r99.visible=ak47.visible=flare.visible=false;
      return;
    }
    raised=0;
    if(pack)pack.visible=false;
    if(slashing){
      brass(s,null);laser(0,laserStart,group.quaternion,null);
      rifle.visible=smg.visible=pistol.visible=eagle.visible=r99.visible=ak47.visible=flare.visible=false;
      if(active)active.visible=false;
      for(const hand of last)hand.ready=false;
      return;
    }
    // Blend the sight path without changing its endpoint or shot axis.
    // The ocular housing takes over as the stock reaches the cheek.
    const optic=armed?(kit.aim||0):0;
    const aim=lerp(optic,smoothstep(optic,0,1),.64);
    // Show an impulse even when a slow frame has outlasted the muzzle flash.
    // The barrel rises about the grip, checks, then settles with a small dip.
    const pulse=armed&&fresh&&kit.delay>(sniping?.86:0);
    const kick=armed?Math.max(kit.kick||0,pulse?.84:0):0;
    const age=1-kick;
    recoilAge=pulse?Math.min(.022,age/kickRecovery(weapon)):recoilAge+dt;
    const climb=viewImpulse(weapon,recoilAge);
    const boltPhase=cyclePulse(recoilAge);
    const shoulder=climb*(1-.55*aim),wrist=climb*(1-(heavy?.68:.85)*aim);
    const twist=Math.sin(2.17*count)*wrist;
    const dry=armed&&kit.ammo===0;
    const cycle=armed&&kit.reload>0?clamp(1-kit.reload/reloadPeriod(kit),0,1):0;
    // The magazine seats just ahead of the support hand. On interruption
    // limit only their return speed. Include frames spent in third person.
    const elapsed=Math.max(dt,t-lastFrame);
    lastFrame=t;
    exchange=Math.max(exchange-elapsed/.145,smoothstep(cycle,.02,.31)*(1-smoothstep(cycle,.70,1)));
    const withdraw=dry?smoothstep(cycle,.12,.29):smoothstep(cycle,.16,.39);
    const insert=dry?smoothstep(cycle,.46,.71):smoothstep(cycle,.54,.76);
    pull=Math.max(pull-elapsed/.117,withdraw*(1-insert));
    // The optic overlay takes over once the shooter's eye reaches the lens.
    if(armed&&sniping&&optic>.55){brass(s,null);laser(0,laserStart,group.quaternion,null);group.visible=false;return;}
    if(shown)shown.model.visible=true;
    r99.visible=armed&&weapon==='r99';ak47.visible=armed&&weapon==='ak47';
    rifle.visible=armed&&sniping;smg.visible=armed&&weapon==='smg';
    pistol.visible=armed&&gun===pistol;eagle.visible=armed&&heavy;
    flare.visible=armed&&age<.28;
    // Reloading and cycling share one physical bolt. Never add their
    // displacements or eject a second case when returning to the grip.
    const action=cycling?1-kit.delay/1.10:1;
    const lever=Math.max(exchange,smoothstep(action,.15,.32)*(1-smoothstep(action,.63,.75)));
    const travel=smoothstep(action,.29,.45)*(1-smoothstep(action,.49,.65));
    const slideBack=Math.max(exchange,travel);
    const liftHand=Math.max(exchange,smoothstep(action,.035,.18)*(1-smoothstep(action,.76,.92)));
    if(armed){
      // Drop the grip towards the chest before bringing the barrel up.
      // A small lateral arc clears the support wrist during a quick swap.
      const rise=1-drawLift,arc=Math.sin(drawLift*Math.PI);
      const rest=1-aim;
      const seat=cycle?smoothstep(cycle,.68,.746)*(1-smoothstep(cycle,.746,.824)):0;
      const arcOut=dry?Math.sin(Math.PI*pull):0;
      if(long){
        const stock=rig?rig.weight:sniping?1:weapon==='ak47'?.80:weapon==='r99'?.58:.62;
        // The R-99 window sits 11 mm above the Thompson reflex axis.
        const liftOptic=rig?rig.lift:weapon==='r99'?.011:laserGun?.042:0;
        const relay=laserGun||weapon==='halo'?1:weapon==='smg'?(kit.opticBlend||0):0;
        gun.position.set(
          ((pmx?.154:.139)+swayX+.006*march*Math.sin(phase))*rest-.06*exchange+.007*twist+.019*arc,
          (sniping?-.091:-.077-(.086+.064*relay)*aim-liftOptic*aim)+(-.070+swayY+bob*.75)*rest-.207*rise+.022*wrist*stock+.027*exchange,
          -.319-.008*aim+.107*rise+.045*shoulder*stock+(sniping?.022:-.012)*exchange-depth*.14);
        gunPose.setFromEuler(angles.set(.089*rest+.149*wrist*stock-.486*rise+.16*exchange,
          .204*rest+.196*exchange-.012*twist,-.115*rest-.63*exchange-.13*arc+.042*twist,'YXZ'));
        const boltTravel=Math.max(boltPhase,dry&&cycle?smoothstep(cycle,.04,.1)*(1-smoothstep(cycle,.79,.835)):0);
        const magDrop=weapon==='r99'?.185:weapon==='ak47'?.175:.205;
        const mag=shown?shown.mag:weapon==='smg'?stick:weapon==='r99'?r99Mag:laserGun?akMag:null;
        if(mag){
          mag.position.set(-.023*pull-.019*arcOut,-magDrop*pull,.025*pull);
          mag.rotation.set(.075*pull,.1*pull,-.079*pull);
        }
        if(shown)shown.bolt.position.z=rig.stroke*boltTravel;
        if(carrier)carrier.position.z=.043*boltTravel;
        if(r99Bolt)r99Bolt.position.z=.036*boltTravel;
        if(akBolt)akBolt.position.z=.045*boltTravel;
        bolt.position.z=.093*slideBack;
        bolt.rotation.z=.99*lever;
      }else{
        const {slide,mag}=pistols[heavy?1:0];
        // The service pistol has level 48 mm irons. Preserve each
        // holstered height and bring the actual front post onto the ray.
        const sight=heavy?lerp(.059,eagleSight,aim):lerp(.044,.048,aim);
        gun.position.set(
          ((pmx?.161:.155)+swayX+.006*march*Math.sin(phase))*rest-.061*exchange+.009*twist,
          -sight+(-.087+swayY+bob*.75)*rest-.235*rise+(heavy?.035:.024)*wrist+.041*exchange,
          (pmx?-.368+.023*aim:-.406-.005*aim)+.049*rise+(heavy?.085:.068)*shoulder+.058*exchange-depth*.6);
        gunPose.setFromEuler(angles.set(.025*rest+(heavy?eaglePitch*aim:0)+(heavy?.4:.251)*wrist-.44*rise+.27*exchange,
          .206*rest+.118*exchange-.014*twist,-.075*rest-.64*exchange-.156*arc+(heavy?.117:.064)*twist,'YXZ'));
        // An empty pistol locks back until the new magazine seats.
        const locked=kit.ammo===0?1-smoothstep(cycle,.77,.91):0;
        slide.position.z=(heavy?.05:.036)*Math.max(locked,boltPhase);
        mag.position.set(-.023*pull-.014*arcOut,-(heavy?.158:.142)*pull,.036*pull);
        mag.rotation.z=-.077*pull;
      }
      moveStock(gun,gunPose,s,pose,dt,aim,exchange,drawLift,long);
      gun.position.y+=.012*seat;
      gun.position.z+=.012*climb*(1-.48*aim);
      turnForCheck(s,gun,gunPose,long);
      gun.quaternion.copy(gunPose);
      // The world magnifies independently of the 76° arms camera. Lower
      // the complete view model together to clear the relay lens.
      if(weapon==='halo')group.rotation.x=-.42*aim;
      else if(laserGun)group.rotation.x=-.36*aim;
      else if(weapon==='smg')group.rotation.x=-.27*(kit.opticBlend||0)*aim;
      if(weapon==='smg')sightPoint?.(0);
      if(weapon==='r99')r99Sight?.(0);
      if(flare.visible){
        const muzzleY=rig?rig.height:sniping?.018:weapon==='ak47'?.048:weapon==='r99'?.053:automatic?.030:heavy?.028:.024;
        const muzzleZ=rig?rig.end:sniping?-.754:weapon==='ak47'?-.589:weapon==='r99'?-.411:automatic?-.536:heavy?-.24:-.196;
        muzzle.set(0,muzzleY,muzzleZ);
        flare.position.copy(muzzle.applyQuaternion(gunPose).add(gun.position));
        flare.quaternion.copy(gunPose);flare.rotateZ(count*2.4+age);
        const light=1-smoothstep(age,.11,.28);
        const flame=rig?rig.flash:sniping?1.95:weapon==='ak47'?1.62:weapon==='r99'?1.25:automatic?1.42:heavy?1.8:1.12;
        const size=flame*(1-.44*aim)*(.8+.2*light);
        flare.scale.setScalar(size);
        flare.material.uniforms.strength.value=light*(1-.49*aim);
      }
    }
    if(armed&&laserGun&&!s.inspection&&!kit.reload&&!s.melee){
      laserStart.copy(laserEmitter).applyQuaternion(gunPose).add(gun.position);
      // The side emitter is a hip aid. As the eye meets the prism, its
      // single reticle takes over. The world camera already tracks handAxis.
      const assist=(1-smoothstep(aim,0,.44))*(1-exchange)*drawLift;
      laser(assist,laserStart,group.quaternion,null);
    }else laser(0,laserStart,group.quaternion,null);
    brass(s,armed?weapon:null,gun,pulse,travel);
    for(let i=0;i<2;i++){
      const side=i?1:-1,extend=i?.88*reach:0;
      const flex=motion.free(side,p,rot,s,camera,swayX,swayY,+(tool||push>.02));
      let grip=0,press=0,gunWeight=0;
      if(armed){
        // Gun-local wrist targets keep the hands attached through recoil.
        grip=1;
        if(i&&sniping){
          // Lift, draw back, close and rotate the bolt before settling the hand.
          const hand=liftHand;
          // The unpadded palm rests higher on the sloping wooden stock.
          if(pmx)p.set(.022,-.032,.027);
          else p.set(.004,-.030,.012);
          target.set(.072,.001,.033+.094*slideBack);
          target.y+=.069*lever;
          p.lerp(target,hand);
          if(pmx)angles.set(lerp(.52,-.07,hand),lerp(-.32,-.16,hand),lerp(.27,-.65,hand),'YXZ');
          else angles.set(.85-.92*hand,-.16,-.03-.62*hand,'YXZ');
          gunLocal.setFromEuler(angles);
        }else if(!i&&long){
          // Cradle the fore-end in the support hand. Follow the stick magazine
          // out and back, or reach above the action when loading the rifle.
          const cradle=pmx&&sniping;
          if(cradle)p.set(-.004,-.043,-.31);
          else p.set(-.003,-.008,-.30);
          if(!pmx)p.z+=sniping?.086:.058;
          if(rig){
            p.z=rig.grip;
            target.set(-.01-.022*pull,-.1-.205*pull,-.121+.025*pull);
          }else if(automatic)target.set(-.01-.022*pull,-.13-.17*pull,-.16+.023*pull);
          // Load next to the receiver so the sleeve stays below the
          // camera even when the hand is highest over the open bolt.
          else target.set(-.049,.048+.049*pull,-.064-.008*pull);
          p.lerp(target,exchange);
          if(cradle)angles.set(lerp(1.30,.18,exchange),lerp(-.52,-.6,exchange),lerp(.49,-.34,exchange)-.25*pull,'YXZ');
          else angles.set(1.28-1.1*exchange,-.42-.18*exchange,-.34-.25*pull,'YXZ');
          gunLocal.setFromEuler(angles);
        }else if(i){
          // Clear the solid SMG stock while keeping the thumb below its guard.
          if(long&&pmx)p.set(-.005,-.068,.011+gripDepth*.73);
          else p.set(.002,-.072,.012);
          gunLocal.setFromEuler(angles.set(-.20,-.09,.028,'YXZ'));
        }else{
          p.set(-.003-.022*pull,-.079-.183*pull,-.024+.036*exchange+.052*pull);
          gunLocal.setFromEuler(angles.set(.20-.42*pull,-.195-.06*pull,-.18-.35*pull,'YXZ'));
        }
        if(pmx)p.z-=.012*(1-exchange);
        if(grips){
          gunWeight=i?(sniping?1-liftHand:1):1-exchange;
          grips.mount(weapon,i,p,gunLocal,gunWeight);
        }
        p.applyQuaternion(gunPose).add(gun.position);
        rot.copy(gunPose).multiply(gunLocal);
      }else if(can){
        grip=1;carriedCan.grasp(active,i,p,rot);
      }else if(contact&&i===0){
        // Brace just left of the repair point, palm turned against the track.
        target.set(-.135-.005*turn,-.123-.008*turn,-.552-depth);
        grasp.setFromEuler(angles.set(1.19,1.24,-.14+.055*turn,'YXZ'));
        p.lerp(target,contact);rot.slerp(grasp,contact);
      }else if(active&&(!tool||i===1)){
        grip=i?1:1-smoothstep(push,shell?.105:0,.26);
        const along=tool ? .116 : i ? .093 : .405;
        target.copy(base).addScaledVector(axis,along);
        if(tool){
          grasp.setFromUnitVectors(up,axis);
        }else{
          // Mirror thumb directions so both palms cradle the cartridge.
          y.copy(held).multiplyScalar(side);
          x.crossVectors(y,z.set(0,.38,1)).normalize();
          z.crossVectors(x,y);
          grasp.setFromRotationMatrix(basis.makeBasis(x,y,z));
          // Support the nose with one hand and roll the other over the base.
          grasp.multiply(swing.setFromAxisAngle(up,(i?-2.10:-2.38)*side));
          swing.setFromUnitVectors(held,axis);
          grasp.premultiply(swing);
          if(i===1&&push>0){
            const amount=smoothstep(push,0,shell?.18:.49);
            // Open the fingers and keep the heel flush against the base,
            // even when looking at the breech from an angle.
            if(pair){
              press=amount;
              if(shell){
                // Circle the rim, press flush and clear the moving slide.
                const clear=smoothstep(push,.91,1);
                target.addScaledVector(axis,-.0335*amount-.157*clear-.028*Math.sin(Math.PI*amount));
                target.x+=.096*clear;target.y-=.069*clear;
              }else target.addScaledVector(axis,-.039*amount);
              x.copy(axis).negate();
              y.crossVectors(z.set(.32,-1,0),x).normalize();
              z.crossVectors(x,y);
              pushRot.setFromRotationMatrix(basis.makeBasis(x,y,z));
            }else{
              target.addScaledVector(axis,-.139*amount);
              pushRot.setFromEuler(angles.set(.1,-1.26,.18,'YXZ'));
            }
            grasp.slerp(pushRot,amount);
          }
        }
        if(shell)target.addScaledVector(x.set(side,0,0).applyQuaternion(grasp),
          .005*(1-press)+.028*Math.sin(Math.PI*press));
        p.lerp(target,grip);rot.slerp(grasp,grip);
      }
      // The object follows its world anchor exactly. Hands reach to it on
      // pickup and ease back after the object changes owner.
      const prior=last[i],radius=can?(i?.067:.014):armed?(i?.019:.031)+(heavy?.004:0):tool ? .017 : .069;
      const from=pickup[i],acquiring=armed&&latch<1&&from.ready;
      if(acquiring){
        p.lerp(from.point,1-latch);
        rot.slerp(from.rotation,1-latch);
        grip=lerp(from.grip,grip,latch);
        gunWeight*=latch;
      }
      const changing=!armed&&(active ? s.motion&&!s.motion.reverse : prior.grip>.002);
      if(changing&&prior.ready){
        const lag=Math.exp(-(active?32:19)*dt);
        p.lerp(prior.point,lag);
        rot.slerp(prior.rotation,lag);
        grip=lerp(grip,prior.grip,lag);
      }
      prior.point.copy(p);prior.rotation.copy(rot);
      prior.grip=grip;prior.ready=true;
      if(active||armed)prior.radius=acquiring?lerp(from.radius,radius,latch):radius;
      hands[i](p,rot,grip,prior.radius,extend,armed&&weapon,kick,flex,i?press:contact,press,shell?grip:0);
      if(gunWeight)grips.curl(weapon,i,gunWeight,kick);
    }
  };
}
