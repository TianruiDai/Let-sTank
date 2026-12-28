// Measure each client independently. Confirmation includes the host tick
// and snapshot scheduling, so it must never be advertised as network ping.
export function crewStats(){
  const ring=Array(256);
  let since,frames,snapshots,latest,delay;
  function reset(now){
    since=now;frames=snapshots=latest=0;delay=null;ring.fill(null);
  }
  function sent(seq,now){ring[seq%ring.length]={seq,now};}
  function received(ack,now){
    snapshots++;
    const entry=ring[ack%ring.length];
    if(!entry||entry.seq!==ack||ack<=latest)return;
    latest=ack;
    const ms=Math.max(0,now-entry.now);
    delay=delay===null?ms:.8*delay+.2*ms;
  }
  function frame(now){
    frames++;
    const duration=now-since;
    if(duration<1000)return null;
    const sample={fps:Math.round(frames*1000/duration),hz:Math.round(snapshots*1000/duration),
      ack:delay===null?null:Math.round(delay)};
    frames=snapshots=0;since=now;return sample;
  }
  return {reset,sent,received,frame};
}
