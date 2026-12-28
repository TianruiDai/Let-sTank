// First person gloves. Distances are metres, in the player's eye frame.
import * as T from 'three';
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
  draw(pad,band);
  const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());return g;
}
function palmGeometry(){
  return form(pad=>{
    pad(seam,.002,0,0,.052,.124,.101,.022);
    pad(leather,0,0,-.004,.054,.122,.101,.020);
    pad(suede,-.009,-.016,.024,.054,.096,.078,.02);
    pad(light,.014,.002,-.003,.039,.109,.079,.014);
    for(let i=0;i<4;i++){
      const y=.044-i*.029;
      pad(suede,.023,y,-.031,.024,.028,.039,.01);
      pad(light,.026,y,-.037,.022,.025,.038,.01);
    }
    pad(seam,0,-.006,.047,.086,.123,.042,.014);
    pad(suede,.003,-.004,.047,.086,.12,.036,.014);
    pad(leather,.036,.006,.046,.023,.087,.032,.008);
    for(let i=0;i<6;i++)pad(edge,.048,.04-i*.013,.038,.002,.007,.002,.0008);
    pad(seam,.005,.051,.045,.036,.02,.04,.008);
    pad(gold,.005,.062,.045,.023,.008,.023,.004);
  });
}
function segment(length,width,shade,tip=false){
  return form(pad=>{
    pad(seam,0,0,-length*.46,width*1.14,width,length+.006,.009);
    pad(shade,.001,0,-length*.53,width*1.12,width*.98,length+.007,.01);
    pad(tip?suede:light,.005,.001,-length*.60,width*.93,width*.94,length*.8,.007);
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
  const fingers=[1,1.06,1,.84].map((size,i)=>{
    const a=mesh(geometry.upper,palm),b=mesh(geometry.middle,a),c=mesh(geometry.tip,b);
    a.position.set(-.003,.044-i*.029,-.037);
    a.scale.set(1,1,size);
    b.position.z=-.046;c.position.z=-.037;
    return [a,b,c];
  });
  const thumb=mesh(geometry.thumb,palm),tip=mesh(geometry.end,thumb);
  thumb.position.set(-.009,.034,.032);tip.position.z=-.056;
  const origin=V(),end=V(),elbow=V(side*.37,-.47,-.064);
  function place(pos,rot,grip,radius,point){
    joint.position.copy(pos);joint.quaternion.copy(rot);
    const tight=grip*clamp((.068-radius)/.05,0,1);
    const offset=lerp(.049,radius+.019,grip);
    palm.position.x=offset;
    fingers.forEach(([a,b,c],i)=>{
      const idle=.34+i*.088-(i===0?point*.29:0);
      a.rotation.y=lerp(idle,.64,grip)+tight*.58;
      a.rotation.x=(1.5-i)*.065*(1-grip);
      b.rotation.y=lerp(idle*1.14,.49,grip)+tight*.46;
      c.rotation.y=lerp(idle*.81,.43,grip)+tight*.94;
      a.position.z=lerp(-.037,-.022,tight);
    });
    thumb.rotation.set(lerp(.37,.22,grip),lerp(1.14,2.15,grip)-tight*.6,.13);
    tip.rotation.y=lerp(-.44,-.62,grip)-tight*.41;
    // Always anchor the cuff inside the wrist; draw the arm to an offscreen elbow.
    origin.set((offset+.005)*side,-.016,.047).applyQuaternion(rot).add(pos);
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
    upper:segment(.046,.029,leather),middle:segment(.037,.028,leather),tip:segment(.029,.026,light,true),
    thumb:segment(.056,.038,leather),end:segment(.045,.036,light,true)};
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.89,flatShading:true});
  const hands=[makeHand(group,-1,geometry,cloth),makeHand(group,1,geometry,cloth)];
  const items={};
  for(const type of ['AP','HE','wrench']){
    const o=makeItem(type);o.visible=false;group.add(o);items[type]=o;
  }
  const held=V(-.86,.118,-.497).normalize(),wrench=V(.19,.962,-.2).normalize();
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
    if(!group.visible){swayX=swayY=0;for(const hand of last)hand.ready=false;return;}
    march+=((phase===oldStep?0:1)-march)*smooth;oldStep=phase;
    swayX=clamp(swayX*(1-smooth)-Math.sin(dx)*.036,-.021,.021);
    swayY=clamp(swayY*(1-smooth)-Math.sin(dy)*.027,-.014,.014);
    reach+=((pose.reach||0)-reach)*smooth;
    const bob=.005*Math.sin(t*2.6)+.012*march*Math.sin(phase*2);
    const type=pose.item||s.holding,tool=type==='wrench',active=items[type];
    const blend=clamp(pose.blend||0,0,1),push=clamp(pose.push||0,0,1);
    // Shorten the first-person view model about the eye when carrying close
    // to the body. Keep its on-screen scale and restore real-world units at contact.
    group.scale.setScalar(lerp(.52,1,blend));
    const narrow=clamp(camera.aspect/1.3,.66,1),depth=(1-narrow)*.29;
    for(const k of ['AP','HE','wrench'])items[k].visible=k===type;
    if(active){
      base.set(tool?.217:.222,tool?-.283:-.187,tool?-.446:-.429);
      base.x+=swayX+.008*march*Math.cos(phase);base.y+=swayY+bob;base.z-=depth+(s.extension||0);
      if(blend&&pose.base)base.lerp(pose.base,blend);
      axis.copy(tool?wrench:held);
      if(blend&&pose.dir){
        swing.setFromUnitVectors(axis,pose.dir);
        swing.slerp(identity,1-blend);
        axis.applyQuaternion(swing).normalize();
      }
      active.position.copy(base);
      active.quaternion.setFromUnitVectors(up,axis);
    }
    for(let i=0;i<2;i++){
      const side=i?1:-1,extend=i?reach:reach*.18;
      const rhythm=side*march*Math.sin(phase);
      p.set(side*(.212*narrow-.066*extend)+swayX,
        -.214+.021*extend+swayY+bob+.014*rhythm,-.442-.044*extend+.033*rhythm-depth*.5);
      rot.setFromEuler(angles.set(-.08+.19*extend+.03*rhythm,.12*side,(1.01+.055*Math.sin(t*2.6+side))*side,'YXZ'));
      let grip=0;
      if(active&&(!tool||i===1)){
        grip=i?1:1-smoothstep(push,0,.26);
        const along=tool ? .116 : i ? .105 : .411;
        target.copy(base).addScaledVector(axis,along);
        if(tool){
          grasp.setFromUnitVectors(up,axis);
        }else{
          // Mirror thumb directions so both palms cradle the cartridge.
          y.copy(held).multiplyScalar(-side);
          x.crossVectors(y,z.set(0,-.035,1)).normalize();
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
      const prior=last[i],radius=tool ? .017 : .069;
      const changing=active ? s.motion&&!s.motion.reverse : prior.grip>.002;
      if(changing&&prior.ready){
        const lag=Math.exp(-(active?32:19)*dt);
        p.lerp(prior.point,lag);
        rot.slerp(prior.rotation,lag);
        grip=lerp(grip,prior.grip,lag);
      }
      prior.point.copy(p);prior.rotation.copy(rot);
      prior.grip=grip;prior.ready=true;
      if(active)prior.radius=radius;
      hands[i](p,rot,grip,prior.radius,extend);
    }
  };
}
