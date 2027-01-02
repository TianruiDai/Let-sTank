// Southern 314 m of King's Avenue. All approaches rejoin north of the old
// toll house. The centre is shell-gated, the two long ways around are free.
export function city(b){
  const lanes=[],reserved=[];
  function road(width,points){
    b.road(width,points);
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z;
      lanes.push({x,z,dx,dz,len:dx*dx+dz*dz,r:width/2});
    }
  }
  function space(x,z,r){
    for(const a of lanes){
      const u=x-a.x,v=z-a.z,t=Math.max(0,Math.min(1,(u*a.dx+v*a.dz)/a.len));
      if((u-t*a.dx)**2+(v-t*a.dz)**2<(r+a.r)**2)return false;
    }
    return !reserved.some(p=>(x-p.x)**2+(z-p.z)**2<(r+p.r)**2);
  }
  function add(kind,x,z,a=0,role=''){
    b.site(kind,x,z,a,role);
    reserved.push({x,z,r:({tank:3.4,house:4,truck:3.2,tower:2.2,wall:1.7,tent:3.3,sandbags:1.7,wire:1.8,flak:1.9})[kind]||1});
  }
  // A straight sightline ends at the barricade. The inner ring lets a scout
  // walk around the emplacement before committing the tank to a flank.
  road(14,[[0,456],[0,330]]);
  road(9,[[0,330],[0,226]]);
  road(12,[[0,226],[0,150]]);
  road(10,[[0,330],[-73,330],[-90,301],[-90,269],[-57,238],[0,226]]);
  road(10,[[0,309],[56,309],[84,287],[84,253],[47,218],[0,203]]);
  road(8,[[-90,301],[-44,301],[-29,286],[-29,253],[-57,238]]);
  road(8,[[84,253],[42,253],[26,270],[26,309]]);
  road(12,[[0,392],[-94,392],[-144,367],[-191,367],[-226,336],[-226,303],[-261,270],
    [-291,235],[-291,210],[-248,173],[-248,150]]);
  road(10,[[-90,301],[-126,301],[-167,322],[-226,303]]);
  road(9,[[-226,336],[-304,336],[-353,302],[-353,268],[-291,235]]);
  road(7,[[-144,367],[-144,410],[-172,434],[-251,434],[-304,385],[-304,336]]);
  road(9,[[-291,210],[-215,210],[-166,242],[-90,269]]);
  road(12,[[0,362],[61,362],[103,394],[171,394],[198,381],[231,333],[231,282],
    [264,242],[264,216],[240,179],[240,150]]);
  road(10,[[84,287],[122,287],[168,316],[231,333]]);
  road(8,[[231,333],[282,356],[332,337],[355,295],[341,253],[264,242]]);
  road(7,[[171,394],[212,436],[267,436],[332,398],[332,337]]);
  road(10,[[84,253],[143,217],[197,217],[240,179]]);
  road(8,[[-90,269],[-135,218],[-135,191],[-101,178],[-44,203],[0,203]]);
  road(7,[[0,430],[58,430],[103,394]]);
  road(7,[[-94,392],[-73,355],[-73,330]]);

  b.place(0,430,'铸钟厂');
  b.place(0,275,'北门关卡');
  b.place(-320,308,'西山修理厂');
  b.place(164,399,'梨园村');
  b.place(-157,219,'石灰窑');
  b.place(340,291,'东岭高炮阵地');
  b.signal(-14,375,'总邮局','北门以主炮破墙。西线修理厂藏有残车，东线梨园后有第二座电台。',187);
  b.signal(254,258,'东郊气象站','沿北坡下行出城。东岭有高射炮，西南梨园可搜残车。',205);
  reserved.push({x:-14,z:375,r:4},{x:254,z:258,r:4});
  for(const h of [
    [-43,421,31,23,-2.1],[-75,305,54,70,4],[41,242,32,32,-2.4],
    [-227,393,71,50,15],[-330,296,44,56,-6],[-374,220,85,89,19],
    [-181,266,39,41,10],[-141,178,74,49,-4],[118,349,39,55,6],
    [242,421,51,41,-4],[299,286,62,63,12],[357,199,54,39,17],[119,195,45,41,-6]
  ])b.hill(...h);

  // Salvage: a sheltered workshop pit, a split convoy, a quarry and an orchard.
  for(const [x,z,a] of [[-26,405,20],[-313,314,39],[-338,291,-8],[-152,228,56],[164,407,72]])
    add('tank',x,z,a,'wreck');
  add('tank',-11,217,6,'heavy');
  add('tank',-232,277,49,'medium');
  add('tank',244,316,-31,'light');
  for(const [x,z,a,role] of [
    [-12,285,28,'rifle'],[9,258,-8,'gunner'],[-11,242,-6,'sniper'],
    [-56,309,94,'rifle'],[-67,254,12,'gunner'],[50,298,-26,'rifle'],[73,271,-28,'gunner'],
    [-184,357,78,'rifle'],[-193,355,73,'rifle'],[-314,317,96,'gunner'],[-327,330,76,'rifle'],
    [-274,238,12,'sniper'],[-137,232,68,'rifle'],[163,383,-63,'rifle'],[177,380,-68,'gunner'],
    [211,316,12,'rifle'],[248,271,26,'rifle'],[324,278,22,'gunner'],[311,270,26,'rifle'],
    [155,204,-34,'sniper']
  ])add('soldier',x,z,a,role);

  b.barrier(0,275,0);
  for(const s of [-1,1]){
    for(const z of [268.6,275,281.4])add('house',7.8*s,z,90*s);
    add('tower',14*s,275);
    add('tower',15.9*s,413);
    add('tower',20*s,354);
  }
  // Hand-placed fire positions and courtyard props. Wrecks have a free side
  // for a crew member to approach without stepping back into traffic.
  for(const [kind,pts] of Object.entries({
    truck:[[-36,405,4],[16,446,175],[-315,300,28],[-198,343,67],[148,406,55],[333,268,79]],
    tent:[[-332,302,0],[-324,311,0],[-182,347,3],[311,283,17],[305,279,14],[160,375,7]],
    flak:[[319,277],[317,267],[-158,216]],
    tower:[[-20,370],[-305,307],[-163,223],[-166,228],[269,260],[336,301],[122,305]],
    crate:[[-32,409],[-33.5,409],[-32,410.5],[-33,418],[-20,414],[17,441],[16,439],[-18,381],
      [-313,306],[-311,307],[-326,303],[-328,303],[155,409],[157,409],[314,274],[313,276],[267,267]],
    drum:[[-29,413],[-30,413],[-29.5,414],[-328,305],[-327,305],[156,411],[154.5,411],[330,271]],
    sandbags:[[-14,288,-18],[9,260],[12.3,260],[-58,310,26],[-66,256,34],[49,301],[71,271,81],
      [-184,359,-12],[-309,320,80],[-274,241,17],[161,383,77],[175,380,67],[211,318],
      [249,273,23],[323,281,14],[311,273,12]],
    wire:[[318,285,30],[322,287,28],[-325,341,32],[-329,339,28],[-16,290,41]],
    wall:[[-36,414],[-39.3,414],[-41,412,90],[-41,408.7,90],[-41,405.4,90],
      [-149,221,15],[-146,222,15],[259,268],[262.3,268],[265.6,268]]
  }))for(const p of pts)add(kind,...p);

  // Side cover for each armoured watch, outside both traffic lanes.
  add('house',-21,220,-36);add('truck',-223,282,7);add('house',243,325,-36);

  // Rows of terraced houses frame the avenues. Gaps serve as foot passages.
  function row(x,z,n,angle=0,step=6.45){
    const t=angle*Math.PI/180;
    for(let i=0;i<n;i++){
      const u=+(x+step*i*Math.cos(t)).toFixed(2),v=+(z+step*i*Math.sin(t)).toFixed(2);
      if(!space(u,v,3.15))continue;
      add('house',u,v,angle);
      reserved[reserved.length-1].r=3.2;
    }
  }
  for(const side of [-1,1]){
    row(11.3*side,401,9,90);row(11.6*side,339,8,90);
    row(9*side,291,6,90);row(10*side,229,5,90);
    row(21*side,330,8,90);row(25*side,386,9,90);
  }
  for(const r of [
    [-77,384,9],[-71,400,5],[-70,340,7],[-71,322,8],[-51,292,3],
    [-80,271,6,90],[-98,278,6,90],[-54,261,5],[-56,246,6],[-37,269,4,90],
    [33,354,6],[29,371,6],[32,318,7],[39,300,4],[44,245,5],[33,267,6,90],
    [94,244,6,90],[41,423,6],[17,439,6],[-80,414,6],[0,193,8],
    [-123,395,4],[-173,381,4],[-192,421,3],[-338,327,3],
    [-298,317,5,0,8],[-309,281,4,90,8],[-149,200,4],[-122,215,3],
    [131,383,4],[152,366,4],[124,406,4],[192,438,3],[218,304,3,90],
    [204,259,4],[284,244,4],[307,345,3],[312,364,4],[251,422,3]
  ])row(...r);

  let seed=733;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function dress(model,x,z,a,k,r){
    if(!space(x,z,r))return;
    b.detail(model,x,z,a,k);reserved.push({x,z,r});
  }
  for(const [x,z] of [[-54,373],[44,393],[-264,325],[103,309],[-124,211],[285,212]])
    dress('ruin_spire',x,z,90*Math.floor(rnd()*4),.76,6);
  for(const [x,z] of [[-43,421],[-323,304],[-151,222],[169,407],[300,296],[-259,310],[54,284],[61,399],[-58,265]]){
    for(let i=0;i<16;i++){
      const model=['wreck_heap','shell_crater','dead_ash','dead_oak'][i%4];
      dress(model,x+rnd()*62-31,z+rnd()*54-27,360*rnd(),.65+rnd()*.5,i%4<2?2.4:1.6);
    }
  }
  function tree(x,z,h){
    if(x<-393||x>393||z<158||z>456||!space(x,z,2.4))return;
    b.tree(+x.toFixed(2),+z.toFixed(2),+h.toFixed(2));reserved.push({x,z,r:2.4});
  }
  // Old pear rows and the copses on the two crests stay clear of sightlines
  // to the radio yard and the two eastern road forks.
  for(let j=0;j<6;j++)for(let i=0;i<8;i++)tree(183+7*i,407+7*j-2*i,5+rnd()*2);
  for(const [x,z,rx,rz,n] of [
    [-235,388,55,37,37],[-366,193,34,44,27],[-346,399,49,70,30],[-170,277,44,28,28],
    [-72,190,49,21,19],[107,346,35,41,26],[276,394,44,41,24],[339,202,50,40,36],[172,263,38,29,23]
  ])for(let i=0;i<n;i++){
    const a=rnd()*Math.PI*2,d=Math.sqrt(rnd());
    tree(x+Math.cos(a)*d*rx,z+Math.sin(a)*d*rz,6+rnd()*7);
  }

  // A fragment of the foundry gate, an abandoned lorry and two failed
  // street defences. The central 7.3 m, the tram poles and both crossings
  // stay clear. Keep the footpath at z=400 open to the repair pit.
  for(const [kind,pts] of Object.entries({
    wall:[[-6.4,417,4],[-7.83,415.21,90],[6.18,404.5,-11],[7.76,402.84,90],
      [6.52,386.6,6],[-6.37,385,-5],[-7.92,383.0,90],
      [6.2,373,7],[7.83,370.9,90],[-6.82,365,10],[-8.36,363.28,90],
      [6.6,348,4],[7.98,345.97,90],[-6.64,339,14]],
    truck:[[6.12,410,-14],[-6.2,357,169]],
    sandbags:[[-5.88,409,-18],[5.81,414,9],[-5.77,378,16],[6.9,340,-17]],
    crate:[[-6.44,414.2,6],[-5.08,415.28,-8],[6.86,416,-9],[6.35,375,7],[-7.46,360.91,12]]
  }))for(const p of pts)add(kind,...p);
  // Low splinters fan out into the carriageway from the damaged corners.
  // Larger fragments are solid, shell-destructible sites above.
  for(const [x,z,a,k] of [[-6.19,417.8,2,.96],[-4.52,416.4,83,.6],[-7.43,412,87,.54],
    [6.48,405.49,167,.92],[7.86,419,92,.66],[5.2,403.72,14,.61],[-7.2,407.8,-12,.64],
    [6.45,387.44,-2,.92],[-6.9,386.09,9,.72],[6.12,372,21,.86],[-6.04,366,12,.78],
    [-5.96,353,149,.93],[6.95,347.16,174,.8],[-7.11,340.16,-11,.96]])
    b.detail('wreck_heap',x,z,a,k);
  for(const [x,z,k] of [[4.97,420.22,.86],[-4.17,412,.56],[-4.12,404.34,.81],
    [5.27,384.67,.68],[-4.95,369.91,1.1],[5.09,351.12,.8]])
    b.detail('shell_crater',x,z,z*13,k);

  // Broken terraces and service lanes. A gap between runs is an alley;
  // each house is its own damageable facade, including the back street.
  for(const r of [
    [-82,382,7],[-76,401.5,6],[-44,382,5],[-69,350,4],
    [33,352,4],[59,372,5],[53,406,3],[79,391,4],
    [-51,317.5,4],[-78,290,3],[-16,254,4,90],[18,230,3,90],
    [37,295,4],[62,261,3,90],[95,265,3,90],[-109,274,3,90],
    [-178,356,4],[-238,317,4,90],[-276,346,4],
    [-280,217,4],[-184,223,3],[184,371,3],[154,417,3],
    [219,278,3,90],[243,291,4,90],[277,216,3,90],[290,346,3]
  ])row(...r);

  // A short section of street wall opens onto a bombed lot. Place returns
  // on alternate corners, leaving the gap beside it available to infantry.
  for(const [x,z,a,side] of [
    [-88,382,0,1],[-51,381,0,-1],[-45,402,0,1],[-20,384,0,1],
    [-30,374,90,-1],[-14,318,90,1],[14,324,90,-1],[13,392,90,1],
    [38,391,90,1],[52,349,0,-1],[73,370,0,1],[28,420,0,-1],
    [-61,313,0,-1],[-42,276,90,1],[-99,260,90,-1],[-112,310,0,1],
    [48,263,0,1],[68,281,90,1],[95,278,90,-1],[37,235,0,-1],
    [-153,378,0,1],[-189,347,0,-1],[-236,310,90,1],[-280,343,0,1],
    [-297,301,90,-1],[-277,217,0,1],[-181,222,0,-1],[-150,209,0,-1],
    [156,376,0,1],[182,368,90,1],[151,416,0,-1],[222,294,90,-1],
    [241,273,90,1],[278,237,0,-1],[310,288,0,1],[325,328,0,1]
  ]){
    const u=a?0:1,v=a?-1:0,panels=[];
    for(const [dx,dz,turn] of [[0,0,0],[3.25,0,0],[-1.89,1.42*side,90]]){
      const px=x+dx*u-dz*v,pz=z+dx*v+dz*u;
      if(space(px,pz,1.6)){
        panels.push([px,pz,a+turn]);
        if(!dx) b.detail('wreck_heap',px-v*side,pz+u*side,a+12,.74);
      }
    }
    for(const p of panels)add('wall',...p);
  }

  // Infill on the tram avenue. Set the two original stacks back from the
  // frontage and keep the service cut at z=400 clear for the salvage walk.
  for(const s of [-1,1])add('house',11.3*s,413.9,s*90);
  for(const [x,z,a] of [[-6.3,421.25,2],[6.42,396.8,-5],[-6.45,371.4,7]])
    add('tower',x,z,a);

  // The shop fronts back onto narrow courts. Short returns frame the side
  // streets without blocking the tram line, breeches or side-yard entrances.
  for(const r of [
    [-52,443,5],[-57,432,4],[-70,422,5],[-70,411,4],
    [-43,390,3,90],[-33,425,4,90],[-17,424,5,90],
    [16,419,5],[31,414,4],[17,386,4],[19,404,3,90],
    [37,380,6],[17,453,5],[54,440,5],[64,413,4],
    [-66,366,6],[-49,358,5],[-39,370,4],[-59,338,4,90],
    [-23,314,4,90],[-11.5,294,5,90],[11.5,286,6,90],
    [10.7,242,4,90],[-10.2,235,4,90],[16,202,4,90],
    [-44,251,5,90],[-79,278,4],[-80,308,4],[65,263,5,90],
    [45,276,4],[34,311,4,90],[-105,341,4],[-106,366,4]
  ])row(...r);

  // The foundry approach, kiln district and pear-market outbuildings.
  // Keep a yard between neighbouring clusters and preserve orchard trees.
  for(const r of [
    [-188,378,5],[-167,328,5],[-209,312,4],[-289,321,5],[-287,353,4],
    [-362,274,5,90],[-323,243,4],[-276,222,4],[-248,196,5],
    [-186,246,4],[-127,242,4],[-110,228,4],[-126,188,4],
    [115,377,4],[131,410,4],[192,394,4],[214,340,5,90],
    [239,291,5,90],[277,324,5],[294,322,4],[315,358,4],
    [266,257,4],[244,241,4],[184,228,4],[103,284,4,90],
    [110,243,4],[66,236,3],[79,300,4]
  ])row(...r);
}
