import {cabinParts} from './refit.js';
import {press,repaint,ink,navy,blue,aqua,mint,snow,white,pink,rose,blush,gold,sun,pi,half,sides} from './swiftParts.js';

// A cat wearing flight goggles and a scarf. The same mould is used on
// the radio and the larger charm hanging under the turret's wiring loom.
function mascot(p){
  const {stamp,block,plate,cap,star}=p;
  const cut=(c,outline,z,d=.025)=>stamp(c,outline,z,d,.008);
  const ears=[[-.84,-.19],[-.81,.16],[-.865,.75],[-.33,.513],[.33,.513],[.865,.75],[.81,.16],[.84,-.19],[.71,-.485],[.43,-.667],[0,-.722],[-.43,-.667],[-.71,-.485]];
  cut(navy,ears,-.08,.141);
  cut(white,ears.map(([x,y])=>[x*.917,y*.9]),.068,.062);
  for(const s of sides){
    cut(blush,[[.522*s,.436],[.733*s,.566],[.716*s,.299]],.145);
    cap(ink,s*.289,-.126,.165,.098,.06,16);
    cap(white,s*.262,-.077,.199,.035,.021,10);
    plate(pink,s*.547,-.267,.149,.166,.065,.036,.028);
    for(const i of sides)block(navy,s*.761,-.132+i*.062,.158,.271,.024,.044,0,0,.147*i*s);
    cap(ink,s*.283,.333,.159,.26,.084,20);
    cap(gold,s*.283,.333,.209,.209,.06,20);
    cap(blue,s*.283,.333,.244,.17,.027,20);
    block(white,s*.283-.027,.362,.261,.047,.185,.026,0,0,-.7);
    block(navy,s*.071,-.263,.17,.16,.053,.053,0,0,-.36*s);
  }
  cap(rose,0,-.163,.172,.047,.04,6);
  plate(pink,0,-.71,.07,.866,.193,.069,.079);
  cut(rose,[[-.34,-.676],[-.903,-.804],[-.659,-.866],[-.734,-1.119],[-.247,-.749]],.079);
  star(gold,-.29,-.704,.15,.163,5);
}

function lining(p){
  const {at,cap,bar,star,plate,block}=p;
  // Keep each enamel tile tangent to the cast wall. Stop at the flat radio
  // recess. The whole band revolves with the basket, including the hanger.
  const a=Math.asin(.65/1.28),step=(2*pi-2*a)/25;
  for(let j=0;j<25;j++){
    const angle=a+(j+.5)*step;
    at(1.258*Math.sin(angle),1.453,1.258*Math.cos(angle),pi+angle);
    block(aqua,0,0,0,.266,.069,.019);
    block(pink,0,.064,.002,.265,.019,.016);
    if(j%3===0){
      plate(ink,0,.022,.013,.073,.117,.016,.022);
      star(gold,0,.024,.032,.031);
    }
    block(mint,0,.405,.041,.268,.017,.033);
  }
  const yaw=3.963,hang=(r,y,scale=1)=>at(r*Math.sin(yaw),y,r*Math.cos(yaw),pi+yaw,0,-.091,scale);
  hang(1.231,1.61);
  for(const s of sides){
    bar(navy,.005,[.065*s,.042,.027],[.108*s,.188,-.002]);
    cap(gold,.107*s,.189,.015,.017,.029,8);
    star(s===1?gold:pink,.179*s,.039,.021,.036);
    star(aqua,.251*s,-.012,.043,.019);
  }
  hang(1.203,1.617,.124);mascot(p);
  // Direction marks sit on the raised lip, outside the walkable floor.
  at(0,.051,0,0,-half);
  for(let i=0;i<8;i++){
    const angle=i*pi/4;
    star(i%2?pink:snow,1.084*Math.sin(angle+.097),1.084*Math.cos(angle+.097),.002,.033);
  }
}

function bulkhead({at,plate,block,star,crest}){
  for(const s of sides){
    at(1.314*s,.91,-2.039,-half*s);
    plate(navy,0,0,.008,.369,.287,.012,.041);
    plate(blue,0,0,.023,.339,.26,.009,.031);
    crest(0,0,.036,.087);
    at(1.334*s,.898,-.6,-half*s);
    for(let i=0;i<3;i++){
      const x=s*(.06+.52*i);
      for(const k of sides)block(aqua,x+.146*k,-.093,.172,.113,.019,.015);
      star(i===1?pink:gold,x-.14,.019,.171,.046);
    }
    at(.625*s,1.104,-2.617);
    block(blue,0,-.142,-.014,.653,.043,.028);
    block(pink,0,-.142,.003,.613,.013,.009);
    for(const k of sides){
      plate(ink,k*.342,0,-.017,.037,.191,.029,.008);
      for(let j=-1;j<=1;j++)block(j?mint:pink,k*.342,j*.041,.013,.019,.016,.007);
    }
  }
}

function dashboard({plate,star,rim,block,cap,crest}){
  // The real dial textures, pointers, starter and vent levers remain above
  // the panel. Trim never traverses the moving ends of their axes.
  plate(navy,0,.213,.185,.921,.057,.022,.019,.006);
  block(aqua,0,.218,.211,.86,.009,.011);
  for(const s of sides){
    rim(ink,s*.215,0,.111,.158,.015,36);
    rim(s===1?pink:aqua,s*.215,0,.128,.151,.007,36);
    for(let i=0;i<3;i++)block(i?mint:pink,s*(.311-.054*i),.213,.22,.035,.033,.011,0,0,s*.31);
    for(const y of [-.176,.176])cap(gold,.672*s,y,.079,.011,.02,6);
  }
  crest(0,.214,.222,.049);
}

function breech({at,block,rim,star,plate}){
  rim(navy,0,0,-.034,.154,.012,32);
  rim(aqua,0,0,-.019,.148,.006,32);
  for(const s of sides){
    // Caps mount on the recoiling casting. The round travels through the
    // hollow centre, the visible ready lamp lies on its left at x=-.173.
    plate(navy,.174*s,.166,-.057,.061,.065,.019,.014);
    star(s===1?pink:gold,.174*s,.166,-.033,.027,5);
    block(pink,.201*s,-.047,-.045,.017,.102,.028);
    at(.255*s,.064,-.185,half*s);
    plate(snow,0,0,.001,.188,.151,.011,.027);
    for(const k of [-1,0,1])block(k?blue:pink,k*.056,0,.018,.029,.093,.009,0,0,-.298);
  }
}

function radio(p){
  const {at,plate,block,star,rim,cap}=p;
  rim(navy,-.659,0,.226,.224,.021,28);
  rim(pink,-.659,0,.246,.221,.009,28);
  cap(ink,-.659,0,.288,.082,.033,16);
  star(gold,-.659,0,.311,.07,5);
  for(const s of sides){
    plate(ink,.957*s,0,.17,.084,.372,.049,.024);
    for(let i=-1;i<=1;i++)block(i?mint:pink,.957*s,.097*i,.226,.057,.04,.019);
    block(aqua,0,.255*s,.213,1.751,.02,.015);
    for(const x of [-.829,.816])block(pink,x,.255*s,.224,.113,.02,.009);
  }
  // A weighted base keeps the figurine between the map and the periscope.
  plate(navy,-.305,.297,.033,.303,.058,.075,.014);
  block(aqua,-.305,.298,.113,.251,.012,.01);
  at(-.305,.421,.073,0,0,.088,.132);mascot(p);
}

function hatch({at,block,star}){
  at(0,-.108,0,0,half);
  for(let i=0;i<16;i++){
    const a=(i+.5)*pi/8;
    if(i%4===0)star(gold,.354*Math.sin(a),.354*Math.cos(a),0,.02);
    else block(i%2?mint:pink,.354*Math.sin(a),.354*Math.cos(a),0,.061,.011,.012,0,0,-a);
  }
}

function tray({plate,block,star}){
  for(const s of sides){
    plate(ink,.409*s,.325,.068,.112,.051,.009,.009);
    star(s>0?pink:gold,.409*s,.326,.079,.021);
    block(aqua,0,.325*s,.067,.667,.008,.006);
    block(pink,.486*s,0,.071,.013,.568,.009);
  }
}

// Use station keys, never traverse by child number. Their transforms are
// identical in the workshop and at runtime, including elevation and recoil.
const fittings={
  Castturretringandrevolvingplatform_0:lining,
  Hulldriversandenginebulkhead_0:bulkhead,
  Swiftinsignia_0:p=>p.crest(0,0,.029,.284),
  drive_3:dashboard,breech_0:breech,radio_0:radio,armory_0:tray,hatch_0:hatch
};
export function dressCabin(root){
  if(root.getObjectByName('swift.radio_0'))return;
  const parts=root.getObjectByName('Station_radio_0')?
    root.children.filter(o=>o.isMesh).map(o=>[o.name,o]):cabinParts(root);
  const paint=repaint();
  for(const [id,mesh] of parts){
    const key=id.slice('Station_'.length);
    // Keep the shell types, loose tools and fuel cans identical in hand.
    if(/^slot[0-3]_[12]$|^can[AB]_|^wrench_/.test(key))continue;
    paint(mesh);
    if(!Object.hasOwn(fittings,key))continue;
    const p=press(mesh,key,true);
    fittings[key](p);p.finish();
  }
}
