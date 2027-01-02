import {Armour} from './armour.js';
import {Enamel} from './enamel.js';
import {geometry as imported} from './models.js';
import {actorKey} from './refit.js';
// North African range actors, in metres. Forward is +Z.
// Bake each design once. Every instance still owns its paint for hit effects.
import * as T from 'three';
import {sculpt} from './crewman.js';
import {fieldSentinel} from './fieldCrew.js';
import {attachMotion,muzzle,scopeGlint} from './axisMotion.js';

const pi=Math.PI,half=pi/2,signs=[-1,1],V=(...a)=>new T.Vector3(...a);
const canvas=0x685985,sand=0x8980aa,sun=0xdad4f2,dust=0xad4160,ochre=0x40304d;
const olive=0x372c50,khaki=0x514569,rubber=0x1b1c31,iron=0x323149,ink=0x211b33;
const white=0xfff3ea,glass=0x344264,steel=0x8b9bbe,brass=0xffba5c;

// Loft through hand-cut cross sections. Keep facets sharp at plate seams and
// colour them independently, so wing camouflage follows the airfoil itself.
function tools({add,box,tube,round,line}){
  function plate(c,p,normal){
    const xyz=[];
    const a=V(...p[0]);
    for(let i=1;i<p.length-1;i++){
      const b=V(...p[i]),d=V(...p[i+1]);
      const n=b.clone().sub(a).cross(d.clone().sub(a));
      if(n.lengthSq()<1e-15)continue;
      if(n.dot(normal)<0)xyz.push(...p[0],...p[i+1],...p[i]);
      else xyz.push(...p[0],...p[i],...p[i+1]);
    }
    if(!xyz.length)return;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.computeVertexNormals();
    add(g,c,0,0,0);
  }
  function shell(color,rings){
    const center=p=>p.reduce((a,v)=>a.add(V(...v)),V()).multiplyScalar(1/p.length);
    const paint=(j,i)=>typeof color==='function'?color(j,i):color;
    for(let i=0;i<rings.length-1;i++){
      const a=rings[i],b=rings[i+1],o=center(a).lerp(center(b),.5);
      if(!i)plate(paint(0,i),a,center(a).sub(o));
      if(i===rings.length-2)plate(paint(0,i),b,center(b).sub(o));
      for(let j=0;j<a.length;j++){
        const k=(j+1)%a.length,q=[a[j],a[k],b[k],b[j]];
        plate(paint(j,i),q,center(q).sub(o));
      }
    }
  }
  function rod(c,r,p,q,r2=r,n=8){
    const a=V(...p),b=V(...q),v=b.clone().sub(a),m=a.add(b).multiplyScalar(.5);
    const g=new T.CylinderGeometry(r2,r,v.length(),n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),v.normalize()));
    add(g,c,m.x,m.y,m.z);
  }
  function cross(w,draw,ground=white,core=ink){
    for(const [col,t] of [[ground,.42],[core,.24]]){
      draw(col,w,t*w);draw(col,t*w,w);
    }
  }
  return {box,tube,round,line,plate,shell,rod,cross};
}

// Eight small road wheels on four bogies distinguish the Panzer IV chassis.
function panzer({box,tube,round,shell,rod,cross,plate},joint){
  const hull=(c,rows)=>shell(c,rows.map(([y,w,rear,front,k])=>[
    [-w+k,y,front],[w-k,y,front],[w,y,front-k],[w,y,rear+k],
    [w-k,y,rear],[-w+k,y,rear],[-w,y,rear+k],[-w,y,front-k]]));
  const gun=(c,z,r,d,r2=r)=>tube(c,0,2.08,z,r,d,r2,half);
  box(ochre,0,.79,0,2.11,.79,4.75);
  joint('armor');
  hull(dust,[[.45,1,-2.24,2.29,.08],[.93,1.1,-2.72,2.76,.06],[1.17,1.09,-2.68,2.7,.05]]);
  hull(sand,[[1.1,1.29,-2.69,2.72,.17],[1.33,1.29,-2.63,1.91,.15],[1.68,1.22,-2.56,1.78,.14]]);
  joint('engine',0,1.45,-1.51);
  box(dust,0,1.69,-1.98,2.31,.042,1.02);
  joint('armor');
  box(olive,0,1.12,2.737,1.8,.081,.076);
  box(dust,0,1.46,1.859,1.15,.31,.058,-.32);
  box(iron,-.56,1.502,1.89,.45,.18,.086);
  box(sun,-.56,1.59,1.93,.46,.055,.145);
  box(ink,-.56,1.51,1.94,.35,.075,.045);
  cross(.265,(c,w,h)=>box(c,.018,1.501,c===ink?1.917:1.91,w,h,.008,-.32));
  joint('mg',.63,1.48,1.85);
  round(ochre,.63,1.482,1.854,.21,.19,.17);
  tube(iron,.63,1.48,2.224,.036,.64,.036,half);
  tube(rubber,.63,1.48,2.54,.054,.095,.054,half);
  joint('engine');
  tube(ochre,0,1.105,-2.795,.16,1.91,.16,0,0,half);
  for(const side of signs){
    const name=side<0?'left':'right';
    joint(name);
    const x=1.229*side;
    const wheel=(c,w,y,z,r,d)=>tube(c,w*side,y,z,r,d,r,0,0,half);
    box(0x392f24,x,.608,0,.203,.67,4.8);
    for(let j=0;j<4;j++){
      const z=(j-1.5)*1.037;
      wheel(iron,1.284,.871,z,.147,.258);
      wheel(dust,1.411,.871,z,.094,.024);
      box(ochre,side*1.368,.635,z,.123,.063,.715);
      wheel(dust,1.417,.576,z,.108,.056);
      wheel(iron,1.459,.576,z,.064,.031);
      for(const d of signs){
        const p=z+.258*d;
        rod(0x695035,.054,[1.384*side,.569,z],[1.384*side,.323,p]);
        wheel(rubber,1.226,.323,p,.258,.398);
        wheel(sand,1.429,.323,p,.206,.031);
        wheel(j%2?dust:khaki,1.449,.323,p,.155,.024);
        wheel(sun,1.465,.323,p,.077,.034);
      }
    }
    for(const d of signs){
      joint(name);
      const z=2.4*d;
      wheel(iron,1.23,.578,z,.395,.42);
      wheel(dust,1.44,.578,z,.324,.034);
      wheel(sand,1.463,.578,z,.139,.038);
      joint('engine');
      box(olive,side*.68,1.119,-2.785,.1,.363,.377);
    }
    // Animated track shoes on the independent suspension run in axisMotion.
    joint('body');
    box(dust,x,1.136,0,.54,.103,5.64);
    box(sun,x,1.185,0,.542,.033,5.605);
    box(sand,x,1.098,2.793,.536,.083,.325,.598);
    tube(ochre,x,1.375,2.309,.142,.194,.142,half);
    tube(white,x,1.375,2.413,.113,.019,.113,half);
    box(dust,x,1.407,2.448,.258,.059,.082);
    for(let i=0;i<4;i++){
      const z=-2.076+i*1.188;
      box(i===1?olive:i===3?dust:sand,side*1.334,1.436,z,.232,.425,1.159);
      box(i===1?khaki:sun,side*1.334,1.648,z,.246,.051,1.164);
      if(i===0||i===2){
        const x=side*1.453;
        plate(i?khaki:olive,[[x,1.228,z-.53],[x,1.228,z-.314],[x,1.621,z+.126],[x,1.621,z-.342]],V(side,0,0));
      }
      box(ochre,side*1.453,1.601,z,.021,.023,1.141);
      for(const v of signs){
        box(ochre,side*1.456,1.522,z+.362*v,.038,.123,.065);
        box(sun,side*1.479,1.525,z+.362*v,.009,.044,.045);
      }
    }
    joint('engine');
    box(iron,.627*side,1.72,-1.966,.908,.041,.813);
    for(let j=0;j<8;j++)box(khaki,.627*side,1.747,-2.313+.098*j,.915,.057,.052);
    joint('armor');
    rod(iron,.054,[.78*side,1.17,2.827],[.78*side,.854,2.665]);
    joint('engine');
    box(iron,side*.91,1.438,-2.637,.154,.102,.059);
    box(0xaf4326,side*.91,1.44,-2.668,.102,.067,.031);
    joint('armor');
    box(khaki,side*.875,1.679,1.39,.387,.066,.467);
    box(iron,side*.875,1.72,1.435,.165,.045,.134);
    box(sun,side*.875,1.75,1.435,.213,.036,.143);
  }
  joint('engine');
  // A strapped roll and two crossed-rib cans balance the rear stowage.
  tube(olive,-1.249,1.803,-1.913,.142,1.219,.142,half);
  for(const z of [-2.288,-1.513])tube(ochre,-1.249,1.804,z,.148,.074,.148,half);
  for(const z of [-2.126,-1.686]){
    box(khaki,1.26,1.904,z,.217,.457,.386);
    box(olive,1.26,2.143,z,.08,.086,.25);
    for(const dir of signs)box(sand,1.373,1.917,z,.027,.033,.417,dir*.816);
    box(ochre,1.386,1.899,z,.017,.079,.392);
  }
  box(iron,0,1.394,-2.655,.92,.161,.035);
  for(let j=0;j<7;j++)box(khaki,(j-3)*.127,1.401,-2.692,.067,.158,.046);
  joint('armor');
  // Spare links and tools across the glacis.
  for(let i=-4;i<=4;i++)box(i%2?iron:rubber,i*.188,1.281,2.38,.153,.103,.363,.28);
  joint('turret',0,1.72,0);
  tube(olive,0,1.721,.052,1.06,.122);
  hull(sand,[[1.769,.991,-1.111,1.18,.389],[2.32,.88,-.98,1.086,.326],[2.394,.842,-.944,1.038,.327]]);
  box(dust,0,2.038,-1.139,1.45,.504,.468);
  box(khaki,0,2.301,-1.14,1.484,.069,.496);
  cross(.351,(c,w,h)=>box(c,0,2.046,c===ink?-1.385:-1.378,w,h,.008));
  for(const side of signs){
    const p=(y,z,offset=0)=>[side*(.991-(y-1.769)*.201+offset),y,z];
    plate(olive,[p(1.78,-.706,.005),p(1.78,-.193,.005),p(2.317,-.437,.005),p(2.317,-.641,.005)],V(side,0,0));
    cross(.412,(c,w,h)=>{
      const d=c===ink?.019:.012;
      plate(c,[p(2.055-h/2,-w/2,d),p(2.055+h/2,-w/2,d),p(2.055+h/2,w/2,d),p(2.055-h/2,w/2,d)],V(side,0,0));
    });
    box(ochre,.94*side,2.097,.503,.063,.28,.284,0,0,side*.199);
    box(khaki,.958*side,2.103,.503,.077,.224,.251,0,0,side*.199);
    box(ink,.992*side,2.134,.51,.025,.045,.179);
    box(sand,.484*side,2.339,1.023,.158,.16,.124);
    box(iron,.42*side,2.088,-1.387,.1,.459,.058);
  }
  // Cheek armour and the patrol's two notched dorsal fins.
  for(const s of signs){
    for(let j=0;j<3;j++){
      const z=-.74+j*.414;
      box(ink,s*1.016,2.104,z,.113,.459,.404,.195,0,s*.196);
      box(j===1?dust:canvas,s*1.045,2.125,z,.088,.396,.382,.195,0,s*.196);
      box(j===1?white:0xff455c,s*1.094,2.129,z,.024,.085,.322,.195,0,s*.196);
    }
    rod(ink,.106,[s*.748,2.35,-.548],[s*.832,2.866,-.884],.024);
    rod(0xff4b64,.06,[s*.781,2.532,-.649],[s*.843,2.825,-.838],.01);
    box(iron,s*.755,2.044,.918,.346,.254,.207,.057,s*.771);
    box(0xff425b,s*.811,2.073,.981,.287,.065,.121,.057,s*.771,s*.26);
    for(let j=0;j<5;j++){
      const z=-2.012+j*.913;
      box(j%2?canvas:khaki,1.501*s,1.15,z,.128,.532,.842,.164,0,s*.176);
      box(0xff4b64,1.578*s,1.136,z,.042,.079,.837,.164,0,s*.176);
    }
  }
  box(ochre,0,2.074,1.155,1.108,.541,.2);
  joint('mantlet',0,2.08,1.25,'turret');
  box(sand,0,2.08,1.306,.94,.469,.286);
  for(const s of signs){
    joint('mantlet');
    box(dust,s*.364,2.103,1.453,.146,.317,.021);
    tube(iron,s*.364,2.16,1.479,.052,.051,.052,half);
    joint('turret');
    box(olive,s*.34,2.412,.852,.254,.061,.185);
    box(ink,s*.34,2.42,.954,.194,.039,.015);
  }
  joint('barrel',0,2.08,1.25,'mantlet');
  gun(dust,1.506,.229,.303,.283);gun(olive,1.732,.169,.322,.187);
  gun(sand,2.387,.111,1.069,.139);gun(khaki,3.01,.105,.245,.112);
  gun(sand,3.768,.087,1.278,.109);gun(iron,4.411,.096,.077);
  gun(dust,4.58,.132,.28);gun(sun,4.728,.143,.048);gun(ink,4.757,.083,.017);
  for(const d of signs)for(const z of [4.509,4.635])box(ink,d*.123,2.08,z,.027,.127,.072);
  joint('turret');
  tube(dust,-.268,2.443,-.392,.341,.126);
  tube(ink,-.268,2.519,-.392,.307,.082);
  tube(sand,-.268,2.586,-.392,.344,.068);
  for(let j=0;j<8;j++)box(khaki,-.268+.299*Math.sin(j*pi/4),2.51,-.392+.299*Math.cos(j*pi/4),.095,.119,.055,0,j*pi/4);
  tube(khaki,.469,2.412,.051,.247,.066);
  joint('body');
  rod(iron,.016,[.785,1.719,-1.664],[.881,2.852,-1.89],.01);
}

// A taildragger. The whole fuselage climbs toward the prop shaft;
// wings taper and rise away from the root, including the painted markings.
function fighter({box,tube,round,rod,shell,plate,cross},joint){
  // FieldEnemy contains the moving tank rig only. Keep the range fighter's
  // splinter pattern, glazing and unit stripes in the field palette at bake.
  const sky=0x77847f,amber=0xb58237,green=0x42483b,blue=0x385463;
  const canvas=0x596154,sand=0x676c5b,dust=0x716849,olive=0x394038,khaki=0x535a4c;
  const ink=0x1f211f,iron=0x433d36,steel=0x79796b,glass=0x2b3d45,white=0xb4b49b,rubber=0x222321;
  const axis=z=>1.436+.162*z;
  const stations=[[-4.53,.042,.086],[-4.18,.148,.217],[-3.72,.189,.282],[-3.19,.212,.337],[-2.866,.237,.364],
    [-2.522,.274,.39],[-1.98,.305,.411],[-1.016,.374,.46],[-.63,.401,.495],[.076,.454,.511],
    [.877,.495,.542],[1.488,.524,.558],[2.508,.494,.538],[3.32,.448,.478],[3.715,.415,.409]];
  const profile=[[1,.4],[.73,.855],[.34,1],[-.34,1],[-.73,.855],[-1,.4],[-1,-.49],[-.603,-.914],[0,-1],[.603,-.914],[1,-.49]];
  shell((j,i)=>{
    if(i===4)return white;
    if(i===13)return amber;
    if(j>=6&&j<10)return sky;
    if(j===5||j===10)return i===8&&j===5?dust:sand;
    return [4,9,12,17,23,29,32,40,57,60,62,70].includes(i*6+j)?green:(i+j)%6===0?dust:canvas;
  },stations.map(([z,w,r])=>profile.map(([x,y])=>[x*w,axis(z)+y*r,z])));
  // Angular glazed canopy, windscreen and tubular frame.
  const glassRings=[[-.861,.295,.474],[-.191,.348,.977],[.747,.353,.977],[1.188,.414,.508]].map(([z,w,h])=>{
    const y=axis(z);
    return [[-w,y+.242,z],[-w*.787,y+h,z],[w*.787,y+h,z],[w,y+.242,z]];
  });
  shell((j,i)=>i===2?blue:j===1?0x48778b:glass,glassRings);
  for(const ring of glassRings){
    for(let j=0;j<3;j++)rod(olive,.031,ring[j],ring[j+1]);
  }
  for(let j=0;j<4;j++)for(let i=0;i<3;i++)rod(khaki,.026,glassRings[i][j],glassRings[i+1][j]);
  rod(iron,.022,[0,axis(-.61)+.51,-.61],[0,2.573,-.71],.012);
  rod(iron,.007,[0,2.573,-.71],[0,2.089,-4.209]);
  const fin=[[-4.51,.739],[-4.49,1.915],[-4.38,2.113],[-4.13,2.133],[-3.91,1.878],[-3.408,1.134],[-3.233,.816]];
  shell((j,i)=>j===0?green:canvas,signs.map(s=>fin.map(([z,y])=>[s*.073,y,z])));
  for(const s of signs){
    plate(sand,[[-4.48,1.29],[-4.48,1.876],[-3.942,1.876],[-3.597,1.39]].map(([z,y])=>[s*.075,y,z]),V(s,0,0));
    plate(amber,[[-4.487,1.93],[-4.379,2.107],[-4.133,2.126],[-3.951,1.93]].map(([z,y])=>[s*.075,y,z]),V(s,0,0));
    rod(olive,.018,[s*.076,.89,-4.25],[s*.076,2.116,-4.242]);
    rod(0x99e4e9,.023,[s*.338,axis(.08)+.53,.08],[s*.291,axis(.337)+.936,.337]);
    rod(0x76abb9,.012,[s*.336,axis(.248)+.558,.248],[s*.289,axis(.507)+.938,.507]);
    const side=(z,y,off)=>{
      const i=stations.findIndex(([t])=>t>=z);
      const [a,w]=stations[i-1],[b,v]=stations[i];
      return [s*(w+(v-w)*(z-a)/(b-a)+off),axis(z)+y,z];
    };
    cross(.67,(c,w,h)=>{
      // A slightly compressed fuselage cross on the flat side panel.
      const d=c===ink?.023:.016;
      const corner=(a,b)=>side(-1.496+a*w*.5,b*h*.282-.024,d);
      plate(c,[corner(1,1),corner(1,-1),corner(-1,-1),corner(-1,1)],V(s,0,0));
    },white,ink);
    for(const d of signs)rod(ink,.032,side(-2.133,d*.107,.016),side(-2.299,0,.015));
    for(const [z,r] of [[-3.46,.08],[-3.11,.115],[-2.719,.061],[-.876,.108],[-.579,.075]]){
      const spot=[[-1,-.33],[-.59,.96],[.51,.69],[1.28,.015],[1,-.68],[-.54,-.91]];
      plate(khaki,spot.map(([x,y])=>side(z+r*x,.029+r*y,.009)),V(s,0,0));
    }
    // Glider-like tailplane, plus the two narrow braces.
    const foil=(x,y,z,r,depth)=>[[-1,0],[-.6,.8],[.51,1],[.953,.55],[1,-.38],[.4,-1],[-1,-.22]].map(([u,v])=>[x*s,y+r*v,z+depth*u]);
    shell(j=>j<4?khaki:sky,[foil(.071,.997,-3.72,.073,.617),foil(1.357,1.042,-3.9,.048,.374),foil(1.55,1.072,-3.91,.028,.196)]);
    rod(steel,.018,[s*.132,.702,-3.468],[s*1.14,.991,-3.791]);
    const levels=[[.18,.757,1.239],[1.07,.796,1.174],[1.86,.896,1.063],[2.55,.931,.998],[3.527,.982,.883],[4.385,1.022,.777],[4.78,1.042,.715],[4.963,1.051,.614],[5,1.085,.478]];
    const wing=x=>1.18+.068*x;
    // Asymmetric splinter paint. Skew the panel breaks along the chord.
    const livery=s>0?[canvas,green,green,sand,canvas,green,green,white]:[green,canvas,sand,green,green,canvas,sand,white];
    const sweep=[0,.32,-.24,.267,-.18,.123,0,0,0];
    shell((j,i)=>j>3?sky:j===3&&i<6?khaki:livery[i],levels.map(([x,z,d],i)=>
      foil(x,wing(x),z,.119-.014*x,d).map(([u,v,w])=>{
        const dx=sweep[i]*(w-z);
        return [u+s*dx,v+.054*dx,w];
      })));
    cross(1.147,(c,w,h)=>{
      const corner=(a,b)=>{
        const x=3.253+a*w*.5;
        return [s*x,wing(x)+.13-x*.012+(c===ink?.009:0),.967+b*h*.5];
      };
      plate(c,[corner(1,1),corner(1,-1),corner(-1,-1),corner(-1,1)],V(0,1,0));
    },white,ink);
    rod(iron,.012,[s*1.187,1.337,.008],[s*4.76,1.576,.588]);
    box(s<0?0x9d2d22:0x279077,s*4.98,1.528,1.112,.053,.078,.199);
    box(olive,s*1.56,1.118,.699,.798,.227,1.067);
    box(ink,s*1.56,1.118,1.24,.665,.145,.041);
    rod(iron,.037,[s*1.788,1.278,1.831],[s*1.788,1.278,2.241]);
    // Split radiator shutters, port collars and wing-root walk strips.
    for(let i=-3;i<=3;i++)box(steel,s*1.56+i*.081,1.118,1.265,.021,.132,.035);
    rod(steel,.063,[s*1.788,1.278,1.831],[s*1.788,1.278,1.974],.049);
    rod(ink,.024,[s*1.788,1.278,2.233],[s*1.788,1.278,2.25]);
    box(olive,s*.684,1.341,.809,.326,.017,1.088,-.014,0,s*.068);
    for(const x of [.519,.851])rod(steel,.009,[s*x,wing(x)+.112,.267],[s*x,wing(x)+.112,1.366]);
    // Narrow, outward-splayed landing gear and their flush wheel covers.
    joint('gear');
    const x=s*1.168;
    rod(iron,.054,[s*.623,1.306,1.336],[x,.334,1.72]);
    rod(steel,.033,[s*.77,1.162,.785],[x,.34,1.72]);
    box(sky,x*.932,.784,1.541,.086,.947,.335,-.35,0,s*.29);
    rod(rubber,.342,[x-.1,.342,1.72],[x+.1,.342,1.72],.342,12);
    tube(steel,x,.342,1.72,.21,.221,.21,0,0,half);
    tube(iron,x,.342,1.72,.128,.24,.128,0,0,half);
    tube(sand,x,.342,1.72,.062,.252,.062,0,0,half);
    for(let i=0;i<6;i++){
      const a=i*pi/3;
      tube(khaki,x+s*.119,.342+.166*Math.sin(a),1.72+.166*Math.cos(a),.024,.022,.024,0,0,half);
    }
    rod(steel,.075,[s*.918,.78,1.544],[s*1.05,.545,1.637]);
    joint('body');
    // Rear-swept exhaust stubs end in a dark recessed bore and a rolled lip.
    for(let i=0;i<6;i++){
      const z=2.201+i*.174,x=.51-i*.008,y=axis(z)+.018;
      box(iron,s*x,y,z,.116,.157,.158,-.168,s*.47);
      rod(steel,.068,[s*x,y,z],[s*(x+.15),y-.026,z-.104],.059);
      rod(ink,.046,[s*(x+.138),y-.025,z-.096],[s*(x+.155),y-.027,z-.108]);
    }
  }
  joint('gear');
  rod(rubber,.16,[-.058,.16,-3.998],[.058,.16,-3.998],.16,12);
  rod(iron,.04,[0,.164,-3.998],[0,.65,-3.917]);
  joint('body');
  rod(dust,.136,[.493,2.055,1.98],[.547,2.159,2.749]);
  tube(ink,.547,2.159,2.753,.097,.026,.097,half);
  box(sky,0,1.467,2.769,.5,.252,.797,-.155);
  box(iron,0,1.53,3.159,.43,.178,.071,-.155);
  // Raked winglets and a twin intake cowling distinguish the dive plane.
  for(const s of signs){
    shell(j=>j<2?amber:green,[[.27,0],[.54,.64]].map(([dz,h])=>
      [[-.073,-.51],[.073,-.51],[.076,.38],[-.076,.41]].map(([u,v])=>
      [s*(4.97+u+h*.34),1.5+h,1.36-dz+v*(1-h*.6)])));
    rod(amber,.078,[s*.47,axis(3.03),3.02],[s*.412,axis(3.734),3.73],.039);
    box(ink,s*.471,axis(3.27)-.097,3.264,.131,.156,.553,-.205,s*.145);
    for(let i=0;i<4;i++)box(amber,s*.545,axis(3.09+i*.124)-.088,3.09+i*.124,.046,.119,.037,-.39,s*.142);
  }
  const shaft=axis(3.805);
  joint('prop',0,shaft,3.805);
  tube(ink,0,shaft,3.839,.396,.223,.396,half);
  tube(white,0,shaft,4.013,.348,.177,.393,half);
  tube(amber,0,shaft,4.233,.221,.28,.348,half);
  round(amber,0,shaft,4.353,.22,.154,.171);
  for(let i=0;i<3;i++){
    const a=pi+i*2*pi/3;
    const blade=(r,w,z)=>[-1,1].map(k=>[Math.sin(a)*r+k*Math.cos(a)*w,shaft+Math.cos(a)*r-k*Math.sin(a)*w,z+.026*k]);
    const section=(r,w)=>[...blade(r,w,3.782),...blade(r,w,3.852).reverse()];
    shell((j,k)=>k===3?amber:ink,[section(.255,.057),section(.933,.127),section(1.412,.105),section(1.519,.087),section(1.607,.051)]);
  }
}

// Same stout proportions as the crew, with webbing, desert goggles on a
// flared steel helmet, a red neck wrap and a wood-stock rifle across the body.
function infantry({round,box,tube,rod,line,shell},joint,role){
  const cloth=0x494464,trim=0x2f2c4c,boot=0x33293f,leather=0x754058,skin=0xffdbc8;
  const sniper=role==='sniper',gunner=role==='gunner',gloves=0x2f294a;
  const [rust,scarlet]=sniper?[0x39345d,0x9692dc]:gunner?[0x411c40,0xff825a]:[0x9f2343,0xff405e];
  const helmet=gunner?[0x272239,0x4c3e5f,0x4c3e5f,0x745777,0x2e253d]:[olive,khaki,trim,canvas,canvas];
  const camo=[0x39345d,khaki,0x645f89,dust,olive,0x393754,0xa7a2d8];
  const stance=[[-.152,.077],[.167,-.094]];
  for(const [x,z] of stance){
    const foot=Math.sign(x),thigh=foot<0?'left':'right';
    joint(thigh,x*.822,.61,0);
    rod(trim,.116,[x,.308,z],[x*.822,.647,0],.127);
    round(cloth,x*.908,.455,z*.62,.139,.139,.148);
    joint(thigh+'Boot',x,.308,z,thigh);
    box(rubber,x,.032,z+.064,.205,.064,.307,0,.138*foot);
    round(boot,x,.092,z+.074,.116,.089,.191,0,.138*foot);
    tube(boot,x,.194,z,.105,.22,.102);
    tube(ochre,x,.296,z,.11,.047);
    for(let j=0;j<3;j++)box(dust,x,.153+.04*j,z+.094,.122,.016,.027);
  }
  joint('body');
  round(olive,0,.601,0,.292,.124,.241);
  // Split flared tunic with piped hem, over field trousers.
  tube(cloth,0,.608,0,.267,.194,.337);
  tube(scarlet,0,.529,0,.339,.02,.346);
  tube(trim,0,.493,0,.345,.05,.359);
  for(const s of signs){
    box(scarlet,s*.157,1.054,.227,.17,.092,.05,0,s*.45,s*.326);
    box(brass,s*.28,.969,.119,.045,.103,.077,0,s*.46,.08);
  }
  round(cloth,0,.844,.014,.292,.332,.267);
  round(ochre,0,.699,.003,.315,.097,.278);
  round(boot,0,.705,.01,.317,.061,.28);
  box(brass,0,.711,.286,.115,.087,.025);
  box(ochre,0,.711,.301,.086,.054,.009);
  box(olive,0,.91,-.265,.454,.421,.212);
  box(trim,0,.937,-.339,.43,.248,.12);
  box(khaki,0,.942,-.396,.4,.158,.039);
  tube(canvas,0,1.121,-.304,.076,.524,.076,0,0,half);
  for(const s of signs){
    box(leather,s*.14,.956,-.347,.053,.413,.142);
    box(brass,s*.14,.871,-.427,.067,.044,.021);
    line(leather,.028,[s*.2,1.046,-.105],[s*.194,1.032,.125],[s*.15,.88,.237],[s*.124,.708,.264]);
    box(leather,s*.175,.715,.228,.162,.143,.099,0,.571*s);
    box(ochre,s*.184,.749,.242,.171,.094,.1,0,.571*s);
    round(brass,s*.214,.738,.287,.014,.012,.012);
    round(trim,s*.259,1.007,.012,.118,.133,.147);
  }
  for(let i=0;i<4;i++)round(brass,0,.8+i*.061,.281-.04*Math.abs(i-1),.015,.015,.011);
  round(rust,0,1.102,.042,.302,.119,.265);
  round(scarlet,0,1.126,.068,.294,.086,.264);
  box(rust,-.088,1.011,.272,.092,.187,.043,0,0,-.31);
  round(scarlet,-.071,1.084,.294,.078,.067,.054);
  if(sniper){
    // Short hand-cut scrim strips with uneven ends, clear of the face.
    round(olive,0,1.012,-.065,.391,.173,.405);
    for(let i=0;i<25;i++){
      const a=i*2*pi/25,h=.19+.11*Math.sin(3*i);
      box(camo[i%7],.356*Math.sin(a),1.078-h*.44,.389*Math.cos(a)-.067,.122,h,.059,
        -.41,a,.19*Math.cos(5*i));
    }
  }
  if(gunner){
    for(const side of signs){
      round(iron,side*.297,1.043,.01,.139,.137,.177);
      tube(steel,side*.306,1.023,.013,.157,.037);
    }
    for(let i=0;i<10;i++){
      const x=(i-4.5)*.044,y=.902-x*.76,z=.3-x*x;
      rod(brass,.024,[x-.036,y-.046,z],[x+.036,y+.046,z]);
      rod(0x9e4921,.023,[x+.036,y+.046,z],[x+.058,y+.074,z],.005);
      rod(iron,.025,[x,y,z],[x+.012,y+.016,z]);
    }
  }
  joint('head',0,1.144,.04);
  // Frost patrol: layered fringe, enamel cap, iris, second catchlight,
  // side locks and the headset move on the original head pivot.
  const hair=gunner?0x4a2745:sniper?0x9592c6:0x632d51;
  const lock=gunner?0x78415c:sniper?0xdad4f5:0xb34c6d;
  const iris=sniper?0x6a59aa:gunner?0xbd443a:0x942447;
  const amber=sniper?0x94edff:0xffae58;
  round(hair,0,1.385,-.062,.338,.302,.316);
  round(skin,0,1.345,.072,.292,.258,.261);
  round(skin,0,1.246,.128,.247,.136,.178);
  for(const side of signs){
    const s=side;
    round(0xff998e,s*.177,1.266,.279,.048,.017,.009,0,s*.52);
    round(white,s*.116,1.334,.309,.076,.068,.019,0,s*.38);
    round(ink,s*.11,1.337,.325,.051,.068,.015,0,s*.32);
    round(iris,s*.11,1.33,.332,.044,.058,.015,0,s*.32);
    round(amber,s*.108,1.302,.344,.034,.026,.008,0,s*.31);
    round(ink,s*.111,1.342,.348,.022,.042,.008,0,s*.32);
    round(0xffffff,s*.106-.014,1.363,.358,.016,.018,.007);
    round(white,s*.11+.019,1.306,.355,.009,.008,.004);
    line(ink,.012,[s*.047,1.368,.337],[s*.104,1.397,.33],[s*.17,1.39,.304],[s*.201,1.404,.28]);
    line(hair,.009,[s*.057,1.405,.319],[s*.134,1.434,.302],[s*.175,1.434,.277]);
    // Cheek framing locks, a faceted curl and two highlight ribbons.
    round(hair,s*.271,1.336,.166,.071,.196,.121,-.28,s*.25,-s*.1);
    rod(lock,.068,[s*.258,1.43,.223],[s*.285,1.157,.164],.006,9);
    rod(hair,.097,[s*.275,1.42,.059],[s*.341,1.115,.036],.017,9);
    rod(lock,.058,[s*.302,1.39,.099],[s*.325,1.147,.117],.008);
    round(0xffb8ad,s*.257,1.373,.292,.032,.008,.009,0,s*.34);
    // Squadron radio, red ear seal, brass earpiece.
    tube(ink,s*.321,1.361,-.012,.116,.084,.116,0,0,half);
    tube(scarlet,s*.367,1.36,-.012,.091,.017,.09,0,0,half);
    tube(brass,s*.381,1.36,-.012,.049,.019,.049,0,0,half);
    if(!sniper)for(let j=0;j<2;j++)
      rod(hair,.077,[s*.221,1.37,-.173-j*.058],[s*(.385+j*.026),1.093+j*.06,-.223],.004);
  }
  line(0x773851,.007,[-.034,1.223,.306],[0,1.23,.312],[.034,1.222,.306]);
  for(let i=-3;i<=3;i++){
    const x=i*.06,z=.318-i*i*.0031;
    rod(i%3?hair:lock,.081,[x,1.551,z-.064],[x+.04,1.402+(i===-1?-.05:i%2?.04:0),z+.04],.002,9);
  }
  // Soft peaked beret on the scout, reinforced band on the gunner,
  // long twin tails under the sniper's snow hood.
  round(ink,0,1.537,-.003,.355,.091,.35,0,0,.055);
  round(sniper?0x655989:gunner?0x40324d:0xa93155,-.03,1.623,-.04,.389,.181,.392,0,0,-.142);
  round(ink,0,1.523,.228,.323,.034,.19,.048,0,.048);
  round(scarlet,0,1.531,.229,.321,.034,.192,.048,0,.048);
  for(const [r,d,col] of [[.075,.04,ink],[.061,.035,brass],[.047,.03,rust]])
    tube(col,.107,1.63,.368-r*.63,r,d,r,half);
  for(const a of [0,Math.PI*.5])box(white,.107,1.63,.369,.014,.061,.01,0,0,a+.78);
  if(sniper){
    for(const s of signs){
      round(hair,s*.273,1.09,-.261,.127,.388,.147,.185,0,s*.21);
      rod(lock,.099,[s*.266,1.217,-.32],[s*.41,.737,-.304],.007);
      box(scarlet,s*.297,1.365,-.24,.201,.098,.085,0,.3,s*.36);
    }
  }else if(gunner){
    for(const s of signs){
      round(ink,s*.136,1.642,.311,.131,.089,.044,0,s*.35);
      round(0xf5805a,s*.136,1.642,.332,.109,.07,.043,0,s*.35);
      round(0xffd579,s*.12,1.665,.362,.074,.026,.018,0,s*.35);
    }
    box(iron,0,1.64,.357,.069,.041,.04);
  }else{
    for(const a of [.41,-.41])round(0xff4256,-.283+a*.093,1.571,.201,.113,.053,.047,0,-.34,a+.77);
    round(brass,-.281,1.57,.251,.031,.031,.023);
  }
  // The support hand closes over the fore-end; the other sits at the trigger.
  const hold=t=>[-.451+t*.902,.764+t*.482,.316+t*.095];
  joint('rifle',...hold(.314));
  for(const [s,t] of [[-1,.314],[1,.727]]){
    // The elbow is solved from shoulder and grip positions when posing.
    // Local +Y runs along each bone. The hands ride with the rifle.
    const hand=hold(t);
    joint('upper'+s);
    rod(cloth,.106,[0,0,0],[0,1,0],.087);
    joint('lower'+s);
    rod(cloth,.097,[0,0,0],[0,1,0],.08);
    rod(trim,.093,[0,.703,0],[0,1,0],.081);
    joint('elbow'+s);
    round(trim,0,0,0,.096,.093,.097);
    joint('rifle');
    round(gloves,...hand,.091,.103,.089);
    for(let i=0;i<3;i++)round(0xbb6a3c,hand[0]+(i-1)*.039,hand[1]-.023,hand[2]+.078,.02,.048,.024,0,0,.445);
  }
  rod(boot,.084,hold(0),hold(.253),.044);
  rod(leather,.047,hold(.24),hold(.93),.039);
  rod(iron,.022,hold(.854),hold(1.236));
  for(const t of [.052,.427,.862,1.133])rod(ink,t<.25?.085:t>.95?.027:.052,hold(t),hold(t+.038));
  const [x,y,z]=hold(.429);
  box(iron,x,y+.041,z+.009,.197,.049,.084,0,-.104,.489);
  box(iron,x+.073,y-.012,z,.117,.1,.076,0,-.104,.489);
  round(steel,x-.076,y+.046,z+.056,.019,.021,.021);
  line(leather,.009,hold(.119),[.006,.677,.42],hold(.873));
  if(!sniper&&!gunner)return;
  // Define accessories in the rifle frame so they stay aligned when raised.
  const level=new T.Quaternion().setFromUnitVectors(V(.902,.482,.095).normalize(),V(0,0,1)).invert();
  const local=(t,y=0,x=0)=>V(x,y,0).applyQuaternion(level).add(V(...hold(t))).toArray();
  if(sniper){
    rod(boot,.047,hold(.774),hold(1.108),.031);
    rod(iron,.022,hold(1.053),hold(1.612));
    rod(ink,.034,hold(1.55),hold(1.612));
    for(const t of [.419,.681])rod(iron,.031,local(t),local(t,.125));
    rod(ink,.033,local(.29,.124),local(.741,.124));
    rod(iron,.055,local(.243,.124),local(.394,.124));
    rod(ink,.038,local(.702,.124),local(.8,.124),.068);
    rod(iron,.068,local(.8,.124),local(.878,.124));
    rod(0xd57338,.057,local(.878,.124),local(.887,.124));
    joint('lens',...local(.889,.124),'rifle');
    round(0xffcb81,...local(.889,.124),.026,.026,.012);
  }else{
    rod(iron,.071,hold(.253),hold(.883),.057);
    rod(ink,.052,hold(.85),hold(1.329));
    for(let n=0;n<8;n++){
      const t=.871+n*.056;
      rod(steel,.056,hold(t),hold(t+.029));
    }
    rod(iron,.032,hold(1.317),hold(1.414),.061);
    rod(ink,.061,hold(1.414),hold(1.436));
    for(const side of signs)rod(iron,.021,local(1.25,-.054,side*.038),local(.864,-.086,side*.1));
    rod(olive,.104,local(.54,-.035,-.129),local(.54,-.035,-.034));
    for(let i=0;i<9;i++){
      const x=.089+.047*Math.sin(i*.65),y=-i*.041;
      rod(brass,.021,local(.432,y,x),local(.56,y,x));
      rod(ochre,.019,local(.56,y,x),local(.593,y,x),.006);
    }
  }
}

// A feathered contact patch for views where the vehicle shadow map is off.
function contact(kind){
  const pos=[],color=[],index=[];
  function oval(x,z,w,d,a){
    const start=pos.length/3;
    for(const [r,opacity] of [[0,a],[.68,a*.75],[1,0]])for(let i=0;i<20;i++){
      const angle=i*pi/10;
      pos.push(x+Math.cos(angle)*r*w,.019,z+Math.sin(angle)*r*d);color.push(1,1,1,opacity);
    }
    for(let i=0;i<40;i++){
      const p=start+i,q=i%20===19?p-19:p+1;
      index.push(p,p+20,q+20,p,q+20,q);
    }
  }
  if(kind==='tank'){
    oval(0,0,2.06,3.68,.45);
    for(const s of signs)oval(s*1.205,0,.467,2.865,.43);
  }else if(kind==='plane'){
    oval(.027,.06,1.279,5.001,.31);oval(0,1.117,5.229,1.402,.31);
    for(const s of signs)oval(s*1.168,1.72,.374,.533,.51);
    oval(0,-3.99,.231,.34,.39);
  }else oval(0,0,.556,.407,.51);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(color,4));
  g.setIndex(index);return g;
}

const models={tank:panzer,plane:fighter,soldier:infantry},cache=new Map();
// Author the complete model in one frame, but collect sculpt operations
// per joint. Each pivot is in model space; bake relative geometry only once.
function bake(kind,role){
  const joints=new Map();
  let active;
  function joint(id,x=0,y=0,z=0,parent='body'){
    if(!joints.has(id))joints.set(id,{id,parent,pivot:V(x,y,z),draw:[]});
    active=joints.get(id);
  }
  joint('body');
  const pen={};
  for(const op of ['add','box','tube','round','line'])
    pen[op]=(...args)=>active.draw.push(p=>p[op](...args));
  models[kind](tools(pen),joint,role);
  const parts=[];
  for(const {id,parent,pivot,draw} of joints.values()){
    let geometry=imported('opposition',actorKey(kind,role,id));
    if(!geometry){
      geometry=sculpt(p=>draw.forEach(f=>f(p)));
      geometry.translate(-pivot.x,-pivot.y,-pivot.z);
      if(kind==='plane'){
        // Glazing remains smooth. A matt underbody and rubber tyres stay
        // distinct from painted aluminium within the same rigid mesh.
        const c=geometry.attributes.color,a=new Uint8Array(c.count*4);
        for(let i=0;i<c.count;i++){
          const red=c.getX(i),blue=c.getZ(i);
          a.set(blue>red*1.42?[17,58,0,0]:id==='gear'&&red<.025?[2,222,0,18]:[37,158,25,0],4*i);
        }
        geometry.setAttribute('_armour',new T.BufferAttribute(a,4,true));
      }
    }
    geometry.computeBoundingSphere();
    parts.push({id,parent,geometry,offset:pivot.clone().sub(joints.get(parent).pivot)});
  }
  return {parts,shade:contact(kind)};
}

export function buildAxis(kind,role='rifle'){
  if(kind==='soldier'&&imported('crew','sentinelBelt'))return fieldSentinel(role,contact(kind),muzzle,scopeGlint);
  const key=kind==='soldier'?role:kind;
  if(!cache.has(key))cache.set(key,bake(kind,role));
  const {parts,shade}=cache.get(key),group=new T.Group(),rig={};
  const paint=parts[0].geometry.hasAttribute('_armour')?new Armour():new Enamel({roughness:.49});
  for(const {id,parent,geometry,offset} of parts){
    const mesh=new T.Mesh(geometry,kind==='tank'&&id!=='body'?paint.clone():paint);
    mesh.name='axis.'+id;
    mesh.position.copy(offset);
    mesh.castShadow=mesh.receiveShadow=true;
    (rig[parent]||group).add(mesh);
    rig[id]=mesh;
  }
  const shadow=new T.Mesh(shade,new T.MeshBasicMaterial({color:0x462715,vertexColors:true,
    transparent:true,depthWrite:false,side:T.DoubleSide}));
  group.name='axis.'+kind;shadow.name='axis.shadow';
  shadow.userData.nonBlocking=true;
  group.add(shadow);
  attachMotion(group,kind,rig,shadow,role);
  return group;
}
