import * as T from 'three';

// Label only the closest visible red patrols. Normal depth testing keeps
// the badge behind cover. Do not reveal patrols across the fog bank.
const ranks=['赤嘴','椒盐','火羽','板栗','番茄','红豆','辣椒','山楂'];
const position=new T.Vector3(),local=new T.Vector3(),inverse=new T.Quaternion();
export function duckTags(scene){
  if(typeof document==='undefined'||!scene?.add)return ()=>{};
  const slots=[];
  function tag(){
    const c=document.createElement('canvas');c.width=256;c.height=54;
    const ctx=c.getContext('2d'),map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;
    const badge=new T.Sprite(new T.SpriteMaterial({map,depthTest:true,depthWrite:false,transparent:true}));
    badge.raycast=()=>{};badge.visible=false;scene.add(badge);
    return {badge,write(n){
      ctx.clearRect(0,0,256,54);
      ctx.fillStyle='#2c1833dc';ctx.beginPath();ctx.roundRect(21,2,214,50,19);ctx.fill();
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#ffceab';
      ctx.font='bold 33px "Microsoft YaHei",sans-serif';
      ctx.fillText(ranks[n%8]+'  '+String(n+1).padStart(2,'0'),128,28);map.needsUpdate=true;
    }};
  }
  return (s,camera,list)=>{
    for(const a of slots)a.badge.visible=false;
    if(!camera||!s.range||!list?.length||s.atTitle)return;
    const focus=s.kit?.aim>.4,scale=Math.tan(camera.fov*Math.PI/360);
    inverse.copy(camera.quaternion).invert();
    let i=0;
    for(const {o,head} of list){
      if(!o.hp||!head)continue;
      if((o.x-camera.position.x)**2+(o.z-camera.position.z)**2>22*22)continue;
      head.getWorldPosition(position);position.y+=.55;
      local.copy(position).sub(camera.position);
      const distance=local.length();
      if(distance<.9||distance>22)continue;
      local.applyQuaternion(inverse);
      if(local.z>0||Math.abs(local.x)>-local.z*scale*camera.aspect||Math.abs(local.y)>-local.z*scale)continue;
      if(focus&&Math.abs(local.x)>-local.z*scale*.34)continue;
      const a=slots[i]??=tag();
      if(a.n!==o.index){a.n=o.index;a.write(a.n);}
      const width=distance*scale*.188;
      a.badge.position.copy(position);a.badge.scale.set(width,width*54/256,1);
      a.badge.material.opacity=Math.min(1,(22-distance)*.3);a.badge.visible=true;
      if(++i>=(focus?1:4))break;
    }
  };
}
