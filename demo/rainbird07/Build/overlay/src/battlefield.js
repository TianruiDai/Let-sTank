import {fieldDetail,updateDetail} from './fieldDetail.js';
import {part} from './models.js';
// The visual layer follows the deterministic sandbox. Resetting a target
// never creates new geometry or materials once this scene has been visited.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {contactLayer,debrisSurface} from './debrisSurface.js';
import {drawWreck} from './propDamage.js';
import {breachLayer} from './breachMesh.js';
import {poseAxis} from './axisMotion.js';
import {buildAxis} from './axis.js';
import {buildProp} from './oasis.js';
import {buildDrillGround} from './drillGround.js';
import {paperTarget} from './paperTarget.js';
import {buildSahara} from './sahara.js';
import {buildStreet,streetProp,updateStreet} from './bellfoundry.js';

function gate(){
  const unit=part('oasis','gate'),arm=unit?.getObjectByName('Pivot');
  if(arm){
    unit.scale.x=-1; // The range interaction lives on the left post.
    return {base:unit,pivot:arm,direction:-1};
  }
  const base=new T.Group(),pivot=new T.Group();
  function box(parent,color,x,y,z,w,h,d){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color}));
    mesh.position.set(x,y,z);parent.add(mesh);
  }
  box(base,0x43564e,-2.92,.68,0,.27,1.36,.34);
  box(base,0xffcc60,-2.92,1.16,.207,.32,.3,.11);
  pivot.position.set(-2.92,1.14,0);base.add(pivot);
  for(let i=0;i<14;i++)box(pivot,i%2?0x9c3024:0xffefcd,.42*i+.21,0,0,.42,.195,.15);
  return {base,pivot};
}

function pieces(root,material,shape,n){
  const mesh=new T.InstancedMesh(shape,material,n);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;
  mesh.count=0;mesh.visible=false;
  root.add(mesh);
  const node=new T.Object3D(),color=new T.Color();
  function add(tint,x,y,z,w,h,d,u=0,v=0,r=0){
    if(mesh.count>=n)return;
    node.position.set(x,y,z);node.scale.set(w,h,d);node.rotation.set(u,v,r,'YXZ');node.updateMatrix();
    mesh.setMatrixAt(mesh.count,node.matrix);mesh.setColorAt(mesh.count++,color.setHex(tint));
  }
  return {mesh,add};
}

// A finite exposure ends at the real projectile. The luminous segment
// trails it instead of cutting through a wall ahead of the collision.
export function drawTracer(spark,{p,v,type,age}){
  const mg=type==='mg',duration=Math.min(age,mg?.006:.011);
  if(!(duration>0))return;
  const flat=Math.hypot(v.z,v.x),length=Math.hypot(v.y,flat)*duration;
  const t=duration*.5,w=mg?.032:.094;
  spark(mg?0xffcd61:0xffe4a3,p.x-v.x*t,p.y-v.y*t,p.z-v.z*t,w,w,length,
    -Math.atan2(v.y,flat),Math.atan2(v.x,v.z));
}

export function battlefield(scene){
  const maps=new Map();
  let root,actors,pools,breach;
  function build(r){
    root=r.street?buildStreet():r.drill?buildDrillGround():buildSahara();scene.add(root);
    actors=r.objects.map(o=>{
      if(o.kind==='paper'){
        const board=paperTarget();root.add(board.base);
        board.base.position.set(o.x,0,o.z);board.base.rotation.y=o.yaw;return board;
      }
      if(o.kind==='gate'){
        const g=gate();root.add(g.base);g.base.position.set(o.x,0,o.z);return g;
      }
      if(r.street&&['house','wall','tower'].includes(o.kind)){
        // Keep each facade under its own root. breachLayer hides that root
        // when the structural columns become the visible collision geometry.
        const base=new T.Group(),body=streetProp(o);
        base.rotation.y=o.yaw;base.position.set(o.x,0,o.z);
        base.add(body);root.add(base);
        return {base,body};
      }
      if(r.drill&&o.kind==='palm'){
        const body=part('ruins',o.x>0?'dead_oak':'dead_ash');
        if(body){
          const base=new T.Group();base.add(body);body.scale.multiplyScalar(.72);
          base.position.set(o.x,0,o.z);root.add(base);return {base,body};
        }
      }
      const axis=['plane','tank','soldier'].includes(o.kind);
      const g=axis?buildAxis(o.kind,o.role):buildProp(o.kind);
      g.rotation.y=o.yaw;g.position.set(o.x,0,o.z);root.add(g);
      const body=g.children[0];
      if(!axis){
        const paint=body.material.clone();
        body.traverse(m=>{if(m.isMesh)m.material=paint;});
      }
      return {base:g,body,material:body.material,detail:fieldDetail(body)};
    });
    breach=breachLayer(root);
    const lit=new T.MeshLambertMaterial({flatShading:true}),glow=new T.MeshBasicMaterial();
    const scraps=debrisSurface();
    pools=[pieces(root,lit,new T.BoxGeometry(),1100),pieces(root,lit,new T.IcosahedronGeometry(.5,0),520),
      pieces(root,glow,new T.IcosahedronGeometry(.5,0),520),
      pieces(root,scraps,new T.BoxGeometry(),1600),pieces(root,scraps,new RoundedBoxGeometry(1,1,1,1,.22),640),
      pieces(root,scraps,new T.CylinderGeometry(.5,.5,1,14),128)];
    for(const pool of pools.slice(3)){
      pool.mesh.receiveShadow=true;pool.contact=contactLayer(pool.mesh);
    }
  }
  return (s,camera)=>{
    if(!s.range){if(root)root.visible=false;return;}
    const r=s.range;
    const id=r.street?'bellfoundry':r.drill?'drill':'airfield';
    if(root!==maps.get(id)?.root||!root){
      if(root)root.visible=false;
      if(!maps.has(id)){
        build(r);
        maps.set(id,{root,actors,pools,breach});
      }else ({root,actors,pools,breach}=maps.get(id));
    }
    root.visible=true;
    if(r.street)updateStreet(root,s,camera);
    if(r.drill)root.userData.advanceSky(s.time);
    if(camera)updateDetail(camera,r.objects,actors,s.zoom||s.kit?.aiming||s.kit?.aim>.08||s.seat>=2);
    breach(r,actors,s.time);
    // Props use dedicated pools. A settled street only needs to resubmit
    // instance matrices on a new loss, a reset or a changed host snapshot.
    let rebuild=false;
    for(const o of r.objects){
      const slot=actors[o.index];
      if(o.kind==='soldier'||(!slot.death&&!o.death))continue;
      if(slot.death!==o.death||slot.fall!==o.fall){
        slot.death=o.death;slot.fall=o.fall;rebuild=true;
      }
    }
    const active=rebuild?pools.length:3;
    for(let i=0;i<active;i++)pools[i].mesh.count=0;
    const [{add:block},{add:smoke},{add:spark},{add:shard},{add:bag},{add:disc}]=pools;
    for(const o of r.objects){
      if(o.kind==='paper'){actors[o.index].paint(o);continue;}
      if(o.breakage)continue;
      const {base,pivot,body,material}=actors[o.index],{kind,x,z,fall,hit}=o;
      if(pivot){pivot.rotation.z=(actors[o.index].direction??1)*o.lift*1.46;base.visible=!!o.hp;continue;}
      const dead=!o.hp,armor=kind==='plane'||kind==='tank',man=kind==='soldier';
      const rubble=dead&&!armor&&!man;
      if(rubble&&o.death){
        if(rebuild)drawWreck(o,shard,bag,disc);
        base.visible=false;continue;
      }
      base.visible=!rubble||fall<1;
      const sink=fall*fall,shake=hit*Math.sin(48*hit);
      if(!man||!base.userData.articulated){
        body.rotation.x=man&&dead?-1.57*Math.min(1,fall*1.4):armor?shake*.12:shake*.34;
        body.rotation.z=rubble?(kind==='palm'||kind==='tower'?-1.53*sink:.13*sink):0;
        body.position.y=man&&dead?.3*fall:rubble?-o.h*sink*(kind==='palm'?.15:kind==='tower'?.4:1):0;
      }
      material?.color.setScalar(dead?(armor?.18:.65):.55+.45*o.hp/o.max);
      if(r.street&&material&&!armor&&!man)material.color.multiplyScalar(o.index===166?.19:.68);
      // Cloth should not glow orange during the first frames of a fall.
      if(material?.emissive&&!man)material.emissive.setHex(0xff862c).multiplyScalar(hit*2.3);
      if(armor||man)poseAxis(base,o,s.time);
      if(!r.street&&o.kind==='tank'&&o.hp&&Math.abs(o.speed)>.5){
        for(let i=0;i<6;i++){
          const a=(s.time*1.3+i*.36)%1,side=i%2?1:-1;
          const back=(2.5+a*1.6)*Math.sign(o.speed);
          const w=(1-a)*.47;
          smoke(0xdbb278,x-back*o.sn+side*o.c*1.22,.21+a*.83,z-back*o.c-side*o.sn*1.22,w,w,w,a,a+i);
        }
      }
      if(rubble){
        const n=kind==='house'?26:kind==='wall'||kind==='tower'?13:7;
        for(let i=0;i<n;i++){
          const a=o.index+i*2.4,j=.3+.12*(i%7);
          const px=Math.cos(a)*o.w*.54*j,pz=Math.sin(a)*o.d*.67*j;
          const size=Math.min(.91,o.w*.31)*(.48+.1*(i%6));
          block(kind==='drum'?0x4b3530:kind==='wall'||kind==='house'?i%2?0xe3ad77:0xb86b42:0x835333,
            x+o.c*px+o.sn*pz,.04,z+o.c*pz-o.sn*px,size,.11+.05*(i%4),.36*size,i*.14,a,.08);
        }
      }
      if(!r.street&&armor&&(o.hp<=o.max*.5||o.modules?.engine.hp===0)){
        const head=kind==='plane'?2.6:-1.62,sx=x+o.sn*head,sz=z+o.c*head;
        const t=s.time+o.index;
        for(let j=0;j<(dead?10:5);j++){
          const a=((t*.47+j*.2)%2),size=(dead?1.2:.57)*(.41+.65*Math.sin(a*1.57));
          smoke(dead?j%2?0x3d3739:0x544943:0x918575,sx+a*a*.7+.2*Math.sin(4*t+j),
            o.y+1.54+a*(dead?3.2:1.95),sz+.32*Math.sin(2*a),size,size*1.2,size,a,j);
        }
        if(dead)for(let j=0;j<5;j++){
          const y=(t*2+j*.27)%1;
          spark(j%2?0xff8721:0xffcc4a,sx+.4*Math.cos(j*14),o.y+1.52+y,sz+Math.sin(j),.69*(1-y),1.52*(1-y),.63*(1-y),y,.3);
        }
      }
    }
    for(const {p,v,type} of r.incoming){
      const shell=type==='shell',w=shell?.105:type==='sniper'?.065:.042;
      const pitch=-Math.atan2(v.y,Math.hypot(v.z,v.x)),yaw=Math.atan2(v.x,v.z);
      spark(0xff5828,p.x,p.y,p.z,w,w,shell?2.05:1.36,pitch,yaw);
      spark(0xffe9a8,p.x,p.y,p.z,w*.78,w*.78,shell?1.15:.65,pitch,yaw);
    }
    for(const shot of r.bullets)drawTracer(spark,shot);
    for(const e of r.events){
      const {age:t,scale:m,x,y,z,kind}=e;
      // Street masonry already sheds real blocks. Soft impacts and dust
      // are handled by the smoke layer, without an extra shower of sparks.
      if(r.street&&(kind==='brick'||kind==='wood'||kind==='dust'))continue;
      const flash=kind==='blast',fleck=kind==='spark',chunks=kind==='brick'||kind==='wood';
      if(!r.street&&flash&&t<.44){
        for(let j=0;j<9;j++){
          const size=(1-t/.44)*m*(1.6+Math.sin(j)*.65);
          spark(j%2?0xff781e:0xffd159,x+Math.cos(j)*t*5,y+t*(j%3+3),z+Math.sin(j)*t*6,size,size*1.3,size,t,j);
        }
      }
      if(!r.street&&!fleck){
        for(let j=0;j<8;j++){
          const size=m*Math.min(2,.48+t*4)*(1-t/1.55);
          smoke(flash?j%2?0x63534c:0x8a7664:j%2?0xefbb78:0xc79764,
            x+t*(1+Math.sin(j*6.9)*1.6),y+t*(.53+j%3),z+t*Math.cos(j*6.9)*1.6,size,size,size,j,t);
        }
      }
      if(kind==='dust')continue;
      for(let i=0;i<(fleck?7:18);i++){
        const a=i*2.4+t*.2,dist=t*m*(1+i%6),dy=y+t*(1.5+(i%5)*1.07)-6*t*t;
        if(dy<0||fleck&&t>.28)continue;
        const w=(chunks?.18:.06)*m;
        (chunks?block:spark)(chunks?kind==='brick'?0xc68355:0x96502d:0xffdc7a,
          x+Math.sin(a)*dist,dy,z+Math.cos(a)*dist,w,w*.7,w*2.6,a+t*9,i+t*12);
      }
    }
    for(let i=0;i<active;i++){
      const {mesh,contact}=pools[i];
      if(contact)contact.count=mesh.count;
      mesh.visible=mesh.count>0;
      if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
    }
  };
}
