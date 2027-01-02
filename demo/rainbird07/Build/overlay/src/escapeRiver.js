// The three roads cross the regional boundary at their full width. A driver
// can change their mind on either bank; no radio visit or shell is mandatory.
export function river(b){
  const routes=[],occupied=[];
  function road(width,...points){
    routes.push([width,points]);b.road(width,points);
  }
  function post(...rows){
    for(const [kind,x,z,angle=0,role=''] of rows){
      occupied.push([x,z]);b.site(kind,x,z,angle,role);
    }
  }
  const exit=[80,-430], fork=[0,-322], mill=[-248,-322], ford=[240,-318], arch=[-42,-428];
  road(12,[-248,-150],[-248,-166],[-248,-204],[-248,-240],[-248,-310],mill,
    [-231,-347],[-198,-371],[-162,-387],[-118,-417],[-91,-427],arch,[50,-430],exit);
  road(12,[0,-150],[0,-166],[0,-198],[0,-240],[0,-310],fork);
  road(10,fork,[-35,-336],[-59,-362],[-59,-393],arch);
  road(8,fork,[0,-383],[18,-410],[50,-430]);
  road(12,[240,-150],[240,-166],[240,-201],[240,-240],[240,-310],ford,
    [270,-348],[275,-373],[252,-396],[214,-405],[178,-422],[141,-432],exit);
  road(9,[-331,-216],[-301,-205],[-248,-204],[-194,-219],[-146,-218],
    [-83,-191],[0,-198],[67,-219],[110,-224],[183,-209],[240,-201],[309,-218]);
  road(7,mill,[-278,-340],[-305,-374],[-294,-404],[-245,-419],[-191,-397],[-162,-387]);
  road(8,fork,[54,-340],[111,-335],[159,-313],[205,-311],ford);
  road(7,[270,-348],[331,-361],[347,-397],[314,-419],[252,-396]);

  // Raised banks screen distant batteries. The gaps between the ridges
  // coincide with the mill lane, customs yard and the old timber trail.
  for(const h of [[-342,-181,58,35,10],[-177,-169,48,41,7],[-87,-237,40,27,6],
    [87,-168,57,36,11],[182,-239,32,26,5],[355,-201,65,46,10],[-352,-412,55,54,16],
    [-164,-332,59,35,13],[-100,-448,52,40,6],[92,-374,56,40,12],
    [205,-356,47,35,8],[368,-327,41,33,13],[261,-451,62,30,9]])b.hill(...h);
  b.place(-248,-277,'西磨坊桥');b.place(0,-275,'中公路桥');b.place(240,-271,'东浅滩');
  b.place(-296,-383,'磨坊车场');b.place(0,-364,'旧海关');b.place(334,-382,'伐木营');
  b.signal(-134,-202,'磨坊线','西桥北头靠左有废车。中桥过桥即左转，绕开海关封墙。',212);
  b.signal(199,-197,'摆渡站','循两岸枯树直穿浅滩。上岸右转绕过山脊，再沿林道向西。',188);
  // The west road trades time for salvage. The unguarded wreck south of
  // the mill is within sight of the lane, the second is in a defended yard.
  post(['house',-331,-231,15],['truck',-321,-228,34],['tank',-262,-190,37,'wreck'],
    ['drum',-255,-186],['crate',-259,-184],['tower',-262,-226],['house',-272,-231],
    ['house',-284,-232,-6],['wall',-264,-218],['wall',-268,-218,-5],
    ['sandbags',-234,-232,15],['soldier',-235,-235,-18,'gunner'],['soldier',-270,-221,47,'rifle'],
    ['tent',-145,-199],['truck',-123,-191,48],['crate',-137,-194],['tower',-146,-189],
    ['house',-267,-314],['tower',-271,-306],['wire',-259,-313],['sandbags',-238,-315],
    ['soldier',-238,-318,-23,'rifle'],['tank',-222,-328,-45,'light'],
    ['tent',-292,-376,-17],['tent',-280,-379,-17],['tank',-285,-391,115,'wreck'],
    ['truck',-271,-395,-85],['drum',-278,-393],['crate',-290,-395],['crate',-291,-398],
    ['house',-323,-390,10],['house',-326,-376,12],['flak',-319,-369,-20],
    ['sandbags',-278,-370,20],['soldier',-278,-373,24,'rifle'],['soldier',-319,-380,78,'sniper'],
    ['house',-173,-402,34],['house',-163,-407,34],['house',-157,-368,20],
    ['truck',-141,-380,-60],['tank',-114,-400,-58,'medium'],['sandbags',-98,-412,-22],
    ['soldier',-96,-409,259,'gunner'],['soldier',-110,-392,-40,'rifle']);

  // Broken south checkpoint, guarded central bridge and a walled street
  // on the far bank. Only the 8 m street needs a breach, never the bypass.
  b.barrier(0,-366,0);
  post(['house',-32,-177],['house',-22,-178],['tower',15,-173],
    ['tank',13,-215,-28,'wreck'],['truck',-16,-215,8],['drum',-21,-212],['crate',-23,-213],
    ['house',-29,-231],['house',-20,-231],['tower',-13,-232],['sandbags',-11,-223],
    ['sandbags',12,-230],['wire',20,-228],['flak',30,-235,168],
    ['soldier',-11,-226,10,'gunner'],['soldier',11,-233,-15,'rifle'],['soldier',22,-238,-24,'sniper'],
    ['house',-19,-310],['tower',-11,-311],['house',15,-315],['house',25,-316],
    ['sandbags',12,-308],['soldier',12,-311,-20,'gunner'],['soldier',-30,-318,42,'rifle'],
    ['tank',-16,-352,18,'heavy'],['tower',-7,-366],['tower',7,-366],
    ['house',-13.2,-366],['house',13.2,-366],['house',-21.3,-366],['house',21.3,-366],
    ['house',-14,-377,90],['house',14,-377,90],['wall',-29,-366],['wall',29,-366],
    ['house',-43,-375,90],['house',-43,-384,90],['house',-74,-389,90],
    ['truck',-73,-362,-10],['sandbags',-44,-400,-20],['soldier',-43,-403,-40,'rifle'],
    ['tank',-22,-413,100,'wreck'],['house',-7,-446],['house',4,-446],['truck',19,-442,80]);

  // Matching dead trees mark the two banks even with the chart obscured.
  post(['tower',183,-188],['tent',207,-186,-8],['crate',200,-192],['drum',203,-193],
    ['tank',218,-221,30,'wreck'],['truck',263,-223,-70],['tent',316,-231,18],
    ['tower',293,-193],['soldier',284,-199,-56,'sniper'],['wire',253,-235,12],
    ['sandbags',226,-324],['soldier',226,-327,17,'rifle'],['house',212,-327,-7],
    ['house',113,-319],['house',101,-319],['truck',93,-325,-65],['flak',124,-351,190],
    ['tank',245,-349,-8,'medium'],['tent',318,-379],['tent',328,-379],['truck',329,-394,-65],
    ['crate',322,-389],['drum',319,-388],['tank',312,-399,74,'wreck'],['sandbags',306,-371,25],
    ['soldier',304,-374,-55,'gunner'],['soldier',322,-397,-38,'rifle'],
    ['tower',213,-420],['house',224,-421],['wall',199,-426],['flak',181,-405,111],
    ['soldier',194,-431,40,'rifle'],['truck',126,-414,-105],['wire',121,-419,11],
    ['tower',62,-446],['tower',98,-446],['tent',80,-451],['crate',70,-447],['drum',73,-448]);
  for(const [x,z,scale] of [[227,-242,1.6],[252,-242,1.2],[228,-301,1.3],[252,-302,1.6],
    [-261,-241,1.1],[-234,-302,1.3],[-308,-408,1.1],[-150,-382,1.5],[114,-410,1.3],
    [-84,-376,1.1],[37,-313,1.5],[-37,-229,1.2],[42,-229,1.3],[-101,-213,1.4]]){
    b.detail(x<0?'dead_ash':'dead_oak',x,z,z%180,scale);occupied.push([x,z]);
  }
  for(const [x,z] of [[-255,-191],[-285,-398],[18,-218],[-16,-408],[212,-217],[309,-394],
    [-30,-365],[30,-367],[-73,-367],[-17,-237],[32,-316],[254,-223],[-269,-315]]){
    b.detail('wreck_heap',x,z,Math.abs(x)%120,.93);
    b.detail('shell_crater',x+2,z+2,74,1.08);
  }

  // Artillery-damaged buildings and transport screen the northern armour.
  post(['truck',-222,-319,-29],['house',-120,-393,-75],
    ['house',-18,-343,18],['house',249,-342,-6]);

  // The mill has lost its outer court. Two broken rows frame the bypass,
  // and a loading bay opens onto the existing road beside the wreck.
  post(['house',-279,-219,180],['house',-285.5,-219,180],['house',-292,-219,180],
    ['wall',-274,-217],['wall',-270.72,-217],['wall',-281,-226,90],
    ['house',-235,-216,-90],['house',-235,-222.5,-90],
    ['wall',-239,-225,90],['wall',-239,-228.3,90],['crate',-237.4,-227],
    ['house',-258.5,-309.15,90],['house',-258.5,-316.9,90],['wall',-265,-319,3],
    ['wall',-263,-318,90],['wall',-313,-377],['wall',-309.7,-377],
    ['house',-265,-402,180],['house',-271.55,-402,180],
    ['wall',-273,-398.1,5],['wall',-276.25,-397.8,5]);
  // Toll cottages and the customs perimeter. Leave the central gun's
  // existing peek corridor and the turns off both bridges untouched.
  post(['house',-14,-177],['house',17,-182,-90],['house',17,-188.5,-90],
    ['wall',-10,-183,90],['wall',-10,-186.3,90],['wall',11,-181,90],
    ['house',28,-220,180],['house',34.6,-220,180],['wall',23,-221],
    ['house',-41,-360,90],['house',-35,-353.4,90],['wall',-47,-366],
    ['wall',-50.28,-366],['wall',-52.17,-364.54,90],
    ['house',-69,-378,90],['house',-69,-371.5,90],['wall',-66,-382,-18],
    ['house',-45,-394,90],['wall',-52,-390,90],['wall',-52,-393.3,90],
    ['house',-28,-440],['house',-21.5,-440],['wall',-15.5,-437],['wall',-12.2,-437]);
  // Smaller clusters on the timber route keep the ford itself open.
  post(['house',122,-317,180],['house',128.6,-317,180],
    ['wall',108,-325],['wall',104.7,-325],['wall',102.8,-326.4,90],
    ['house',203,-320],['wall',217,-322],['wall',220.3,-322],
    ['wall',229,-334,16],
    ['house',318,-370,180],['house',311.45,-370,180],['wall',305,-365,13],
    ['wall',317,-387],['wall',320.3,-387],['wall',323.6,-387],
    ['house',230.6,-421],['wall',220,-416,3],['wall',216.7,-416,3]);
  for(const [x,z,a] of [[-272,-215,1],[-237.5,-224,76],[-260,-320,161],[-312,-378,3],
    [-271,-399,24],[-11,-184,90],[11,-184,105],[24,-222,8],[-51,-364,24],[-67,-381,46],
    [-50.9,-391,89],[-14,-438,183],[106,-326,12],[220,-323,23],[315,-386,42],[222,-417,14]])
    b.detail('wreck_heap',x,z,a,.83);

  // Deterministic copses follow the banks and hill contours. Reject every
  // candidate in a lane, a turning circle or a salvage/cover footprint.
  let seed=9431;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const lanes=routes.flatMap(([width,path])=>path.slice(1).map(([x,z],i)=>{
    const [a,c]=path[i],u=x-a,v=z-c,len=u*u+v*v;
    return (px,pz)=>{
      const t=Math.max(0,Math.min(1,((px-a)*u+(pz-c)*v)/len));
      return (px-a-u*t)**2+(pz-c-v*t)**2<(width/2+4)**2;
    };
  }));
  for(const [cx,cz,rx,rz,n] of [[-342,-192,48,42,29],[-177,-176,61,27,25],
    [-101,-229,49,16,17],[83,-179,58,31,26],[343,-201,51,45,29],
    [-357,-371,37,75,36],[-214,-439,90,19,29],[-164,-327,75,25,42],
    [87,-380,66,28,36],[167,-355,55,35,46],[350,-331,44,32,42],[316,-429,77,26,39],
    [226,-445,48,13,20],[271,-236,28,11,11]]){
    let planted=0;
    for(let tries=0;tries<12*n&&planted<n;tries++){
      const theta=rnd()*Math.PI*2,d=Math.sqrt(rnd());
      const x=Math.round(cx+Math.cos(theta)*rx*d),z=Math.round(cz+Math.sin(theta)*rz*d);
      if(Math.abs(x)>395||z< -459||z> -158||Math.abs(z+275)<31)continue;
      if(lanes.some(inLane=>inLane(x,z))||occupied.some(([a,c])=>(a-x)**2+(c-z)**2<36))continue;
      b.tree(x,z,6+Math.round(rnd()*8));occupied.push([x,z]);planted++;
    }
  }

  // Mill terraces, village inns and a narrow workers' quarter on the far
  // bank. Reserve the full road shoulders and all of the timber approaches.
  occupied.push([-134,-202],[199,-197],exit);
  for(const [x,z,n,along] of [
    [-299,-229,4],[-238,-179,3],[-277,-201,4],[-193,-232,3],
    [-93,-206,4],[69,-203,4],[153,-191,4],[249,-221,4,true],
    [-324,-398,4],[-252,-328,3,true],[-283,-382,4],
    [-234,-365,3],[-190,-359,4],[-132,-405,4],[-81,-441,4],
    [-35,-405,3],[-25,-376,4],[25,-386,4],[53,-361,4],
    [71,-417,4],[114,-418,4],[138,-332,4],[184,-326,4],
    [254,-315,3],[261,-378,3,true],[288,-390,4],[311,-356,3]
  ]){
    for(let i=0;i<n;i++){
      const u=+(x+(along?0:i*6.6)).toFixed(2),v=+(z+(along?i*6.6:0)).toFixed(2);
      if(lanes.some(inLane=>inLane(u,v))||
         occupied.some(([a,b])=>(a-u)**2+(b-v)**2<6.5**2))continue;
      post(['house',u,v,along?90:180]);
    }
  }
}
