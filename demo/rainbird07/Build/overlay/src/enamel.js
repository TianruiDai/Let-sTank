import {MeshStandardMaterial,DoubleSide} from 'three';

// The gameplay layer still controls damage flashes, overlays and selection.
// The metal finish stays in part space so scratches move with the turret.
export class Enamel extends MeshStandardMaterial {
  constructor(options={}){
    super({vertexColors:true,metalness:.17,roughness:.72,side:DoubleSide,...options});
  }
  onBeforeCompile(shader){
    shader.vertexShader='varying vec3 castPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncastPos=position;');
    shader.fragmentShader=`
      varying vec3 castPos;
      float hashSteel(vec3 p){
        p=fract(p*.1031);p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);
      }
      float castGrain(vec3 p){
        vec3 i=floor(p),d=fract(p);d=d*d*(3.-2.*d);
        return mix(mix(mix(hashSteel(i),hashSteel(i+vec3(1,0,0)),d.x),
          mix(hashSteel(i+vec3(0,1,0)),hashSteel(i+vec3(1,1,0)),d.x),d.y),
          mix(mix(hashSteel(i+vec3(0,0,1)),hashSteel(i+vec3(1,0,1)),d.x),
          mix(hashSteel(i+vec3(0,1,1)),hashSteel(i+vec3(1)),d.x),d.y),d.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 rb = vColor.rgb;
      float value=dot(rb,vec3(.23,.69,.08));
      vec3 base=mix(rb,vec3(value)*vec3(.89,.91,.84),.48);
      if(max(rb.r,max(rb.g,rb.b))>.32){
        base=vec3(.19,.204,.174)*(.49+.51*value);
        if(rb.b>rb.r*1.33)base=vec3(.073,.10,.104);
        if(rb.r>rb.g*2.4)base=vec3(.34,.088,.025);
      }
      float fine=castGrain(castPos*83.);
      float stains=castGrain(castPos*vec3(7.,2.3,7.))*.7+.3*castGrain(castPos*17.);
      float nick=smoothstep(.73,.89,mix(stains,fine,.6));
      vec3 metal=mix(base,vec3(.25,.193,.127),nick*.79);
      diffuseColor.rgb=metal*diffuse*(.51+.62*stains+.37*fine);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.42+.4*stains+.15*fine-.18*nick,.28,.94);
    `);
  }
}
