import {MeshStandardMaterial,DoubleSide} from 'three';

// Rigid subassemblies have a single draw each. The four authored channels
// distinguish bare metal, roughness, exposed edges and compacted earth.
// Object coordinates keep grime attached through recoil and turret rotation.
export class Armour extends MeshStandardMaterial {
  constructor(){
    super({vertexColors:true,metalness:.12,roughness:.68,side:DoubleSide});
    this.defaultAttributeValues={_armour:[.12,.68,0,0]};
  }
  onBeforeCompile(shader){
    shader.vertexShader=`
      attribute vec4 _armour;
      varying vec4 finish;
      varying vec3 rigid;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      rigid=position;finish=_armour;
    `);
    shader.fragmentShader=`
      varying vec4 finish;
      varying vec3 rigid;
      float alloyHash(vec3 p){
        p=fract(p*.1031);
        p+=dot(p,p.yxz+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float alloyNoise(vec3 p){
        vec3 i=floor(p),t=fract(p);
        t=t*t*(3.-2.*t);
        vec4 a=vec4(alloyHash(i),alloyHash(i+vec3(0,1,0)),alloyHash(i+vec3(0,0,1)),alloyHash(i+vec3(0,1,1)));
        vec4 b=vec4(alloyHash(i+vec3(1,0,0)),alloyHash(i+vec3(1,1,0)),alloyHash(i+vec3(1,0,1)),alloyHash(i+vec3(1)));
        vec4 c=mix(a,b,t.x);
        return mix(mix(c.x,c.y,t.y),mix(c.z,c.w,t.y),t.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float streak=alloyNoise(rigid*vec3(12.,2.3,12.));
      float scale=max(length(dFdx(rigid)),length(dFdy(rigid)));
      float fleck=mix(alloyNoise(rigid*86.),.5,smoothstep(.002,.017,scale));
      float polish=finish.z*smoothstep(.4,.81,streak*.35+fleck*.65);
      float mud=finish.w*smoothstep(.19,.69,streak);
      vec3 alloy=mix(vColor.rgb,vec3(.34,.33,.29),polish);
      alloy=mix(alloy,vec3(.092,.063,.042),mud*.54);
      float panel=dot(alloy,vec3(.23,.64,.13));
      vec3 edge=mix(vec3(.021,.039,.062),vec3(.136,.356,.279),smoothstep(.014,.116,panel));
      vec3 base=mix(edge,vec3(.84,.705,.411),smoothstep(.135,.39,panel));
      float stripe=smoothstep(.17,.20,finish.z);
      alloy=mix(alloy,base,.67);
      diffuseColor.rgb=diffuse*alloy*(.912+.137*streak+.045*fleck+.04*stripe);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(finish.y+.16*(fleck-.5)-.118*polish+.2*mud,.16,.96);
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor=clamp(finish.x+.24*polish-.43*mud,0.,.96);
    `);
  }
}
