// Rain Swift 07. The same fittings mount on the playable pivots and on
// the assembled Blender model shown in the gallery and postcard.
import {press,repaint,ink,navy,blue,aqua,mint,snow,white,pink,rose,blush,gold,sun,pi,half,sides} from './swiftParts.js';
export {dressCabin} from './swiftCabin.js';

function shell(parent){
  const {at,block,bar,cap,plate,stamp,star,crest,finish}=press(parent,'body');
  // Sloped bow. The round MG socket at x=.54 and the tow lugs stay clear.
  at(-.118,1.426,-2.405,pi,-.79);
  plate(ink,0,0,-.009,1.01,.582,.028,.128,.008);
  plate(snow,0,0,.021,.964,.541,.014,.118,.006);
  plate(aqua,0,0,.038,.934,.228,.007,.041);
  crest(0,0,.047,.243);
  for(const s of sides){
    at(s*1.264,1.449,.48,s*half);
    // A split skirt flies above the upper run. No sheet crosses the repair
    // opening, so the two loose track ends can fall into the centre.
    const strip=(c,outline,z,d,b)=>stamp(c,outline.map(([x,y])=>[-s*x,y]),z,d,b);
    strip(navy,[[-2.84,-.16],[-2.43,.152],[-1.24,.152],[-.98,-.15]],-.068,.086,.012);
    strip(snow,[[-2.78,-.14],[-2.43,.13],[-1.31,.13],[-1.053,-.14]],.02,.031,.008);
    strip(pink,[[-2.59,-.11],[-2.43,-.006],[-1.335,.073],[-1.23,-.055]],.055,.011);
    strip(ink,[[.908,-.144],[1.1,.123],[1.73,.123],[1.907,-.144]],-.057,.1,.011);
    strip(mint,[[.965,-.128],[1.121,.095],[1.694,.095],[1.852,-.128]],.044,.041,.006);
    for(let i=0;i<4;i++)block(navy,-s*(1.164+i*.132),-.018,.094,.065,.157,.035,0,0,s*.51);
    // Unit number in cut enamel, legible from either flank.
    plate(ink,0,-.017,-.042,1.157,.316,.067,.073,.007);
    plate(blue,0,-.017,.03,1.099,.272,.022,.063);
    plate(navy,0,-.017,.054,1.069,.246,.012,.056);
    star(sun,-.317,-.028,.07,.081);
    plate(white,-.102,-.017,.069,.148,.191,.009,.028);
    plate(navy,-.102,-.017,.081,.063,.123,.009,.014);
    stamp(white,[[.011,.079],[.174,.079],[.174,.035],[.098,-.113],[.042,-.113],[.12,.037],[.011,.037]],.069,.012);
    for(let i=0;i<3;i++)block(i?pink:blush,.27+i*.064,-.017,.076,.038,.147,.02,0,0,-.34);
    // Continuous pinstriping on the folded edge of each fender.
    at(1.449*s,1.169,0,s*half);
    plate(ink,0,0,-.036,5.472,.116,.036,.043);
    plate(pink,0,0,.002,5.381,.078,.01,.031);
    block(white,0,.013,.015,5.27,.009,.006);
    for(let i=-3;i<=3;i++)plate(navy,i*.739,0,.014,.064,.1,.008,.011);
    // Hooded headlights. Spread the armoured brows out toward the shoulders.
    at(s*.98,1.426,-2.612,pi);
    const brow=(c,shape,z,d,b)=>stamp(c,shape.map(([x,y])=>[-s*x,y]),z,d,b);
    brow(ink,[[-.18,.069],[-.104,.212],[.178,.212],[.438,.021],[.355,-.035],[.056,.099]],-.217,.241,.012);
    brow(snow,[[-.165,.109],[-.092,.19],[.173,.19],[.391,.031],[.33,.007],[.051,.122]],.026,.024,.005);
    brow(pink,[[.106,.16],[.172,.16],[.347,.033],[.273,.058]],.057,.008);
    cap(navy,0,0,.005,.146,.092,16,.134);
    cap(gold,0,0,.055,.116,.026,16,.109);
    cap(white,0,0,.074,.1,.013,16,.087);
    for(const v of [-1,0,1])block(sun,0,.042*v,.084,.149-.022*Math.abs(v),.013,.009);
    at(s*1.184,1.078,-2.79,pi);
    plate(navy,0,0,-.056,.562,.209,.074,.042,.007);
    plate(snow,0,0,.019,.51,.173,.022,.027);
    for(let i=-1;i<=1;i++)block(i?pink:gold,i*.119,0,.048,.07,.174,.014,0,0,-.53*s);
    // Painted sprocket centers. The axle caps on the running wheels remain
    // behind the rotating nuts of the reinforced suspension.
    for(const z of [-2.26,2.26]){
      at(1.435*s,.777,z,s*half);
      cap(navy,0,0,-.018,.177,.029,14);
      cap(aqua,0,0,.002,.151,.021,14,.128);
      cap(ink,0,0,.018,.095,.021,12);
      star(gold,0,0,.03,.078,5);
    }
    for(const z of [-1.36,0,1.36])for(const dz of [-.346,.346]){
      at(1.431*s,.361,z+dz,s*half);
      cap(navy,0,0,-.017,.108,.025,12,.103);
      cap(pink,0,0,.001,.068,.012,10,.054);
      cap(sun,0,0,.011,.033,.013,6);
    }
    // The rear lamps and two angled grab rails frame the engine grilles.
    at(.84*s,1.45,2.765);
    plate(ink,0,0,-.078,.491,.136,.059,.028);
    for(let i=-1;i<=1;i++)plate(i?pink:blush,i*.143,0,-.016,.128,.085,.026,.012);
    bar(blue,.027,[-.166,.083,-.022],[.166,.083,-.022]);
  }
  finish();
}

function turret(parent){
  const {at,block,bar,cap,plate,stamp,star,crest,finish}=press(parent,'turret');
  for(const s of sides){
    // Two layered, upswept tailplanes rise from each turret cheek. The
    // pennant, stowage and opening commander cupola have separate mounts.
    at(1.014*s,.446,.098,s*half);
    const wing=(c,shape,z,d,b)=>stamp(c,shape.map(([x,y])=>[-x*s,y]),z,d,b);
    wing(ink,[[-.38,-.195],[-.356,.17],[-.232,.302],[.283,.332],[.583,.232],[.468,-.208],[.299,-.263],[-.227,-.263]],-.17,.2,.014);
    wing(snow,[[-.36,-.172],[-.336,.138],[-.206,.279],[.287,.304],[.529,.204],[.442,-.174],[.276,-.235],[-.197,-.235]],.037,.031,.01);
    // Swept fin with a separate lower vane and recessed vent. The panel
    // faces outwards on either side, while each tip points toward the rear.
    wing(navy,[[.136,.086],[.462,.347],[1.076,.706],[.947,.31],[.428,-.084]],-.051,.113,.012);
    wing(mint,[[.224,.113],[.45,.313],[1.023,.65],[.918,.346],[.456,.002]],.076,.025,.009);
    wing(white,[[.364,.242],[.515,.335],[.982,.614],[.93,.478],[.525,.234]],.108,.009);
    wing(pink,[[.408,.143],[.925,.474],[.888,.358],[.49,.084]],.106,.013);
    wing(navy,[[.248,-.179],[.42,.045],[.915,.209],[.801,.017],[.637,-.118]],-.01,.089,.008);
    wing(snow,[[.351,-.126],[.451,.011],[.864,.165],[.776,.045],[.615,-.089]],.086,.022);
    wing(gold,[[.674,-.005],[.839,.125],[.765,.044]],.111,.012);
    cap(navy,0,.015,.073,.297,.062,28,.27);
    cap(aqua,0,.015,.107,.255,.021,28);
    crest(0,.015,.122,.215);
    for(const x of [-.26,.26])cap(gold,x,-.158,.082,.023,.02,6);
    // Slanted cheek guards flanking the moving mantlet.
    at(s*.657,.449,-.835,pi-.60*s);
    plate(ink,0,0,-.157,.372,.496,.173,.069,.013);
    plate(mint,0,0,.025,.331,.451,.034,.073,.011);
    plate(white,0,.096,.069,.27,.191,.013,.045);
    star(pink,0,.097,.086,.084);
    for(let j=0;j<3;j++)block(navy,0,-.052-j*.045,.071,.207-j*.036,.024,.023);
  }
  at(0,.409,1.604);
  plate(ink,0,0,-.026,.889,.386,.043,.078);
  plate(mint,0,0,.021,.857,.331,.012,.054);
  crest(0,0,.037,.164);
  // Forked silk recognition pennant clamped to the aerial, furled in two
  // folds. Both faces are modelled so the emblem reads from either side.
  for(const s of sides){
    at(-.582+s*.009,2.18,1.024,s*half);
    const silk=(c,path,z)=>stamp(c,path.map(([x,y])=>[-s*x,y]),z,.008);
    silk(rose,[[0,-.133],[.261,-.084],[.733,-.257],[.56,-.029],[.824,.108],[.284,.241],[0,.201]],0);
    silk(pink,[[.011,-.11],[.27,-.062],[.68,-.218],[.524,-.023],[.774,.107],[.29,.216],[.011,.182]],.011);
    silk(white,[[.335,.165],[.723,.089],[.659,.058],[.379,.112]],.022);
    silk(gold,[[.362,-.052],[.601,-.15],[.557,-.085],[.374,-.011]],.022);
    star(white,-.194*s,.069,.025,.115,4,-.18*s);
  }
  at();
  bar(gold,.022,[-.577,2.049,1.012],[-.587,2.402,1.034],8);
  bar(gold,.03,[-.587,2.451,1.037],[-.587,2.507,1.04],8);
  finish();
}

function cannon(parent,long){
  const {at,cap,block,star,finish}=press(parent,long?'long':'cannon');
  // The muzzle brake, soot cuff at z=-2.24 and the bore are left exposed.
  at(0,0,0,pi);
  const r=long?.153:.134;
  cap(ink,0,0,1.487,r+.019,.577,16);
  cap(snow,0,0,1.497,r+.026,.527,16);
  for(const s of sides){
    cap(navy,0,0,1.489+s*.27,r+.039,.047,16);
    cap(gold,0,0,1.489+s*.238,r+.04,.021,16);
  }
  for(let j=0;j<2;j++)cap(pink,0,0,1.873+j*.104,r+.008,j?.029:.104,16);
  for(const s of sides){
    at((r+.028)*s,0,-1.49,s*half);
    star(navy,0,0,.002,.091,5);
    star(gold,0,0,.015,.069,5);
    for(const j of sides)block(pink,.148*j,0,.008,.042,.14,.012,0,0,-.21*s);
  }
  finish();
}

function hardware(hull,part){
  for(const [id,main,long] of [['Cannon',true,false],['LongGun',true,true],['BowGun',false,false],['HeavyMG',false,true]]){
    const parent=part(id);
    if(!parent)continue;
    if(main)cannon(parent,long);
    else{
      const {at,cap,finish}=press(parent,id);
      at(0,0,0,pi);
      cap(mint,0,0,.166,.098,.153,14,.091);
      cap(pink,0,0,.214,.1,.039,14);
      cap(gold,0,0,.246,.092,.013,14);
      if(!long)cap(blue,0,0,.764,.045,.043,12);
      finish();
    }
  }
  const armor=hull.getObjectByName('module.armor')?.children[0];
  if(armor){
    const {crest,finish}=press(armor,'armor');
    crest(-.138,0,.13,.255);finish();
  }
  for(const id of ['left','right','engine']){
    const mount=hull.getObjectByName('module.'+id);
    if(!mount)continue;
    const {at,cap,plate,star,block,finish}=press(mount,id);
    for(const s of sides){
      if(id==='engine'){
        at(.867*s,1.79,2.783,0,.704);
        block(pink,0,.151,0,.2,.051,.164);
        at(.867*s,1.16,2.99);
        plate(navy,0,0,-.052,.259,.346,.043,.041);
        star(gold,0,.034,0,.094);
        for(let i=0;i<2;i++)block(pink,0,-.084-.035*i,0,.167,.02,.018);
      }else{
        at(1.579,.966,s*2.232,half);
        plate(snow,0,0,-.028,.37,.203,.034,.036);
        star(pink,0,0,.012,.092,5);
        for(const d of sides)cap(gold,.131*d,0,.016,.018,.015,6);
      }
    }
    finish();
  }
}

export function equipSwift(model){
  const live=!!model.hull,hull=model.hull||model.getObjectByName('Hull');
  if(!hull||hull.getObjectByName('swift.body'))return;
  const part=id=>hull.getObjectByName(id);
  const tower=model.tower||part('Turret');
  const names={Cannon:'stock.barrel',LongGun:'module.barrel',BowGun:'stock.mg',HeavyMG:'module.mg'};
  const paint=repaint();
  hull.traverse(o=>{
    if(o.isMesh&&o.material.isMeshStandardMaterial&&!o.material.emissive?.getHex())paint(o);
  });
  model.hood?.traverse(paint);
  // A missing Blender library leaves the parametric hull and the original
  // suspended decal planes in place. Hide only those planes, never the AO.
  if(live)for(const root of [hull,tower,part('module.armor')?.children[0]])
    for(const o of root?.children||[])if(o.isMesh&&o.material.map&&o.material.transparent&&o.position.y===0)o.visible=false;
  shell(hull);turret(tower);hardware(hull,id=>part(live?names[id]:id));
}
