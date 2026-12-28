// A single rigid mesh anchored at the centre of the closed right glove.
// Bent guard, stacked leather washers and a forged, double-bevel blade.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const {smoothstep,lerp}=T.MathUtils;

function steel(){
  const pieces=[];
  function place(g,c,x,y,z,angle=0){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');g.rotateZ(angle);g.translate(x,y,z);
    const colors=new Float32Array(3*g.attributes.position.count),pigment=new T.Color(c);
    for(let i=0;i<colors.length;i+=3)pigment.toArray(colors,i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));pieces.push(g);
  }
  function ring(radius,y,h,color){
    place(new T.CylinderGeometry(radius,radius,h,16),color,0,y,0);
  }
  const gunmetal=0x364550,brass=0xedaa48;
  ring(.020,0,.18,0x47281d);
  for(let i=-6;i<=6;i++)ring(.022,.013*i,.010,i%2?0x94482c:0xac6338);
  for(const side of [-1,1]){
    ring(.024,side*.086,.009,brass);
    ring(.026,side*.094,.009,gunmetal);
    place(new RoundedBoxGeometry(.051,.013,.021,2,.005),gunmetal,side*.047,.093,0,side*-.22);
    place(new RoundedBoxGeometry(.014,.017,.026,2,.004),brass,side*.069,.087,0,side*-.22);
  }
  ring(.026,-.104,.012,0x526470);
  ring(.020,-.111,.004,brass);
  place(new RoundedBoxGeometry(.055,.018,.027,2,.004),brass,0,.101,0);
  // The bevels have distinct normals so they catch light independently.
  const sections=[[.109,.024,.009],[.139,.025,.009],[.232,.022,.0075],[.26,.019,.006],[.327,.0004,.0002]];
  for(const side of [-1,1])for(const face of [-1,1]){
    for(const [a,b,c] of [[0,.19,0x435669],[.19,.71,side*face<0?0xbdd7de:0x819aae],[.71,1,0xf3ffff]]){
      const coords=[];
      const point=(i,u)=>{
        const [y,w,h]=sections[i];return [side*w*u,y,face*h*(u<.2?.96:u<.9?.62:.025)];
      };
      for(let i=1;i<sections.length;i++){
        const p=point(i-1,a),q=point(i-1,b),r=point(i,b),s=point(i,a);
        if(side===face)coords.push(...p,...q,...r,...r,...s,...p);
        else coords.push(...p,...s,...r,...r,...q,...p);
      }
      const bevel=new T.BufferGeometry();
      bevel.setAttribute('position',new T.Float32BufferAttribute(coords,3));
      bevel.computeVertexNormals();place(bevel,c,0,0,0);
    }
  }
  const g=mergeGeometries(pieces);
  pieces.forEach(p=>p.dispose());
  const blade=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.12}));
  blade.name='crew.knife';
  return blade;
}

export function knifeRig(parent){
  const blade=steel();parent.add(blade);
  const N=10,geometry=new T.BufferGeometry(),points=new T.BufferAttribute(new Float32Array(6*(N+1)),3);
  const colors=[],index=[];
  for(let i=0;i<=N;i++){
    const f=1-i/N;
    colors.push(.85,.95,1,0,1,1,1,.52*f*f);
    const j=2*i;
    if(i)index.push(j-2,j-1,j,j,j-1,j+1);
  }
  geometry.setAttribute('position',points);geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  geometry.setIndex(index);points.setUsage(T.DynamicDrawUsage);
  const trail=new T.Mesh(geometry,new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true
  }));
  trail.name='crew.slash';trail.frustumCulled=false;parent.add(trail);
  const left=new T.Vector3(),leftQ=new T.Quaternion(),rightQ=leftQ.clone();
  const axis=left.clone(),point=left.clone(),euler=new T.Euler(),twist=leftQ.clone();
  const up=new T.Vector3(0,1,0);
  // Sample the whole arc in eye space. The taper follows the blade edge
  // even at low frame rates, and is invisible during draw and recovery.
  function pose(t,narrow,depth){
    const wind=smoothstep(t,.054,.147),sweep=smoothstep(t,.135,.285),retreat=smoothstep(t,.338,.476);
    const reach=Math.sin(Math.PI*sweep);
    const roll=lerp(-.13,1.49,sweep)+.145*reach+.3*(1-wind)-.58*retreat;
    const pitch=-.39-.21*reach+.18*retreat;
    point.set((.37-.47*sweep-.112*reach+.39*retreat)*narrow,
      -.86+.765*wind-.075*sweep-.025*reach-.55*retreat,
      -.372-.165*reach-.056*sweep+.035*retreat-depth*.7);
    axis.set(-Math.sin(roll)*Math.cos(pitch),Math.cos(roll)*Math.cos(pitch),Math.sin(pitch));
    blade.quaternion.setFromEuler(euler.set(pitch,0,roll,'ZXY'));
  }
  blade.visible=trail.visible=false;
  return function slash(s,hands,narrow,depth){
    const t=s.external&&s.melee?s.melee.elapsed:-1;
    blade.visible=t>=.054&&t<.476;
    trail.visible=t>.142&&t<.32;
    // Lower both hands out of frame before exchanging items. The game
    // keeps the original slot, magazine and all reload state.
    const dip=t<0||blade.visible?0:t<.054?smoothstep(t,0,.054):1-smoothstep(t,.476,.56);
    parent.rotation.x=-.64*dip;parent.position.y=-.09*dip;
    if(!blade.visible)return false;
    if(trail.visible){
      trail.material.opacity=smoothstep(t,.142,.18)*(1-smoothstep(t,.251,.32));
      for(let j=0;j<=N;j++){
        pose(t-.054*j/N,narrow,depth);
        point.addScaledVector(axis,.157+.151*j/N);points.setXYZ(j*2,point.x,point.y,point.z);
        point.addScaledVector(axis,.164-.151*j/N);points.setXYZ(j*2+1,point.x,point.y,point.z);
      }
      points.needsUpdate=true;
    }
    pose(t,narrow,depth);blade.position.copy(point);
    rightQ.copy(blade.quaternion).multiply(twist.setFromAxisAngle(up,-.26+.95*smoothstep(t,.143,.215)));
    hands[1](point,rightQ,1,.021,0);
    const brace=smoothstep(t,.054,.159)*(1-smoothstep(t,.18,.26));
    left.set(-.325*narrow,-.56+.282*brace,-.396-.037*brace-depth*.6);
    leftQ.setFromEuler(euler.set(.13,-.32,-.29,'YXZ'));
    hands[0](left,leftQ,.27,.04,0,0,0,.19);
    return true;
  };
}
