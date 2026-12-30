import {MeshStandardMaterial,DoubleSide} from 'three';

// Blender exports linear vertex paint. Preserve the cool optics, warning
// cores and amber markers independently of the game's damage-flash color.
// A subclass keeps the shader hook intact on shared and highlighted clones.
export class Enamel extends MeshStandardMaterial {
  constructor(options={}){
    super({vertexColors:true,metalness:.18,roughness:.405,side:DoubleSide,...options});
  }
  onBeforeCompile(shader){
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 rb = vColor.rgb;
      float cyan = step(.73,rb.b)*step(.44,rb.g)*(1.-step(.4,rb.r));
      float red = step(.885,rb.r)*(1.-step(.155,rb.g))*(1.-step(.1,rb.b));
      float gold = step(.94,rb.r)*step(.25,rb.g)*(1.-step(.62,rb.g))*(1.-step(.07,rb.b));
      vec3 lights = cyan*vec3(.085,.74,1.28)+red*vec3(.95,.04,.009)+gold*vec3(.75,.25,.03);
      float fresnel = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      totalEmissiveRadiance += lights*diffuse+vec3(.045,.11,.17)*fresnel;
    `);
  }
}
