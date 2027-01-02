// The same replica is used on the ground and in the scaled cabin. Wing
// targets are in bird space, weapon and breech anchors in the parent's space.
import * as T from 'three';
import {makeBird} from './bird.js';
import {weaponPitch} from './playerPose.js';
import {fieldCase} from './arms.js';
import {isLongGun} from './kit.js';

const {clamp,damp,smoothstep}=T.MathUtils;
const ignore=()=>{};
function visual(object){
  object.traverse(n=>{n.raycast=ignore;n.userData.nonBlocking=true;});
  return object;
}

export function birdMate(parent,profile){
  const bird=makeBird(profile),avatar=visual(bird.root);
  avatar.name='crew.goose';
  avatar.userData.profile=profile;
  parent.add(avatar);
  const left=new T.Vector3(),right=new T.Vector3();
  const offset=new T.Vector3(),translation=new T.Matrix4();
  const state={};
  let crate,lean=0,slide=0;

  function equip(slot,m,gear,crouch,action,sway,bob){
    state.left=state.right=null;
    if(crate)crate.visible=false;
    if(!m.hp||m.climb)return;
    const height=.92-.19*crouch;
    if(action){
      for(const key of ['right','left']){
        const p=action[key];
        if(p)state[key]=(key==='right'?right:left).set(p.x*.79,height-.21+.84*p.y,p.z*.79);
      }
      if(m.emote==='salute'&&state.right){
        const k=smoothstep(action.right.y,.12,.74);
        right.x+=.117*k;right.y+=(.338-.31*crouch)*k;right.z-=.107*k;
      }
    }else if(m.seat){
      if(m.seat<=3){
        state.right=right.set(-.21,height+.025,.424);
        state.left=left.set(.21,height+.025,.424);
      }
    }else if(m.pack!=null){
      if(!crate){
        crate=visual(fieldCase());avatar.add(crate);
      }
      crate.visible=true;
      crate.position.set(sway,height-.24+bob,.469);
      state.right=right.copy(crate.position);right.x-=.277;
      state.left=left.copy(crate.position);left.x+=.277;
    }else if(slot.held){
      const id=slot.held,aim=slot.aim,kick=slot.kick,reload=clamp(m.reload||0,0,1);
      if(m.gun&&id===m.gun){
        const long=isLongGun(id),run=slot.run*(1-crouch);
        const pitch=weaponPitch(slot.pitch,aim,kick,run,reload);
        const swap=smoothstep(reload,.18,.42)-smoothstep(reload,.49,.79);
        // Trigger and fore-end follow a single rigid transform, including
        // while aiming up a hill. Pull the support wing onto the magazine.
        const lift=long?.28:.32;
        right.set((long?-.15-.065*crouch:-.043)+sway-.023*aim,
          height-.074+(lift-.245*crouch)*aim+bob-.088*swap+.026*kick,
          (long?.388:.443)+.018*aim-.052*kick);
        const reach=long?.212-.127*swap:.066,drop=(long?.017:.031)+.122*swap;
        left.set(long?.075:.076,-drop*Math.cos(pitch)+reach*Math.sin(pitch),
          reach*Math.cos(pitch)+drop*Math.sin(pitch)).add(right);
        state.right=right;state.left=left;
        slot.attachToHands(avatar.matrix,right,left,slot.pitch,kick,aim,run,reload,0,m.cycle||0);
      }else if(id==='knife'){
        const u=smoothstep(m.melee,.23,.57),arc=Math.sin(Math.PI*u);
        state.right=right.set(-.34+.55*u,height-.08+.14*arc,.36+.24*arc);
        slot.attachToHands(avatar.matrix,right,left,0,0,0,0,0,m.melee,0);
      }else{
        // Use the same guided loading stroke and primer position as the
        // first-person loader. Docked rounds stay full-sized in the turret.
        offset.set(sway,height-.26+bob,.03);
        gear.body.multiplyMatrices(avatar.matrix,translation.makeTranslation(offset.x,offset.y,offset.z));
        if(gear.stroke)gear.alignHands();
        if(gear.right)state.right=right.copy(gear.right).add(offset);
        if(gear.left)state.left=left.copy(gear.left).add(offset);
        slot.attach();
      }
    }
  }

  function draw(slot,m,x,y,z,yaw,duck,inside,action,time,pitch,dt,fresh,gear){
    const scale=inside?(m.seat?.78:.856):1;
    const exterior=!inside&&m.external&&!m.climb&&m.hp;
    const roll=exterior?clamp(m.outdoor.lean||0,-1,1):0;
    const skid=exterior?clamp(m.outdoor.slide||0,0,1):0;
    lean=fresh?roll:damp(lean,roll,24,dt);
    slide=fresh?skid:damp(slide,skid,27,dt);
    const fall=slot.fall;
    const crouch=m.seat?1:Math.max(duck,slide,fall*.6);
    const walk=slot.walk*(1-slide),phase=slot.stride;
    avatar.visible=true;
    avatar.userData.crewId=m.id;
    const width=scale*(m.climb?.83:1);
    avatar.scale.set(width,scale,width);
    const collapse=(inside?.92:1.5)*fall;
    avatar.position.set(x,y+(inside&&m.seat>=3?.31:0)+.34*scale*fall**3,z);
    avatar.rotation.set(inside?collapse:0,Math.PI-yaw,.235*lean+.048*slide+(inside?0:collapse),'YXZ');
    avatar.updateMatrix();
    const sway=.018*Math.cos(phase)*walk*(1-slot.aim);
    const bob=.021*Math.sin(phase*2)*walk*(1-slot.aim);
    equip(slot,m,gear,crouch,action,sway,bob);
    Object.assign(state,{time,walk,phase,crouch,seated:!!m.seat,air:m.climb?1:slot.jump,
      run:slot.run,forward:slot.forward,strafe:-slot.strafe,
      length:Math.PI*2/(4.8+2*duck-1.25*slot.run)*(inside?.78/scale:1),
      armed:!!(m.gun&&slot.held),aim:slot.aim,dead:!m.hp,shot:slot.kick,
      pitch:clamp(pitch*.65+(action?.pitch||0),-.48,.46),look:slot.lookYaw+(action?.yaw||0),
      terrain:slot.grounded?avatar:null});
    bird.pose(state);
  }
  function label(out){
    bird.head.getWorldPosition(out);parent.worldToLocal(out);
    out.y+=(bird.height-bird.headHeight+.055)*avatar.scale.y;
  }
  function dispose(){
    crate?.geometry.dispose();crate?.material.dispose();bird.dispose();
  }
  return {avatar,draw,label,dispose};
}
