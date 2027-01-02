// One codec per ordered crew connection. Keep immutable wire text: the host
// reuses its live range and inventory, and the guest animates received objects.
// Copy spans use UTF-16 offsets, exactly like CrewLink's JS string limit.
const limit=65536,period=60,minCopy=16,maxParts=4096;
const state=m=>m?.kind==='state'&&Number.isInteger(m.version)&&typeof m.map==='string'&&
  Array.isArray(m.roster)&&m.roster.length<=4&&!!m.world&&!!m.me;

// A cheap fingerprint detects the wrong baseline or a corrupted reconstruction.
// It is not authentication. The normal session and range checks still apply.
function stamp(text){
  let n=2166136261;
  for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),16777619);
  return n>>>0;
}
function bucket(s,i){
  let h=0;
  for(let j=0;j<minCopy;j+=3)h=Math.imul(h^s.charCodeAt(i+j),16777619);
  return h>>>18;
}
function matches(a,i,b,j){
  for(let k=0;k<minCopy;k++)if(a.charCodeAt(i+k)!==b.charCodeAt(j+k))return false;
  return true;
}
// Strings are literal text; a pair of integers copies [offset, length] from
// the previous frame. Seed every eighth character and extend both ways, so
// changing the width of one number doesn't invalidate the remaining rows.
function patch(base,text,index){
  index.fill(-1);
  for(let i=0;i+minCopy<=base.length;i+=8)index[bucket(base,i)]=i;
  const parts=[];
  let i=0,start=0,shift=0;
  while(i+minCopy<=text.length){
    let j=i+shift;
    if(j<0||j+minCopy>base.length||!matches(text,i,base,j)){
      j=index[bucket(text,i)];
      if(j<0||!matches(text,i,base,j)){i++;continue;}
    }
    while(i>start&&j>0&&text.charCodeAt(i-1)===base.charCodeAt(j-1)){i--;j--;}
    if(i>start)parts.push(text.slice(start,i));
    shift=j-i;
    const from=i;
    i+=minCopy;
    while(i<text.length&&text.charCodeAt(i)===base.charCodeAt(i+shift))i++;
    parts.push(j,i-from);
    start=i;
    if(parts.length>=maxParts)return null;
  }
  if(start<text.length)parts.push(text.slice(start));
  return parts;
}
function restore(base,parts){
  if(!Array.isArray(parts)||!parts.length||parts.length>maxParts)return null;
  let out='';
  for(let i=0;i<parts.length;i++){
    const v=parts[i];
    if(typeof v==='string'){
      if(!v.length||out.length+v.length>limit)return null;
      out+=v;
    }else{
      const count=parts[++i];
      if(!Number.isInteger(v)||v<0||!Number.isInteger(count)||count<minCopy||
         v+count>base.length||out.length+count>limit)return null;
      out+=base.slice(v,v+count);
    }
  }
  return out;
}

export function createDelta(){
  let base='',id=0,age=0,index;
  function send(key,packet,link){
    if(!state(packet))return false;
    const text=JSON.stringify(packet);
    if(text.length>limit)return false;
    const next=stamp(text);
    let frame=packet;
    if(base&&age<period-1){
      index??=new Int32Array(16384);
      const parts=patch(base,text,index);
      if(parts){
        const delta={kind:'delta',base:id,id:next,parts};
        if(JSON.stringify(delta).length<text.length)frame=delta;
      }
    }
    // Queue rejection leaves the peer on the previous baseline.
    if(!link.send(key,frame))return false;
    age=frame===packet?0:age+1;
    base=text;id=next;
    return true;
  }
  function read(packet){
    try{
      let text,next;
      if(state(packet)){
        text=JSON.stringify(packet);
        if(text.length>limit)return null;
        next=stamp(text);
      }else{
        if(!base||packet?.kind!=='delta'||packet.base!==id||!Number.isInteger(packet.id))return null;
        text=restore(base,packet.parts);
        if(!text)return null;
        next=stamp(text);
        if(next!==packet.id)return null;
        packet=JSON.parse(text);
        if(!state(packet))return null;
      }
      base=text;id=next;
      return packet;
    }catch{return null;}
  }
  return {send,read};
}
