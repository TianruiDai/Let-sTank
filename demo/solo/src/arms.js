// First person gloves. Distances are metres, in the player's eye frame.
import * as T from 'three';
import {carryCan} from './carry.js';
import {fuelCans,isCan} from './fuel.js';
import {makePistol} from './pistol.js';
import {makeLongArm} from './longarm.js';
import {armed as gunReady,reloadPeriod} from './kit.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const Q=()=>new T.Quaternion();
const {smoothstep,clamp,lerp}=T.MathUtils;
const leather=0xc97033, light=0xe99a48, edge=0xfabb66, suede=0xad5327, seam=0x703522;
const rib=0x37432a, canvas=0x708249, fold=0x52643b, gold=0xf7bc42;
const up=V(0,1,0),back=V(0,0,1);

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
  const pad=(c,x,y,z,w,h,d,r=.006,...rot)=>add(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z,...rot);
  const band=(c,z,h,r,t=r)=>add(new T.CylinderGeometry(t,r,h,12),c,0,0,z,Math.PI/2);
  // Tapered cross sections give leather a soft crown, asymmetric heel
  // and rolled finger pads. A finger occupies just one mesh per joint.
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
  draw(pad,band,loft);
  const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());return g;
}
function palmGeometry(){
  return form((pad,band,loft)=>{
    loft(leather,[[-.052,.012,.045,0,.005],[-.042,.022,.056,0,.004],
      [-.015,.026,.057],[.013,.025,.055,-.001],[.038,.024,.048,-.004,-.004],
      [.065,.022,.038,-.003,-.008]],16);
    // Padded thumb base and the back of the glove.
    loft(suede,[[-.021,.003,.009,-.015,.023],[.003,.014,.026,-.016,.017],
      [.022,.016,.026,-.015,.019],[.045,.004,.009,-.012,.01]]);
    loft(0xd77a38,[[-.046,.005,.031,.011,.003],[-.028,.009,.045,.015,.003],
      [.002,.009,.046,.017],[.026,.006,.039,.016,-.003],[.039,.003,.024,.011,-.007]]);
    for(let i=0;i<4;i++){
      const y=[.037,.013,-.011,-.034][i],z=[-.044,-.047,-.044,-.036][i];
      loft(0xe28b43,[[z-.007,.004,.006,.009,y],[z+.006,.010,.013,.010,y],
        [z+.020,.007,.012,.014,y*.95],[z+.030,.003,.006,.016,y*.93]],9);
      // Raised piping follows the spread of the metacarpals.
      if(i<3)pad(suede,.025,(1-i)*.022,.002,.002,.002,.043,.001,-(1-i)*.122);
    }
    loft(seam,[[.031,.026,.043,-.003,-.004],[.036,.034,.049,-.004,-.004],
      [.060,.036,.049,-.004,-.006],[.067,.032,.045,-.004,-.006]],16);
    loft(suede,[[.036,.035,.050,-.003,-.005],[.056,.036,.050,-.004,-.006]],16);
    pad(leather,.027,.002,.047,.014,.057,.023,.005);
    for(let i=0;i<5;i++)pad(edge,.034,.018-i*.009,.040,.0015,.005,.0014,.0006);
    pad(seam,.023,.028,.048,.017,.022,.022,.006,0,0,.54);
    pad(gold,.029,.032,.048,.010,.015,.016,.004,0,0,.54);
  });
}
function segment(length,width,shade,tip=false){
  return form((pad,band,loft)=>{
    const r=width*.52,z=-length;
    loft(shade,[[z-.004,.27*r,.25*r,-.001],[z+.002,.91*r,.87*r,-.001],
      [z*.58,1.01*r,.97*r],[z*.13,1.025*r,r],[.004,.92*r,.91*r],[.009,.43*r,.46*r]],10);
    loft(tip?0xc97537:light,[[z*.85,.12*r,.32*r,.74*r],
      [z*.52,.26*r,.67*r,.82*r],[z*.17,.18*r,.64*r,.85*r],[0,.11*r,.37*r,.85*r]],8);
    if(!tip)loft(suede,[[z+.002,.93*r,.87*r,-.001],[z+.004,.97*r,.93*r,-.001]],10);
  });
}
function forearm(){
  return form((pad,band)=>{
    band(rib,.044,.112,.048,.059);
    for(let i=0;i<5;i++)band(i%2?canvas:fold,.012+.012*i,.013,.051+i*.002);
    band(fold,.081,.048,.07,.076);
    band(canvas,.23,.27,.076,.097);
    band(rib,.071,.014,.073);
    band(0x869251,.092,.024,.077,.076);
    band(fold,.119,.024,.079,.077);
    band(0x7e8e4d,.268,.056,.087,.094);
    band(fold,.30,.035,.093,.095);
    pad(rib,0,.077,.171,.079,.009,.069,.004,-.076);
    for(const z of [.156,.18])for(const side of [-1,1])
      pad(gold,.014*side,.083,z,.035,.006,.009,.002,-.1,-side*.47);
  });
}

// X faces out through the back of the glove. The four fingers curl around
// the far side of a cylinder, and the opposable thumb braces its near side.
function makeHand(parent,side,geometry,material){
  const joint=new T.Group();joint.scale.x=side;parent.add(joint);
  const mesh=(g,p)=>{const m=new T.Mesh(g,material);p.add(m);return m;};
  const palm=mesh(geometry.palm,joint),sleeve=mesh(geometry.jacket,parent);
  sleeve.scale.x=sleeve.scale.y=.88;
  const fingers=[.94,1,.94,.78].map((size,i)=>{
    const a=mesh(geometry.upper,palm),b=mesh(geometry.middle,a),c=mesh(geometry.tip,b);
    a.position.set(-.002,.038-i*.024,-.037);
    a.scale.set(1,1,size);
    b.position.z=-.046;c.position.z=-.037;
    return [a,b,c];
  });
  const thumb=mesh(geometry.thumb,palm),tip=mesh(geometry.end,thumb);
  thumb.position.set(-.015,.033,.020);tip.position.z=-.049;
  const origin=V(),end=V(),elbow=V(side*.37,-.47,-.064);
  function place(pos,rot,grip,radius,point,gun=0,trigger=0,flex=0,brace=0){
    joint.position.copy(pos);joint.quaternion.copy(rot);
    const tight=grip*clamp((.068-radius)/.05,0,1);
    const offset=lerp(.049,radius+.019,grip);
    palm.position.x=offset;
    fingers.forEach(([a,b,c],i)=>{
      const idle=lerp(.21+i*.103+flex*(.68+i*.12)-(i===0?point*.24:0),.06+i*.016,brace);
      const index=gun>0&&side>0&&i===0;
      a.rotation.y=index?.30+trigger*.11:lerp(idle,.64,grip)+tight*.30;
      a.rotation.x=(1.5-i)*(.080+.052*brace)*(1-grip)+(index?.095:0);
      b.rotation.y=index?1.39+trigger*.38:lerp(idle*1.32,.49,grip)+tight*.98;
      c.rotation.y=index?1.11:lerp(idle*.88,.43,grip)+tight*.64;
      a.position.z=lerp([-.044,-.047,-.044,-.036][i],index?-.012:-.003,tight);
    });
    thumb.rotation.set(lerp(.53+.08*point,.22,grip),lerp(.77+.24*flex,2.39,grip)-tight*.87,.13);
    tip.rotation.y=lerp(-.58,-.62,grip)-tight*.41;
    tip.rotation.x=.045-.27*point-.085*brace;
    if(gun){
      // Both thumbs follow the slide, with the support thumb farther forward.
      thumb.rotation.set(side>0?.09:.24,side>0?1.78:.48,0);
      tip.rotation.y=side>0?-1.39:-.72;
      tip.rotation.x=.08;
    }
    // Always anchor the cuff inside the wrist; draw the arm to an offscreen elbow.
    origin.set((offset-.002)*side,-.015,.067).applyQuaternion(rot).add(pos);
    end.copy(elbow).sub(origin);
    sleeve.position.copy(origin);
    sleeve.scale.z=end.length()/.35;
    sleeve.quaternion.setFromUnitVectors(back,end.normalize());
  }
  return place;
}

export function buildArms(camera,makeItem){
  const group=new T.Group();
  group.name='crew.arms';group.userData.nonBlocking=true;camera.add(group);
  const geometry={palm:palmGeometry(),jacket:forearm(),
    upper:segment(.046,.024,leather),middle:segment(.037,.023,leather),tip:segment(.029,.022,leather,true),
    thumb:segment(.049,.035,leather),end:segment(.043,.031,light,true)};
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.89,flatShading:false});
  const hands=[makeHand(group,-1,geometry,cloth),makeHand(group,1,geometry,cloth)];
  const carriedCan=carryCan(group),items={},carryTypes=['AP','HE','wrench',...fuelCans];
  for(const type of carryTypes){
    const o=makeItem(type);o.visible=false;group.add(o);items[type]=o;
  }
  const pistol=makePistol(),slide=pistol.getObjectByName('sidearm.slide'),mag=pistol.getObjectByName('sidearm.magazine');
  const smg=makeLongArm('smg'),stick=smg.getObjectByName('smg.magazine');
  const rifle=makeLongArm('rifle'),bolt=rifle.getObjectByName('rifle.bolt');
  group.add(pistol,smg,rifle);
  const flare=new T.Group();
  const muzzle=V();
  group.add(flare);
  for(let i=0;i<5;i++){
    const ray=new T.Mesh(new T.ConeGeometry(i?.013:.029,i?.089:.146,6),
      new T.MeshBasicMaterial({color:i?0xffb632:0xfff4b5,toneMapped:false}));
    ray.rotation.x=-Math.PI/2;
    if(i){ray.rotation.order='ZXY';ray.rotation.x+=.61;ray.rotation.z=i*Math.PI/2;}
    ray.position.set(0,i?.038:.073,0).applyQuaternion(ray.quaternion);
    flare.add(ray);
  }
  const gunPose=Q(),gunLocal=Q();
  let draw=0,carried=null;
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
    group.visible=s.seat===0&&!s.climb;
    const dx=yaw-(lastYaw??yaw),dy=pitch-(lastPitch??pitch);
    lastYaw=yaw;lastPitch=pitch;
    if(!group.visible){draw=swayX=swayY=repairReach=turn=lift=0;for(const hand of last)hand.ready=false;return;}
    march+=((phase===oldStep?0:1)-march)*smooth;oldStep=phase;
    swayX=clamp(swayX*(1-smooth)-Math.sin(dx)*.036,-.021,.021);
    swayY=clamp(swayY*(1-smooth)-Math.sin(dy)*.027,-.014,.014);
    reach+=((pose.reach||0)-reach)*smooth;
    const bob=.005*Math.sin(t*2.6)+.012*march*Math.sin(phase*2);
    const type=pose.item||s.holding,tool=type==='wrench',active=items[type];
    const blend=clamp(pose.blend||0,0,1),push=clamp(pose.push||0,0,1);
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
    const weapon=kit?.slots[kit.active],armed=!active&&kit&&gunReady(s);
    const sniping=weapon==='rifle',automatic=weapon==='smg',long=sniping||automatic;
    const gun=sniping?rifle:automatic?smg:pistol;
    if(carried!==weapon)draw=0;
    carried=weapon;
    draw=armed?Math.min(1,draw+dt*4.2):0;
    const aim=armed?(kit.aim||0):0,kick=armed?(kit.kick||0):0;
    const cycle=armed&&kit.reload>0?clamp(1-kit.reload/reloadPeriod(kit),0,1):0;
    const exchange=smoothstep(cycle,.02,.31)*(1-smoothstep(cycle,.70,1));
    const pull=smoothstep(cycle,.13,.38)*(1-smoothstep(cycle,.55,.76));
    // The optic overlay takes over once the shooter's eye reaches the lens.
    if(armed&&sniping&&aim>.75){group.visible=false;return;}
    rifle.visible=armed&&sniping;smg.visible=armed&&automatic;pistol.visible=armed&&!long;
    flare.visible=armed&&kick>.73;
    const action=armed&&sniping&&!cycle?1-kit.delay/1.10:1;
    const lever=smoothstep(action,.15,.32)*(1-smoothstep(action,.63,.75));
    const travel=smoothstep(action,.29,.45)*(1-smoothstep(action,.49,.65));
    const liftHand=smoothstep(action,.035,.18)*(1-smoothstep(action,.76,.92));
    if(armed){
      const rise=1-smoothstep(draw,0,1);
      const rest=1-aim;
      if(long){
        const easeKick=kick*(sniping?1:.48);
        gun.position.set(
          (.165+swayX+.006*march*Math.sin(phase))*rest-.06*exchange,
          (sniping?-.091:-.077)+(-.070+swayY+bob*.75)*rest-.251*rise+.016*easeKick+.027*exchange,
          -.406+.047*easeKick-.05*exchange-depth*.65);
        gunPose.setFromEuler(angles.set(.089*rest+.125*easeKick-.36*rise+.16*exchange,
          .204*rest+.196*exchange,-.115*rest-.63*exchange+.025*easeKick,'YXZ'));
        stick.position.set(-.023*pull,-.205*pull,.025*pull);
        bolt.position.z=.093*(travel+exchange);
        bolt.rotation.z=.99*(lever+exchange);
      }else{
        gun.position.set(
          (.155+swayX+.006*march*Math.sin(phase))*rest-.061*exchange,
          -.044+(-.087+swayY+bob*.75)*rest-.235*rise+.024*kick+.041*exchange,
          -.443-.046*aim+.055*kick+.058*exchange-depth*.6);
        gunPose.setFromEuler(angles.set(.025*rest+.22*kick-.44*rise+.27*exchange,
          .206*rest+.118*exchange,-.075*rest-.64*exchange+.042*kick,'YXZ'));
        slide.position.z=.036*smoothstep(kick,.33,.86)+.028*smoothstep(cycle,.78,.85)*(1-smoothstep(cycle,.85,.94));
        mag.position.set(-.023*pull,-.134*pull,.036*pull);
      }
      gun.quaternion.copy(gunPose);
      if(flare.visible){
        muzzle.set(0,sniping?.018:automatic?.030:.024,sniping?-.754:automatic?-.536:-.196);
        flare.position.copy(muzzle.applyQuaternion(gunPose).add(gun.position));
        flare.quaternion.copy(gunPose);flare.rotateZ(t*105);
        flare.scale.setScalar(sniping?1.9:automatic?1.26:1);
      }
    }
    for(let i=0;i<2;i++){
      const side=i?1:-1,extend=i?reach:reach*.18;
      const rhythm=side*march*Math.sin(phase);
      const breath=Math.sin(t*2.19+.42*side),roll=Math.sin(t*1.6+.53*side);
      p.set(side*(.212*narrow-.048*extend+.004*roll)+swayX,
        -.249+.044*extend+swayY+bob*.67+.019*rhythm+.005*breath+.004*side,
        -.448-.058*extend+.043*rhythm-depth*.5+.004*roll);
      rot.setFromEuler(angles.set(-.087+.15*extend+.053*rhythm+.028*roll,(.16+.04*breath)*side,(.76+.076*breath-.072*rhythm)*side,'YXZ'));
      let grip=0;
      if(armed){
        // Gun-local wrist targets keep the hands attached through recoil.
        grip=1;
        if(i&&sniping){
          // Lift, draw back, close and rotate the bolt before settling the hand.
          const hand=liftHand+exchange;
          p.set(.004,-.030,.012);
          target.set(.072,.001,.033+.094*(travel+exchange));
          target.y+=.069*(lever+exchange);
          p.lerp(target,hand);
          gunLocal.setFromEuler(angles.set(.85-.92*hand,-.16,-.03-.62*hand,'YXZ'));
        }else if(!i&&long){
          // Cradle the fore-end in the support hand. Follow the stick magazine
          // out and back, or reach above the action when loading the rifle.
          p.set(-.003,-.008,-.30);
          if(automatic)target.set(-.01-.022*pull,-.13-.17*pull,-.16+.023*pull);
          else target.set(-.049,.053+.096*pull,-.074-.031*pull);
          p.lerp(target,exchange);
          gunLocal.setFromEuler(angles.set(1.28-1.1*exchange,-.42-.18*exchange,-.34-.25*pull,'YXZ'));
        }else if(i){
          p.set(.002,-.063,.009);
          gunLocal.setFromEuler(angles.set(-.20,-.09,.028,'YXZ'));
        }else{
          p.set(-.003-.022*pull,-.079-.183*pull,-.024+.036*exchange+.052*pull);
          gunLocal.setFromEuler(angles.set(.20-.42*pull,-.195-.06*pull,-.18-.35*pull,'YXZ'));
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
        grip=i?1:1-smoothstep(push,0,.26);
        const along=tool ? .116 : i ? .105 : .411;
        target.copy(base).addScaledVector(axis,along);
        if(tool){
          grasp.setFromUnitVectors(up,axis);
        }else{
          // Mirror thumb directions so both palms cradle the cartridge.
          y.copy(held).multiplyScalar(-side);
          x.crossVectors(y,z.set(0,.38,1)).normalize();
          z.crossVectors(x,y);
          grasp.setFromRotationMatrix(basis.makeBasis(x,y,z));
          swing.setFromUnitVectors(held,axis);
          grasp.premultiply(swing);
          if(i===1&&push>0){
            const amount=smoothstep(push,0,.49);
            target.addScaledVector(axis,-.139*amount);
            // In the last phase the heel of the hand pushes the base.
            pushRot.setFromEuler(angles.set(.1,-1.26,.18,'YXZ'));
            grasp.slerp(pushRot,amount);
          }
        }
        p.lerp(target,grip);rot.slerp(grasp,grip);
      }
      // The object follows its world anchor exactly. Hands reach to it on
      // pickup and ease back after the object changes owner.
      const prior=last[i],radius=can?(i?.067:.014):armed?(i?.019:.031):tool ? .017 : .069;
      const changing=!armed&&(active ? s.motion&&!s.motion.reverse : prior.grip>.002);
      if(changing&&prior.ready){
        const lag=Math.exp(-(active?32:19)*dt);
        p.lerp(prior.point,lag);
        rot.slerp(prior.rotation,lag);
        grip=lerp(grip,prior.grip,lag);
      }
      prior.point.copy(p);prior.rotation.copy(rot);
      prior.grip=grip;prior.ready=true;
      if(active||armed)prior.radius=radius;
      hands[i](p,rot,grip,prior.radius,extend,armed,kick,.026*breath+.044*rhythm,i?0:contact);
    }
  };
}
