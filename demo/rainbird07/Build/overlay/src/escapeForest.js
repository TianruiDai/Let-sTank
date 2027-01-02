// The central 800 x 300 m sheet of King's Avenue. North is -Z. The three
// through roads join both neighbouring sheets on identical 12 m approaches.
const roads = [
  // Logging switchbacks, quarry pass, shell fields.
  [12,[[-248,150],[-248,132],[-257,114],[-278,95],[-288,68],[-267,38],[-236,17],
    [-223,-19],[-236,-49],[-276,-81],[-274,-98],[-255,-119],[-248,-134],[-248,-150]]],
  [12,[[0,150],[0,132],[-12,108],[-28,82],[-31,53],[-12,30],[22,15],[40,-13],
    [27,-32],[-1,-53],[-34,-76],[-26,-103],[-5,-122],[0,-134],[0,-150]]],
  [12,[[240,150],[240,131],[256,109],[273,90],[275,67],[261,33],[219,11],
    [204,-23],[220,-56],[257,-80],[259,-106],[240,-133],[240,-150]]],

  // Bypass either side of a blocked pass without having to turn back south.
  [9,[[-267,38],[-219,59],[-184,84],[-134,101],[-74,78],[-28,82],[9,92],
    [56,91],[96,74],[153,83],[194,99],[233,91],[273,90]]],
  [10,[[-276,-81],[-232,-99],[-172,-100],[-143,-78],[-105,-58],[-64,-57],
    [-34,-76],[-1,-53],[42,-69],[100,-92],[139,-92],[181,-63],[220,-56]]],
  [8,[[-278,95],[-315,98],[-349,76],[-363,40],[-342,6],[-296,-10],[-223,-19]]],
  [8,[[-342,6],[-345,-36],[-338,-76],[-308,-89],[-276,-81]]],
  [8,[[-12,30],[-49,11],[-66,-12],[-64,-57]]],
  [8,[[-12,30],[-12,-30],[-1,-53]]], // blocked until breached
  [9,[[153,83],[167,49],[143,22],[133,-17],[155,-40],[181,-63]]],
  [9,[[275,67],[320,76],[352,64],[362,24],[343,-11],[287,-44],[220,-56]]],

  // Footpaths leave the main tracks at a handful of obvious landmarks.
  [1.7,[[-184,84],[-176,63],[-176,49],[-154,29],[-144,6],[-156,-10],
    [-181,-34],[-180,-55],[-180,-74],[-172,-100]]],
  [1.6,[[-276,-81],[-297,-62],[-312,-51],[-325,-55],[-344,-44]]],
  [1.6,[[40,-13],[57,-26],[83,-24],[107,-6],[133,-17]]],
  [1.8,[[219,11],[232,-10],[265,-18],[280,-12],[309,-23],[343,-11]]]
];

// Tree stands follow the ridges in the west. The canopy thins over the
// eastern impact field. Generate once from a local seed, never from gameplay
// RNG, so the host and every crew member encounter the same trunks.
function plant(b, clearings) {
  const segments=[];
  for(const [width,points] of roads) {
    for(let i=1;i<points.length;i++) {
      const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z;
      const margin=width/2+(width>3?1.8:1);
      segments.push({x,z,dx,dz,inv:1/(dx*dx+dz*dz),limit:margin*margin});
    }
  }
  const onTrack=(x,z)=>segments.some(s=>{
    const u=x-s.x,v=z-s.z,t=Math.max(0,Math.min(1,(u*s.dx+v*s.dz)*s.inv));
    return (u-s.dx*t)**2+(v-s.dz*t)**2<s.limit;
  });
  let seed=713091;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const cells=new Map(),stands=[];
  // Use adjacent 5 m cells to keep stems apart, while leaving openings
  // between stands and protecting the dismount paths all the way to camp.
  function tree(x,z,h) {
    if(Math.abs(x)>396||Math.abs(z)>146||onTrack(x,z))return false;
    if(clearings.some(([a,c,r])=>(x-a)**2+(z-c)**2<r*r))return false;
    const cell=Math.floor(x/5)+Math.floor(z/5)*256;
    const space=2.1+.1*h;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++) {
      const others=cells.get(cell+i+256*j);
      if(others?.some(([u,v])=>(x-u)**2+(z-v)**2<space*space))return false;
    }
    if(!cells.has(cell))cells.set(cell,[]);
    cells.get(cell).push([x,z]);
    b.tree(x,z,h);stands.push([x,z,h]);
    return true;
  }
  // centre, elliptical extent, mature height, target count
  for(const [x,z,rx,rz,top,count] of [
    [-349,87,79,77,14,152],[-322,-41,87,106,16,197],[-247,58,73,114,18,180],
    [-215,-90,74,77,15,155],[-150,15,88,94,18,249],[-146,121,86,49,12,106],
    [-94,-108,77,53,17,114],[-67,-9,61,109,14,151],[-25,126,80,38,10,55],
    [68,36,62,86,13,102],[102,-93,68,60,12,80],[180,12,41,75,9,60],
    [279,105,66,42,10,48],[338,-86,98,61,8,45],[378,40,29,80,10,34],
    [175,-124,57,28,9,34],[76,124,43,31,9,26]
  ]) {
    for(let left=count,tries=count*12;left>0&&tries-->0;) {
      const a=rand()*Math.PI*2,d=Math.sqrt(rand());
      const h=top*(.62+rand()*.38)*(1-.24*d**3);
      if(tree(x+rx*d*Math.cos(a),z+rz*d*Math.sin(a),h))left--;
    }
  }
  // Younger firs grow in small gaps around mature crowns. Keep the original
  // trunks in place so that familiar landmarks and the open clearings persist.
  const old=stands.length;
  for(let i=0;i<old;i++){
    const [x,z,h]=stands[i];
    if(rand()<(x<100?.29:.46))continue;
    const a=rand()*Math.PI*2;
    for(let j=0;j<3;j++){
      const d=3.1+rand()*4.9,t=a+j*1.73+rand();
      tree(x+d*Math.cos(t),z+d*Math.sin(t),Math.max(5.3,h*(.57+.49*rand())));
    }
  }
  // Stagger hedges either side of the bends, occasionally broken by a
  // delivery bay. These are physical trunks, so test all intersecting lanes.
  for(const [width,points] of roads)for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z;
    const len=Math.hypot(dx,dz);
    for(const side of [-1,1])for(let d=rand()*5;d<len;d+=3.3+rand()*3.4){
      const u=x+dx*d/len,v=z+dz*d/len;
      if(rand()<(u<65?.19:u<200?.38:.67))continue;
      const drift=side*(width*.5+2.5+rand()*4.6);
      tree(u+dz*drift/len,v-dx*drift/len,7+rand()*(u<65?9:5));
    }
  }
}

export function forest(b) {
  for(const [w,path] of roads)b.road(w,path);
  for(const hill of [
    [-323,-58,96,82,23],[-285,54,89,82,-15],[-156,-6,100,112,27],
    [-105,96,71,69,8],[-74,-26,70,92,-12],[-6,14,87,101,14],
    [57,-45,67,84,-13],[161,23,103,97,24],[304,5,110,94,-16],
    [340,-120,83,78,12],[266,136,95,86,7],[-224,-118,70,72,-6],
    [-191,37,31,44,4],[-104,-16,32,45,5],[24,60,31,48,-4],
    [86,114,43,26,4],[224,-35,36,42,4],[361,54,30,38,5]
  ])b.hill(...hill);

  const clearings=[[-337,52,17],[-325,-55,16],[-154,-6,13],[-12,0,14],
    [-2,-98,13],[159,23,17],[185,119,18],[336,-29,18],[85,-30,9]];
  const radii={tank:7,truck:5,house:5,tent:5,tower:4,soldier:3,flak:4};
  function site(kind,x,z,angle=0,role='') {
    clearings.push([x,z,radii[kind]||2.8]);
    b.site(kind,x,z,angle,role);
  }
  function post(x,z,angle,role='rifle'){site('soldier',x,z,angle,role);}
  function tank(x,z,angle,role){site('tank',x,z,angle,role);}
  function detail(model,x,z,angle,scale) {
    clearings.push([x,z,model==='ruin_spire'?5:3]);
    b.detail(model,x,z,angle,scale);
  }

  // West. A broken supply column marks the outer bend. The ridge station
  // has both a drivable approach and a footpath behind the firing position.
  b.place(-335,51,'伐木场');
  tank(-339,46,163,'wreck');
  site('truck',-329,57,122);site('tent',-336,62,30);site('tent',-327,47,29);
  site('drum',-331,53);site('crate',-331,51,27);site('crate',-329,51,16);
  site('sandbags',-345,56,68);site('sandbags',-342,60,32);
  post(-343,55,120,'gunner');post(-326,63,200);
  tank(-291,45,146,'light');
  site('wire',-289,38,-18);site('wire',-285,39,-18);
  detail('shell_crater',-347,32,11,1.1);detail('wreck_heap',-318,70,94,.76);
  detail('dead_oak',-306,82,15,1.1);detail('dead_ash',-316,39,120,.85);

  b.signal(-325,-55,'鸦岭中继站','东南林间小径有弃车。沿北麓横路向东，能绕过灰石关重坦。',204);
  site('tower',-321,-63);site('house',-332,-61,8);site('drum',-329,-57);
  site('sandbags',-335,-54,74);site('sandbags',-330,-46,21);
  post(-333,-54,91);post(-316,-58,223,'sniper');
  detail('dead_ash',-317,-44,180,.96);detail('wreck_heap',-327,-70,23,.66);

  // The two narrow gates are deliberately off the tank routes. A crew can
  // hold the southern crossroads while a scout follows the gap to the wreck.
  b.place(-155,-6,'猎人小径');
  for(const [x,z] of [[-176,54],[-180,-62]]) {
    for(const side of [-1,1]) {
      site('sandbags',x+side*2.55,z);
      site('wire',x+side*6,z);
    }
  }
  tank(-156,-2,66,'wreck');
  site('crate',-161,-5,40);site('crate',-163,-5);site('drum',-162,-3);
  site('tent',-137,9,10);site('sandbags',-138,15,-18);
  post(-138,13,160);post(-162,-19,123,'sniper');
  detail('dead_oak',-150,-5,118,1.16);detail('wreck_heap',-148,-11,170,.84);

  // Middle. A 9.6 m breakable roadblock cuts the straight line through
  // the checkpoint. The shoulders meet two buildings rather than empty grass.
  b.place(-12,0,'灰石关');
  b.barrier(-12,0,0);
  site('house',-20,0);site('house',-4,0,180);site('wall',-24.8,0);site('wall',.8,0);
  site('tower',-23,-9);site('truck',-3,-9,-24);
  site('sandbags',-3,7,-16);site('sandbags',4,10,24);
  post(-3,5,160,'gunner');post(-18,-7,153);post(-26,-9,118,'sniper');
  site('flak',15,-23,44);site('wire',15,-19,12);site('wire',19,-20,12);
  tank(24,-11,203,'heavy');post(17,-16,210);
  detail('ruin_spire',-30,9,90,.72);detail('shell_crater',10,-3,50,1.35);
  detail('wreck_heap',-24,16,75,.91);detail('dead_ash',53,-8,30,1.02);

  tank(-4,-96,138,'wreck');
  site('truck',-14,-98,167);site('house',-10,-89,42);
  site('crate',-11,-95,66);site('drum',-12,-94);
  site('sandbags',-21,-86,57);post(-19,-86,104,'gunner');
  detail('shell_crater',-3,-103,150,1.02);detail('dead_oak',8,-87,37,.84);

  // East. Open ground exposes a convoy to a medium tank on either flank.
  // The high spur gives sight of the field before the descent.
  b.signal(159,23,'听风哨','灰石关正门可用主炮轰开。东侧弹坑地有装甲巡逻，沿东缘找弃车。',192);
  site('tower',163,17,12);site('tent',155,13,14);site('crate',159,15,12);
  site('sandbags',166,29,-32);site('sandbags',170,31,-18);
  post(166,27,215,'gunner');post(173,20,243,'sniper');
  detail('dead_oak',176,37,17,1.23);detail('dead_ash',156,6,90,.82);

  b.place(186,118,'烧毁的农庄');
  tank(186,114,67,'wreck');
  site('house',176,121,25);site('house',184,129,21);site('house',196,120,118);
  site('wall',171,116,23);site('wall',174,114.7,23);site('truck',198,130,32);
  site('crate',188,122,32);site('drum',191,121);
  detail('ruin_spire',168,128,28,.91);detail('wreck_heap',190,128,47,.91);
  detail('dead_oak',164,108,3,1.02);detail('dead_ash',208,116,85,.82);

  b.place(296,12,'弹坑荒原');
  tank(291,48,145,'medium');tank(305,-76,136,'medium');
  tank(334,-33,126,'wreck');
  site('flak',321,-42,73);site('truck',346,-37,112);
  site('tent',330,-50,35);site('crate',329,-45,16);site('crate',327,-44);
  site('drum',339,-39);site('drum',339,-37);
  site('sandbags',326,-30,-20);site('sandbags',322,-31,-20);
  post(326,-32,136,'gunner');post(345,-31,164);post(320,-50,110);
  site('wire',285,34,47);site('wire',288,31,48);post(290,30,122);
  site('wall',233,-28,35);post(232,-30,121,'sniper');
  site('sandbags',249,-60,-40);post(250,-62,192);
  for(const [x,z,scale] of [
    [238,7,.9],[246,12,1.25],[257,-10,1],[268,8,1.4],[277,14,.95],[281,-4,1],
    [303,7,1.3],[311,13,.86],[320,31,.91],[326,38,1.2],[344,16,1.1],[333,3,.88],
    [315,-12,.89],[274,-30,.96],[244,-37,1.3],[347,43,1.14],[280,-66,.87]
  ])detail('shell_crater',x,z,(3*x+z)%360,scale);
  for(const [x,z] of [[247,2],[257,-28],[299,-8],[321,56],[334,26],[309,34],[277,22],
    [276,-58],[363,-50],[353,-86],[304,-91],[258,-129],[213,37],[228,66],[55,-111]]) {
    detail(x%2?'dead_ash':'dead_oak',x,z,(x-2*z)%360,.68+Math.abs(z%13)/24);
  }
  detail('wreck_heap',295,6,115,.93);detail('wreck_heap',271,-23,34,.75);
  // Field cover alongside the tracks. Reserve the footprint before planting.
  site('truck',-287,35,114);site('tower',15,-10,-52);
  site('tower',292,56,46);site('truck',302,-84,-117);
  plant(b,clearings);
}
