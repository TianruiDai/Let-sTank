// A 128 mm material sample. Channels contain hide grain, ripstop weave,
// surface wear and scuffs. Preserve the bind-space coordinates across poses.
import * as T from 'three';

let swatch;
function textile(){
  if(swatch)return swatch;
  const n=512,pixels=new Uint8Array(n*n*4);
  let seed=97409;
  const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const value=x=>Math.max(0,Math.min(255,x));
  const field=Array.from({length:32*32},()=>rnd());
  const at=(x,y)=>field[(x&31)+32*(y&31)];
  const mix=T.MathUtils.lerp;
  // A shallow network of irregular creases in the leather. Tile the
  // seed points too, so the nearest two stay continuous at UV borders.
  const seeds=Float32Array.from({length:64*64*2},()=>1+6*rnd());
  function hide(x,y){
    let near=Infinity,next=Infinity;
    const u=x>>3,v=y>>3;
    for(let b=v-1;b<=v+1;b++)for(let a=u-1;a<=u+1;a++){
      const j=2*((a&63)+64*(b&63));
      const dx=x-a*8-seeds[j],dy=y-b*8-seeds[j+1];
      const d=dx*dx+dy*dy;
      if(d<near){next=near;near=d;}
      else if(d<next)next=d;
    }
    return Math.min(1,(Math.sqrt(next)-Math.sqrt(near))*.48);
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(x+y*n)*4,a=x>>4,b=y>>4,u=(x%16)/16,v=(y%16)/16;
    const dust=mix(mix(at(a,b),at(a+1,b),u),mix(at(a,b+1),at(a+1,b+1),u),v);
    const grain=rnd()-.5;
    const fill=((x+y)%8<4?22:-22)+((x&1)?-21:21);
    const rib=x%32<3||y%32<3;
    pixels[i]=value(134+grain*62+(dust-.5)*67+(hide(x,y)-.64)*90);
    pixels[i+1]=value(124+grain*51+fill+(rib?52:x%32===3||y%32===3?-44:0));
    pixels[i+2]=value(255*dust);
    pixels[i+3]=0;
  }
  for(let stroke=0;stroke<650;stroke++){
    const x=rnd()*n,y=rnd()*n,a=rnd()*Math.PI*2,length=1+rnd()**3*29;
    for(let j=0;j<length;j++){
      const i=((x+j*Math.cos(a))&511)+n*((y+j*Math.sin(a))&511);
      pixels[4*i+3]=value(230*Math.sin(j/length*Math.PI)*(.4+rnd()*.6));
    }
  }
  swatch=new T.DataTexture(pixels,n,n);
  swatch.wrapS=swatch.wrapT=T.RepeatWrapping;
  swatch.generateMipmaps=true;swatch.minFilter=T.LinearMipmapLinearFilter;
  swatch.magFilter=T.LinearFilter;swatch.needsUpdate=true;
  return swatch;
}

class Gloves extends T.MeshStandardMaterial{
  constructor(){super({vertexColors:true,roughness:.78,metalness:.025,side:T.DoubleSide});}
  onBeforeCompile(shader){
    shader.uniforms.gloveFinish={value:textile()};
    const vary='varying vec3 gloveCoord,gloveNormal;\n';
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      gloveCoord=position*7.8125;gloveNormal=normal;
    `);
    shader.fragmentShader=vary+'uniform sampler2D gloveFinish;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float panel=0.;
        #ifdef USE_COLOR_ALPHA
          panel=floor((1.-vColor.a)*32.+.5);
        #endif
        diffuseColor.a=1.;
        vec3 weight=gloveNormal*gloveNormal;
        weight*=weight;weight/=max(.001,dot(weight,vec3(1.)));
        vec4 grain=weight.x*texture2D(gloveFinish,gloveCoord.yz)
                  +weight.y*texture2D(gloveFinish,gloveCoord.xz)
                  +weight.z*texture2D(gloveFinish,gloveCoord.xy);
        float weave=(grain.g-.5), leather=grain.r-.5;
        bool woven=panel==1.||panel==3.||panel==5.||panel==7.;
        float fiber=woven?weave:leather;
        // The working surfaces wear fastest. Sample the bind-space
        // fingertips and heel, so a curling finger carries the polish with it.
        float palmSide=smoothstep(.0,.86,-gloveNormal.x*sign(gloveCoord.x));
        float tip=1.-smoothstep(-1.06,-.48,gloveCoord.z);
        float contact=panel==0.?palmSide*(.27+.73*tip):panel==8.?.64:0.;
        float buff=panel==0.?.18:panel==8.?.34:panel==4.?.19:.07;
        buff+=.41*contact;
        float scuff=grain.a*buff;
        float fuzz=grain.b-.5;
        diffuseColor.rgb*=1.+fiber*(woven?1.08:.83)+.34*fuzz;
        diffuseColor.rgb*=1.+contact*(.19+.44*fuzz);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.143,.104),scuff);
        // Loom ribs run around the strap in its bind coordinates.
        float cord=gloveCoord.z*335.19+2.*gloveCoord.y;
        float warp=cos(cord)*(1.-smoothstep(1.,3.1,fwidth(cord)));
        if(panel==7.)diffuseColor.rgb*=1.+.16*warp;
        float gloveHeight=fiber+.47*fuzz+.09*warp*float(panel==7.)-.69*scuff;
        gloveHeight*=1.-.38*contact;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp((panel==0.?.54:panel==2.?.36:panel==8.?.47:panel==4.?.72:.88)
                   +fiber*.29-.09*fuzz-scuff*.38-.13*contact,.26,.99);
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        if(panel==2.)metalnessFactor=.54;
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Compute a surface gradient from a sub-millimetre physical height.
        // Unlike a view-space colour offset it follows a turning wrist.
        vec3 dxG=dFdx(-vViewPosition),dyG=dFdy(-vViewPosition);
        vec3 acrossG=cross(dyG,normal),alongG=cross(normal,dxG);
        float areaG=dot(dxG,acrossG);
        vec3 slopeG=acrossG*dFdx(gloveHeight)+alongG*dFdy(gloveHeight);
        slopeG*=sign(areaG)*(woven?.00046:.00036)/max(1.e-9,abs(areaG));
        normal=normalize(normal-slopeG/max(1.,length(slopeG)*3.5));
      `);
  }
}
export function finishGloves(scene){
  const material=new Gloves();
  scene.traverse(o=>{if(o.isMesh&&o.geometry.attributes.color)o.material=material;});
}
