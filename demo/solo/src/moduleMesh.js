import * as T from 'three';
import {needsRepair} from './modules.js';
import {hullScale} from './scale.js';

const halfPi=Math.PI/2;
// Clip the corners of a rolled plate. The mounting face lies on local Z=0.
function plate(w,h,d,cut=.053){
  const x=w/2,y=h/2,path=new T.Shape();
  path.moveTo(-x+cut,-y);
  path.lineTo(x-cut,-y);path.lineTo(x,-y+cut);path.lineTo(x,y-cut);
  path.lineTo(x-cut,y);path.lineTo(-x+cut,y);path.lineTo(-x,y-cut);
  path.lineTo(-x,-y+cut);path.closePath();
  return new T.ExtrudeGeometry(path,{depth:d,bevelSize:.009,bevelThickness:.008,bevelSegments:1});
}

function runningGear(root,batch,side,{dark,shade,steel,brass,edge,green}){
  // The open middle bay exposes the service pin even when both tails fall.
  root.scale.x=side;
  const guard=new T.Group();
  root.add(guard);
  const inner=batch(guard),m=batch(root);
  m.box(dark,1.447,1.145,0,.08,.082,5.22);
  for(const sign of [-1,1]){
    for(let j=0;j<3;j++){
      const panel=j===0?inner:m;
      const z=sign*(.793+j*.723),y=j===2?.982:.932;
      panel.place(dark,plate(.69,.491,.049),1.427,y,z,0,halfPi);
      panel.place(steel,plate(.658,.449,.047),1.478,y,z,0,halfPi);
      panel.box(shade,1.535,y-.026,z,.025,.188,.444);
      for(const k of [-1,1]){
        panel.box(green,1.546,y-.022+k*.046,z,.038,.048,.43,0,0,-.33);
        panel.disc(edge,1.542,y+.166,z+k*.236,.031,.036,'x',6);
        panel.disc(edge,1.542,y-.154,z+k*.236,.021,.034,'x',6);
      }
      if(!j)for(const k of [-1,1])panel.box(brass,1.57,y-.02,z+k*.073,.014,.23,.066,-.45*sign);
    }
    m.disc(steel,1.444,.777,2.26*sign,.14,.073,'x',12);
    m.disc(brass,1.487,.777,2.26*sign,.077,.044,'x',8);
  }
  // Raised hub caps sit proud of the suspension arms. Rotate all six sets
  // of captive nuts together, accounting for travel on the inside of a turn.
  const centers=[];
  for(const z of [-1.36,0,1.36])for(const dz of [-.346,.346]){
    centers.push(z+dz);
    m.disc(dark,1.418,.361,z+dz,.177,.047,'x',16);
    m.disc(steel,1.45,.361,z+dz,.159,.042,'x',16);
    m.disc(brass,1.474,.361,z+dz,.093,.034,'x',12);
    m.disc(dark,1.495,.361,z+dz,.06,.023,'x',8);
  }
  m.done();inner.done();
  const bolts=new T.InstancedMesh(new T.CylinderGeometry(.019,.022,.026,6).rotateZ(halfPi),edge,centers.length*5);
  root.add(bolts);
  const pivot=new T.Object3D();
  let angle=0,previous;
  const id=side<0?'left':'right';
  return (s,ds)=>{
    const turn=s.yaw-(previous??s.yaw);previous=s.yaw;
    if(!root.visible)return;
    // Slide the inner pair up to clear the thrown links. Lower the plates
    // only once the two ends have been hoisted back under the fender.
    const p=s.repairId===id?s.progress:0;
    guard.position.y=s.damage[id]?.375*(1-T.MathUtils.smoothstep(p,.74,1)):0;
    if(!ds&&!turn&&bolts.instanceMatrix.version)return;
    angle=(angle-(ds/hullScale-side*1.12*Math.atan2(Math.sin(turn),Math.cos(turn)))/.288)%(Math.PI*2);
    let index=0;
    for(let i=0;i<5;i++){
      const a=angle+i*Math.PI*.4;
      pivot.rotation.x=a;
      for(const z of centers){
        pivot.position.set(1.48,.361+.125*Math.cos(a),z+.125*Math.sin(a));
        pivot.updateMatrix();bolts.setMatrixAt(index++,pivot.matrix);
      }
    }
    bolts.instanceMatrix.needsUpdate=true;
  };
}

function engine(root,batch,{dark,steel,edge,brass,green,shade}){
  const m=batch(root);
  // Raised intake on the engine deck, behind the turret ring.
  m.shell(shade,[[1.69,.685,1.16,1.92],[1.887,.617,1.26,1.87]]);
  m.box(dark,0,1.888,1.554,1.086,.023,.499);
  for(let i=-3;i<=3;i++)m.box(steel,0,1.913,1.559+i*.071,1.044,.023,.06,-.32);
  m.box(brass,0,1.926,1.559,.044,.027,.53);
  // Keep the full central fan clear. Both flared stacks vent up and aft.
  for(const side of [-1,1]){
    const x=.867*side;
    m.box(shade,x,1.07,2.72,.414,.409,.181);
    m.disc(dark,x,1.17,2.787,.166,.661,'y',16);
    m.disc(steel,x,1.19,2.789,.189,.493,'y',16);
    for(const k of [-1,1]){
      m.disc(brass,x,1.19+.239*k,2.789,.2,.052,'y',16);
      m.box(green,x,1.19+.313*k,2.685,.418,.072,.241);
    }
    for(let j=-2;j<=2;j++)m.box(dark,x,1.19+j*.068,2.972,.186,.028,.021);
    m.disc(steel,x,1.647,2.788,.123,.462,'y',16);
    m.disc(dark,x,1.584,2.788,.147,.065,'y',16);
    m.disc(brass,x,1.65,2.788,.142,.057,'y',16);
    const rake=.704;
    function tip(finish,d,r,h){
      m.place(finish,new T.CylinderGeometry(r,r,h,16),x,1.804+Math.cos(rake)*d,2.788+Math.sin(rake)*d,rake);
    }
    tip(steel,.109,.124,.341);tip(edge,.267,.139,.103);tip(dark,.32,.108,.012);
  }
  m.done();
}

function armor(root,batch,{dark,green,shade,steel,edge,brass,star}){
  const m=batch(root);
  // Reapply the original stencil on the forward face of the spaced plate.
  // The MG ball and the lower service panel both keep their full travel.
  const face=new T.Group();
  root.add(face);face.position.set(-.255,1.402,-2.418);
  face.rotation.set(-.79,Math.PI,0,'YXZ');
  const p=batch(face);
  p.place(dark,plate(1.16,.694,.044),0,0,0);
  p.place(steel,plate(1.115,.642,.057),0,0,.05);
  p.place(star,new T.PlaneGeometry(.52,.52),-.138,0,.118);
  for(const side of [-1,1]){
    for(const x of [-.469,.047,.469])p.disc(edge,x,.247*side,.124,.028,.034,'z',6);
    p.box(brass,.323+side*.072,0,.119,.074,.347,.013,0,0,-.414);
    m.place(shade,plate(.362,.37,.14),side*.701,.925,-2.77,0,Math.PI);
    m.place(steel,plate(.332,.322,.049),side*.701,.925,-2.892,0,Math.PI);
    for(const k of [-1,1])m.disc(edge,side*.701,.925+.104*k,-2.965,.032,.036,'z',6);
    m.box(green,side*1.144,1.154,-2.72,.19,.112,.18);
  }
  p.done();m.done();
}

// The optical and projectile origins use these same distances from each pivot.
export const muzzleLength=s=>s.modules?.barrel?.variant==='plus'?2.98:2.498;
export const mgLength=.803;

// Roll a punched sheet around the inner tube. Each perforation is open,
// so the barrel and the far side of the jacket show through at an angle.
function coolingJacket(m,steel){
  const cell=new T.Shape();
  cell.moveTo(-.5,-.5);cell.lineTo(.5,-.5);cell.lineTo(.5,.5);cell.lineTo(-.5,.5);cell.closePath();
  const hole=new T.Path();
  hole.absellipse(0,0,.33,.29,0,Math.PI*2,true);
  cell.holes.push(hole);
  const tile=new T.ShapeGeometry(cell,4),count=10;
  for(let i=0;i<count;i++){
    const g=tile.clone(),attr=g.attributes.position;
    for(let j=0;j<attr.count;j++){
      const a=(i+attr.getX(j))*Math.PI*2/count;
      attr.setXYZ(j,.071*Math.cos(a),.071*Math.sin(a),attr.getY(j)*.075);
    }
    g.computeVertexNormals();
    for(let row=0;row<6;row++)m.place(steel,g.clone(),0,0,-.291-row*.075);
  }
}

function weapon(pivot,batch,id,colors){
  const {green,metal,dark,shade,steel,brass,edge}=colors;
  const main=id==='barrel',offset=main?.59:.051;
  const assembly=new T.Group();
  assembly.position.z=-offset;pivot.add(assembly);
  function piece(name){
    const group=new T.Group();
    group.name=name;group.position.z=offset;assembly.add(group);
    return group;
  }
  const standard=piece('stock.'+id),upgrade=piece('module.'+id),heat=piece('wear.'+id);
  const stock=batch(standard),plus=batch(upgrade),mark=batch(heat);
  if(main){
    stock.disc(green,0,0,-1.523,.13,1.866,'z',12,.105);
    stock.disc(shade,0,0,-2.44,.142,.098,'z',12);
    stock.disc(dark,0,0,-2.49,.09,.016,'z',12);
    plus.disc(steel,0,0,-1.622,.151,2.064,'z',16,.119);
    plus.disc(shade,0,0,-.962,.175,.583,'z',16);
    for(const z of [-.765,-1.217,-2.494])plus.disc(brass,0,0,z,.182,.053,'z',16);
    // Twin side ports through the brake, with a recessed bore at the nose.
    plus.disc(steel,0,0,-2.564,.174,.105,'z',16);
    plus.disc(dark,0,0,-2.761,.094,.371,'z',16);
    for(const side of [-1,1])plus.box(steel,0,.132*side,-2.757,.31,.081,.364);
    for(const z of [-2.612,-2.776,-2.93])plus.box(steel,0,0,z,.312,.333,.052);
    plus.disc(edge,0,0,-2.957,.145,.033,'z',16);
    plus.disc(dark,0,0,-2.972,.107,.016,'z',16);
  }else{
    stock.disc(metal,0,0,-.427,.035,.751,'z',10);
    plus.disc(dark,0,0,-.425,.038,.752,'z',12);
    coolingJacket(plus,steel);
    for(const z of [-.224,-.725]){
      plus.disc(steel,0,0,z,.084,.078,'z',16);
      plus.disc(brass,0,0,z,.086,.029,'z',16);
    }
    plus.disc(edge,0,0,-.775,.066,.044,'z',16);
    plus.disc(dark,0,0,-.792,.041,.022,'z',16);
  }
  const at=main?-2.24:-.623,r=main?.144:.077;
  mark.disc(dark,0,0,at,r,main?.19:.092,'z',16);
  mark.disc(brass,0,0,at,r+.004,main?.033:.016,'z',16);
  stock.done();plus.done();mark.done();
  return s=>{
    upgrade.visible=s.modules[id].variant==='plus';
    standard.visible=!upgrade.visible;
    heat.visible=needsRepair(s,id);
    const p=s.repairId===id?s.progress:0;
    assembly.rotation.x=s.damage[id]?-(main?.142:.328)*(1-T.MathUtils.smoothstep(p,.1,.92)):0;
  };
}

export function buildModules(hull,batch,palette,gun,bow){
  const paint=color=>new T.MeshStandardMaterial({color,flatShading:true,roughness:.71,metalness:.12});
  const colors={...palette,steel:paint(0x506969),edge:paint(0xc7cbae),brass:paint(0xf9b442)};
  const update=[weapon(gun,batch,'barrel',colors),weapon(bow,batch,'mg',colors)];
  for(const id of ['left','right','engine','armor']){
    const group=new T.Group();
    group.name='module.'+id;group.visible=false;hull.add(group);
    const animate=id==='engine'?engine(group,batch,colors):id==='armor'?armor(group,batch,colors):
      runningGear(group,batch,id==='left'?-1:1,colors);
    update.push((s,ds)=>{
      group.visible=s.modules?.[id]?.variant==='plus';
      if(animate)animate(s,ds);
    });
  }
  return (s,ds)=>{for(const step of update)step(s,ds);};
}
