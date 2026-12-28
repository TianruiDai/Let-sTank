// The drawing faces forward. Both sides use the same castings and tread pitch.
const pair=svg=>svg+`<g transform="translate(280 0) scale(-1 1)">${svg}</g>`;
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const defs=`<defs>
  <pattern id="bpt-grid" width="16" height="16" x="4" patternUnits="userSpaceOnUse">
    <path d="M16 0H0V16" fill="none" stroke="#9bdcd3" stroke-opacity=".16"/>
  </pattern>
  <pattern id="bpt-track" width="26" height="11" patternUnits="userSpaceOnUse" x="43" y="73">
    <rect width="26" height="11" fill="#142824"/>
    <path d="M1 1h24v8H1z" fill="#486059" stroke="#9db4a2" stroke-width=".7"/>
    <path d="M4 2h18v6H4z" fill="#233a34"/>
    <path d="M5 7l8-4 8 4" fill="none" stroke="#899d8a" stroke-width="1.6"/>
  </pattern>
  <linearGradient id="bpt-olive" x2=".34" y2="1">
    <stop stop-color="#a9b588"/><stop offset=".35" stop-color="#748962"/><stop offset="1" stop-color="#3c5640"/>
  </linearGradient>
  <linearGradient id="bpt-barrel">
    <stop stop-color="#243e32"/><stop offset=".27" stop-color="#b2bf8d"/><stop offset=".67" stop-color="#75875c"/><stop offset="1" stop-color="#314937"/>
  </linearGradient>
  <radialGradient id="bpt-light"><stop stop-color="#63976b" stop-opacity=".19"/><stop offset="1" stop-color="#63976b" stop-opacity="0"/></radialGradient>
</defs>`;

const grid=`<rect width="280" height="352" fill="url(#bpt-grid)"/>
  <rect width="280" height="352" fill="url(#bpt-light)"/>
  <g fill="none" stroke="#acdbcd" opacity=".46">
    <path d="M140 0v352M0 183h280" stroke-dasharray="8 5 2 5"/>
    <circle cx="140" cy="183" r="120" opacity=".54" stroke-dasharray="2 6"/>
    ${pair('<path d="M8 24V8h16M8 328v16h16M25 72h12m-12 254h12M31 72v254"/><path d="M18 183h15M20 165v36"/>')}
  </g><path d="M31 21l6 15-6-4-6 4z" fill="#bfdaca"/>`;

const tread='M43 82l4-10h18l4 10v234l-4 10H47l-4-10z';
const wheels=repeat(3,i=>`<g transform="translate(0 ${i*76})">
  <path d="M43 102h-4v24h4m0 9h-4v24h4" fill="#486453" stroke="#93ada0"/>
  <path d="M68 98h10v65H68z" fill="#29453a" stroke="#a4b89e"/>
  <path d="M70 100h5v12h-5zm0 49h5v12h-5z" fill="url(#bpt-olive)"/>
  <path d="M71 121h4v18h-4z" fill="#c9d0aa"/>
</g>`);
const bow='M78 127V82l10-12h104l10 12v45l-8 7H86z';
const armor=`<path d="M80 89h120M80 100h120" stroke="#3e5336" stroke-width="2"/>
  <path d="M80 90h120M80 101h120" stroke="#b1c6a1"/>
  ${pair(`<path d="M88 72v13h12V72m-8 5v5h4v-5" fill="#43583b" stroke="#c6d1a7"/>
    <path d="M84 106h30l6 5v16H84z" fill="#3c5542" stroke="#bdcba2"/>
    <rect x="88" y="108" width="25" height="19" rx="8" fill="url(#bpt-olive)" stroke="#253b2f"/>
    <path d="M94 110h13v5H94zM91 124h18" stroke="#bcc9ab" fill="#192d25"/>
    <path d="M119 78h7l-5 6h-7z" fill="#304034"/>
    ${repeat(6,i=>`<circle cx="${85+i*8}" cy="95" r="1.5" fill="#2a3f2d"/>`)}`)}`;
const deck='M78 254l6-7h112l6 7v59l-6 6H84l-6-6z';
const engine=`<rect x="101" y="252" width="78" height="62" rx="3" fill="#162b25" stroke="#a8bf9e"/>
  ${repeat(10,i=>`<path d="M105 ${256+i*5.7}h70v3h-70z" fill="#567259" stroke="#8aa479" stroke-width=".7"/>`)}
  <path d="M137 252h6v62h-6z" stroke="#2e4533" fill="#96a273"/>
  ${pair(`<circle cx="90" cy="263" r="7" fill="#314e38" stroke="#c2caa3"/>
    <path d="M86 263h8M86 305h8" stroke="#bdc89f" stroke-width="3"/>
    <path d="M85 276h11v20H85z" fill="#4a6245" stroke="#344b39"/>
    <path d="M88 279v14m4-14v14" stroke="#a6b78f"/>`)}`;

const turret=`<circle cx="140" cy="186" r="59" stroke="#1b3027" stroke-width="8" fill="#516b49"/>
  <circle cx="140" cy="183" r="58" fill="none" stroke="#adcbaf" stroke-width="2" stroke-dasharray="5 3"/>
  <path d="M97 155q8-21 43-21t43 21q18 27 0 61l-6 18-10 6h-54l-10-6-6-18q-18-34 0-61Z" fill="#364f39" stroke="#c1d1ac" stroke-width="2"/>
  <path d="M99 157q9-18 41-18t41 18q16 26-1 54l-8 18-8 5h-48l-8-5-8-18q-17-30-1-54Z" stroke="#263e30" fill="url(#bpt-olive)"/>
  ${pair('<path d="M96 176q4-17 13-22M109 222l5 6h14" stroke="#b4c699" stroke-width="2" fill="none"/>')}
  <circle cx="140" cy="177" r="22" fill="none" stroke="#eff0cf" stroke-width="1.5" stroke-dasharray="30 4.56"/>
  <path d="M140 158l4.4 13.5h14.2l-11.5 8.3 4.4 13.6-11.5-8.4-11.5 8.4 4.4-13.6-11.5-8.3h14.2z" fill="#f8f6d7"/>
  <g stroke="#253f30" stroke-width="2">
    <circle cx="164" cy="207" r="16" fill="#b8c297"/><circle cx="164" cy="207" r="13" stroke-width="4" stroke-dasharray="8 2.2" fill="#586e4c"/>
    <circle cx="164" cy="207" r="9" fill="url(#bpt-olive)"/><path d="M163 202h6v8h-6z" fill="#c7d0a5"/>
    <ellipse cx="115" cy="205" rx="11" ry="14" fill="url(#bpt-olive)"/>
    <path d="M105 204h20m-14-6h7m18 8h6v12h-6z" fill="#c1c89b"/>
  </g>`;

// Give the two narrow barrels separate, generous click targets above the bow.
const cannon='M134 13h12v9h-1v53h2v31h4v15h14l6 5v20l-9 5h-44l-9-5v-20l6-5h14v-15h4V75h2V22h-1z';
const mantlet=`<rect x="121" y="6" width="36" height="117" fill="transparent"/>
  <g fill="url(#bpt-barrel)" stroke="#273a2e" stroke-width="1.5">
    <path d="M135 14h10v117h-10zM134 13h12v9h-12zM133 75h14v37h-14zM129 106h22v28h-22z"/>
    <path d="M109 126l6-5h50l6 5v20l-9 5h-44l-9-5z" fill="url(#bpt-olive)"/>
    <path d="M126 119h28v27h-28z"/>
    <path d="M114 130h7v6h-7zm45 0h7v6h-7z" fill="#1f342e"/>
  </g>`;
const mg='M171 47h6v23a12 12 0 1 1-6 0z';
const jacket=`<rect x="158" y="39" width="36" height="57" fill="transparent"/>
  <circle cx="174" cy="81.5" r="11" stroke="#1e332f" stroke-width="2" fill="url(#bpt-olive)"/>
  <circle cx="174" cy="81.5" r="7" fill="#20352e" stroke="#a9bf9e"/>
  <path d="M171 47h6v37h-6z" fill="url(#bpt-barrel)" stroke="#243f30"/>
  <path d="M171 50h6M172 75h4" stroke="#172620" stroke-width="2"/>
  <path d="M174 53v19" stroke="#243332" stroke-dasharray="2 2" stroke-width="3"/>`;

export function blueprint(states,selected){
  function zone(id,path,details,fill='url(#bpt-olive)'){
    const {state='intact',variant='stock'}=states[id]||{},active=id===selected;
    const color=state==='broken'?'#ff7765':state==='worn'?'#ff9f47':variant==='plus'?'#7dffd0':'#b4d7c7';
    const tint=state==='intact'&&variant==='stock' ? .05 : .32;
    return `<g data-task="select-${id}" pointer-events="all" cursor="pointer">
      <path d="${path}" fill="${fill}"/>
      ${details}
      <path d="${path}" stroke="${color}" stroke-width="1.5" fill="${color}" fill-opacity="${tint}"/>
      ${active?`<path d="${path}" fill="#ffd074" fill-opacity=".1" stroke="#ffd074" stroke-opacity=".25" stroke-width="8"/><path d="${path}" fill="none" stroke="#ffd074" stroke-width="3"/>`:''}
    </g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 352" fill="none" stroke-linejoin="round" pointer-events="none">
    ${defs}${grid}
    <path d="M47 83l7-7h176l8 7v243l-7 7H54l-7-7z" fill="#04110f" opacity=".54"/>
    <path d="M69 82l18-17h106l18 17v233l-14 13H83l-14-13z" fill="#425c43" stroke="#afc7a3"/>
    ${pair('<path d="M82 141v96m5-87v62" stroke="#243c2f" stroke-width="3"/><path d="M88 320v9h14v-9m-10 2v4h6v-4" fill="#85946c" stroke="#243c2f"/>')}
    ${zone('left',tread,wheels,'url(#bpt-track)')}
    <g transform="translate(280 0) scale(-1 1)">${zone('right',tread,wheels,'url(#bpt-track)')}</g>
    ${zone('armor',bow,armor)}${zone('engine',deck,engine)}
    ${turret}
    ${zone('barrel',cannon,mantlet)}
    ${zone('mg',mg,jacket)}
  </svg>`;
}
