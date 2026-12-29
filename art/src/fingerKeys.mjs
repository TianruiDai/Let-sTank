// Local joint rotations in the character's original Y-up bind frame. The
// first-person prop mount changes the wrist's parent, not these bone axes.
import {Quaternion,Vector3} from '../../demo/solo/node_modules/three/build/three.module.js';

const rad=Math.PI/180;
const q=(axis,degrees)=>new Quaternion().setFromAxisAngle(axis,degrees*rad);
const v=(...xyz)=>new Vector3(...xyz).normalize();

// Same order as riggedHands.js. Angles are incremental (degrees), not
// cumulative. Each digit has its own MCP, PIP, DIP flexion and fan angle.
// The last three vectors are the thumb segment directions in palm space
// (toward fingertips, into palm, toward index). Oppose at the base first
// and then curl through both distal joints, keeping the web open.
// For relaxed poses the last value is the *desired* spread. Several
// rigs have a pronounced fan already modelled into the hand at rest.
const free=   [[18,29,12, 0],[23,37,16, 0],[28,42,19, 1],[33,45,22, 3]];
const loose=  [[29,41,17, 1],[34,47,22, 0],[39,52,25, 0],[44,55,28, 1]];
const open=   [[ 9,17, 7, 4],[12,23,10, 1],[16,27,12,-1],[21,32,15,-3]];
const point=  [[ 3, 8, 4, 2],[46,59,30, 0],[51,63,33, 0],[55,65,36, 1]];
const flat=   [[ 3, 5, 3, 6],[ 4, 6, 4, 2],[ 5, 8, 4,-2],[ 8,10, 6,-6]];
const shell=  [[36,24,22, 1],[37,25,24, 0],[33,24,22, 0],[20,22,21,-1]];
const grip=   [[67,54,42, 1],[68,56,49, 0],[59,62,49, 0],[34,59,39, 1]];
const pistol= [[52,58,45,17,13],[83,62,38, 0],[79,68,40, 6],[76,60,38,11]];
const rifle=  [[32,59,40, 5],[79,62,42, 1],[77,65,40, 6],[74,62,39,11]];
const support=[[68,50,30, 0],[67,54,32, 1],[64,54,36, 6],[52,46,34,10]];
const drive=  [[77,60,36,-3],[76,64,40, 1],[73,68,44, 6],[64,62,40,11]];
// Only the index pulls a trigger. On the machine gun the thumb presses the
// firing button while the remaining fingers keep their purchase.
const pull=(hand,finger)=>[finger,...hand.slice(1)];
const pistolThumb=[[-.13,.62,.77],[.53,.78,.27],[.98,.19,-.12]];
const rifleThumb=[[.48,.74,.58],[.73,.68,.22],[.84,.46,-.19]];
const keys=[
  [  0, 0,free,   [[.66,.45,.59],[.78,.57,.25],[.94,.35,-.14]]],
  [  3,-1,loose,  [[.59,.55,.58],[.71,.65,.25],[.90,.30,-.28]]],
  [ -3, 1,open,   [[.68,.38,.62],[.84,.44,.37],[.91,.33,.22]]],
  [  0, 2,point,  [[.53,.67,.51],[.63,.74,.17],[.83,.23,-.48]]],
  [ -5, 1,flat,   [[.39,.19,.91],[.54,.20,.82],[.65,.19,.74]]],
  [  0, 0,shell,  [[-.47,.57,.56],[-.33,.92,.17],[.09,.95,-.20]]],
  [  0, 0,grip,   [[.21,.64,.77],[.60,.74,.26],[.94,.09,-.38]]],
  [  0, 0,pistol,pistolThumb],
  [  0, 0,pull(pistol,[61,65,48,17,13]),pistolThumb],
  [  0, 0,rifle,rifleThumb],
  [  0, 0,pull(rifle,[40,65,43,6]),rifleThumb],
  [ -1, 0,support,[[.81,.08,.56],[.89,.21,.26],[.81,.61,-.16]]],
  [  0, 0,drive,  [[-.24,.74,.63],[-.16,.94,.22],[.46,.76,-.37]]],
  [  0, 0,drive,  [[-.27,.48,.84],[-.34,.54,.76],[-.21,.63,.74]]],
  [  0, 0,drive,  [[-.10,.57,.83],[.09,.59,.80],[.50,.51,.64]]],
];

export function fingerKeys(side,{forward,inward,pivot,kokoro,miyabi}){
  if(side!==1&&side!==-1)throw new RangeError('Expected side 1 (right) or -1 (left)');
  const wrist=side===1?138:90;
  const up=v(0,0,1);
  const direction=([f,n,a])=>forward.clone().multiplyScalar(f)
    .addScaledVector(inward,n).addScaledVector(up,a).normalize();
  // Read each thumb's actual bind directions; a second character may hold
  // the forearm at a different angle even with identical joint names.
  const thumbBind=[5,6,7].map(i=>pivot(wrist+i+1).sub(pivot(wrist+i)).normalize());
  // Calibrate each digit from the line from knuckle to nail bed, not
  // the middle finger axis. Keep the hinge rotations in PMX local space.
  const restFan=[9,13,17,21].map(i=>{
    const delta=pivot(wrist+i+3).sub(pivot(wrist+i));
    return Math.atan2(delta.dot(up),delta.dot(forward))/rad;
  });
  const tracks=new Map();
  function key(offset,rotation){
    const bone=wrist+offset;
    if(!tracks.has(bone))tracks.set(bone,{bone,quaternions:[]});
    const frames=tracks.get(bone).quaternions,last=frames.at(-1);
    const sample=rotation.normalize().toArray();
    if(last&&last.reduce((sum,x,i)=>sum+x*sample[i],0)<0)sample.forEach((x,i)=>sample[i]=-x);
    frames.push(sample);
  }
  for(const [bend,sway,pose,opposition] of keys){
    // Small-handle contact differs from the wide cartridge. The little
    // knuckle sits much closer to the palm on Kokoro, and Miyabi has
    // less room at the middle fingertip. Preserve each natural reach.
    let digits=pose;
    if(pose===grip&&kokoro)digits=[[69,51,47,1],[71,51,54,0],[64,45,44,0],[58,38,29,1]];
    if(pose===grip&&miyabi)digits=[[68,52,39,1],[65,54,45,0],[59,58,45,0],[34,60,38,1]];
    if(pose===shell&&kokoro)digits=[[35,24,22,1],[36,25,24,0],[34,24,22,0],[27,22,21,-1]];
    let thumb=opposition;
    if(pose===shell&&kokoro)thumb=[[-.20,.57,.56],[-.23,.92,.17],[.13,.95,-.20]];
    if(pose===shell&&miyabi)thumb=[[-.36,.57,.56],[-.29,.92,.17],[.09,.95,-.20]];
    key(0,q(up,side*bend).multiply(q(inward,-side*sway)));
    // Convert the three wrist-relative directions to successive local
    // rotations. Use a shortest arc so the nail does not roll under the pad.
    let parent=new Quaternion();
    thumb.forEach((segment,i)=>{
      const end=new Quaternion().setFromUnitVectors(thumbBind[i],direction(segment));
      key(5+i,parent.invert().multiply(end));
      parent=end;
    });
    digits.forEach(([base,middle,tip,fan,raise=0],i)=>{
      const first=9+4*i;
      if(pose===free||pose===loose||pose===open||pose===flat||pose===point||pose===grip||pose===shell){
        fan-=restFan[i];
      }
      key(first,q(forward,side*raise).multiply(q(up,side*base)).multiply(q(inward,-side*fan)));
      key(first+1,q(up,side*middle));
      key(first+2,q(up,side*tip));
    });
  }
  return [...tracks.values()];
}
