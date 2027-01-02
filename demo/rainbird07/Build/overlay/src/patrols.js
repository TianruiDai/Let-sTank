// Place flank guards near junctions, avoiding the central driving corridor,
// salvage paths, trees, radio bases and the current footprints of street props.
// Deterministic order matters: render batches and crew packets use site IDs.
export function placePatrols(atlas,passable){
  const approaches=[];
  for(const {points} of atlas.roads)for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z;
    approaches.push({x,z,dx,dz,len:dx*dx+dz*dz||1});
  }
  const gap={tank:4.2,house:4,truck:3.2,tent:3.4,tower:2.2,wall:1.8,wire:1.9,
    flak:2.1,sandbags:1.8,soldier:2.2};
  function clear(x,z,tank){
    const pad=tank?3.4:.65;
    if(Math.abs(x)>383||Math.abs(z)>454||!passable(x,z,pad))return false;
    if(x*x+(z-430)**2<(tank?85:68)**2||atlas.signals.some(p=>(p.x-x)**2+(p.z-z)**2<7**2))return false;
    for(const a of approaches){
      const u=x-a.x,v=z-a.z,q=Math.max(0,Math.min(1,(u*a.dx+v*a.dz)/a.len));
      if((u-q*a.dx)**2+(v-q*a.dz)**2<(4.5+pad)**2)return false;
    }
    for(const b of atlas.sites){
      if((x-b.x)**2+(z-b.z)**2<((gap[b.kind]||1.6)+pad)**2)return false;
    }
    return !atlas.details.some(p=>(p.x-x)**2+(p.z-z)**2<(2.7*p.scale+pad)**2);
  }
  function post(kind,role,x,z,angle,mobile){
    // The first available shoulder around the authored landmark.
    for(let i=0;i<850;i++){
      const d=1.55*Math.sqrt(i),a=2.4*i;
      const u=x+Math.round(2*d*Math.cos(a))*.5,v=z+Math.round(2*d*Math.sin(a))*.5;
      if(!clear(u,v,kind==='tank'))continue;
      atlas.sites.push({kind,role,x:u,z:v,angle,mobile});
      return;
    }
  }
  post('tank','light',-117,350,100);
  post('tank','medium',220,82,64);
  post('tank','light',204,-360,91);
  // Extra armour guards different cuts through the city, the woods
  // and the northern road. Keep the highway open for the player hull.
  for(const [role,x,z,a] of [
    ['medium',-52,314,12],['light',109,299,-70],['medium',-281,226,45],
    ['light',307,235,-55],['heavy',25,94,-45],['medium',-208,-74,-20],
    ['medium',151,238,-40],['light',-183,-299,128],['light',254,-156,-5],['medium',-95,-367,54]
  ])post('tank',role,x,z,a);
  // Each fireteam covers a bend or an approach to the next crossing.
  // Standing patrols are never withdrawn for reinforcement slots.
  const teams=[
    [[-10,334,15],[12,325,-28],[-83,382,100],[77,360,-89]],
    [[-242,324,77],[-163,313,112],[-314,244,65],[-254,192,-17]],
    [[199,366,12],[276,245,-28],[70,234,32],[25,194,-41]],
    [[-269,114,-17],[-269,51,-34],[-234,10,-26],[-259,-99,60]],
    [[-12,77,-54],[-43,40,65],[13,27,24],[6,-44,47]],
    [[263,126,-35],[281,61,-35],[230,5,-59],[234,-53,-25]],
    [[-267,-164,63],[-251,-237,29],[-258,-343,75],[-176,-372,-13]],
    [[10,-166,-38],[-21,-201,46],[-49,-369,-49],[27,-422,-86]],
    [[249,-165,-33],[229,-232,11],[252,-350,-54],[187,-419,80]]
  ];
  // Street sentries occupy both sides of each crossing. Locations are
  // snapped onto the nearest clear verge, never into a façade or a roadway.
  for(const [x,z,a] of [
    [0,353,0],[-76,336,47],[78,305,-42],[-29,264,34],[26,267,-25],
    [0,204,5],[155,381,-32],[-170,373,49],[290,309,-65],[-311,282,42],
    [-249,177,3],[251,165,-10],[-50,117,2],[-318,81,101],[273,59,32],
    [-202,-23,-79],[63,-16,-50],[194,-41,75],[-262,-137,-13],[0,-159,6],
    [244,-203,19],[-237,-346,26],[251,-374,-31],[45,-351,18],[126,-416,-54],
    [-120,363,68],[111,374,-63],[205,312,45],[-256,267,20],[65,231,-28],
    [-65,157,-10],[231,116,58],[-218,72,78],[-247,-83,18],[224,-114,25],
    [35,-181,31],[-256,-240,23],[262,-236,-31],[-67,-421,54]
  ]){
    post('soldier','rifle',x-7,z+2,a);
    post('soldier',Math.abs(x)%3===0?'gunner':'rifle',x+7,z-3,a-8);
  }
  for(const team of teams)team.forEach(([x,z,a],i)=>post('soldier',i===3?'gunner':'rifle',x,z,a,true));

  // Group neighbouring posts without changing site IDs or moving any
  // authored position. Guards stay with their own obstacle for the round.
  const field=[];
  for(const o of atlas.sites)if(o.kind==='soldier'){
    if(o.guard!=null)o.squad='guard'+o.guard;
    else field.push(o);
  }
  let id=0;
  function assign(unit,count){
    if(count>1){
      const width=k=>Math.max(...unit.map(o=>o[k]))-Math.min(...unit.map(o=>o[k]));
      const axis=width('x')>width('z')?'x':'z',low=Math.floor(count/2);
      unit.sort((a,b)=>a[axis]-b[axis]);
      const cut=Math.round(unit.length*low/count);
      assign(unit.slice(0,cut),low);
      assign(unit.slice(cut),count-low);
      return;
    }
    id++;
    for(const o of unit){o.squad='patrol'+id;o.role||='rifle';}
    for(const role of ['gunner','sniper'])if(!unit.some(o=>o.role===role)){
      const post=unit.find(o=>o.role==='rifle');
      if(post)post.role=role;
    }
  }
  assign(field,Math.max(1,Math.round(field.length/8)));
}
