import * as T from 'three';
import {frontSky,turbulence} from './frontEffects.js';
import {part} from './models.js';

// Work in metres, after the per-instance transform. Otherwise the soot pattern
// would restart at each brick, and two copies of one wall would stain alike.
const treated=new WeakSet();
export function weatherMasonry(root){
  if(!root)return root;
  root.traverse(node=>{
    const m=node.material;
    if(!node.isMesh||!m?.isMeshStandardMaterial||treated.has(m))return;
    treated.add(m);m.onBeforeCompile=shader=>{
      shader.uniforms.erosion={value:turbulence()};
      shader.vertexShader='varying vec3 wallMetres;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        vec4 surfacePoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          surfacePoint=instanceMatrix*surfacePoint;
        #endif
        wallMetres=(modelMatrix*surfacePoint).xyz;
        #include <project_vertex>`);
      shader.fragmentShader='uniform sampler2D erosion;varying vec3 wallMetres;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 facade=vec2(wallMetres.x+wallMetres.z,wallMetres.y);
          float burn=texture2D(erosion,facade*.041+wallMetres.xz*.029).r;
          float rainMark=texture2D(erosion,facade*vec2(.68,.044)).r;
          float granule=texture2D(erosion,facade*1.95+wallMetres.xz*.88).r;
          float runoff=smoothstep(.41,.86,rainMark*.6+burn*.53);
          float dampLine=1.-smoothstep(-.15,.85+1.24*rainMark,wallMetres.y);
          diffuseColor.rgb*=mix(1.,1.08,granule)*(1.-.17*runoff-.24*dampLine);
          float blockHue=fract(floor((wallMetres.x+2.)/12.)*.391+floor((wallMetres.z+4.)/15.)*.23);
          vec3 pigment=blockHue<.33?vec3(.81,1.53,1.76):blockHue<.67?vec3(1.96,1.37,.96):vec3(1.56,1.22,1.44);
          diffuseColor.rgb*=pigment;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.053,.073),.2*smoothstep(.61,.92,burn));`)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor-.21*runoff-.12*dampLine,.36,.95);`);
    };
    m.needsUpdate=true;
  });
  return root;
}

// Fallen masonry and horizon silhouettes lie outside the playable firing
// lanes. Reuse the street library without ticking its battle simulation.
export function yard(root){
  const cloud=frontSky(),batches=new Map();
  root.add(cloud);
  let seed=2548;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function place(name,x,z,yaw,scale=1){
    const prop=weatherMasonry(part('ruins',name));
    if(!prop)return;
    prop.position.set(x,0,z);prop.rotation.y=yaw;prop.scale.multiplyScalar(scale);
    prop.updateMatrixWorld();
    prop.traverse(o=>{
      if(!o.isMesh)return;
      const key=o.geometry.uuid+o.material.uuid;
      if(!batches.has(key))batches.set(key,{mesh:o,transforms:[]});
      batches.get(key).transforms.push(o.matrixWorld);
    });
  }
  for(const sign of [-1,1]){
    for(let i=0;i<9;i++){
      place('ruin_'+'acdb'[(i+(sign+1))%4],sign*(26+rand()*4),10-i*10,sign*-Math.PI/2,.85+rand()*.48);
      place('ruin_'+'cbad'[i%4],(i-4)*10.9,sign<0?-71:15,sign<0?0:Math.PI,.9+rand()*.55);
      place('barbed_wire',19.68*sign,4-i*7.5,Math.PI/2,.93);
    }
    for(let i=0;i<24;i++)
      place(i%2?'dead_oak':'dead_ash',sign*(19+rand()*5),8-i*3.08,rand()*6,.58+rand()*.53);
    for(let i=0;i<7;i++)place('wreck_heap',sign*(19.4+rand()*2),-i*8.86,rand()*6,.68);
  }
  place('ruin_spire',-12,-80,.1,1.32);
  place('ruin_stack',22,-39,.5,1.39);
  place('ruin_stack',-24,-21,.48,1.27);
  for(const {mesh,transforms} of batches.values()){
    const nodes=new T.InstancedMesh(mesh.geometry,mesh.material,transforms.length);
    transforms.forEach((m,i)=>nodes.setMatrixAt(i,m));root.add(nodes);
  }
  const paint=new T.MeshStandardMaterial({color:0x786958,roughness:.8});
  paint.onBeforeCompile=shader=>{
    shader.uniforms.terrain={value:turbulence()};
    shader.vertexShader='varying vec2 ground;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      ground=(modelMatrix*vec4(position,1.)).xz;`);
    shader.fragmentShader='uniform sampler2D terrain;varying vec2 ground;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 p=ground;
        float soil=texture2D(terrain,p*.194).r;
        float sand=texture2D(terrain,2.43*p).r;
        float silt=texture2D(terrain,p*.73).r;
        float wet=smoothstep(.58,.69,.67*texture2D(terrain,p*.067).r+.25*soil+.08*silt);
        float u=abs(abs(p.x-.03*sin(p.y*.87))-1.34);
        float track=(1.-smoothstep(.13,.31,u+.041*soil))*(.43+.57*smoothstep(.04,.06,abs(fract(p.y*5.6+u*2.)-.5)));
        float wear=clamp(.59*soil+.27*silt+.61*sand-.12*track,0.,1.);
        diffuseColor.rgb=mix(vec3(.043,.038,.029),vec3(.219,.202,.166),wear*wear);
        diffuseColor.rgb*=1.-.36*track-.46*wet;
        diffuseColor.rgb+=vec3(.064,.083,.096)*wet;
        diffuseColor.rgb*=1.-.55*smoothstep(15.,18.5,abs(p.x));`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.94,.27+.12*silt,wet);`);
  };
  const ground=new T.Mesh(new T.PlaneGeometry(220,220),paint);
  ground.rotation.x=-Math.PI/2;ground.position.y=-.005;
  ground.receiveShadow=true;ground.name='Wet range';root.add(ground);
  const chips=new T.InstancedMesh(new T.DodecahedronGeometry(.5),new T.MeshStandardMaterial({flatShading:true}),1650);
  const o=new T.Object3D(),brick=new T.Color();
  for(let i=0;i<chips.count;i++){
    const x=(rand()-.5)*35,w=(.033+.18*rand()**3)*(Math.abs(x)<2.45?.29:1);
    o.position.set(x,.004,6-65*rand());o.rotation.set(.24*rand(),rand()*6,.34*rand());
    o.scale.set(w,w*(.26+.36*rand()),w*(.64+.88*rand()));o.updateMatrix();
    chips.setMatrixAt(i,o.matrix);chips.setColorAt(i,brick.setHex([0x635245,0x494840,0x754f40,0x8b8372][i%4]));
  }
  root.add(chips);
  root.userData.advanceSky=t=>{cloud.material.uniforms.seconds.value=t;};
}
