import * as T from 'three';
import {buildSahara} from './sahara.js';

const red=0xc34b32,cream=0xffebb5,ochre=0xf5b142,wood=0x895130,iron=0x393d35;
const {sin,cos,PI}=Math;

// The timber, paint and low-poly earthwork share a single draw call.
// Bake flat sunlight per facet as in the distant Sahara silhouettes.
export function buildDrillGround(){
  const root=buildSahara();
  root.name='Desert firing range';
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
    panel(0,0,2.35,1.075,0x24443f,.077);
    panel(0,.48,2.33,.092,ochre,.085);
    panel(0,-.485,2.33,.079,0x597062,.085);
    for(const side of [-1,1])for(const v of [-.35,.35])panel(side*1.08,v,.048,.05,cream,.095);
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
      board(sign*x,y,z,metres,s);
    }
    const point=u=>[u,y+.81*s+.81*(u/17.44)**2,z];
    for(let j=0;j<32;j++){
      const a=point((j-16)*1.09),b=point((j-15)*1.09);
      quad(a,b,[b[0],b[1]+.048,z],[a[0],a[1]+.048,z],iron);
      if(j%2&&Math.abs(Math.abs(a[0])-x)>1.8*s&&Math.abs(a[0])<16){
        const k=point(a[0]+.61);
        tri(a,k,[a[0]+.48,a[1]-.62,z+.27],j%4===1?red:cream);
      }
    }
    for(const sign of [-1,1])for(const dir of [-1,1]){
      const u=sign*x+dir*.96*s;
      const a=point(u);
      plank(u,y+.55*s,z,.054,a[1]-y-.55*s,.042,iron);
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
        const color=[0xc68146,0xdb924d,0xffc876,0xe0944b][j];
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
    plank(x,0,5.35,.183,1.26,.17,wood);
    if(i){
      for(let k=0;k<7;k++)plank(x-1.44,.392*k,-59.61,2.87,.381,.155,(i+k)%2?0xa3663e:0x975636);
      for(const y of [.43,.97])plank(x-1.44,y,5.47,2.88,.19,.073,y>.5&&i%2?red:cream);
    }
  }
  // Two tapered, striped windsocks with staggered collars.
  for(const sign of [-1,1]){
    const x=17.66*sign,z=sign<0?-25:-34;
    plank(x,0,z,.126,7.8,.126,iron);
    const ring=(u,i)=>{
      const a=2*PI*i/8,r=.456-.036*u;
      return [x+u*.615,7.16-.061*u*u+cos(a)*r,z+sin(a)*r];
    };
    for(let u=0;u<6;u++)for(let j=0;j<8;j++)
      quad(ring(u,j),ring(u+1,j),ring(u+1,j+1),ring(u,j+1),u%2?cream:red,.84+.32*cos(j*.785));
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
      chalk(x*side,-1.63-i,.051,.62+.13*sin(i*4+x),i%5?0xffe1a4:0xd59955);
    for(const z of [-10,-22,-44]){
      for(let j=0;j<12;j++)chalk(side*(.46+.92*j),z,.62,.105,cream);
      chalk(side*10.7,z,.16,.85,red);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.name='Firing line, flags and backstops';
  root.add(mesh);
  return root;
}
