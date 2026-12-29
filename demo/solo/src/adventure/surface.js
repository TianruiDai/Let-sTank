import {roadPath} from './roads.js';
import * as T from 'three';
import {cols,rows,elevation} from './terrain.js';

function surfaceTexture(m){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  canvas.width=2400;canvas.height=4000;
  const c=canvas.getContext('2d');
  c.fillStyle='#efd099';c.fillRect(0,0,2400,4000);
  c.scale(2,2);c.translate(600,1900);
  let seed=489;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  c.fillStyle='#9d642332';
  for(let i=0;i<70000;i++)c.fillRect(rand()*1200-600,rand()*2000-1900,rand()*2,.6);
  c.lineJoin='round';c.lineCap='round';
  for(let r=m.roads.length-1;r>=0;r--){
    c.beginPath();roadPath(m,r).forEach(([e,n])=>c.lineTo(e,-n));
    c.strokeStyle='#cca469';c.lineWidth=r?11:15;c.stroke();
    c.strokeStyle=r?'#b18b5c':'#856d58';c.lineWidth=r?8:11;c.stroke();
    if(!r){c.setLineDash([4,6]);c.lineWidth=.48;c.strokeStyle='#ffe3a7';c.stroke();}
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}
export function ground(m){
  const geo=new T.PlaneGeometry(1200,2000,cols-1,rows-1);
  geo.rotateX(-Math.PI/2);geo.translate(0,0,-900);
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({map:surfaceTexture(m),vertexColors:true,side:T.DoubleSide}));
  mesh.name='land';mesh.receiveShadow=true;
  geo.setAttribute('color',new T.BufferAttribute(new Float32Array(cols*rows*3),3));
  refreshGround(mesh,m);return mesh;
}
export function refreshGround(mesh,m){
  const geo=mesh.geometry,{position,color}=geo.attributes;
  for(let i=0;i<position.count;i++){
    const h=(m.terrain?.[i]??0)/10;
    position.setY(i,h);
    color.setXYZ(i,.81+h*.002,.78+h*.0025,.73+h*.003);
  }
  color.needsUpdate=position.needsUpdate=true;
  geo.computeVertexNormals();geo.computeBoundingSphere();
}
export function disposeRoute(group){
  const geometries=new Set();
  for(const obj of group.children){
    if(obj.name==='land'||obj.userData.routeBatch){
      if(obj.isInstancedMesh)obj.dispose();
      obj.material.map?.dispose();obj.material.dispose();geometries.add(obj.geometry);
    }
  }
  geometries.forEach(g=>g.dispose());
}
export function slope(m,x,z,yaw){
  const a=Math.sin(yaw),b=Math.cos(yaw),h=(e,n)=>elevation(m,x+e,-z+n);
  const pitch=Math.atan2(h(2*a,2*b)-h(-2*a,-2*b),4);
  const roll=Math.atan2(h(b,-a)-h(-b,a),2);
  return {pitch,roll,y:h(0,0)};
}

// Continue the four perimeter profiles into the gameplay haze. The editable
// mesh and its picking boundary stay exactly 1,200 by 2,000 metres.
export function horizon(m){
  const vertices=[],indices=[];
  for(const side of [-1,1])for(const vertical of [true,false]){
    const n=vertical?rows:cols;
    for(let i=0;i<n;i++){
      const x=vertical?600*side:i*10-600,z=vertical?i*10-1900:-900+1000*side;
      const y=elevation(m,x,-z),k=vertices.length/3;
      vertices.push(x,y,z,x*1.8,y,(z+900)*1.8-900);
      if(i)indices.push(k-2,k-1,k,k-1,k+1,k);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color:0xdab781,side:T.DoubleSide}));
  mesh.userData.routeBatch=true;
  return mesh;
}
