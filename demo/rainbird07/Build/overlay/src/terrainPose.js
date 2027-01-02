import {heightAt} from './escapeMap.js';

// Fit both tracks, not just the floor under the turret. Object local +Z is
// (sin(yaw),cos(yaw)); local +X runs across the width. Preserve heading and
// solve the YXZ pitch and bank together on a compound slope.
export function fitGround(node,x,z,yaw,halfWidth=1.23,halfLength=2.06,sink=0){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const dx=halfWidth*c,dz=-halfWidth*s,u=halfLength*s,v=halfLength*c;
  const rf=heightAt(x+dx+u,z+dz+v),lf=heightAt(x-dx+u,z-dz+v);
  const rb=heightAt(x+dx-u,z+dz-v),lb=heightAt(x-dx-u,z-dz-v);
  const rm=heightAt(x+dx,z+dz),lm=heightAt(x-dx,z-dz);
  const pitch=Math.atan((rb+lb-rf-lf)/(4*halfLength));
  const bank=Math.atan((rf+rb+rm-lf-lb-lm)*Math.cos(pitch)/(6*halfWidth));
  node.rotation.set(pitch,yaw,bank,'YXZ');
  node.position.set(x,(rf+lf+rb+lb+rm+lm)/6-sink,z);
  return node;
}

// Foundation courses leave the roof and masonry vertical even when one
// corner overhangs a bank by a metre. Once breached only standing columns
// get a footing, so the cut never leaves a visible sill across a new road.
export function foundations(o,emit){
  if(!o.hp||!o.terrain)return;
  const house=o.kind==='house';
  function course(u,v,w,d){
    const x=o.x+o.c*u+o.sn*v,z=o.z+o.c*v-o.sn*u;
    let bottom=o.y;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const a=i*w*.5,b=j*d*.5;
      bottom=Math.min(bottom,heightAt(x+o.c*a+o.sn*b,z+o.c*b-o.sn*a));
    }
    if(o.y-bottom<.008)return;
    const top=o.y+.022;
    bottom-=.095;
    emit(0x54493d,x,(bottom+top)/2,z,w,top-bottom,d,o.yaw);
  }
  if(o.kind==='tower')course(0,0,3,3);
  else if(house||o.kind==='wall'){
    if(o.breakage){
      for(const [l,r,b,h,f,k] of o.boxes){
        if(b||h<=0)continue;
        const side=house&&k-f>r-l;
        course((l+r)/2,(f+k)/2,r-l+(side?.21:0),k-f+(side?0:house?.27:.036));
      }
    }else if(house){
      for(const sign of [-1,1]){
        course(0,sign*2.15,6,.57);
        course(sign*2.78,0,.46,3.76);
      }
    }else course(0,0,3.2,.51);
  }
}

// Anchor inclined debris to the local tangent while preserving the relative
// angles and the support height calculated by the ballistic animation.
const grade={};
export function contactGrade(x,z){
  grade.y=heightAt(x,z);
  grade.x=heightAt(x+.5,z)-heightAt(x-.5,z);
  grade.z=heightAt(x,z+.5)-heightAt(x,z-.5);
  return grade;
}
