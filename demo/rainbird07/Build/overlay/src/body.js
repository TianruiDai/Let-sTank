// Use the crew renderer for both views of a character. Local poses read the
// simulated eye directly. They do not go through the network interpolator.
import * as T from 'three';
import {crewRenderer} from './crewMates.js';
import {getCharacter} from './models.js';
import {propMotion} from './propMotion.js';
import {clearPath,lowAt} from './walk.js';
import {traceRange} from './range.js';
import {heightAt} from './escapeMap.js';
import {traceVehicle} from './impacts.js';

const clamp=T.MathUtils.clamp;
const samples=Array.from({length:12},(_,i)=>[Math.sin(i*Math.PI/6),Math.cos(i*Math.PI/6)]);
// Preserve room for the upper arms near the breech. A few centimetres of
// clearance only affect the actor. The simulation and interaction ray stay put.
function aisle(p,out,angle){
  if(clearPath(p,angle,.081))return;
  const candidate={};
  for(const padding of [.081,.04]){
    for(const step of [.046,.087,.12])for(const [x,z] of samples){
      candidate.x=p.x+x*step;
      candidate.z=p.z+z*step;
      if(lowAt(candidate)!==lowAt(p)||!clearPath(candidate,angle,padding))continue;
      out.x=candidate.x;out.z=candidate.z;
      return;
    }
  }
}

// Muzzle clearance is visual only. Use the same solid bounds used by shots,
// and avoid reacting to nearby infantry. A short weapon needs less space.
function obstructed(s,id){
  if(!id)return 0;
  const p=s.outdoor,cos=Math.cos(s.yaw),sin=Math.sin(s.yaw),a=s.yaw+p.yaw;
  const r={rifle:1.17,smg:.91,r99:.80,ak47:1.06,pulse:.89,forge:.84,halo:1.16}[id]??.76;
  const x=s.x+cos*p.x-sin*p.z,z=s.z+sin*p.x+cos*p.z,y=p.y-.23+(s.range?.run?heightAt(x,z):0);
  const src={x:x+.11*Math.cos(a),z:z+.11*Math.sin(a),y};
  const end={x:src.x+r*Math.sin(a),z:src.z-r*Math.cos(a),y:y+r*Math.sin(p.pitch)};
  const t=traceVehicle(s,src,end)?.t??2;
  const hit=s.range?.objects?traceRange(s.range,src,end,null,true):null;
  return clamp((1-Math.min(t,hit?.t??2))/.62,0,1);
}
export function createBody(scene,inside){
  let root,render,serial=0,clearance=0,offsetX=0,offsetZ=0;
  const eye={},actor={color:0,emote:'idle',emoteTime:0,seat:0,external:!inside};
  const members=[actor];
  return function draw(s,dt,visible,view){
    const p=inside?view:s.outdoor;
    if(!visible||!p||s.atTitle||s.seat||s.climb||s.emoteTime||inside===!!s.external){
      if(root)root.visible=false;
      return;
    }
    if(!root){
      root=new T.Group();
      root.name='crew.local';root.userData.nonBlocking=true;
      scene.add(root);render=crewRenderer(root,inside,true);
    }
    const restart=!root.visible||actor.character!==getCharacter();
    if(restart)actor.id=++serial;
    root.visible=true;
    Object.assign(eye,p);
    if(inside){
      aisle(p,eye,s.turret||0);
      const blend=restart?1:1-Math.exp(-dt*19);
      offsetX+=(eye.x-p.x-offsetX)*blend;offsetZ+=(eye.z-p.z-offsetZ)*blend;
      eye.x=p.x+offsetX;eye.z=p.z+offsetZ;
    }
    actor.view=actor.outdoor=eye;
    actor.character=getCharacter();
    actor.crouched=view?.crouched;
    actor.airborne=view?.airborne??p.airborne;
    actor.hp=s.hp??100;
    actor.holding=s.holding;
    propMotion(s,actor);
    actor.shot=actor.gun?s.kit.kick:0;
    const goal=obstructed(s,actor.gun);
    clearance+=(goal-clearance)*(restart?1:1-Math.exp(-dt*(goal>clearance?29:13)));
    actor.clearance=clearance;
    render(s,dt,null,members);
  };
}
