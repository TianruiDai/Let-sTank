import {roadPath} from './roads.js';
import {ground} from './surface.js';
import {elevation} from './terrain.js';
import * as T from 'three';
import {buildProp} from '../oasis.js';
import {goal} from './journey.js';

import {preset} from './layout.js';
export function buildRoute(layout=preset()){
  const group=new T.Group(), matrices=new Map(), cube=new T.BoxGeometry();
  group.add(ground(layout));
  function box(x,y,z,w,h,d,color,angle=0){
    const transform=new T.Matrix4().makeRotationY(angle);
    transform.scale(new T.Vector3(w,h,d)).setPosition(x,y+elevation(layout,x,-z),z);
    if(!matrices.has(color))matrices.set(color,[]);
    matrices.get(color).push(transform);
  }
  function prop(kind,x,d,yaw=0){
    const obj=buildProp(kind);
    obj.position.set(x,elevation(layout,x,d),-d);obj.rotation.y=yaw;group.add(obj);
  }
  layout.roads.forEach((_,side)=>{
    const road=roadPath(layout,side);let offset=0;
    for(let k=1;k<road.length;k++){
      const [x,d]=road[k-1],[u,v]=road[k],a=u-x,b=v-d;
      const length=Math.hypot(a,b);
      for(let l=offset;l<length;l+=50){
        const px=x+l*a/length,py=d+l*b/length;
        for(const n of [-1,1]){
          const off=n*(side?5:6.5)/length;
          box(px+b*off,.53,-py+a*off,.23,1.06,.23,0xffe7bc);
          box(px+b*off,1,-py+a*off,.24,.22,.24,side?0x31766c:0xa43f24);
        }
      }
      offset=(offset-length%50+50)%50;
    }
  });
  for(const d of [0,goal]){
    prop('tower',-22,d+12);prop('truck',18,d-4,1.4);
    for(let i=0;i<5;i++){
      prop(d?'house':'tent',i%2?32:-36,d-40+i*22,i*.7);
      prop('palm',i%2?-17:16,d-45+i*20);
    }
  }
  for(const [kind,x,d,angle=0] of layout.props)prop(kind,x,d,-angle*Math.PI/180);
  layout.sites.forEach(([x,d],i)=>{
    prop('crate',x,d);
    prop(i?'tower':'truck',x+6,d,.7);
    prop(i?'tent':'truck',x-8,d+11,-.4);
    box(x,3,-d,.12,6,.12,0x39281e);
    box(x+1.2,5.5,-d,2.4,1,.1,0xffbf12);
    box(x,5.5,-d-1,.1,1,2,0xffbf12);
  });
  for(const k of [-1,1]){
    box(8*k,5,-goal,1,10,1,0x27574f);
    box(8*k,7,-goal,1.1,1,1.1,0xffcb67);
    for(let i=0;i<32;i++){
      const h=12+28*Math.abs(Math.cos(i*8.2));
      box(k*(440+65*Math.sin(i*5)),h*.35,60-i*62,95,h,105,0xb8895f,i);
    }
  }
  box(0,10,-goal,17,1.4,1,0x27574f);
  for(let i=-2;i<=2;i++)box(i*2,.04,-goal,.85,.01,1.2,0xffcb67);
  for(const [color,items] of matrices){
    const geometry=color===0xb8895f?new T.DodecahedronGeometry(.72):cube;
    const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial({color}),items.length);
    mesh.userData.routeBatch=true;
    items.forEach((m,i)=>mesh.setMatrixAt(i,m));group.add(mesh);
  }
  return group;
}
