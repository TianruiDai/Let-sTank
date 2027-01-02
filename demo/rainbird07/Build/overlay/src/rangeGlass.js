// Three eye-space sights for the range. All art is built once. The outer
// mount follows the weapon and the emitter stays at the origin of the eye.
const copies=(count,fn)=>Array.from({length:count},(_,i)=>fn(i)).join('');
const pair=shape=>shape+'<g transform="scale(-1 1)">'+shape+'</g>';
const radial=(n,shape)=>copies(n,i=>'<g transform="rotate('+360*i/n+')">'+shape+'</g>');
const gradient=(id,stops)=>'<linearGradient id="'+id+'" x2=".36" y2="1">'+
  stops.map(([p,c])=>'<stop offset="'+p+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
const finishes=(light,mid,deep,edge)=>`<defs>
  ${gradient('rgEnamel',[[0,light],[.12,mid],[.34,deep],[.67,mid],[.94,deep],[1,light]])}
  ${gradient('rgChamfer',[[0,'#fbffff'],[.15,light],[.3,deep],[.7,'#08111b'],[.84,light],[1,deep]])}
  ${gradient('rgBacking',[[0,'#39516d'],[.12,'#0e1b2b'],[.38,'#060814'],[.77,'#1b2b3c'],[1,'#050610']])}
  ${gradient('rgPearl',[[0,'#ffffff'],[.34,'#dddff2'],[.56,'#898da3'],[.79,'#fffdeb'],[1,'#7d8eab']])}
  ${gradient('rgGold',[[0,'#fff6ba'],[.25,'#cf9656'],[.6,'#ffd895'],[1,'#8c5028']])}
  <radialGradient id="rgLens" r=".61">
    <stop stop-color="#adddff" stop-opacity="0"/><stop offset=".63" stop-color="#a4e9ff" stop-opacity=".03"/>
    <stop offset=".85" stop-color="${edge}" stop-opacity=".14"/><stop offset="1" stop-color="#02040c" stop-opacity=".53"/>
  </radialGradient>
  <g id="rgStud"><circle r="9" fill="#091221" stroke="url(#rgChamfer)" stroke-width="2"/><circle r="5.8" fill="url(#rgBacking)"/>
    <path d="M-4 0L-2-3H2L4 0 2 3H-2Z" fill="#050510" stroke="#8997ac"/></g>
</defs>`;
const svg=(classes,art,box='-260 -190 520 380')=>
  '<svg xmlns="http://www.w3.org/2000/svg" class="'+classes+'" viewBox="'+box+'" fill="none" stroke-linejoin="round">'+art+'</svg>';
const zero='<i class="nbPoint"></i><span hidden></span>';
const button=(x,y)=>'<use href="#rgStud" x="'+x+'" y="'+y+'"/>';
const labels=(x,y,size,color,low,high)=>
  `<g transform="translate(${x} ${y})" fill="${color}" font-family="monospace" font-size="${size}" font-weight="bold" text-anchor="middle">
    <text class="rgLow">${low}</text><text class="rgHigh">${high}</text>
  </g>`;
const hoop=(d,width)=>`
  <path d="${d}" stroke="#080a13" stroke-width="${width}" fill="url(#rgLens)"/>
  <path d="${d}" stroke="url(#rgChamfer)" stroke-width="${width-6}"/>
  <path d="${d}" stroke="url(#rgEnamel)" stroke-width="${width-13}"/>`;

// L-27. The two ivory wings carry the optical block and expose three traces
// in each cheek. Three separate telltales pulse in the order of a burst.
const pulseBody=svg('nbCase rgPulse',finishes('#d7bbff','#8550d2','#25114b','#ce96ff')+
  hoop('M-179 99L-220-23V-54L-157-126H157L220-54V-23L179 99Z',32)+`
  <path d="M-151-107H74L-51-96H-148L-178-75Z" fill="#ffffff" opacity=".18"/>
  <path d="M-63-139H63L53-117H-53Z" fill="#100d22" stroke="#965bbf" stroke-width="2"/>
  <path d="M-40-128H-15L-7-132 0-123 7-132 15-128H40" stroke="#bdff55" stroke-width="3"/>
  ${pair(`
    <path d="M154-144L182-135 241-65V-32L219-39V-52L158-117H119L131-143Z" fill="url(#rgPearl)" stroke="#251134" stroke-width="3"/>
    <path d="M149-136H165L179-121H163Z" fill="#382457"/><path d="M179-126L224-72" stroke="#5d3db2" stroke-width="5"/>
    <path d="M241-30L222-33 184 76H161L149 107H218L247-2Z" fill="url(#rgEnamel)" stroke="#101121" stroke-width="4"/>
    <path d="M229-24L201 57" stroke="#171022" stroke-width="10"/>
    <path d="M229-24L212 25M210 30L207 40M205 45L201 57" stroke="#c2ff5e" stroke-width="4"/>
    <path d="M189-85L209-62 209-48" stroke="#f8f3ef" stroke-width="2"/>
    <path d="M233 7L240-17" stroke="#fdfbff" stroke-width="2"/>
    ${button(194,79)}`)}
  <path d="M-216 94H216L204 126H119L89 161H-89L-119 126H-204Z" fill="url(#rgBacking)" stroke="#12101d" stroke-width="5"/>
  ${pair(`<path d="M111 96H211L202 120H124Z" fill="url(#rgPearl)"/><path d="M147 94L158 121M135 94L146 121" stroke="#572fb4" stroke-width="6"/>${button(180,108)}`)}
  <path d="M-128 89H128L101 148L84 164H-84L-101 148Z" stroke="url(#rgChamfer)" stroke-width="4" fill="url(#rgEnamel)"/>
  <path d="M-94 102H94L76 147H-76Z" fill="#0c1125" stroke="#c7cdfe" stroke-width="2"/>
  <path d="M8 107V141" stroke="#535176" stroke-width="2"/>
  ${copies(3,i=>`<path class="rgShot${i+1}" d="M${-68+19*i} 137l11-24h13l-11 24Z" fill="#caff58"/>`)}
  ${labels(44,134,26,'#eafedc','1×','2×')}`);
const pulseMark=svg('nbCentre rgPulseMark',`
  <g class="rgLow">
    ${radial(3,'<path d="M-14-8L0-23 14-8" stroke="#13112e" stroke-width="6"/><path d="M-14-8L0-23 14-8" stroke="#bdff57" stroke-width="2.8"/>')}
  </g>
  <g class="rgHigh">
    ${pair('<path d="M22 1H94L112 9H163M54-6V8M80-5V6" stroke="#17142d" stroke-width="3"/><path d="M27 1H49M113 9H155" stroke="#baff5a" stroke-width="3"/>')}
    <path d="M0 24V73M-9 35H9M-14 54H14" stroke="#191530" stroke-width="2.5"/>
    <path d="M-13-7L0-16 13-7" stroke="#15133b" stroke-width="7"/><path d="M-13-7L0-16 13-7" stroke="#c0ff4b" stroke-width="3.5"/>
  </g>`);

// K-8. A short bridge leaves the upper half of the reflex largely open.
// The broken aiming circle is drawn independently of the welded arch.
const forgeBody=svg('nbCase rgForge',finishes('#ffd279','#bf5920','#572017','#ff9537')+
  hoop('M-207 109V-16C-207-156 207-156 207-16V109',24)+`
  <path d="M-174-59Q-133-101-32-100" stroke="#ffedc8" stroke-width="3" opacity=".52"/>
  ${pair(`
    <path d="M191 99V-7L204-31H222L239-6 251 91 229 118Z" fill="url(#rgBacking)" stroke="#090e19" stroke-width="5"/>
    <path d="M197 80V-5L205-19H218L228-1 236 74H215Z" fill="url(#rgEnamel)" stroke="url(#rgChamfer)" stroke-width="3"/>
    <path d="M205-6H220M206 5H221M207 16H222" stroke="#4a160f" stroke-width="6"/>
    <path d="M208-6H217M209 5H218M210 16H219" stroke="#ffed83" stroke-width="2.5"/>
    <path d="M213 80L241 74" stroke="#f46320" stroke-width="4"/>
    ${button(216,48)}`)}
  <path d="M-244 95H244L226 134H130L102 174H-102L-130 134H-226Z" fill="url(#rgBacking)" stroke="#050b14" stroke-width="5"/>
  ${pair(`
    <path d="M97 95H199L184 127H127L103 164H64Z" fill="url(#rgEnamel)" stroke="url(#rgChamfer)" stroke-width="3"/>
    <path d="M130 101L121 119M148 101L139 119M166 101L157 119" stroke="#2d181c" stroke-width="10"/>
    ${button(212,111)}`)}
  <path d="M-109 93H109L83 160H-83Z" fill="#11161e" stroke="#ed8e4d" stroke-width="3"/>
  <path d="M-68 140Q-82 130-64 116L-61 125Q-47 116-53 105Q-28 124-43 139L-52 142L-50 128L-62 143Z" fill="#ff8a32"/>
  <path d="M-54 145Q-45 141-47 131L-57 139Z" fill="#ffd881"/>
  <path d="M-24 108V144" stroke="#844a33" stroke-width="3"/>
  <text class="rgLow" x="23" y="139" fill="#ffd195" text-anchor="middle" font-family="monospace" font-size="30" font-weight="bold">1×</text>
  <g class="rgHigh"><circle cx="23" cy="127" r="15" stroke="#ff5e3d" stroke-width="3"/><circle cx="23" cy="127" r="5" fill="#ff5734"/></g>`);
const forgeMark=svg('nbCentre rgSpread',`
  <g class="rgLow">
    ${radial(4,'<path d="M-49-87A100 100 0 0 1 49-87 M0-107V-129" stroke="#50170b" stroke-width="16"/><path d="M-49-87A100 100 0 0 1 49-87 M0-107V-129" stroke="#ffbc44" stroke-width="8"/>')}
  </g>`,'-100 -100 200 200');

// H-6. An engraved astrolabe surrounds a clear, unbranded round field.
// Outer vernier is concentric with both the cross and the optical tube.
const full='-450 -450 900 900';
const band=(r,width,c)=>'<circle r="'+r+'" stroke="'+c+'" stroke-width="'+width+'"/>';
const turret=`
  <path d="M-51-398V-426L-44-439H44L51-426V-398Z" fill="url(#rgEnamel)" stroke="#061b2d" stroke-width="4"/>
  <path d="M-49-429H49M-49-406H49" stroke="url(#rgGold)" stroke-width="4"/>
  ${copies(11,i=>'<path d="M'+(i*8-40)+'-425v16" stroke="#030e23" stroke-width="4"/>')}
  <path d="M-3-432H3V-416H-3Z" fill="#9dfff9"/>`;
const haloBody=svg('nbCase rgHalo',finishes('#c1ecff','#1b5272','#071936','#5bd4fb')+
  turret+'<g transform="rotate(90)">'+turret+'</g>'+
  '<circle r="359" fill="url(#rgLens)"/>'+
  band(386,64,'#051122')+band(387,56,'url(#rgChamfer)')+band(386,49,'url(#rgBacking)')+
  band(388,37,'url(#rgEnamel)')+band(394,20,'url(#rgPearl)')+band(406,3,'url(#rgGold)')+`
  <g class="nbRotor">
    ${copies(144,i=>'<path d="M0-402V-'+(i%6===0?386:394)+'" stroke="'+(i%6===0?'#73471f':'#233447')+'" stroke-width="'+(i%6===0?4:2)+'" transform="rotate('+(2.5*i)+')"/>')}
  </g>
  ${band(383,3,'url(#rgGold)')+band(364,13,'url(#rgBacking)')+band(358,2,'#86b1c7')}
  ${radial(4,`
    ${pair(`
      <path d="M19-365A369 369 0 0 1 210-298" stroke="#082337" stroke-width="7"/>
      <path d="M24-364A369 369 0 0 1 208-299" stroke="#98fff2" stroke-width="3"/>
      <path d="M78-367A379 379 0 0 1 205-316L142-338Z" fill="#e8b563"/>
      <path d="M100-362L114-360 136-347Z" fill="#fff3cd"/>`)}
    <path d="M0-384L15-364 0-351-15-364Z" fill="#0b253f" stroke="#f3c87f" stroke-width="2"/>
    <path d="M0-377L6-366 0-359-6-366Z" fill="#95fffe"/>
    <g transform="rotate(45)">
      <path d="M-31-407L-19-375 0-356 19-375 31-407Z" fill="url(#rgEnamel)" stroke="url(#rgGold)" stroke-width="3"/>
      ${button(0,-388)}
    </g>`)}
  <path d="M-50-406H50L28-365 0-355-28-365Z" fill="url(#rgBacking)" stroke="url(#rgGold)" stroke-width="3"/>
  <path d="M0-406L6-391 30-385 6-380 0-362-6-380-30-385-6-391Z" fill="#ffda8a"/>
  <path d="M0-397L4-385 0-373-4-385Z" fill="#bcffff"/>
  <path d="M-77 365H77L51 413H-51Z" fill="url(#rgBacking)" stroke="url(#rgGold)" stroke-width="3.5"/>
  ${labels(0,399,31,'#ccffff','3×','6×')}
  <path d="M-286-187A342 342 0 0 1-120-321M156 305A343 343 0 0 0 309 147" stroke="#cfebff" stroke-width="3" opacity=".3"/>`,full);
const haloMarks=svg('nbCentre rgHalo rgHaloMark',`
  <g class="rgLow">
    ${pair(`
      <path d="M43 0H354" stroke="#072438" stroke-width="2.5"/>
      <path d="M291 0H354" stroke="#071531" stroke-width="9"/>
      <path d="M93 7V-7M174 13V-13M256 7V-7" stroke="#092438" stroke-width="3"/>
      <path d="M74 6L52 17 39 17 51 6Z" fill="#baffff" stroke="#041c2e" stroke-width="2.3"/>`)}
    <path d="M0 38V347M-9 66H9M-18 111H18M-27 156H27" stroke="#081e2b" stroke-width="2.5"/>
    <path d="M0 271V354" stroke="#0e233a" stroke-width="8"/>
    <path d="M-23 14L0-21 23 14" stroke="#063448" stroke-width="7"/>
    <path d="M-23 14L0-21 23 14" stroke="#7dffff" stroke-width="3"/>
  </g>
  <g class="rgHigh">
    ${radial(4,`
      <path d="M0-355V-12" stroke="#061324" stroke-width="1.7"/>
      <path d="M0-355V-299L-3-272H3L0-299" stroke="#061324" stroke-width="5"/>
      <path d="M0-35V-12" stroke="#072139" stroke-width="4.8"/>
      <path d="M0-35V-12" stroke="#8fffff" stroke-width="2.3"/>
      ${copies(10,i=>{const w=i%2===0?5:10;return '<path d="M-'+w+' -'+(51+21*i)+'h'+2*w+'" stroke="#0b1c2f" stroke-width="2"/>';})}`)}
    ${pair(copies(5,i=>'<path d="M17 '+(72+42*i)+'h'+(17+10*i)+'" stroke="#081b2d" stroke-dasharray="2.5 7.5" stroke-width="3"/>'))}
    <path d="M-9-9L-13-13M9-9L13-13M9 9L13 13M-9 9L-13 13" stroke="#072139" stroke-width="3"/>
  </g>`,full);

export const rangeGlass={
  pulse:pulseBody+pulseMark+zero,
  forge:forgeBody+forgeMark+zero,
  halo:'<div class="nbMask rgMask"></div>'+haloBody+haloMarks+zero
};
