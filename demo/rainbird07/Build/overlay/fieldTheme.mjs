// Cool legacy swatches from HUD/locker/room templates share one palette.
// Operate on literal CSS colours before embedding the image. Preserve alpha,
// semantic red and green, focus/disabled states and round sight geometries.
export function fieldPalette(css){
  return css.replace(/#([a-f\d]{6})([a-f\d]{2})?(?![\w-])/gi,(orig,hex,alpha='')=>{
    const [r,g,b]=hex.match(/../g).map(s=>parseInt(s,16));
    const a=.22*r+.66*g+.12*b;
    const color=t=>Math.max(0,Math.min(255,Math.round(t))).toString(16).padStart(2,'0');
    if(r>160&&r>g*1.64)return '#df7359'+alpha;
    if(g>128&&g>r*1.3&&g>b*1.08)return '#a1b397'+alpha;
    if(a>157&&b>r*1.37)return '#d8b57d'+alpha;
    if(a>132&&r>b*1.33)return '#d7b27a'+alpha;
    const l=a<88?a*.67:a<166?a*.84:a*.98;
    return '#'+[l*1.015,l*1.01,l*.968].map(color).join('')+alpha;
  });
}
