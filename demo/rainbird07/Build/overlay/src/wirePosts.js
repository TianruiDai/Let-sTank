// Centre, road bearing and permanent firing positions on both verges.
// Each guard has cover within a few steps and sight of the wire.
const posts=[
  [0,350,0,[[-8,344],[8,342],[9,335],[-5,322],[-5,316],[10,327],[-12,321]]],
  [-90,281,0,[[-104,280],[-84,291],[-84,271],[-105,289],[-108,269],[-82,296],[-107,308]]],
  [-269,336,90,[[-270,322],[-258,341],[-283,341],[-261,321],[-289,321],[-251,344],[-238,328]]],
  [0,255,0,[[-7,244],[9,263],[5,241],[-12,266],[6,231],[22,248],[-16,223]]],
  [26,282,0,[[13,281],[38,291],[41,281],[13,293],[16,259],[46,267],[16,317]]]
];
const roles=['rifle','rifle','gunner','rifle','gunner','rifle','sniper'];

export function placeWire(atlas){
  posts.forEach(([x,z,angle,guards],i)=>{
    const fence=i+1;
    for(const offset of [-3.25,0,3.25])
      atlas.sites.push({kind:'wire',role:'tangle',x:x+(angle?0:offset),z:z+(angle?offset:0),angle,fence});
    guards.forEach(([a,b],j)=>atlas.sites.push({kind:'soldier',role:roles[j],
      x:a,z:b,angle:Math.atan2(x-a,z-b)*180/Math.PI,guard:fence}));
  });
}
