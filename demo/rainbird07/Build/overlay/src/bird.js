// A metre-scale rig facing +Z. Plumage, seam tape, eyes and bill markings
// bake into the owning joint's vertex paint. Only articulated parts move.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {birdColors,normalizeBird} from './profile.js';
import {heightAt} from './escapeMap.js';

const {sin,cos,PI}=Math,{clamp,smoothstep,lerp}=T.MathUtils;
const V=(...args)=>new T.Vector3(...args),down=V(0,-1,0),up=V(0,1,0);
const ink=0x251f31,cream=0xfff4d8,brass=0xeab863,orange=0xff923b;
const shade=(paint,k)=>new T.Color(paint).multiplyScalar(k);
const cloth=new T.MeshPhongMaterial({vertexColors:true,specular:0x20202a,shininess:19});
// A soft plum contour follows the actual surface. No expanded silhouette
// meshes, transparent outlines or screen-space post-process for the crowd.
cloth.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float edge=abs(dot(normalize(vViewPosition),normal));
    outgoingLight=mix(vec3(.022,.012,.03)+diffuseColor.rgb*.11,
      outgoingLight+diffuseColor.rgb*.072,smoothstep(.025,.29,edge));
    #include <opaque_fragment>
  `);
};
const cache=new Map();
function bake(key,draw){
  if(cache.has(key))return cache.get(key);
  const pieces=[];
  function put(g,col,x=0,y=0,z=0,rx=0,ry=0,rz=0,flat=false){
    const p=g.attributes.position,c=new T.Color(col),rgb=new Float32Array(3*p.count);
    g.computeBoundingBox();
    const base=g.boundingBox.min.y,h=g.boundingBox.max.y-base||1;
    for(let i=0;i<p.count;i++){
      const t=flat?.77:(p.getY(i)-base)/h;
      rgb[3*i]=c.r*(.74+.3*t);rgb[3*i+1]=c.g*(.66+.38*t);rgb[3*i+2]=c.b*(.86+.16*t);
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    if(rx)g.rotateX(rx);if(ry)g.rotateY(ry);if(rz)g.rotateZ(rz);
    pieces.push(g.translate(x,y,z));
  }
  function oval(c,x,y,z,w,h,d,rx=0,ry=0,rz=0,n=12){
    put(new T.SphereGeometry(1,n,Math.ceil(n*.67)).scale(w,h,d),c,x,y,z,rx,ry,rz);
  }
  // Horizontal sections with individually offset centres let the bill
  // widen at the tip and the chest sweep back into the tail.
  function loft(c,rows,n=18,flat=false){
    const pts=[],uv=[],idx=[];
    for(let i=0;i<rows.length;i++){
      const [y,w,d,z=0,x=0]=rows[i];
      for(let j=0;j<n;j++){
        const a=j*2*PI/n;
        pts.push(x+w*sin(a),y,z+d*cos(a));uv.push(j/n,i/(rows.length-1));
        if(i){
          const k=(i-1)*n+j,l=(i-1)*n+(j+1)%n;
          idx.push(k,l,k+n,l,l+n,k+n);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    // Match the normal around the sliding neck sleeve to the adjoining
    // feather surface. A tilted head can cross that seam during recoil.
    if(flat){
      const normal=g.attributes.normal;
      for(let i=0;i<rows.length;i++){
        const [y]=rows[i];
        const weight=key.startsWith('face/')?1-smoothstep(y,-.26,-.115):smoothstep(y,.055,.17);
        if(!weight)continue;
        for(let j=0;j<n;j++){
          const a=j*2*PI/n,m=i*n+j;
          const v=V(sin(a),.08,cos(a));
          v.lerp(V().fromBufferAttribute(normal,m),1-weight).normalize();
          normal.setXYZ(m,v.x,v.y,v.z);
        }
      }
    }
    put(g,c,0,0,0,0,0,0,flat);
  }
  function line(c,a,b,r){
    const u=V(...a),v=V(...b),d=v.clone().sub(u);
    const g=new T.CylinderGeometry(r,r,d.length(),7);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize()));
    put(g,c,...u.lerp(v,.5).toArray());
  }
  function box(c,x,y,z,w,h,d,angle=0){put(new T.BoxGeometry(w,h,d),c,x,y,z,0,0,angle);}
  // Scale a complete accessory about its joint, including trim and studs.
  function fit(accessory,x,y,z,lift){
    const before=pieces.length;
    accessory();
    for(let i=before;i<pieces.length;i++)pieces[i].scale(x,y,z).translate(0,lift,0);
  }
  draw({oval,loft,line,box,fit});
  const g=mergeGeometries(pieces);
  if(key.startsWith('coat/'))g.scale(1.071,1.046,1.018);
  g.computeBoundingSphere();cache.set(key,g);
  return g;
}

function crown(pen,c,hat){
  const {oval,loft,box,line}=pen;
  if(!hat){
    // A small, swept tuft. The two tips lean in opposite directions so it
    // reads as down from either profile without making the bird taller.
    oval(shade(c,.89),.043,.273,-.072,.042,.087,.042,-.77,0,-.46);
    oval(c,-.016,.291,-.048,.047,.085,.037,-.58,0,.36);
    oval(shade(c,1.05),-.071,.266,-.061,.031,.064,.033,-.8,0,.75);
  }else if(hat===1){
    loft(0x525c41,[[.13,.253,.261],[.159,.237,.238],[.211,.205,.206],[.251,.15,.156],[.273,.083,.088],[.278,0,0]],22);
    loft(0x353a32,[[.126,.236,.25],[.132,.258,.269],[.143,.254,.26],[.15,.235,.24]],24);
    loft(0x766749,[[.161,.239,.241],[.182,.226,.23]],22);
    box(0x333831,0,.188,.226,.068,.074,.022);
    box(brass,0,.191,.242,.038,.012,.008);box(brass,0,.177,.242,.028,.006,.008);
    for(const k of [-1,1]){
      line(0x40392f,[k*.217,.13,-.037],[k*.252,-.083,.017],.018);
      oval(brass,k*.251,-.065,.015,.012,.017,.017,0,0,0,8);
    }
  }else if(hat===2){
    oval(0x284d7c,0,.137,.16,.235,.023,.209,-.05);
    loft(0x386ba2,[[.131,.235,.237],[.186,.218,.211],[.23,.146,.154],[.252,.041,.051],[.255,0,0]]);
    loft(0x24385e,[[.126,.23,.232],[.136,.24,.242],[.151,.232,.234]]);
    oval(0xe99548,0,.259,0,.03,.015,.027);
    for(const k of [-1,1])line(cream,[0,.169,.223],[k*.041,.199,.19],.009);
  }else if(hat===3){
    oval(ink,0,.136,.012,.284,.026,.283);
    loft(0x312b41,[[.128,.204,.207],[.201,.194,.198],[.441,.217,.224],[.463,.224,.23],[.476,.207,.208],[.48,0,0]]);
    loft(0x982d52,[[.157,.207,.21],[.207,.2,.204],[.222,.2,.203]]);
    box(brass,-.044,.195,.2,.059,.046,.018);
    box(ink,-.044,.195,.212,.039,.025,.01);
  }else{
    oval(0x96223e,.018,.174,-.012,.27,.098,.24,0,0,-.12,18);
    loft(ink,[[.107,.19,.196],[.117,.233,.232],[.153,.234,.235]]);
    oval(brass,-.08,.185,.217,.035,.035,.012);
    oval(ink,-.08,.185,.228,.017,.017,.009);
  }
}

function face(c,eyes,hat){
  return bake('face/'+c+'/'+eyes+'/'+hat,pen=>{
    const {oval,loft,fit}=pen;
    // The feather sleeve remains inside the chest on pitch and crouch.
    // The cheek broadens immediately above this short joint.
    loft(c,[[-.42,.145,.142,-.042],[-.325,.16,.146,-.037],[-.258,.163,.153,-.024],
      [-.212,.209,.189,-.004],[-.165,.254,.231,.005],[-.098,.284,.254,.008],
      [-.022,.292,.265],[.069,.284,.259],[.133,.261,.24],[.186,.226,.214],
      [.229,.17,.162],[.257,.103,.102],[.269,.054,.054],[.273,0,0]],26,true);
    const startled=eyes===3,sleepy=eyes===2,angry=eyes===1;
    for(const k of [-1,1]){
      const x=k*.129,y=.021,z=.215,h=startled?.135:.126;
      // Warm whites and a rounded iris with two separate catchlights.
      oval(0x392338,x,y,z,.127,h+.005,.076,0,k*.32,0,16);
      oval(0xfffdf5,x,y,z+.009,.121,h,.074,0,k*.32,0,16);
      const px=x-k*.012,py=y+(sleepy?-.036:angry?-.012:.003),w=startled?.047:.066;
      oval(0x633b43,px,py,.30,w,w*1.33,.022,0,.23*k,0,16);
      oval(0x231b31,px,py+.007,.306,w*.951,w*1.177,.023,0,.23*k,0,16);
      oval(0xffffff,px-.019,py+.036,.328,.02,.024,.008,0,0,0,10);
      oval(0xfff2dd,px+.023,py-.023,.328,.008,.009,.005,0,0,0,8);
      if(angry||sleepy){
        const slant=angry?.277:-.064,level=angry?.118:.095;
        oval(0x482636,x,level,.259,.128,.066,.071,.16,k*.16,k*slant);
        oval(shade(c,.91),x,level+.009,.262,.126,.064,.07,.16,k*.16,k*slant);
      }
      // Nest the rosy oval on the bulge of each cheek rather than floating
      // it in front of the eye. Dark feathers keep a quieter rose tint.
      oval(c===0x395170?0xbe687c:0xff8e88,.195*k,-.108,.195,.054,.024,.009,0,k*.705,.052*k,12);
    }
    const open=startled?.023:0;
    // Short upturned bill with an auburn lip seam and a round lower mandible.
    oval(0x842e2b,0,-.112-open*.5,.338,.12,.018+open*.5,.102,.055,0,0,16);
    oval(0xf17a2b,0,-.128-open,.333,.108,.034,.099,.065,0,0,16);
    loft(0xffa139,[[-.111,0,0,.33],[-.109,.119,.107,.334],[-.098,.133,.112,.334],
      [-.079,.132,.11,.329],[-.055,.11,.09,.311],[-.032,.077,.062,.284],
      [-.021,.046,.039,.272],[-.017,0,0,.255]],22);
    for(const k of [-1,1])oval(0x9f452e,k*.044,-.05,.376,.01,.009,.016,1.05,k*.28,0,8);
    if(hat)fit(()=>crown(pen,c,hat),1.195,1.106,1.177,hat===4?.021:.046);
    else crown(pen,c,0);
  });
}

function torso(c,outfit){
  return bake('coat/'+c+'/'+outfit,({oval,loft,line,box})=>{
    loft(c,[[-.59,0,0],[-.574,.122,.125],[-.536,.21,.205],[-.485,.258,.255],[-.412,.288,.28],
      [-.256,.317,.311],[-.11,.299,.277],[.014,.244,.231],[.112,.192,.189],
      [.178,.155,.157],[.224,.127,.126],[.245,.096,.112]],22,true);
    if(!outfit)return;
    const base=[0,0x59603b,0x223759,0x733b28][outfit],trim=outfit===3?0xffdb9f:outfit===1?0x373b2b:cream;
    loft(base,[[-.409,.296,.291],[-.36,.318,.31],[-.22,.327,.32],[-.073,.299,.281],
      [.028,.255,.245],[.099,.213,.203],[.132,.183,.177]],22);
    loft(outfit===2?cream:0x362c2b,[[-.41,.301,.301],[-.368,.321,.317],[-.351,.322,.321]],22);
    for(const k of [-1,1]){
      line(trim,[k*.149,.092,.16],[k*.08,.019,.242],outfit===3?.035:.018);
      line(trim,[k*.08,.019,.242],[0,-.084,.302],outfit===3?.035:.018);
      if(outfit===1){
        box(0x3b4231,k*.107,-.165,.278,.15,.16,.076);
        box(0x7c8050,k*.107,-.126,.313,.156,.066,.026);
        box(brass,k*.107,-.14,.33,.032,.025,.012);
      }else if(outfit===2){
        line(cream,[k*.153,.039,.208],[k*.011,-.119,.315],.009);
        line(0xd1413c,[0,-.072,.309],[k*.053,-.233,.337],.024);
      }else{
        box(0x48251e,k*.147,-.209,.28,.124,.056,.034,k*.18);
      }
    }
    if(outfit!==2)for(let i=0;i<4;i++)oval(brass,0,-.121-i*.067,i===0?.304:.324,.014,.014,.014,0,0,0,8);
    box(outfit===1?brass:trim,0,-.379,.317,.092,.055,.022);
  });
}

const ignore=()=>{};
export function makeBird(profile,enemy=false){
  const choice=enemy?{eyes:1,hat:1,outfit:1}:normalizeBird(profile);
  const color=enemy?0xe5353e:birdColors[choice.color],tag=enemy?'axis.':'crew.';
  const root=new T.Group();
  root.name=enemy?'axis.soldier':'crew.rainbird';
  root.userData.nonBlocking=!enemy;
  function joint(parent,name,geometry){
    const mesh=new T.Mesh(geometry,cloth);
    mesh.name=tag+name;mesh.castShadow=mesh.receiveShadow=true;
    mesh.userData.feathers=true;
    if(!enemy){mesh.raycast=ignore;mesh.userData.nonBlocking=true;}
    parent.add(mesh);
    return mesh;
  }
  const hips=joint(root,'body',bake('tail/'+color,({oval})=>{
    oval(color,0,-.32,-.174,.221,.164,.15);
    for(const k of [-1,0,1]){
      oval(shade(color,k?.84:1.03),k*.089,-.152,-.251,.056,.087,.054,-.87,-.29*k,0,12);
    }
  }));
  const body=joint(hips,'jacket',torso(color,choice.outfit));
  const head=joint(body,'head',face(color,choice.eyes,choice.hat));
  const grip=new T.Group();grip.name=tag+'grip';root.add(grip);
  const inverse=new T.Quaternion(),slope=new T.Quaternion(),sole=new T.Quaternion();
  const axis=V(),pole=V(),target=V(),ankle=V(),knee=V(),elbow=V();
  function segment(node,a,b){
    node.position.copy(a);axis.subVectors(b,a);
    node.scale.y=Math.max(.0001,axis.length());
    node.quaternion.setFromUnitVectors(down,axis.normalize());
  }
  function limb(k){
    const name=k<0?'left':'right';
    const thigh=joint(hips,name,bake('haunch/'+color,({oval})=>{
      oval(shade(color,.78),0,-.153,0,.052,.091,.055);
    }));
    const shin=joint(thigh,name+'Shin',bake('leg',({loft})=>{
      loft(0xc95926,[[-.414,.027,.029],[-.353,.034,.037],[-.195,.03,.03],[-.142,.036,.038],[-.135,.03,.031]],10);
    }));
    const foot=joint(shin,name+'Boot',bake('foot',({oval,loft})=>{
      loft(orange,[[-.1,.072,.085,.051],[-.093,.108,.121,.064],[-.072,.107,.121,.06],
        [-.04,.072,.083,.038],[-.022,.033,.044]],12);
      for(const j of [-1,0,1])oval(orange,.052*j,-.072,.11,.039,.028,j?.097:.12,-.054,.44*j,0,9);
      oval(0xea7627,0,-.034,-.011,.051,.068,.052);
    }));
    thigh.position.x=k*.112;shin.position.y=-.414;foot.position.y=-.392;
    const upper=joint(body,'upper'+k,bake('upper/'+color,({oval})=>{
      oval(shade(color,.8),0,-.46,0,.099,.635,.118);
      oval(color,0,-.406,.016,.103,.548,.115);
    }));
    const lower=joint(body,'lower'+k,bake('wing/'+color,({oval})=>{
      oval(shade(color,.81),0,-.38,0,.092,.597,.104);
      for(const j of [-1,0,1]){
        oval(shade(color,j===0?1:.9),j*.042,-.59,.034,.05,.467-.055*Math.abs(j),.071,0,0,j*.046);
      }
    }));
    const glove=joint(body,'glove'+k,bake('tip/'+color,({oval})=>{
      oval(shade(color,.81),0,-.01,0,.067,.067,.076);
      for(const j of [-1,0,1])oval(color,j*.029,.002,.033,.027,.063,.05,.43,0,j*.1,9);
    }));
    const shoulder=V(),hip=V();
    function wing(socket,move,aim){
      shoulder.set(.252*k,.029+.064*aim,.035);
      if(socket)target.copy(socket).sub(hips.position).applyQuaternion(inverse);
      else target.set(k*.298,-.343+.022*Math.abs(move),.217+.105*move*k);
      elbow.lerpVectors(shoulder,target,.48);
      elbow.x+=k*(socket?.145:.088);
      elbow.y-=socket?.155:0;
      elbow.z-=socket?.01:.102;
      segment(upper,shoulder,elbow);segment(lower,elbow,target);
      glove.position.copy(target);
      glove.rotation.set(socket?.33:-.42,k*.41,k*.22);
    }
    function step(phase,walk,run,crouch,air,forward,strafe,seated,length,ground,slide,slideSide){
      const t=T.MathUtils.euclideanModulo(phase/(2*PI)+(k<0?.5:0),1),hold=.56-.17*run;
      const swing=clamp((t-hold)/(1-hold),0,1),lift=sin(PI*swing)**2;
      const travel=(hold*.5-t+smoothstep(swing,0,1))*walk*length;
      const spread=.131+.04*crouch+.085*Math.abs(strafe)*walk;
      ankle.set(k*spread+travel*strafe,.1005+(.16+.124*run)*lift*walk+air*(.175+.044*k),
        k*.019+travel*forward+(seated?.312:0)+.103*air);
      sole.setFromAxisAngle(up,k*.21+strafe*walk*.26);
      if(slide){
        const lead=k===slideSide;
        ankle.x=lerp(ankle.x,k*(lead?.59:.21),slide);
        ankle.z=lerp(ankle.z,lead?.205:-.19,slide);
        ankle.y=lerp(ankle.y,lead?.139:.101,slide);
        sole.setFromAxisAngle(up,k*(.21+slide*(lead?.96:.31)));
      }
      if(ground&&air<.1){
        const a=ground.rotation.y,c=cos(a),s=sin(a);
        const x=ground.position.x+c*ankle.x+s*ankle.z,z=ground.position.z+c*ankle.z-s*ankle.x;
        const dx=(heightAt(x+.09,z)-heightAt(x-.09,z))/.18;
        const dz=(heightAt(x,z+.09)-heightAt(x,z-.09))/.18;
        pole.set(s*dz-c*dx,1,-s*dx-c*dz).normalize();
        sole.premultiply(slope.setFromUnitVectors(up,pole));
        ankle.y+=clamp(heightAt(x,z)-ground.position.y,-.22,.22)+.1005*(1/pole.y-1);
      }
      // Retain the field rig's ankle and knee chain. The pear-shaped lower
      // chest hides the upper leg, leaving only the shank and web visible.
      hip.copy(thigh.position).applyQuaternion(hips.quaternion).add(hips.position);
      axis.subVectors(ankle,hip);
      const d=Math.max(.001,axis.length()),a=(.414**2-.392**2+d*d)/(2*d);
      axis.divideScalar(d);
      pole.set(k*.16,0,1);pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      knee.copy(axis).multiplyScalar(a).addScaledVector(pole,Math.sqrt(Math.max(0,.414**2-a*a)));
      slope.setFromUnitVectors(down,knee.normalize());
      thigh.quaternion.copy(hips.quaternion).invert().multiply(slope);
      axis.subVectors(ankle,hip).addScaledVector(knee,-.414).normalize();
      shin.quaternion.copy(slope).invert().multiply(slope.setFromUnitVectors(down,axis));
      foot.quaternion.copy(slope).invert().multiply(sole);
    }
    return {wing,step};
  }
  const rightWing=limb(-1),leftWing=limb(1);
  const rightGrip=V(),leftGrip=V();
  function pose({time=0,walk=0,run=0,phase=0,crouch=0,air=0,armed=false,aim=0,dead=false,shot=0,
      pitch=0,look=0,right,left,seated=false,forward=1,strafe=0,length=1.32,terrain=null,slide=0,slideSide=1}={}){
    if(seated){crouch=1;walk=0;air=0;}
    if(dead){walk=0;aim=0;shot=0;time=0;}
    crouch=clamp(crouch,0,1);walk*=(1-air)*(1-slide);
    const sway=walk*sin(phase),wave=walk*cos(phase),breath=sin(time*2.42)*(1-.86*aim);
    hips.position.set(sway*.029,.897-.19*crouch-.05*air-.176*slide-.024*walk*(1+cos(phase*2)),0);
    hips.rotation.set(0,-wave*.067,.049*sway);
    body.rotation.set(.015*breath+.082*walk+.071*air-.087*shot,.1*wave-.061*aim,
      -.107*sway-.069*strafe*walk+.034*aim+.26*slideSide*slide,'YXZ');
    // Tuck the cheek to the free side of the stock when the sights rise.
    head.position.set((enemy?.118:.035)*aim,.495-.31*crouch+.009*breath,.041+.07*crouch-(enemy?.046:0)*aim);
    head.rotation.set(clamp(-pitch,-.37,.37)+.027*breath-.052*walk+.04*shot,
      clamp(look,-1.2,1.2)+.026*sin(time*1.6)-wave*.082,.061*sway+.052*sin(time*1.73)*(1-aim)-.064*aim,'YXZ');
    inverse.multiplyQuaternions(hips.quaternion,body.quaternion).invert();
    grip.position.set(-.14,.845-.19*crouch+.295*aim,.375-.07*shot);
    grip.rotation.x=-pitch;
    if(armed){
      right??=rightGrip.copy(grip.position);
      left??=leftGrip.set(.07,0,.29).applyQuaternion(grip.quaternion).add(grip.position);
    }
    rightWing.wing(right,wave,aim);leftWing.wing(left,wave,aim);
    rightWing.step(phase,walk,run,crouch,air,forward,strafe,seated,length,terrain,slide,slideSide);
    leftWing.step(phase,walk,run,crouch,air,forward,strafe,seated,length,terrain,slide,slideSide);
  }
  pose();
  if(!head.geometry.boundingBox)head.geometry.computeBoundingBox();
  const headHeight=hips.position.y+head.position.y;
  return {root,head,hips,body,grip,pose,headHeight,height:headHeight+head.geometry.boundingBox.max.y,
    dispose(){root.removeFromParent();}};
}

// Keep independent joints for aiming, labels and casualty contacts. Submit
// the repeated feather meshes together, grouped by the active LOD geometry.
// Guns and glints keep their own materials and existing parent transforms.
export function birdBatches(root,actors){
  const flock=[],batches=new Map(),matrix=new T.Matrix4(),view=new T.Frustum(),sphere=new T.Sphere();
  for(const {base} of actors){
    if(base.name!=='axis.soldier')continue;
    const parts=[];
    base.traverse(m=>{
      if(!m.userData.feathers)return;
      // Disabling rendering on the joint leaves children (e.g. gun) intact.
      m.layers.disableAll();parts.push(m);
    });
    if(parts.length)flock.push({base,parts});
  }
  return camera=>{
    if(!flock.length)return;
    for(const mesh of batches.values())mesh.count=0;
    if(camera){
      camera.updateWorldMatrix(true,false);
      view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    for(const {base,parts} of flock){
      if(!base.visible)continue;
      sphere.center.copy(base.position);sphere.center.y+=.65;sphere.radius=2.4;
      if(camera&&!view.intersectsSphere(sphere))continue;
      // These bases are direct children of the map root. Compute instance
      // transforms in that frame so a parent scene transform is applied once.
      base.updateMatrix();
      for(const m of parts){
        const geo=m.geometry;
        let mesh=batches.get(geo);
        if(!mesh){
          mesh=new T.InstancedMesh(geo,cloth,flock.length*2);
          mesh.name='bird.flock';mesh.frustumCulled=false;mesh.count=0;
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
          mesh.castShadow=mesh.receiveShadow=true;
          mesh.raycast=ignore;mesh.userData.nonBlocking=true;
          root.add(mesh);batches.set(geo,mesh);
        }
        m.updateMatrix();
        const local=m.userData.flockMatrix??=new T.Matrix4();
        local.multiplyMatrices(m.parent===base?base.matrix:m.parent.userData.flockMatrix,m.matrix);
        mesh.setMatrixAt(mesh.count++,local);
      }
    }
    for(const mesh of batches.values()){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,16*mesh.count);
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
}
