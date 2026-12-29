// Blender pose library, sampled at the half-second marks from hands.py.
// Extract one local quaternion per joint and pose once, then drive the rig
// from the existing procedural grip, aim, trigger and breathing parameters.
import * as T from 'three';
import {instantiate} from './models.js';
const clamp=T.MathUtils.clamp;
const poses=['free','loose','open','point','flat','shell','grip',
  'pistol','pull','long','longPull','support','drive','button','press'];

function hand(asset,side){
  const suffix=side<0?'L':'R',name='Gauntlet_'+suffix;
  const skin=asset.root.getObjectByName(name);
  const sleeve=asset.root.getObjectByName('Sleeve_'+suffix);
  const clip=asset.clips.find(c=>c.name===name);
  if(!skin||!sleeve||!clip||clip.duration<(poses.length-1)*.5)return null;
  const bones=[];
  for(const track of clip.tracks){
    if(!track.name.endsWith('.quaternion'))continue;
    const joint=skin.getObjectByName(track.name.split('.')[0]);
    if(!joint?.isBone)continue;
    const sample=track.createInterpolant();
    const samples={q:joint.quaternion};
    poses.forEach((key,i)=>samples[key]=new T.Quaternion().fromArray(sample.evaluate(i*.5)).normalize());
    bones.push(samples);
  }
  if(bones.length!==16)return null;
  skin.position.set(0,0,0);sleeve.position.set(0,0,0);
  skin.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;});
  const target=new T.Quaternion();
  function bend(grip=0,radius=.069,point=0,weapon=0,trigger=0,flex=0,brace=0){
    const tight=clamp((.07-radius)/.054,0,1),pull=clamp(trigger||0,0,1);
    const curl=clamp(Math.abs(flex)/.09,0,1);
    for(const p of bones){
      p.q.copy(p.free).slerp(flex<0?p.open:p.loose,curl)
        .slerp(p.point,point).slerp(p.flat,brace);
      if(grip<=0)continue;
      if(weapon==='drive')target.copy(p.drive).slerp(p.grip,.22*pull);
      else if(weapon==='button')target.copy(p.button).slerp(p.press,pull);
      else if(weapon&&side<0)target.copy(p.support);
      else if(weapon==='rifle')target.copy(p.long).slerp(p.longPull,pull);
      else if(weapon)target.copy(p.pistol).slerp(p.pull,pull);
      else target.copy(p.shell).slerp(p.grip,tight);
      p.q.slerp(target,grip);
    }
  }
  return {skin,sleeve,bend};
}
export function glovePair(asset=instantiate('hands')){
  if(!asset)return null;
  const left=hand(asset,-1),right=hand(asset,1);
  return left&&right?[left,right]:null;
}
