import {part} from './models.js';
import * as T from 'three';

// Paper, plywood and an angle-iron stand. Holes are drawn at the actual
// contact coordinates; they survive a reload and are cleared by a new run.
export function paperTarget(){
  const base=new T.Group();
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const ctx=c.getContext('2d');
  const texture=new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  function slat(x,y,z,w,h,d,color){
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color}));
    base.add(m);m.position.set(x,y,z);
    return m;
  }
  const board=part('oasis','paper');
  if(board){
    board.position.set(0,0,0);
    base.add(board);
  }else for(const x of [-.54,.54]){
    slat(x,.52,-.075,.09,1.04,.09,0x765334);
    slat(x,.055,0,.16,.11,.54,0x453e34);
  }
  if(!board)slat(0,1.46,0,1.54,1.54,.12,0x7f4e2c);
  const paper=new T.Mesh(new T.PlaneGeometry(1.5,1.5),new T.MeshBasicMaterial({map:texture,transparent:!!board,depthWrite:!board}));
  base.add(paper);paper.position.set(0,1.46,board?.186:.061);
  function disk(x,y,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  let previous;
  function paint(o){
    const last=o.marks.at(-1)||o;
    if(last===previous)return;
    previous=last;
    ctx.clearRect(0,0,512,512);
    if(!board){
    ctx.fillStyle='#f3e0b4';ctx.fillRect(0,0,512,512);
    for(let i=10;i>0;i--){
      const radius=i*.068*512/1.5;
      disk(256,256,radius,i<=5?'#ebd6ad':'#39322b');
      disk(256,256,radius-2,i<=2?'#ae3824':i<=5?'#2f302d':'#f3e0b4');
    }
    disk(256,256,6,'#fff2c0');
    for(const x of [13,499])for(const y of [13,499])disk(x,y,4,'#664c32');
    }
    for(const p of o.marks){
      const x=256+p.x*512/1.5,y=256-p.y*512/1.5;
      disk(x,y,8,'#ffbf3b');disk(x,y,5,'#1d170f');
    }
    texture.needsUpdate=true;
  }
  return {base,paint};
}
