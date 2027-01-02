// Visible finishes stay attached to the part during hand-offs, highlights and recoil.
// Cast surfaces, polished edges and turned metal use different reflection widths.
import * as T from 'three';
const brass=0xbc873f,cut=0xd5aa67,oxide=0x82562c,grease=0x423323,black=0x262b2b;
const red=0xbc4b2c,ivory=0xc5bca3,steel=0x858b88,olive=0x54553a;

// Original item nodes animate around the primer and shoulder. Revolve the section
// around their existing +Y axis, retaining the two draw calls and full stroke.
function roundMesh(id,cap){
  const he=id==='HE';
  const sections=cap?[
    [black,[[.042,-.007],[.043,.008]]],
    [he?red:ivory,[[.043,.008],[.043,.018]]],
    [he?olive:black,[[.043,.018],[.042,.035],[.038,.054],[.032,.071],[.026,.084]]],
    [he?cut:steel,[[.026,.084],[.024,.087],[.023,.091]]],
    [he?steel:black,he?[[.023,.091],[.022,.102],[.017,.107],[.015,.117],[.011,.121],[0,.121]]:
      [[.023,.091],[.017,.102],[.012,.111],[.006,.118],[0,.12]]]
  ]:[
    [steel,[[0,-.194],[.011,-.194],[.012,-.193]]],
    [grease,[[.012,-.193],[.014,-.193],[.015,-.194]]],
    [cut,[[.015,-.194],[.056,-.194],[.06,-.192],[.06,-.185],[.058,-.183],[.053,-.183]]],
    [oxide,[[.053,-.183],[.052,-.179],[.053,-.174]]],
    [brass,[[.053,-.174],[.056,-.171],[.056,-.151]]],
    [oxide,[[.056,-.151],[.0556,-.148],[.056,-.146]]],
    [brass,[[.056,-.146],[.0559,-.141]]],
    [oxide,[[.0559,-.141],[.0556,-.140],[.0559,-.139]]],
    [brass,[[.0559,-.139],[.053,.084],[.052,.114]]],
    [oxide,[[.052,.114],[.0515,.116],[.052,.118]]],
    [brass,[[.052,.118],[.05,.129],[.045,.141],[.045,.152]]],
    [cut,[[.045,.152],[.046,.154],[.046,.158],[.044,.159]]],
    [black,[[.044,.159],[.043,.171],[.043,.176]]],
    [he?red:ivory,[[.043,.176],[.0445,.177],[.0445,.181],[.043,.182]]]
  ];
  const g=new T.BufferGeometry(),p=[],n=[],c=[],idx=[],t=new T.Color();
  for(const [colour,profile] of sections){
    const band=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48);
    const {position,normal}=band.attributes,offset=p.length/3;
    p.push(...position.array);n.push(...normal.array);t.setHex(colour);
    for(let j=0;j<position.count;j++)c.push(t.r,t.g,t.b);
    for(const i of band.index.array)idx.push(i+offset);
    band.dispose();
  }
  for(const [key,a] of [['position',p],['normal',n],['color',c]])g.setAttribute(key,new T.Float32BufferAttribute(a,3));
  g.setIndex(idx);g.computeBoundingBox();g.computeBoundingSphere();
  return g;
}

export class Workshop extends T.MeshStandardMaterial {
  constructor(mode=0){
    super({vertexColors:true,side:T.DoubleSide,roughness:.5,metalness:.32});
    this.mode=mode;
  }
  copy(m){super.copy(m);this.mode=m.mode;return this;}
  onBeforeCompile(shader){
    shader.uniforms.workshop={value:this.mode};
    const vary='varying vec3 toolP,toolN;\n';
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntoolP=position;toolN=normal;');
    shader.fragmentShader=vary+'uniform float workshop;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=toolP,albedo=diffuseColor.rgb;
        float slope=length(fwidth(toolN))/max(.00001,length(fwidth(p)));
        float bevel=smoothstep(32.,170.,slope);
        float warm=step(albedo.b*2.18,albedo.r)*step(.058,albedo.r);
        float turned=float(workshop==1.);
        float coat=float(workshop==2.);
        float grip=float(workshop==3.);
        float housing=float(workshop==4.);
        float radius=length(p.xy);
        float seat=housing*(1.-smoothstep(.125,.158,radius))*step(-.09,p.z);
        float linearStroke=dot(p,vec3(17.,9.,141.));
        float arc=turned*p.y+seat*radius;
        float u=mix(linearStroke,arc*1420.,max(turned,seat));
        float fine=sin(u*3.1+sin(u*.51))*(1.-smoothstep(.7,3.1,fwidth(u)));
        float drag=sin(74.*p.x+6.*sin(13.*p.y+8.*p.z))*.5+.5;
        float rub=clamp(bevel*(.23+.45*drag)+.41*seat,0.,1.);
        float bare=(1.-grip)*(1.-coat);
        float alloy=warm*turned;
        diffuseColor.rgb=mix(albedo,vec3(.335,.328,.29),rub*(.29-.16*warm)*(1.-grip));
        diffuseColor.rgb*=1.+.045*fine+.08*(drag-.5);
        if(turned>.5){
          float drawMark=dot(p.xz,vec2(114.,128.));
          float tool=sin(4.8*drawMark+sin(p.y*32.))*.031+sin(23.*p.y)*.036;
          float shoulder=smoothstep(.075,.151,p.y);
          diffuseColor.rgb*=vec3(.9,.89,.85)+tool-shoulder*vec3(.11,.05,.025);
          float swage=1.-smoothstep(.0,.007,abs(p.y+.055));
          diffuseColor.rgb*=1.-.33*swage;
        }
        if(grip>.5)diffuseColor.rgb*=.94+.08*sin(225.*p.y);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.57-.115*bare-.18*rub-.087*alloy+.14*grip+.05*fine,.22,.86);
      `).replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=(.36+.17*alloy+.16*rub)*bare+.055*coat;
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        // Broad upper window reflection. No glow in a black bore or rubber recess.
        vec3 V=normalize(vViewPosition);
        float sky=reflect(-V,normal).y;
        float lightBand=smoothstep(-.26,.38,sky)*(1.-smoothstep(.38,.94,sky));
        float fres=pow(1.-clamp(dot(V,normal),0.,1.),3.);
        float bounce=(.012+.05*rub+.043*turned)*lightBand+.042*fres;
        if(turned>.5){
          vec3 axis=reflect(-V,normal);
          float window=dot(axis,normalize(vec3(-.66,.49,.67)));
          float fill=dot(axis,normalize(vec3(.82,.32,.52)));
          bounce+=.24*smoothstep(.74,.98,window)+.108*smoothstep(.71,.99,fill);
          bounce*=.66+.3*drag+.09*fine;
        }
        totalEmissiveRadiance+=mix(vec3(.78,.86,.96),vec3(1.,.76,.39),alloy)
          *bounce*bare*smoothstep(.008,.104,max(albedo.r,albedo.g));
      `);
  }
}

export function finishItems(scene){
  const materials=[0,1,2,3].map(i=>new Workshop(i));
  scene.traverse(o=>{
    if(!o.isMesh||!o.geometry.hasAttribute('color'))return;
    o.userData.portablePart=true;
    const [type,part]=o.name.split('_');
    if(type==='AP'||type==='HE'){
      o.geometry=roundMesh(type,part==='cap');
      o.material=materials[part==='cap'?2:1];
      return;
    }
    const can=type==='canA'||type==='canB',handle=part==='grip'||part==='shaft';
    const color=o.geometry.attributes.color,t=new T.Color();
    for(let i=0;i<color.count;i++){
      const r=color.getX(i),g=color.getY(i),b=color.getZ(i);
      const mark=b>.8&&g>.42||r>.78&&g<.42;
      const palette=can?(type==='canA'?0x656548:0x465655):handle?0x503e30:0x939b9c;
      t.setHex(mark?(r>b?0xb05b39:0xc0b594):palette);
      if(!mark)t.multiplyScalar(.22+1.38*Math.sqrt(.23*r+.68*g+.09*b));
      color.setXYZ(i,t.r,t.g,t.b);
    }
    color.needsUpdate=true;
    o.material=materials[handle?3:can&&part!=='cap'?2:0];
  });
}
