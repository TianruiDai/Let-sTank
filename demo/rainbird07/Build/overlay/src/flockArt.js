import * as T from 'three';

// Keep live shadows, fog, sky, smoke, holographic glass and tracer materials.
// Quantise incident light on rigid paint in linear space, before fog / sRGB.
export function celFinish(chunks){
  if(chunks.opaque_fragment.includes('flockChroma'))return;
  chunks.opaque_fragment=`
    #if defined(STANDARD) || defined(LAMBERT)
      vec3 flockWeights=vec3(.23,.67,.1);
      float flockLuma=dot(outgoingLight,flockWeights);
      float flockValue=dot(diffuseColor.rgb,flockWeights);
      vec3 flockChroma=outgoingLight-vec3(flockLuma);
      float flockI=clamp(flockLuma/max(.011,flockValue),.08,2.);
      float flockBand=.36+.29*smoothstep(.41,.52,flockI)+.29*smoothstep(.79,.9,flockI)+.32*smoothstep(1.17,1.31,flockI);
      vec3 flockBase=max(vec3(.0),vec3(flockLuma)+1.27*flockChroma);
      vec3 flockPaint=mix(flockBase,flockBase*flockBand/max(.24,flockI),.58);
      float flockEdge=abs(dot(normal,normalize(vViewPosition)));
      float flockDist=1.-smoothstep(3.,18.,length(vViewPosition));
      float flockInk=(1.-smoothstep(.075,.142,flockEdge))*flockDist;
      vec3 flockBlue=vec3(.012,.022,.041)*(1.-smoothstep(.005,.24,flockLuma));
      outgoingLight=mix(flockPaint*1.105+flockBlue,vec3(.009,.014,.026),.72*flockInk);
    #endif
  `+chunks.opaque_fragment;
}
const teal=0x1a5260,ink=0x162d42,cream=0xffefca,orange=0xffaf3b;
function flat(g,c){return new T.Mesh(g,new T.MeshLambertMaterial({color:c}));}
const circle=new T.CircleGeometry(1,32);
let coin;
function emblem(){
  if(coin)return coin.clone();
  const group=coin=new T.Group();
  function disc(x,y,z,w,h,c){
    const n=flat(circle,c);n.position.set(x,y,z);n.scale.set(w,h,1);group.add(n);
  }
  disc(0,0,0,1,1,ink);disc(0,0,.01,.935,.935,orange);disc(0,0,.02,.81,.81,teal);
  disc(.02,.17,.03,.392,.392,cream);disc(-.09,-.23,.04,.22,.44,cream);
  disc(.47,.105,.05,.24,.1,orange);disc(.15,.205,.06,.067,.089,ink);
  return group;
}
export function convoyTrim(body){
  // Enamel unit patches follow the turret. Nothing is parented
  // to the bore, hatch, active sight or collision rig.
  for(const sign of [-1,1]){
    const patch=emblem();patch.name='Northbank / Goose Patrol';
    patch.scale.setScalar(.254);
    patch.position.set(sign*1.157,.438,.075);patch.rotation.order='YXZ';
    patch.rotation.set(-.10,sign*Math.PI*.5,0);
    // A backed plaque stands proud of the widest cast band (1.131 m).
    // Seat its rear inside the curved cheek so the disk never floats.
    const mount=flat(new T.CylinderGeometry(.253,.253,.154,32),ink);
    mount.position.z=-.078;mount.rotateX(Math.PI/2);
    mount.scale.setScalar(1/.254);mount.position.z/=.254;patch.add(mount);
    body.tower.add(patch);
    const guard=flat(new T.CylinderGeometry(.127,.146,.073,18),ink);
    guard.position.set(sign*.87,1.46,-2.422);guard.rotation.x=Math.PI*.34;
    const lamp=new T.Mesh(circle,new T.MeshBasicMaterial({color:0xffdf8b}));
    lamp.scale.setScalar(.095);lamp.rotation.x=Math.PI*.5;lamp.position.y=-.038;
    guard.add(lamp);body.hull.add(guard);
  }
}
const shopSigns=[];
function shop(kind){
  if(shopSigns[kind])return shopSigns[kind].clone();
  const group=shopSigns[kind]=new T.Group();
  const slate=flat(new T.BoxGeometry(1.04,1.12,.14),ink);group.add(slate);
  const medallion=emblem();medallion.scale.setScalar(.47);medallion.position.z=.08;group.add(medallion);
  for(let j=-2;j<=2;j++){
    const stripe=flat(new T.BoxGeometry(.26,.11,.46),Math.abs(j)%2?cream:[0xe36c43,0x258b89,0xd3903e][kind]);
    stripe.position.set(j*.26,.6,.08);stripe.rotation.x=.19;group.add(stripe);
  }
  return group;
}
export function shopSign(base,o){
  if(o.kind!=='house'||o.index%3!==1||!o.d||!o.w)return;
  // Small enamel pediments are decorative parts of destructible facades.
  // A sign is hidden with its parent when that column collapses.
  const g=shop(o.index%5%3);
  g.position.set(-.19*o.w,Math.min(2.8,.56*o.h),o.d*.49);
  base.add(g);
}
