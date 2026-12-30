// The HUD uses the same Blender portrait as the Windows taskbar.
export function drawCrew(canvas,s){
  const g=canvas.getContext('2d'),face=document.getElementById('rbFace');
  if(!face?.naturalWidth)return;
  g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,150,148);
  g.save();g.translate(75,75);g.beginPath();g.arc(0,0,62,0,Math.PI*2);
  g.lineWidth=5;g.fillStyle='#102332';g.fill();g.strokeStyle=s.fault?'#ffae53':'#7be8ff';g.stroke();
  g.translate(0,-7+Math.sin(s.time*2.6)*1.5-s.recoil*6);
  g.rotate((s.steer||0)*.07);g.drawImage(face,-66,-66,132,132);g.restore();
}
