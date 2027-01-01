// Masonry is solid until breached. From the first structural hit onward
// the same standing columns drive rays, ground contact and the broken mesh.
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function shell(house){
  const boxes=[];
  const strip=(n,x,z,w,d,side=false)=>{
    for(let j=0;j<n;j++){
      const a=j/n,b=(j+1)/n;
      boxes.push([x+w*(side?0:a),x+w*(side?1:b),0,house?3.47:1.6,
        z+d*(side?a:0),z+d*(side?b:1),'墙体']);
    }
  };
  if(!house)strip(7,-1.6,-.25,3.2,.5);
  else{
    for(const sign of [-1,1]){
      strip(10,-2.93,sign*2.13-.17,5.86,.34);
      strip(7,sign*2.76-.17,-1.96,.34,3.92,true);
    }
    boxes.push([-3,3,3.47,3.91,-2.37,2.37,'屋顶']);
  }
  return boxes;
}

// The anchor is on the nearest existing surface, including the inside face
// of a second wall when a shot crosses an opening made by an earlier one.
function anchor(o,boxes,p){
  const dx=p.x-o.x,dz=p.z-o.z,x=dx*o.c-dz*o.sn,z=dx*o.sn+dz*o.c;
  let best,dist=Infinity;
  for(const [l,r,b,t,f,k,label] of boxes){
    const u=clamp(x,l,r),v=clamp(p.y,b,t),w=clamp(z,f,k);
    const d=(u-x)**2+(v-p.y)**2+(w-z)**2;
    if(d<dist){dist=d;best={x:u,y:v,z:w,roof:label==='屋顶'};}
  }
  return best;
}
function fragments(r,o,p,scale){
  if(r.events.length>=32)r.events.shift();
  r.events.push({kind:'brick',age:0,scale,
    x:o.x+o.c*p.x+o.sn*p.z,y:p.y,z:o.z-o.sn*p.x+o.c*p.z});
}

export function breakCover(r,o,n,p,type,sound=()=>{}){
  if(o.kind!=='wall'&&o.kind!=='house')return false;
  if(!o.hp||n<=0)return true;
  const ap=type==='AP',he=type==='HE',blast=type==='blast'&&n>=28;
  const fracture=p&&(ap||he||blast);
  // Bullet attrition remains possible. An overrun or the final bullet
  // must clear the fragments too, even if the previous hit was a shell.
  if(!fracture&&(n<o.hp||(!r.street&&!o.breakage)))return false;
  const house=o.kind==='house',boxes=o.breakage?o.boxes:shell(house);
  const a=anchor(o,boxes,p||{x:o.x,y:.9,z:o.z});
  const radius=he?3.2:ap?(house?1.14:.91):Math.min(3.2,.48+n*.018);
  const course=house?.43:.362;
  const standing=[];
  let roof,volume=0;
  for(const b of boxes){
    if(b[2]){roof=b;continue;}
    // Columns lose unsupported courses above the cut. The central
    // opening is clear to ground level for a low shot, with stepped edges.
    const d=Math.hypot((b[0]+b[1])*.5-a.x,(b[4]+b[5])*.5-a.z);
    if(d<radius){
      const cut=a.y-2.15*Math.sqrt(radius*radius-d*d);
      b[3]=Math.min(b[3],Math.floor(cut/course)*course);
    }else if(d<radius+.39){
      // The unsupported lip crumbles less than the central strike.
      b[3]=Math.min(b[3],Math.max(course,Math.floor((a.y+(d-radius)*2)/course)*course));
    }
    if(b[3]>0){standing.push(b);volume+=b[3];}
  }
  // Structural HP measures the entire building, not one wall. A roof can
  // survive a narrow AP breach, but not a direct roof hit or lost supports.
  const ratio=volume/(house?34*3.47:7*1.6);
  const lost=ap||he?Math.round(n*(house?.48:.41)):n;
  o.hp=ratio<.15||!fracture?0:Math.max(0,Math.min(o.hp-lost,Math.round(o.max*ratio)));
  const collapse=roof&&(!o.hp||he||a.roof||ratio<.77||o.hp<o.max*.51);
  if(roof&&!collapse)standing.push(roof);
  o.boxes=o.hp?standing:[];
  o.breakage={roof:!!roof&&!collapse};
  o.hit=.21;o.part=a.roof?'屋顶':'墙体';
  fragments(r,o,a,he?1.48:.92);
  if(collapse)fragments(r,o,{x:0,y:3.29,z:0},1.68);
  sound('crash');
  r.feedback=o.name+(!o.hp?' · 倒塌':collapse?' · 屋顶坍塌':' · 轰开缺口');r.timeout=1.15;
  return true;
}

// Input is already in the prop's local frame. Ignore overhead ceiling slabs.
export function coverTouches(o,x,z,radius){
  return o.boxes.some(([l,r,b,,f,k])=>!b&&
    (x-clamp(x,l,r))**2+(z-clamp(z,f,k))**2<radius*radius);
}

// A scorch and raised lip are cosmetic and must not strand a crew member.
export function markGround(r,p,type){
  if((type!=='AP'&&type!=='HE')||Math.abs(p.y)>.1)return;
  const marks=r.craters??=[];
  const size=type==='HE'?1.78:.75;
  const i=marks.findIndex(m=>Math.hypot(m.x-p.x,m.z-p.z)<.32);
  if(i>=0){
    if(marks[i].size>=size)return;
    marks.splice(i,1);
  }
  if(marks.length>=24)marks.shift();
  marks.push({x:p.x,z:p.z,size});
}
