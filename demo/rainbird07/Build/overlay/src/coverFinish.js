import {DoubleSide,MeshStandardMaterial} from 'three';
import {turbulence} from './frontEffects.js';

// Artwork is shared with the preview and the distance meshes. Give the
// battlefield its own finish, preserving the vertex paint and hit flash.
const finish={
  sandbags:`
    // Packed courses compress the lower bags. The belly catches dust while
    // the crease beneath each seam stays damp. Filter the weave at distance.
    float edge=abs(fract((local.y-.01)/.24)-.5);
    float seam=smoothstep(.28,.5,edge);
    vec2 thread=vec2(local.x+local.z,local.y)*vec2(835.,1047.);
    float fibre=sin(thread.x)*sin(thread.y);
    fibre*=1.-smoothstep(.8,3.14,max(fwidth(thread.x),fwidth(thread.y)));
    float fullness=smoothstep(.08,.33,abs(local.z));
    pigment=mix(pigment,vec3(.134,.114,.08),.22)*vec3(.97,1.05,1.14);
    pigment*=1.18+.15*fibre-.43*seam*fullness-.24*soil;
    gloss=.06*soil;
    metal=0.;`,
  crate:`
    // Timber runs with the planks. Keep the iron binding, fasteners and
    // stencil separate so varnish wear never continues across a steel strap.
    float timber=smoothstep(.008,.029,pigment.r-pigment.g);
    float grain=texture2D(weatherTile,vec2(local.x+local.z,local.y+local.z*.08)*vec2(.38,6.9)).r;
    float cut=smoothstep(.54,.6,max(abs(local.x),abs(local.z)));
    pigment*=mix(1.,.69+.67*grain,timber);
    pigment+=vec3(.066,.063,.05)*cut*nick*(1.-timber);
    metal=.58*(1.-timber);
    gloss=.31*(1.-timber)+.11*nick;`,
  drum:`
    // Rolled hoops get scuffed in handling. Water and rust collect just
    // below them and in the recess surrounding the top bung.
    float radius=length(local.xz);
    float hoop=smoothstep(.381,.394,radius);
    float lip=max(hoop,smoothstep(1.09,1.12,local.y));
    float oxide=lip*smoothstep(.37,.71,stain)*(1.-nick);
    pigment=mix(pigment,vec3(.154,.046,.018),oxide*.76);
    pigment+=vec3(.13,.12,.093)*nick*lip;
    metal=.57-.47*oxide;
    gloss=.21+.19*lip-.25*oxide;`,
  truck:`
    // The underframe picks up wet mud and the top of the canvas stays matte.
    float mud=1.-smoothstep(.37,.74+.58*stain,local.y);
    float canvas=smoothstep(1.48,1.97,local.y);
    pigment=mix(pigment,vec3(.051,.037,.023),mud*stain);
    metal=.37*(1.-canvas);
    gloss=.14+.12*nick-.13*canvas;`
};

export class CoverFinish extends MeshStandardMaterial{
  constructor(kind){
    super({vertexColors:true,side:DoubleSide,roughness:.91,metalness:1});
    this.kind=kind;
  }
  copy(other){
    super.copy(other);this.kind=other.kind;return this;
  }
  customProgramCacheKey(){return 'cover.'+this.kind;}
  onBeforeCompile(shader){
    shader.uniforms.weatherTile={value:turbulence()};
    const varying='varying vec3 coverPoint; varying vec2 patchOffset;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      ${this.kind==='sandbags'?`
        // Bulge the filled centre slightly and pucker the tied ends.
        float row=position.y/.24;
        float belly=sin(3.14159*fract(row));
        float tension=cos(position.x*8.+3.14159*floor(row));
        transformed.z*=.972+.044*belly+.022*belly*tension;
        transformed.y-=.013*belly*abs(position.z)*2.8;`:''}
      coverPoint=transformed;
      patchOffset=fract(modelMatrix[3].xz*vec2(.137,.293));`);
    shader.fragmentShader='uniform sampler2D weatherTile;\n'+varying+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 local=coverPoint;
        vec2 face=vec2(local.x+local.z,local.y+.37*local.z-.29*local.x);
        float stain=texture2D(weatherTile,face*vec2(1.9,.41)+patchOffset).r;
        float grainMask=texture2D(weatherTile,face*6.2).r;
        float nick=smoothstep(.61,.83,.36*stain+.64*grainMask);
        float soil=1.-smoothstep(.01,.14+.23*stain,local.y);
        vec3 pigment=vColor.rgb;
        float gloss,metal;
        ${finish[this.kind]}
        diffuseColor.rgb=diffuse*pigment*(.71+.34*stain+.25*grainMask-.21*soil);`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor-gloss-.14*soil+.16*(stain-.5),.29,.97);`)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor*=metal;`);
  }
}

export function finishCover(asset,kind){
  if(finish[kind])asset.material=new CoverFinish(kind);
}
