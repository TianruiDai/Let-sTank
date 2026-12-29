import * as T from 'three';
import {buildRoute} from './route.js';
import {disposeRoute,refreshGround} from './surface.js';
import {elevation} from './terrain.js';

export function preview(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(1.5,window.devicePixelRatio||1));
  const view=createViewport(canvas,renderer);
  new ResizeObserver(view.render).observe(canvas);
  return view;
}

export function createViewport(canvas,renderer){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,5/3,.45,5500);
  scene.background=new T.Color(0xbad6d8);
  const sun=new T.DirectionalLight(0xffedd8,2.1);
  sun.position.set(-300,430,-280);
  scene.add(sun,new T.HemisphereLight(0xf7fbff,0xd7ac81,1.7));
  const ray=new T.Raycaster(),center=new T.Vector3(0,0,-900);
  const ring=new T.LineLoop(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xfff4a3,depthTest:false}));
  const rim=new T.BufferAttribute(new Float32Array(96*3),3);
  ring.geometry.setAttribute('position',rim);ring.frustumCulled=false;ring.visible=false;ring.renderOrder=20;scene.add(ring);
  const markers=new T.Group(),dot=new T.SphereGeometry(1,12,8);
  const colors=[0xfff2cf,0xff682c,0x107c77,0xffd43d].map(color=>new T.MeshBasicMaterial({color,depthTest:false}));
  scene.add(markers);
  let lastTerrain,previous,layout,route,land,key,selection,dist=1520,az=Math.PI/2,angle=1.12;
  function render(){
    if(!canvas.clientWidth||!layout)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(renderer.domElement.width!==Math.floor(w*renderer.getPixelRatio())||renderer.domElement.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    center.y=elevation(layout,center.x,-center.z);
    camera.position.setFromSphericalCoords(dist,Math.PI/2-angle,az).add(center);
    camera.position.y=Math.max(camera.position.y,elevation(layout,camera.position.x,-camera.position.z)+3);
    camera.lookAt(center);
    markers.children.forEach(o=>{
      const s=camera.position.distanceTo(o.position)/h;
      o.scale.setScalar(s*(o.name===selection?10:6));
    });
    renderer.render(scene,camera);
  }
  const draft=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xfe6110,depthTest:false}));
  draft.renderOrder=18;scene.add(draft);
  function update(m,sel,brush,sketch=[]){
    draft.visible=sketch.length>1;
    if(draft.visible){
      draft.geometry.dispose();
      draft.geometry=new T.BufferGeometry().setFromPoints(sketch.map(([x,n])=>new T.Vector3(x,elevation(m,x,n)+1,-n)));
    }
    const next=JSON.stringify([m.roads,m.sites,m.props,m.curves]);
    layout=m;selection=sel;
    if(next!==key){
      if(route){scene.remove(route);disposeRoute(route);}
      route=buildRoute(m);land=route.getObjectByName('land');scene.add(route);key=next;
    }
    else if(lastTerrain!==JSON.stringify(m.terrain)){
      refreshGround(land,m);
      const mat=new T.Matrix4();
      for(const obj of route.children){
        if(obj===land)continue;
        if(obj.userData.routeBatch){
          for(let i=0;i<obj.count;i++){
            obj.getMatrixAt(i,mat);
            const v=mat.elements;
            v[13]+=elevation(m,v[12],-v[14])-elevation(previous,v[12],-v[14]);
            obj.setMatrixAt(i,mat);
          }
          obj.instanceMatrix.needsUpdate=true;obj.computeBoundingSphere();
        }else obj.position.y=elevation(m,obj.position.x,-obj.position.z);
      }
    }
    lastTerrain=JSON.stringify(m.terrain);previous={terrain:m.terrain?.slice()};
    markers.clear();
    const add=(id,e,n,c)=>{
      const o=new T.Mesh(dot,colors[id===sel?3:c]);
      o.position.set(e,elevation(m,e,n)+1,-n);
      o.name=id;o.renderOrder=id===sel?15:10;markers.add(o);
    };
    m.roads.forEach((r,i)=>r.forEach(([e,n],j)=>{if(i||j&&j<r.length-1)add('r'+i+'-'+j,e,n,0);}));
    m.props.forEach(([,e,n],i)=>add('p'+i,e,n,2));
    m.sites.forEach(([e,n],i)=>add('s'+i,e,n,1));
    if(sketch.length) add('draft',...sketch.at(-1),3);
    markers.visible=!brush;ring.visible=false;
    render();
  }
  function point(e){
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
    const hit=ray.intersectObject(land,false)[0]?.point;
    const id=markers.visible?ray.intersectObjects(markers.children,false)[0]?.object.name:'';
    return {id:id||'',p:hit?{x:-hit.z,y:hit.x}:null};
  }
  function cursor(p,r,dirty=false){
    if(dirty){refreshGround(land,layout);lastTerrain=null;}
    ring.visible=!!p;
    if(p)for(let i=0;i<rim.count;i++){
      const a=i*Math.PI*2/rim.count,x=p.y+r*Math.cos(a),n=p.x+r*Math.sin(a);
      rim.setXYZ(i,x,elevation(layout,x,n)+.5,-n);
    }
    rim.needsUpdate=true;render();
  }
  function shift(dx,dy,orbit){
    if(orbit){az-=dx*.006;angle=T.MathUtils.clamp(angle+dy*.006,.12,1.54);}
    else{
      const k=dist*.91/canvas.clientHeight;
      center.x=T.MathUtils.clamp(center.x-k*(dx*Math.cos(az)+dy*Math.sin(az)/Math.sin(angle)),-600,600);
      center.z=T.MathUtils.clamp(center.z-k*(-dx*Math.sin(az)+dy*Math.cos(az)/Math.sin(angle)),-1900,100);
    }
    ring.visible=false;render();
  }
  function focus(x=0,n=900,d=1520){center.set(x,0,-n);dist=d;az=Math.PI/2;angle=1.12;render();}
  function zoom(f,p){
    const old=dist;dist=T.MathUtils.clamp(dist/f,12,2800);
    if(p&&dist<old)center.lerp(new T.Vector3(p.y,0,-p.x),1-dist/old);
    ring.visible=false;render();
  }

  return {update,point,cursor,shift,focus,zoom,render};
}
