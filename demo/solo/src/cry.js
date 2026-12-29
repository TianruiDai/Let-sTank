// "呜呜呜" shares the three-second wheel clock with the remote crew.
// Evaluate it absolutely: joining a room mid-gesture must give the same pose.
import {Vector3,Quaternion,MathUtils,Group,Mesh,MeshBasicMaterial,SphereGeometry} from 'three';

const {smoothstep,lerp}=MathUtils;
const {sin,cos,PI}=Math;
const X=new Vector3(1,0,0),Y=new Vector3(0,1,0),Z=new Vector3(0,0,1);

export function cryTiming(t){
  const arc=(a,b,c,d)=>smoothstep(t,a,b)-smoothstep(t,c,d);
  const pulse=(a,b,c)=>smoothstep(t,a,b)-smoothstep(t,b,c);
  const seat=arc(.055,.74,2.34,2.985);
  const cry=arc(.54,.91,2.02,2.38);
  const gasp=pulse(.69,.92,1.13)+.78*pulse(1.17,1.33,1.57)+pulse(1.6,1.84,2.09);
  // Settle into the seat, wipe both cheeks, brace and get up.
  const palms=pulse(.31,.64,.88)+arc(2.03,2.32,2.39,2.81);
  const rock=sin(t*10.6-.3)*cry;
  const shiver=sin(32*t)*cry;
  const fold=pulse(.135,.476,.80)+pulse(2.09,2.46,2.91);
  return {seat,cry,gasp,palms,rock,shiver,fold};
}

// A W-sit is not a deep squat. Knees stay in front of the pelvis while the
// shins fold back on its two sides. Rotate both chains for each leg because
// clothes and body may use different PMX deform bones.
// A few support points in ankle coordinates (mm), from heel to toe
// and the side of the boot. Project these instead of scanning the skin.
const shoes={
  player:[[8,-148,-65],[51,-147,102],[1,-138,163],[15,-122,161],[41,-116,119],[28,8,11],[34,11,-21]],
  ceobe:[[-2,-169,-48],[-16,-169,124],[-17,-163,128],[17,-6,33],[29,4,-9]],
  tide:[[28,-172,76],[15,-171,102],[-24,-169,124],[7,10,23],[24,-1,-18]],
  kokoro:[[-21,-121,100],[-3,-118,111],[-1,-84,108],[21,-55,81],[33,-11,23],[32,5,-39]],
  miyabi:[[24,-128,98],[22,-127,141],[-24,-114,198],[-11,-74,183],[5,-77,169],[51,21,-8]]
};
export function createFoldedSeat(joints,profile){
  const boot=shoes[profile]??shoes.player;
  const seatHeight=({miyabi:.141,kokoro:.139,tide:.131,ceobe:.123,player:.112})[profile]??.13;
  const kneeHeight=profile==='tide'?.073:.068;
  const axis=new Vector3();
  const chains=[];
  for(const [a,e,w,side] of [[24,34,39,1],[44,54,59,-1],[63,64,65,1],[67,68,69,-1]]){
    if(!joints[a]||!joints[e]||!joints[w])continue;
    const top=joints[e].position.clone(),low=joints[w].position.clone();
    let height=0;
    for(let b=joints[a];b?.isBone;b=b.parent)height+=b.position.y;
    chains.push({a,e,w,side,thigh:top.length(),shin:low.length(),top:top.clone().normalize(),low:low.clone().normalize(),height});
  }
  const upper=new Quaternion(),lower=new Quaternion(),foot=new Quaternion(),q=new Quaternion();
  const tmp=new Vector3();
  return (center,origin,k)=>{
    if(!chains.length||k<=0)return;
    const flex=Math.acos(1-k)*2/PI,turn=smoothstep(flex,.02,.93);
    const soleAngle=2.983*turn,roll=1.18*smoothstep(turn,.33,1);
    foot.setFromAxisAngle(X,soleAngle).multiply(q.setFromAxisAngle(Z,roll));
    axis.copy(Y).applyQuaternion(q.copy(foot).invert());
    let sole=0;
    for(const [x,y,z] of boot)sole=Math.max(sole,-.001*(axis.x*x+axis.y*y+axis.z*z));
    // The soft ankle cuff extends past the rigid sole while pivoting.
    const cuff=profile==='kokoro'?.048:profile==='miyabi'?.012:0;
    const support=sole+.004*turn+cuff*(1-smoothstep(turn,.51,.82));
    let sink=0;
    for(const {a,e,w,side,top,low,thigh,shin,height} of chains){
      const hipAngle=-Math.acos((seatHeight-kneeHeight)/thigh)*flex;
      const shinAngle=Math.acos((kneeHeight-support)/shin)*flex;
      // Turn the kneecaps inward a little as the ankles move apart. Match
      // the bind vectors instead of assuming a vertical lower leg.
      tmp.set(.019*side*flex,-cos(hipAngle),-sin(hipAngle)).normalize();
      upper.setFromUnitVectors(top,tmp);
      const y=tmp.y*thigh;
      const sideAngle=-side*.517*turn;
      lower.setFromAxisAngle(Y,sideAngle).multiply(q.setFromAxisAngle(X,shinAngle));
      lower.multiply(q.setFromUnitVectors(low,tmp.set(0,-1,0)));
      foot.setFromAxisAngle(Y,-side*.62*turn).multiply(q.setFromAxisAngle(X,soleAngle))
          .multiply(q.setFromAxisAngle(Z,side*roll));
      const eased=smoothstep(k,0,.085);
      joints[a].quaternion.slerp(upper,eased);
      joints[e].quaternion.slerp(q.copy(upper).invert().multiply(lower),eased);
      joints[w].quaternion.slerp(q.copy(lower).invert().multiply(foot),eased);
      // First plant the sole, then pivot on the toe, finally rest on the
      // instep. Hip height follows the support, not a downward root scale.
      sink+=height+y-shin*cos(shinAngle)-support;
    }
    center.y=lerp(center.y,origin.y-sink/chains.length,smoothstep(k,0,.085));
    center.z=lerp(center.z,origin.z-.112*flex-.092*sin(PI*flex),smoothstep(k,0,.085));
  };
}

// Droplets are head-local so every camera and bone scale sees the same
// expression. One shared low-poly bead with a smaller white glint.
const bead=new SphereGeometry(1,10,8);
const water=new MeshBasicMaterial({color:0x65dafa}),glint=new MeshBasicMaterial({color:0xf3feff});
export function tearDrops(head,character){
  if(!head)return ()=>{};
  let group=head.children.find(child=>child.name==='crew.tears');
  const [x,y,z]=({
    player:[.048,.058,.102],ceobe:[.046,.045,.101],tide:[.046,.045,.101],
    kokoro:[.04,.029,.119],miyabi:[.046,.049,.100]
  })[character]??[.043,.05,.10];
  return (t,amount)=>{
    if(amount<=.001){if(group)group.visible=false;return;}
    if(!group){
      group=new Group();group.name='crew.tears';group.userData.nonBlocking=true;
      for(let i=0;i<10;i++){
        const drop=new Mesh(bead,water),shine=new Mesh(bead,glint);
        shine.position.set(-.22,.24,.88);shine.scale.set(.31,.31,.27);
        drop.raycast=shine.raycast=()=>{};
        drop.add(shine);group.add(drop);
      }
      head.add(group);
    }
    group.visible=true;
    for(let i=0;i<10;i++){
      const s=i<5?1:-1,j=i%5,drop=group.children[i];
      const a=j?(t*2.11+(j-1)*.25+(s<0?.104:0))%1:0;
      const k=amount*(j?(.012-.003*a)*(1-smoothstep(a,.71,1)):.013);
      drop.position.set(s*(x+.088*a),y+.040*a-.218*a*a,z+.051*a);
      drop.scale.set(k,k*(j?1.54:.63),k*.77);
      drop.rotation.z=-s*Math.atan2(.088,.040-.436*a);
      if(!j)drop.rotation.z=-s*.17;
    }
  };
}
