import {BufferGeometry,Color,Float32BufferAttribute,Mesh} from 'three';
import {Enamel} from './enamel.js';

export function cabinLiner(root,tower){
  if(typeof __LINER__==='undefined')return;
  for(const [station,panels] of Object.entries(__LINER__)){
    const positions=[],colors=[];
    for(const [hex,...points] of panels){
      const c=new Color('#'+hex);
      for(const i of [0,1,2,0,2,3]){
        positions.push(...points.slice(i*3,i*3+3)); colors.push(c.r,c.g,c.b);
      }
    }
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    const mesh=new Mesh(geometry,new Enamel({roughness:.69}));
    mesh.name='Liner.'+station;
    (station.startsWith('Hull')?root:tower).add(mesh);
  }
}
