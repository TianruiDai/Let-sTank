// Sliding bearing tape behind a fixed index. Only redraw on a heading change.
export function compass(canvas){
  const g=canvas.getContext('2d');
  const rose=['N','NE','E','SE','S','SW','W','NW'];
  let prior=NaN;
  return yaw=>{
    const az=Math.round(yaw*1800/Math.PI)/10;
    if(prior===az)return;
    prior=az;
    g.setTransform(3,0,0,3,0,0);
    g.clearRect(0,0,300,33);
    g.lineWidth=1.25;g.lineCap='round';g.textAlign='center';
    for(let d=Math.floor(az/5)*5-55;d<=az+55;d+=5){
      const angle=(d%360+360)%360,x=150+(d-az)*2.9;
      const cardinal=angle%45===0;
      const marked=angle%15===0;
      g.globalAlpha=Math.min(1,Math.max(0,Math.min(x,300-x)/46));
      const color=angle===0?'#d7b27a':cardinal?'#d8b57d':'#f3f2e8';
      if(marked){
        g.font=cardinal?'900 12px Arial':'bold 10px Consolas, monospace';
        g.fillStyle=cardinal?color:'#d4d3ca';
        g.fillText(cardinal?rose[angle/45]:String(angle),x,12);
      }
      g.strokeStyle=marked?color:'#bcbbb3';
      g.beginPath();g.moveTo(x,16);g.lineTo(x,marked?23:19);g.stroke();
    }
    g.globalAlpha=1;
    g.fillStyle='#d8b57d';g.strokeStyle='#111110';
    g.beginPath();g.moveTo(150,18);g.lineTo(157,30);g.lineTo(143,30);g.closePath();
    g.fill();g.stroke();
  };
}
