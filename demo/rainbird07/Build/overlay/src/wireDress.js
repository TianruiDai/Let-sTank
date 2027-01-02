// Pressed warning plates and strips of signal cloth share one mesh across
// the fifteen trap sections, separate from the original wire and stakes.
import * as T from 'three';
let marker;
function warnings(){
  const positions=[],colors=[],ink=new T.Color();
  function face(color,a,b,c,d){
    const corners=d?[a,b,c,a,c,d]:[a,b,c];
    ink.setHex(color);
    for(const p of corners){positions.push(...p);colors.push(ink.r,ink.g,ink.b);}
  }
  for(const side of [-1,1]){
    const p=(x,y,d=0)=>[x,.843+y,(.128+d)*side];
    face(0x402d1d,p(-.336,-.183),p(.336,-.183),p(.336,.183),p(-.336,.183));
    face(0x211f19,p(-.322,-.17,.004),p(.322,-.17,.004),p(.322,.17,.004),p(-.322,.17,.004));
    for(let i=0;i<3;i++){
      const x=-.315+i*.207;
      face([0xd6a851,0xe5b447,0xe5b957][i],p(x,-.16,.006),p(x+.104,-.16,.006),
        p(x+.202,.16,.006),p(x+.098,.16,.006));
    }
    for(const y of [-.126,.126])face(0x817665,p(-.014,y-.014,.009),p(.014,y-.014,.009),
      p(.014,y+.014,.009),p(-.014,y+.014,.009));
    // One tucked end on an upper wire. Small, uneven folds catch light
    // without using a translucent card or introducing a new draw per strip.
    const f=(u,v,w)=>[side*(.69+u),.945-v,.092+w];
    const a=f(-.082,0,.006),b=f(.082,0,.006),c=f(.1,.145,.075),d=f(-.062,.154,.08);
    const e=f(.16,.321,.041),g=f(-.013,.344,.055);
    face(0xaf3c21,a,b,c,d);face(0x992e1d,d,c,e,g);
    face(0xad3620,g,e,f(.14,.477,.131),f(.038,.511,.146));
    face(0x92291a,f(.055,.492,.143),f(.084,.51,.138),f(.102,.572,.161));
    face(0xb64222,a,b,f(.09,.087,-.066),f(-.07,.086,-.065));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return new T.Mesh(geo,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.89,metalness:.04
  }));
}

export function dressWire(root,section){
  marker??=warnings();
  const stake=root.children[0],contact=root.getObjectByName('contact');
  const hinge=new T.Group();
  root.add(hinge);hinge.add(stake,marker.clone());
  const lag=[.092,0,.135][section%3];
  return o=>{
    root.visible=true;
    // Cutting releases the central ties first. Fold the uprights around
    // their feet, then flatten the concertina coils under their weight.
    const t=o.hp?0:Math.max(0,Math.min(1,(o.fall-lag)/(.85-lag)));
    const bounce=Math.sin(Math.max(0,t-.8)*Math.PI*5);
    const fall=Math.min(1,(t/.8)**2)-.055*bounce;
    hinge.rotation.x=-Math.PI*.5*fall;
    hinge.scale.z=1-.69*fall;
    hinge.position.y=.073*fall;
    if(contact){contact.position.z=-.48*fall;contact.scale.z=1+1.45*fall;}
  };
}
