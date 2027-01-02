// Northbank. Cases and optics are separate eye-space layers. Only the case
// moves during the raise; scaling/rolling a reticle must preserve (0,0).
const repeats=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const profiles={
  tide:['#e6fffe','#7da7b5','#1a4258','#102437','#06101b','#71fff4'],
  ember:['#ffe0a2','#aa7940','#5a3025','#331e22','#0d1219','#ffbc58']
};
function finishes(id){
  const [lit,mid,side,back,base,led]=profiles[id];
  const linear=(key,stops,x2,y2)=>'<linearGradient id="'+key+'" x2="'+x2+'" y2="'+y2+'">'+
    stops.map(([n,col])=>'<stop offset="'+n+'%" stop-color="'+col+'"/>').join('')+'</linearGradient>';
  return '<defs>'+linear('shell',[[0,lit],[6,mid],[26,side],[43,back],[73,base],[92,side],[100,back]],'.44','1')+
    linear('chamfer',[[0,lit],[13,mid],[35,base],[62,back],[83,mid],[85,lit],[100,side]],'1','.25')+
    linear('alloy',[[0,'#0b141e'],[19,'#304351'],[38,'#22303a'],[65,'#0a1118'],[89,'#34424a'],[100,'#0b1116']],'1','0')+
    linear('lip',[[0,'#04090f'],[45,'#142332'],[88,'#416069'],[100,'#0a141b']],'0','1')+
    '<radialGradient id="coat" r=".64"><stop stop-color="#a9efff" stop-opacity="0"/><stop offset=".62" stop-color="#8ceffe" stop-opacity=".03"/><stop offset=".82" stop-color="#163551" stop-opacity=".20"/><stop offset=".94" stop-color="'+led+'" stop-opacity=".24"/><stop offset="1" stop-color="#080d13" stop-opacity=".64"/></radialGradient>'+
    '<g id="boltHD"><circle r="8.3" fill="#070c12" stroke="url(#chamfer)" stroke-width="1.7"/><circle r="6" fill="url(#alloy)"/><path d="M-4-1H4V1H-4Z" fill="#03070c" stroke="#8395a0" stroke-width=".6"/></g></defs>';
}
const screw=(x,y,a=15)=>'<use href="#boltHD" transform="translate('+x+' '+y+') rotate('+a+')"/>';
const mirror=path=>'<g>'+path+'</g><g transform="scale(-1 1)">'+path+'</g>';
const wave='<path d="M-17 3Q-10-6 0 0T17-4M-17 9Q-10 0 0 6T17 2M-17-3Q-10-12 0-6T17-10" fill="none" stroke="#70fff6" stroke-width="3"/>';
const wide='M-211 100V-54Q-211-75-195-91L-160-124Q-148-136-127-136H127Q148-136 160-124L195-91Q211-75 211-54V100Z';
const slim='M-163 95V-44C-163-137 163-137 163-44V95Z';
function windowFrame(open){
  const d=open?slim:wide,w=open?165:213;
  const led=open?'#ff624a':'#5ffff6';
  return '<g class="'+(open?'nbOpen':'nbHolo')+'">'+
    '<path d="'+d+'" stroke="#04090f" fill="url(#coat)" stroke-width="'+(open?20:38)+'"/>'+
    '<path d="'+d+'" fill="none" stroke="url(#chamfer)" stroke-width="'+(open?15:31)+'"/>'+
    '<path d="'+d+'" fill="none" transform="translate(0 -1)" stroke="url(#shell)" stroke-width="'+(open?12:26)+'"/>'+
    '<path d="'+d+'" fill="none" transform="scale(.93 .9)" stroke="url(#lip)" stroke-width="5"/>'+
    (open?'<path d="M-134-80Q-98-112 0-110" stroke="#fff" stroke-opacity=".38" stroke-width="2" fill="none"/>':
      '<path d="M-163-89L-137-115H70L-59-85Z" fill="#bce8ff" opacity=".12"/>'+
      '<path d="M-46-139H46" stroke="#020e1a" stroke-width="10"/><path d="M-37-139H37" stroke="#72ece7" stroke-width="3"/>'+
      mirror('<path d="M167-130L203-94 198-89 162-125Z" fill="#f6d796"/><path d="M157-128L194-90" stroke="#fffcdd" stroke-width="2"/>'))+
    mirror('<g transform="translate('+w+' 0)"><path d="M-12 94V-26L-7-38H11L23-16V72L31 79V107H-13Z" fill="url(#shell)" stroke="#05121d" stroke-width="3"/>'+
      '<path d="M-8-19V-32H8L18-14V68H12V-13L6-19Z" fill="#dce7df"/>'+
      '<path d="M-4 11V49" stroke="#05111d" stroke-width="9"/><path d="M-4 14V46" stroke="'+led+'" stroke-width="4"/>'+
      screw(1,-5,32)+screw(1,68,-12)+'</g>')+
    '<path d="M-'+(w+29)+' 90H'+(w+29)+'V119L'+(w+11)+' 140H128L100 175H-100L-128 140H-'+(w+11)+'L-'+(w+29)+' 119Z" fill="url(#alloy)" stroke="#040b0e" stroke-width="5"/>'+
    mirror('<path d="M117 103H'+(w+19)+'L'+(w+4)+' 127H127Z" fill="#e3e6d9"/><path d="M134 103L143 127M144 103L153 127" stroke="#214555" stroke-width="4"/>'+screw(w-12,115,43))+
    '</g>';
}
const svg=(box,cls,fill)=>'<svg class="'+cls+'" viewBox="'+box+'" xmlns="http://www.w3.org/2000/svg">'+fill+'</svg>';
const counterTicks=repeats(10,i=>'<rect x="'+(-27+i*6)+'" y="0" width="4" height="8"/>');
const tide=svg('-260 -200 520 400','nbCase nbTide',finishes('tide')+windowFrame(false)+windowFrame(true)+
  '<path d="M-125 85H125L132 104 101 169H-101L-132 104Z" fill="url(#shell)" stroke="url(#chamfer)" stroke-width="4"/>'+
  '<path d="M-105 98H105L100 138 88 151H-88L-100 138Z" fill="#050e18" stroke="#385d69" stroke-width="2"/>'+
  '<g transform="translate(-68 124)">'+wave+'</g><path d="M-40 109V140M40 109V140" stroke="#477276" stroke-width="2"/>'+
  '<g class="nbFuel"><text class="nbCount" x="0" y="131" fill="currentColor" text-anchor="middle" font-family="monospace" font-size="36" font-weight="bold" letter-spacing="2"></text>'+
  '<g transform="translate(0 136)" fill="currentColor" opacity=".2">'+counterTicks+'</g>'+
  '<g transform="translate(0 136)" fill="currentColor" class="nbGauge">'+counterTicks+'</g></g>'+
  '<g font-family="sans-serif" text-anchor="middle" font-weight="bold" fill="#d5f7f2" font-size="20"><text class="nbHolo" x="68" y="132">1×</text><g class="nbOpen"><circle cx="68" cy="124" r="11" fill="none" stroke="#ed6749" stroke-width="2"/><circle cx="68" cy="124" r="4.5" fill="#ff6944"/></g></g>')+
  svg('-100 -100 200 200','nbCentre nbTideMark','<g class="nbHolo" fill="none" stroke="#84fff5" stroke-width="2.5" stroke-linecap="round">'+
  repeats(4,i=>'<path d="M7-24 A25 25 0 0 1 24-7 M0-42V-29" transform="rotate('+(90*i)+')"/>')+'</g>');
// Prism housing. The raised index, opposed turrets and graduated focus ring
// surround the image, leaving the central glass free of status readouts.
const dial='<path d="M-65-391V-432Q-65-438-58-438H58Q65-438 65-432V-391Z" fill="url(#alloy)" stroke="#080f14" stroke-width="4"/>'+
  repeats(15,i=>'<path d="M'+(-56+i*8)+' -434v21" stroke="#05090e" stroke-width="4"/>')+
  '<path d="M-62-411H62M-61-407H61" stroke="#bb8b4c" stroke-width="2"/><path d="M-5-430H5V-414H-5Z" fill="#f6e2c0"/>';
const falconBadge='<path d="M0 10L-13-3 -36-18 -5-9 0-3 5-9 36-18 13-3ZM-8 8L-30-4 -17 8 0 17 17 8 30-4 8 8 0 13Z" fill="#ffd390"/>';
const steelRing=(r,stroke,width)=>'<circle fill="none" r="'+r+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
const prism=svg('-450 -450 900 900','nbCase nbFalcon',finishes('ember')+dial+'<g transform="rotate(90)">'+dial+'</g>'+
  '<circle r="345" fill="url(#coat)"/>'+steelRing(372,'#05090e',72)+steelRing(373,'url(#chamfer)',62)+steelRing(373,'url(#alloy)',56)+
  '<g class="nbRotor">'+repeats(120,i=>'<path d="M0-399V-387" stroke="'+(i%5?'#050912':'#fcdfa4')+'" stroke-width="'+(i%5?6:4)+'" transform="rotate('+(3*i)+')"/>')+'</g>'+
  steelRing(383,'#0b0e15',5)+steelRing(380,'#b19065',1.5)+steelRing(363,'url(#shell)',30)+steelRing(348,'url(#chamfer)',4)+steelRing(343,'#080e14',7)+
  repeats(4,i=>'<g transform="rotate('+(90*i)+')">'+screw(0,-364,i*45+15)+
   '<path d="M-13-341L0-330 13-341" fill="#efaf56"/>'+mirror('<path d="M25-363A364 364 0 0 1 111-346" stroke="#0b1017" stroke-width="10" fill="none"/><path d="M28-363A364 364 0 0 1 108-347" stroke="#ec6037" stroke-width="4" fill="none"/>')+'</g>')+
  '<path d="M-75-319A326 326 0 0 1 165-284" stroke="#e2f4fb" stroke-width="3" fill="none" opacity=".20"/>'+
  '<path d="M-240 226A330 330 0 0 1 -325 32" stroke="#9ee4fe" stroke-width="2" fill="none" opacity=".22"/>'+
  '<g transform="translate(0 -366)"><path d="M-46-18H46L37 14H-37Z" stroke="#a27852" stroke-width="2" fill="#351c1a"/>'+falconBadge+'</g>'+
  '<path d="M-82 348L-59 395H59L82 348Z" fill="#0a1017" stroke="url(#chamfer)" stroke-width="3"/>'+
  '<g fill="#f6cb88" font-family="monospace" font-size="29" font-weight="bold" text-anchor="middle"><text y="382" class="nbTwo">2×</text><text y="382" class="nbThree">3×</text></g>'+
  mirror('<path d="M147-327A363 363 0 0 1 326-150" fill="none" stroke="#d4a15d" stroke-width="2"/><path d="M195-308L233-287 220-284 205-294Z M230-283L258-260 245-261 235-269Z" fill="#ffd396"/>'));
const scaleMarks=repeats(10,i=>{
  const x=34+i*21,dy=i%2?4:8;
  return '<path d="M'+x+' -'+dy+'v'+(dy*2)+'"/>';
});
const etch=svg('-450 -450 900 900','nbCentre nbEtch',
  '<g class="nbTwo" fill="none" stroke="#171412" stroke-width="2.4">'+
    mirror('<path d="M57 5L329 34M211 21L330 34" stroke-linecap="round"/><path d="M213 22L330 34" stroke-width="10"/>')+
    '<path d="M0 312V68M-18 76H18M-12 107H12M-7 139H7"/><path d="M0 324V207" stroke-width="10"/>'+
    '<path d="M-31 19A37 37 0 1 1 31 19" stroke="#4f2116" stroke-width="8"/><path d="M-31 19A37 37 0 1 1 31 19" stroke="#ffb343" stroke-width="4"/>'+
    '<path d="M-10 20L0 11 10 20" stroke="#ff5b21" stroke-width="4"/></g>'+
  '<g class="nbThree" fill="none" stroke="#161417" stroke-width="1.9">'+
    mirror('<path d="M12 0H334M0-15V-335M0 20V333"/>'+scaleMarks+'<path d="M249 0H335" stroke-width="8"/>')+
    repeats(7,i=>'<path d="M-'+(9+5*i)+' '+(40+i*29)+'h'+(18+i*10)+'"/>')+
    '<path d="M0 333V251" stroke-width="8"/><path d="M-17-7L-9-15M9-15L17-7M-16 13L-10 19M10 19L16 13" stroke="#4e1d0a" stroke-width="6"/>'+
    '<path d="M-17-7L-9-15M9-15L17-7M-16 13L-10 19M10 19L16 13" stroke="#ffc36a" stroke-width="3"/></g>');
export const northGlass={
  r99:tide+'<i class="nbPoint"></i><span hidden></span>',
  ak47:'<div class="nbMask"></div>'+prism+etch+'<i class="nbPoint"></i><span hidden></span>'
};
