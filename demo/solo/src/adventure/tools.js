const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const whole=()=>({x:-100,y:-600,z:1});
export function pan(z,x,y){
  return {z,x:clamp(x,-100,1900-2000/z),y:clamp(y,-600,600-1200/z)};
}
// SVG horizontal axis is north; keep the world point under the pointer fixed.
export function zoom(view,factor,n,e){
  const z=clamp(view.z*factor,1,48);
  return pan(z,n-(n-view.x)*view.z/z,e-(e-view.y)*view.z/z);
}
export const snap=(v,grid)=>Math.round(v/grid)*grid;
export function locationOf(m,id){
  const [i,j]=id.slice(1).split('-').map(Number);
  if(id[0]==='p')return m.props[i].slice(1,3);
  if(id[0]==='s')return m.sites[i].slice();
  return m.roads[i][j].slice();
}
export function move(m,id,e,n,grid=1){
  const [i,j]=id.slice(1).split('-').map(Number);
  const x=clamp(snap(e,grid),-550,550),d=clamp(snap(n,grid),0,1800);
  if(id[0]==='p')m.props[i].splice(1,2,x,d);
  else if(id[0]==='s')m.sites[i]=[x,d];
  else{
    const nodes=[[i,j]],origin=m.roads[i][j];
    // Keep coincident junctions attached, including through a JSON round trip.
    m.roads.forEach((road,r)=>{
      if(r===i)return;
      road.forEach(([a,b],k)=>{if(a===origin[0]&&b===origin[1])nodes.push([r,k]);});
    });
    let lo=0,hi=1800;
    for(const [r,k] of nodes){
      const row=m.roads[r];
      if(!r&&(k===0||k===row.length-1))return;
      if(m.version===2){
        if([row[k-1],row[k+1]].some(p=>p&&Math.hypot(p[0]-x,p[1]-d)<2))return;
        continue;
      }
      if(k)lo=Math.max(lo,row[k-1][1]+30);
      if(k<row.length-1)hi=Math.min(hi,row[k+1][1]-30);
    }
    for(const [r,k] of nodes)m.roads[r][k]=[x,clamp(d,lo,hi)];
  }
}
export function duplicate(m,index,grid){
  if(m.props.length>=80)return null;
  const [kind,x,d,angle=0]=m.props[index];
  const step=Math.max(10,grid);
  for(let r=1;r<=10;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
    if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
    const a=snap(x+i*step,grid),b=snap(d+j*step,grid);
    if(Math.abs(a)>550||b<0||b>1800||m.props.some(p=>p[1]===a&&p[2]===b))continue;
    m.props.push([kind,a,b,angle]);return 'p'+(m.props.length-1);
  }
  return null;
}
export function historyOf(){
  const past=[],future=[];
  return {
    record(snapshot){past.push(snapshot);if(past.length>80)past.shift();future.length=0;},
    undo(state){if(!past.length)return state;future.push(state);return past.pop();},
    redo(state){if(!future.length)return state;past.push(state);return future.pop();},
    get canUndo(){return !!past.length;},get canRedo(){return !!future.length;}
  };
}
