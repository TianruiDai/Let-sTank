// Turning or moving does not change the vehicle insignia. Repaint its
// backing canvas only when the displayed badge or damage stripe changes.
const painted=new WeakMap();
export function drawCrew(canvas,s){
  const badge=document.getElementById('rbFace');
  if(!badge?.naturalWidth)return;
  const prior=painted.get(canvas),fault=!!s.fault;
  const {width,height}=canvas;
  if(prior?.badge===badge&&prior.fault===fault&&prior.width===width&&prior.height===height)return;
  const g=canvas.getContext('2d');
  g.clearRect(0,0,width,height);
  g.drawImage(badge,13,10,272,272);
  if(fault){
    g.fillStyle='#c26346';g.fillRect(20,254,260,18);
  }
  painted.set(canvas,{badge,fault,width,height});
}
