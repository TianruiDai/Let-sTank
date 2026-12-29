// Local PMX profiles. Export one fixed outfit, without wardrobe switches.
// Optional character portraits share a subset of Ceobe's semantic M slots.
const ceobeFace=Array.from({length:40},(_,i)=>i);
const ceobe={
  title:'Ceobe',bones:777,scale:.087,face:ceobeFace,
  credit:'鹰角网络 · 明日方舟：终末地 小刻 / 茶叶味香皂 | SugarRush EnteleJiang | 新杨XIYAG、死夢めぐり | PMX 绿豆qwq',
  textures:['Face','Eyes','Skin','Tights','Hair','Fur','FurLining','Uniform','Gloves','Lens'],
  isolated:{14:'Jacket',21:'Trim'},
  sizes:[768,512,1536,1024,1024,384,384,2048,1024,256],
  reduce:{Skin:13000,Tights:7400,Hair:15000,Jacket:9800,Uniform:35400,Gloves:7600,Trim:3000}
};
const tide={
  title:'Tide',bones:777,scale:.087,face:ceobeFace,
  credit:'鹰角网络 · 明日方舟：终末地 小刻 / 茶叶味香皂 | Champagne Tide, AzNxde / Kay | PMX 绿豆qwq',
  textures:['Face','Eyes','Hair','Fur','UniformA','UniformB','UniformC','FlowerA','FlowerB','Veil','Wrap'],
  isolated:{8:'Legs',9:'Skin',10:'Torso',12:'SwimB',13:'SwimA',14:'SwimB',15:'SwimC',16:'SwimA',17:'SwimB',27:'CuffA',28:'CuffB',37:'Hat'},
  sizes:[768,512,1024,512,1024,1280,1024,384,384,1024,512],
  cutout:[9],
  reduce:{Skin:12000,Hair:10600,Legs:10800,Torso:11200}
};
const kokoro={
  title:'Kokoro',bones:876,scale:.083,
  credit:'广州库洛科技有限公司 · 鸣潮 心 / 白泽 | Casual Denim Dress, Marmarmar | PMX 绿豆qwq',
  textures:{0:'Face',2:'Nose',4:'Eyes',5:'Highlights',6:'Bangs',8:'BangsHi',10:'Hair',11:'HairHi',12:'Ears',13:'Skin',15:'Fur',17:'Tufts',18:'Legs',19:'Dress'},
  isolated:{17:'Trim',21:'Nails',29:'Accessories'},skip:[23],
  sizes:{0:1024,2:256,4:768,5:384,6:1024,8:512,10:1024,11:512,12:768,13:1280,15:1024,17:256,18:1024,19:1536},
  cutout:[2,5,8,11,15,17],
  face:{0:27,1:30,2:34,7:39,8:51,9:42,10:54,14:81,16:84,20:89,21:86,24:[95,96],26:[97,98],29:[95,96],30:[93,94],33:0,34:3,35:6,36:12,37:15},
  reduce:{Dress:23100,Accessories:5800,Legs:11200,Bangs:6200,Hair:7200,Fur:4700}
};
const miyabi={
  title:'Miyabi',bones:436,scale:.093,
  credit:'miHoYo · 绝区零 星见雅 / 观海子 | JKUniform, Arca.live #154362373 | PMX 绿豆qwq',
  textures:{0:'Face',9:'Hair',10:'Jacket'},isolated:{13:'Skin',7:'Glint'},
  sizes:{0:1536,9:2048,10:1536},
  face:{0:0,1:3,2:4,7:6,8:12,9:11,14:17,16:19,20:35,21:27,24:24,26:34,29:34,30:35,33:46,34:47,35:49,36:48,37:50},
  reduce:{}
};
export const profiles={ceobe,tide,kokoro,miyabi};

// These two rigs have a different shoulder, leg and finger ordering.
// Never derive the armature from the order in which meshes were loaded.
export function mapExtraRig(id,bones,assign){
  const kokoro=id==='kokoro';
  assign(2,[2]);
  assign(kokoro?17:5,kokoro?[13,21,14,15,23,16,17]:[13,14,15,23,16,17]);
  assign(kokoro?117:18,[24,34,39,40]);
  assign(kokoro?112:23,[44,54,59,60]);
  assign(kokoro?868:377,[67,68,69,70,63,64,65,66]);
  for(let s=0;s<2;s++){
    const src=kokoro?(s===0?75:39):(s===0?61:93),off=s*48;
    assign(src,[71,72,73,74,75,76,77,78,81,82,83,84,85,90,92].map(x=>x+off));
    if(kokoro)assign(src+15,[91+off]);
    for(let finger=0;finger<5;finger++){
      const m=95+off+finger*4;
      if(kokoro)assign(src+16+finger*4,[m,m+1,m+2,m+3]);
      else{
        const f=src+15+finger*3;
        assign(f,[m,m+1,m+2]);
        // Miyabi has three phalanges but no terminal markers. Keep the
        // original three skin joints and extrapolate an unweighted end.
        const end=bones[f+2],mid=bones[f+1];
        assign(bones.length,[m+3]);
        bones.push({name:end.name+'先',parentIndex:f+2,position:end.position.map((x,i)=>x+.85*(x-mid.position[i]))});
      }
    }
  }
}
