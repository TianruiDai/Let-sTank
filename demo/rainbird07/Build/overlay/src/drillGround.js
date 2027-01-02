import * as T from 'three';
import {yard} from './weathering.js';
import {turbulence} from './frontEffects.js';

const red=0xd65734,cream=0xffe7b1,ochre=0xedac49,wood=0x925634,iron=0x273f51;
const {sin,cos,PI}=Math;

// The timber, paint and low-poly earthwork share a single draw call.
// Bake the diffuse gradient on the backstop and keep the lanes clear.
export function buildDrillGround(){
  const root=new T.Group();yard(root);
  root.name='Rail depot range';
  const positions=[],colors=[],rgb=new T.Color();
  function tri(a,b,c,tint,light=1){
    positions.push(...a,...b,...c);
    rgb.setHex(tint).multiplyScalar(light);
    for(let i=0;i<3;i++)colors.push(rgb.r,rgb.g,rgb.b);
  }
  function quad(a,b,c,d,...tone){
    tri(a,b,c,...tone);tri(a,c,d,...tone);
  }
  function plank(x,y,z,w,h,d,tint){
    const corners=[[x-w/2,z+d/2],[x+w/2,z+d/2],[x+w/2,z-d/2],[x-w/2,z-d/2]];
    const lo=corners.map(([x,z])=>[x,y,z]),hi=corners.map(([x,z])=>[x,y+h,z]);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad(lo[i],lo[j],hi[j],hi[i],tint,[.83,.64,.93,1.09][i]);
    }
    quad(...hi,tint,1.17);quad(...lo,tint,.54);
  }
  // Three pairs of suspended, enamelled distance boards. The glyphs are meshes so
  // they also work in standalone builds without a font or texture request.
  function board(x,y,z,metres,s){
    plank(x,y-.57*s,z,2.42*s,1.14*s,.14,wood);
    const panel=(u,v,w,h,c,f)=>quad(
      [x+(u-w/2)*s,y+(v-h/2)*s,z+f],[x+(u+w/2)*s,y+(v-h/2)*s,z+f],
      [x+(u+w/2)*s,y+(v+h/2)*s,z+f],[x+(u-w/2)*s,y+(v+h/2)*s,z+f],c);
    panel(0,0,2.35,1.075,0x1a2426,.077);
    panel(0,.48,2.33,.092,ochre,.085);
    panel(0,-.485,2.33,.079,0x454644,.085);
    // Returned enamel edges over the timber board and four anchor washers.
    for(const side of [-1,1]){
      plank(x+side*1.182*s,y-.557*s,z, .054*s,1.114*s,.181,iron);
      for(const v of [-.35,.35]){
        panel(side*1.08,v,.087,.087,0x474841,.09);
        panel(side*1.08,v,.042,.043,0xb5a890,.095);
      }
    }
    const segments=[[0,.31,.402,.104],[.186,.158,.103,.32],[.186,-.158,.103,.32],
      [0,-.31,.402,.104],[-.186,-.158,.103,.32],[-.186,.158,.103,.32],[0,0,.42,.10]];
    const letters={0:'012345',1:'12',2:'01643',4:'5612'};
    for(let i=0;i<2;i++)for(const digit of letters[String(metres)[i]]){
      const [u,v,w,h]=segments[digit];
      panel(i*.606-.64+u,v,w,h,cream,.094);
    }
    for(const dir of [-1,1]){
      panel(.625+dir*.193,-.096,.088,.523,cream,.094);
      const p=(u,v)=>[x+(.625+dir*u)*s,y+v*s,z+.094];
      quad(p(.237,.166),p(.15,.166),p(-.001,-.064),p(.001,-.208),cream);
    }
  }
  function distanceLine(metres,x,y,s){
    const z=-metres;
    for(const sign of [-1,1]){
      const side=sign*17.48;
      plank(side,0,z,.22,y+.81*s+.92,.22,wood);
      for(let i=0;i<4;i++)plank(side,y+.81*s-.12+i*.247,z,.24,.225,.24,i%2?cream:red);
      // Bolted shoes hold the tall uprights above the water and a steel
      // saddle takes the cable load at the top of each pole.
      plank(side,0,z,.39,.28,.4,0x524a40);
      plank(side,.26,z,.273,.52,.274,iron);
      plank(side,y+.81*s+.754,z,.294,.136,.282,iron);
      for(const k of [-1,1]){
        plank(side+k*.137,.31,z,.032,.31,.107,0x62584c);
        plank(side+k*.137,.484,z,.046,.054,.166,0x857967);
      }
      board(sign*x,y,z,metres,s);
    }
    // Join to the supports at ±17.48 m and keep the droop continuous.
    const point=u=>[u,y+.81*s+.81*(u/17.48)**2,z];
    for(let j=0;j<32;j++){
      const a=point((j-16)*17.48/16),b=point((j-15)*17.48/16);
      quad(a,b,[b[0],b[1]+.048,z],[a[0],a[1]+.048,z],iron);
    }
    // Twin rows of cut-cloth pennants leave the centre lane unmarked.
    for(let j=-15;j<=15;j++){
      if(Math.abs(j)<3)continue;
      const x=j*1.08,a=point(x-.38),b=point(x+.38);
      tri(a,b,[x+.09,(a[1]+b[1])/2-.60,z],[0xef7455,0xffca51,0x46aaa9][(j+15)%3]);
    }
    for(const sign of [-1,1])for(const dir of [-1,1]){
      const u=sign*x+dir*.96*s;
      const a=point(u);
      plank(u,y+.55*s,z,.042,a[1]-y-.55*s,.052,iron);
      plank(u,a[1]-.025,z,.115,.1,.09,0x59594f);
      plank(u,y+.399*s,z-.074,.095,.258*s,.072,iron);
    }
  }
  distanceLine(10,9.28,4.65,1);
  distanceLine(22,13.1,4.38,1.32);
  distanceLine(44,13.93,4.8,1.72);

  // Range limits. The planked front of the backstop closes the long
  // sightline. A scalloped berm hides the runway along the eastern edge.
  function bank(side){
    const front=side===0,n=front?28:40;
    let prior;
    for(let i=0;i<=n;i++){
      const u=front?i*1.7-23.8:i*1.76-62;
      const h=(front?4.7:1.72)+.45*sin(1.33*i+side)+.33*cos(.27*i);
      const p=(d,y)=>front?[u,y,-59.4-d]:[side*(17.96+d),y,u];
      const row=[p(0,-.12),p(h*.65,h*.67),p(h*.94,h),p(h*1.28,h-.12),p(h*2.36,-.08)];
      if(prior)for(let j=0;j<4;j++){
        const color=[0x493e34,0x595044,0x796958,0x51483e][j];
        tri(prior[j],row[j],row[j+1],color,.91+.11*sin(i));
        tri(prior[j],row[j+1],prior[j+1],color,.96+.09*cos(i));
      }
      prior=row;
    }
  }
  bank(-1);bank(0);bank(1);
  for(const side of [-1,1]){
    const x=17.24*side;
    for(let i=0;i<=16;i++){
      const z=5.32-i*4.04;
      plank(x,0,z,.143,1.14,.157,wood);
      plank(x,.88,z,.16,.19,.17,i%2?cream:red);
      if(i)for(const y of [.51,.79])plank(x,y,z+2.02,.046,.042,4.04,iron);
    }
  }
  for(let i=0;i<=12;i++){
    const x=(i-6)*2.88;
    plank(x,0,-59.42,.209,2.89,.21,wood);
    plank(x,0,-59.42,.258,.38,.29,iron);
    plank(x,2.81,-59.42,.256,.085,.237,0x665b49);
    for(let k=0;k<3;k++){
      plank(x,.454+k*1.016,-59.42,.223,.11,.249,iron);
      plank(x,.478+k*1.016,-59.282,.061,.061,.054,0x8b8276);
    }
    plank(x,0,5.35,.183,1.26,.17,wood);
    if(i){
      for(let k=0;k<7;k++)plank(x-1.44,.392*k,-59.61,2.87,.381,.155,(i+k)%2?0x514639:0x493c35);
      for(const y of [.43,.97])plank(x-1.44,y,5.47,2.88,.19,.073,y>.5&&i%2?red:cream);
    }
  }
  // Broken chalk stripes and lane boundaries. Wear varies without changing the
  // positions when a player restarts.
  function chalk(x,z,w,d,color){
    const y=.012;
    quad([x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2],color);
  }
  for(const side of [-1,1]){
    for(let i=0;i<13;i++){
      chalk(side*(.34+.68*i),-.73,.63-.03*cos(i*7),.078,cream);
      chalk(side*(.34+.68*i),-.844,.62,.067,red);
    }
    for(const x of [2.55,10.7])for(let i=0;i<53;i++)
      chalk(x*side,-1.63-i,.051,.62+.13*sin(i*4+x),i%5?0x978a69:0xaa713c);
    for(const z of [-10,-22,-44]){
      for(let j=0;j<12;j++)chalk(side*(.46+.92*j),z,.62,.105,cream);
      chalk(side*10.7,z,.16,.85,red);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const paint=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  // Face grain along the rails and a worn firing line. Keep the enamel
  // numerals clear. Coordinates stay in metres across the entire batch.
  paint.onBeforeCompile=shader=>{
    shader.uniforms.rangeWear={value:turbulence()};
    shader.vertexShader='varying vec3 depot;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ndepot=position;');
    shader.fragmentShader='varying vec3 depot; uniform sampler2D rangeWear;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float wood=texture2D(rangeWear,vec2(depot.x+depot.z,depot.y)*vec2(.24,5.4)).r;
        float dust=texture2D(rangeWear,depot.xz*1.03+depot.y*.15).r;
        float line=1.-smoothstep(.015,.032,depot.y);
        float chalkWear=.58+.43*smoothstep(.24,.69,dust);
        float stain=(.94+.1*wood+.045*dust)*(.79+.21*smoothstep(0.,.65,depot.y));
        diffuseColor.rgb*=mix(mix(stain,1.,smoothstep(3.1,3.6,depot.y)),chalkWear,line);`);
  };
  const mesh=new T.Mesh(geometry,paint);
  mesh.name='Firing line, flags and backstops';
  root.add(mesh);
  return root;
}
