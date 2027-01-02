// A self-contained station on the left side of the firing line. The same
// receiver, bolt and magazine meshes are used here and in the player's hands.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {makeLongArm} from './longarm.js';
const enamel=0x254457,ink=0x132635,edge=0x527381,cream=0xebe4cc,amber=0xfab347;
export function buildBench(){
  const base=new T.Group(),parts=[];
  base.name='drill.bench';
  const add=(g,c,x,y,z,angle=0)=>{
    g.rotateZ(angle);g.translate(x,y,z);
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');
    const n=g.getAttribute('position').count,tint=new T.Color(c),a=new Float32Array(n*3);
    for(let i=0;i<n;i++)tint.toArray(a,i*3);
    g.setAttribute('color',new T.BufferAttribute(a,3));parts.push(g);
  };
  const plate=(c,x,y,z,w,h,d,r=0,a=0)=>add(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z,a);
  for(const side of [-1,1]){
    for(const z of [-.34,.34]){
      plate(ink,.8*side,.41,z,.12,.8,.12,.014);
      plate(edge,.8*side,.095,z,.145,.15,.145,.013);
      plate(amber,.8*side,.15,z,.147,.025,.147);
    }
    plate(enamel,.414*side,.474,0,.80,.54,.72,.023);
    for(const y of [.33,.586]){
      plate(edge,.416*side,y,.364,.77,.235,.035,.012);
      plate(ink,.416*side,y+.034,.385,.35,.072,.018,.008);
      plate(cream,.416*side,y+.055,.407,.268,.024,.042,.009);
    }
    plate(ink,.898*side,1.088,-.362,.07,.856,.106,.014);
    plate(amber,.898*side,1.296,-.296,.042,.335,.031,.009);
  }
  plate(ink,0,.804,0,1.968,.133,.92,.032);
  plate(cream,0,.855,0,1.966,.046,.926,.011);
  plate(enamel,0,.886,0,1.87,.032,.862,.013);
  plate(ink,0,.909,.046,1.77,.018,.653,.009);
  for(let i=-19;i<=19;i++)plate(edge,i*.044,.919,.346,.004,.003,i%5?.025:.052);
  for(const side of [-1,1])for(let i=0;i<6;i++)plate(amber,side*(.589+.053*i),.795,.462,.028,.06,.009,0,-.49);
  plate(ink,0,1.203,-.367,1.86,.62,.088,.021);
  plate(enamel,0,1.188,-.311,1.69,.496,.028,.012);
  for(let i=0;i<6;i++)plate(ink,0,.991+i*.077,-.29,1.6,.024,.02);
  plate(cream,0,1.514,-.333,1.873,.066,.165,.014);
  for(const x of [-.36,.23])plate(amber,x,1.216,-.224,.033,.126,.142,.006);
  for(const sign of [-1,1]){
    plate(ink,sign*.79,.956,.06,.123,.072,.42,.01);
    for(let i=0;i<6;i++){
      const x=sign*.79,z=-.098+.056*i;
      add(new T.CylinderGeometry(.021,.021,.11,8),amber,x,1.038,z);
      add(new T.CylinderGeometry(.015,.02,.026,8),cream,x,1.105,z);
    }
  }
  const body=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.18}));
  for(const g of parts)g.dispose();
  body.name='drill.bench.frame';body.castShadow=body.receiveShadow=true;base.add(body);
  function mount(id,tilt,y,z){
    const mesh=makeLongArm(id);
    mesh.rotation.set(tilt,Math.PI/2,0,'XYZ');
    const box=new T.Box3().setFromObject(mesh);
    mesh.position.sub(box.getCenter(new T.Vector3()));
    mesh.position.y+=y===null?(box.max.y-box.min.y)/2+.921:y;
    mesh.position.z+=z;base.add(mesh);
  }
  mount('halo',0,1.246,-.189);
  mount('pulse',-Math.PI/2,null,.056);
  // Local lettering, no texture request and no input binding baked onto the sign.
  if(typeof document!=='undefined'){
    const card=document.createElement('canvas');card.width=768;card.height=108;
    const ctx=card.getContext('2d');
    if(ctx){
      ctx.fillStyle='#0d2436';ctx.fillRect(0,0,768,108);
      ctx.fillStyle='#ffbc4d';ctx.fillRect(0,0,13,108);ctx.fillRect(755,0,13,108);
      ctx.font='bold 58px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='#fff7d9';ctx.fillText('选 枪 桌',205,57);
      ctx.fillStyle='#75f9d4';ctx.font='bold 46px Arial,sans-serif';ctx.fillText('ARMORY   09',539,57);
      const t=new T.CanvasTexture(card);t.colorSpace=T.SRGBColorSpace;
      const sign=new T.Mesh(new T.PlaneGeometry(1.43,.2),new T.MeshBasicMaterial({map:t,toneMapped:false}));
      sign.position.set(0,1.63,-.353);base.add(sign);
    }
  }
  return {base,body};
}
