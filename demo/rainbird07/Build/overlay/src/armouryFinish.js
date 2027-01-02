// Preserve the painted zones on the original meshes. These keys are the
// RGB codes in the linear Blender colour attribute, not display-space hex.
import {Color,DataTexture,DoubleSide,LinearFilter,LinearMipmapLinearFilter,MeshStandardMaterial,RepeatWrapping} from 'three';

const bluing=new Map([
  [0x010103,0x202327], // recesses
  [0x020508,0x28323a], // housing
  [0x05080c,0x343f47],
  [0x090e16,0x3b4955],
  [0x011422,0x273137],
  [0x3a4a57,0x4c5b68], // machined fittings
  [0x4e6774,0x536372],
  [0x8da1a6,0x65717a],
  [0xbcc8c4,0x465664], // formerly white receiver panels
  [0x019dff,0x93b6af], // sight inserts
  [0x5debff,0xd1dfbf],
  [0xe03107,0x935031], // cartridge copper
  [0xff4903,0xa5703d],
  [0xffbc31,0xc6a066],
  [0x833f18,0x66402b]
].map(([key,hex])=>[key,new Color(hex)]));

// A tile of hairline scuffs and overlapping machining strokes. Mipmaps
// remove sub-pixel marks as a weapon recedes. Axes are local to each part.
let tile;
function finishMap(){
  if(tile)return tile;
  const n=512,bytes=new Uint8Array(n*n*4);
  let seed=9355;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  for(let y=0;y<n;y++){
    const pass=34*(random()-.5);
    for(let x=0;x<n;x++){
      const i=(x+y*n)*4;
      bytes[i]=127+pass+108*(random()-.5);
      bytes[i+1]=0;
      bytes[i+2]=120+(x%3===1?22:-11)+(y%4===1?27:-9)+((x+y)%9<3?25:-13)+84*(random()-.5);
      bytes[i+3]=255;
    }
  }
  for(let k=0;k<790;k++){
    const x0=random()*n,y0=random()*n;
    const direction=k%6===0?random()*2.6-.8:(random()-.5)*.25;
    const length=4+Math.floor(78*random()**3),strength=42+191*random()**2;
    for(let j=0;j<length;j++){
      const x=Math.floor(x0+j*Math.cos(direction))&(n-1);
      const y=Math.floor(y0+j*Math.sin(direction))&(n-1);
      const i=(x+y*n)*4+1;
      bytes[i]=Math.max(bytes[i],strength*Math.sin(Math.PI*j/length)*(.69+.31*random()));
    }
  }
  tile=new DataTexture(bytes,n,n);
  tile.wrapS=tile.wrapT=RepeatWrapping;
  tile.magFilter=LinearFilter;tile.minFilter=LinearMipmapLinearFilter;
  tile.generateMipmaps=true;tile.needsUpdate=true;
  return tile;
}
export class ArmouryFinish extends MeshStandardMaterial{
  constructor(surface=0){
    super({vertexColors:true,side:DoubleSide,metalness:surface?.02:.35,roughness:surface?.76:.43});
    this.surface=surface;
  }
  copy(other){
    super.copy(other);
    this.surface=other.surface;
    this.defines={...other.defines};
    return this;
  }
  onBeforeCompile(shader){
    shader.uniforms.armouryTile={value:finishMap()};
    shader.uniforms.garment={value:this.surface};
    const varying='varying vec3 finishPosition,finishNormal; varying float alloy;\n';
    shader.vertexShader=varying+'#ifdef FORGE_TREATMENT\nattribute float _treatment;\n#endif\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      finishPosition=position;finishNormal=normal;
      #ifdef FORGE_TREATMENT
        alloy=_treatment;
      #else
        alloy=-1.;
      #endif
    `);
    shader.fragmentShader=varying+'uniform sampler2D armouryTile;uniform float garment;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 fp=finishPosition*3.65;
        vec3 weights=finishNormal*finishNormal;
        weights*=weights;
        weights/=max(.001,dot(weights,vec3(1.)));
        vec3 finishTex=weights.x*texture2D(armouryTile,fp.zy).rgb
                      +weights.y*texture2D(armouryTile,fp.zx).rgb
                      +weights.z*texture2D(armouryTile,fp.xy).rgb;
        float rotary=finishTex.r-.5;
        float scuff=finishTex.g;
        float weave=finishTex.b-.5;
        float curvature=length(fwidth(finishNormal))/max(.00004,length(fwidth(finishPosition)));
        float bevel=smoothstep(50.,310.,curvature);
        float insert=step(.44,vColor.g)*step(vColor.r*1.08,vColor.g);
        float lens=step(vColor.r*2.3,vColor.b)*step(.04,vColor.b)*step(.027,vColor.g)*(1.-insert);
        float steel=(1.-step(vColor.b*1.17,vColor.r))*(1.-insert);
        // One class per physical piece. Do not polish a dark fabric panel as metal.
        float rubber=float(abs(alloy-1.)<.5),wood=float(abs(alloy-2.)<.5);
        float fabric=float(abs(alloy-3.)<.5),brass=float(abs(alloy-5.)<.5);
        float satin=float(abs(alloy-6.)<.5),paint=float(abs(alloy-7.)<.5);
        if(alloy>=0.){
          lens=float(abs(alloy-4.)<.5);
          steel=(1.-insert)*float(alloy<.5||satin>.5);
        }
        #ifdef NORTHBANK_INLAY
          // 8 = enamel, 9 = luminous trace, 10 = gold leaf, 11 = prism glass.
          float enamel=float(abs(alloy-8.)<.5),trace=float(abs(alloy-9.)<.5);
          float gilt=float(abs(alloy-10.)<.5),prism=float(abs(alloy-11.)<.5);
          if(alloy>7.5)insert=0.;
        #endif
        float contact=clamp(.56+.43*rotary+.25*weave,.14,1.);
        float polished=steel*clamp(.15*scuff+bevel*contact+.13*satin,0.,.69);
        if(garment<.5){
          vec3 blue=diffuseColor.rgb*(1.05+rotary*.17);
          diffuseColor.rgb=mix(blue,vec3(.28,.452,.504),polished*.69);
          diffuseColor.rgb*=1.+.075*sin(fp.z*83.+weave*2.)*rotary;
          float grain=sin(fp.y*138.+3.7*sin(fp.z*38.+fp.x*16.)+.78*rotary);
          diffuseColor.rgb*=1.+wood*(.13*grain+.17*rotary)+fabric*weave*.62-.09*rubber;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.289,.316),paint*.55);
          diffuseColor.rgb*=vec3(1.+.15*wood,1.,1.-.15*wood);
          // Blue enamel housings, warm catches and timber inserts. The
          // scope glass keeps its own neutral black surround.
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.63,.263,.064),wood*.55+brass*.37);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.031,.082,.124),steel*.27);
          vec2 rel=(finishPosition.xy-vec2(0.,.091))/.027;
          float edge=length(rel);
          float glint=exp(-7.*length(rel-vec2(-.51,.41)));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.018,.024)+
            vec3(.025,.095,.1)*smoothstep(.16,1.,edge)+vec3(.21,.3,.37)*glint,lens);
          #ifdef NORTHBANK_INLAY
            if(wood>.5){
              float growth=sin(fp.y*368.+2.7*sin(fp.z*33.)+.4*rotary);
              diffuseColor.rgb=vColor.rgb*vec3(1.17,.91,.81)*(1.+.16*grain+.08*growth+.16*rotary);
            }
            if(alloy>7.5){
              // Keep mineral pigment rich on broad planes. Abrasion catches
              // the edges of the enamel without bleaching the fine graphics.
              diffuseColor.rgb=vColor.rgb*(1.+.11*rotary+.07*weave);
              diffuseColor.rgb+=vec3(.024,.035,.048)*enamel*bevel*contact;
              if(prism>.5){
                vec2 uv=(finishPosition.xy-vec2(0.,.116))/.017;
                float ring=smoothstep(.45,1.,length(uv));
                float flare=exp(-9.*length(uv-vec2(-.38,.38)));
                diffuseColor.rgb=vec3(.018,.009,.04)+vec3(.17,.015,.036)*ring
                  +vec3(.32,.18,.10)*flare+vec3(.042,.018,.08)*max(0.,uv.y);
              }
            }
          #endif
        }else{
          diffuseColor.rgb*=garment>1.5?1.+weave*.73:1.+rotary*.41+scuff*.25;
        }
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=garment<.5?clamp(.56-.16*steel-.24*polished+.23*rotary,.26,.72):
          clamp((garment>1.5?.86:.62)+.3*weave,.46,.94);
        if(alloy>=0.)roughnessFactor=clamp(roughnessFactor+.28*fabric+.15*rubber
          -.11*wood-.20*brass-.05*satin-.36*lens,.12,.9);
        #ifdef NORTHBANK_INLAY
          if(alloy>7.5)roughnessFactor=.30+.08*rotary+.08*scuff-.09*gilt-.15*prism;
        #endif
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        if(garment<.5)metalnessFactor=.07+.31*steel+.29*polished+.55*brass+.11*satin;
        #ifdef NORTHBANK_INLAY
          if(alloy>7.5)metalnessFactor=.22*enamel+.53*gilt;
        #endif
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 tooth=vec3(rotary,weave,scuff-.08);
        #ifdef NORTHBANK_INLAY
          tooth*=1.-prism-.63*enamel;
        #endif
        normal=normalize(normal+tooth*(1.-lens)*(garment<.5?.055+fabric*.12:garment>1.5?.18:.12));
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if(garment<.5){
          float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          vec3 refl=reflect(-normalize(vViewPosition),normal);
          float strip=smoothstep(.38,.55,abs(refl.y))*(1.-smoothstep(.55,.86,abs(refl.y)));
          totalEmissiveRadiance+=vec3(.027,.034,.037)*strip*steel*(.56+polished)
            +vec3(.026,.036,.046)*steel*rim*(.5+polished)
            +vec3(.053,.075,.06)*insert
            +vec3(.08,.061,.032)*brass*strip+vec3(.02,.048,.062)*lens*(strip+rim);
          #ifdef NORTHBANK_INLAY
            // A broad moving reflection breaks up the flat cut faces. The
            // highlight fades away on the distant rack and in third person.
            float phase=fp.z*14.+fp.y*29.+refl.x*3.+refl.y*2.;
            float sheen=smoothstep(.36,.99,sin(phase))*(1.-smoothstep(.9,2.4,length(vViewPosition)));
            totalEmissiveRadiance+=vColor.rgb*(trace*.88+gilt*(.13+.38*strip+.17*rim))
              +gilt*vec3(.49,.25,.11)*sheen
              +enamel*(vec3(.024,.042,.058)*rim+.04*vColor.rgb+sheen*(.13*vColor.rgb+vec3(.008)))
              +prism*(vec3(.18,.058,.023)*strip+vec3(.052,.01,.09)*rim);
          #endif
        }
      `);
  }
}

// Use separate cloth and leather finishes without changing the skin,
// animation channels, sight offsets or how a weapon is cloned.
export function finishArmoury(scene,hands){
  const paint=hands?[null,new ArmouryFinish(1),new ArmouryFinish(2)]:[new ArmouryFinish()];
  const tagged=new ArmouryFinish();
  tagged.defines={FORGE_TREATMENT:1};
  const seen=new Set();
  scene.traverse(o=>{
    const color=o.geometry?.attributes.color;
    if(!o.isMesh||!color)return;
    const forge=!hands&&o.material?.name?.endsWith(' finish');
    const type=hands?(o.name.startsWith('Sleeve')?2:1):0;
    o.material=forge&&o.geometry.hasAttribute('_treatment')?tagged:paint[type];
    // Forge stores final linear vertex colours, including the visible inside faces.
    if(forge||seen.has(color))return;
    seen.add(color);
    for(let i=0;i<color.count;i++){
      const r=color.getX(i),g=color.getY(i),b=color.getZ(i);
      const key=(Math.round(255*r)<<16)|(Math.round(255*g)<<8)|Math.round(255*b);
      const tone=!hands&&bluing.get(key);
      if(tone){color.setXYZ(i,tone.r,tone.g,tone.b);continue;}
      const v=.017+.183*Math.pow(.22*r+.68*g+.1*b,.68);
      if(!hands)color.setXYZ(i,v*.68,v*.8,v*.91);
      else if(type===2&&r<b*1.25)color.setXYZ(i,v*.81,v*.84,v*.61);
      else if(r>b*1.55)color.setXYZ(i,v*1.46,v*.91,v*.42);
      else color.setXYZ(i,v*.84,v*.54,v*.35);
    }
    color.needsUpdate=true;
  });
}
