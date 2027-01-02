// One compact wardrobe for the room, in-game mesh and first-person feathers.
// Only validated choice numbers cross the crew link.
export const birdColors=Object.freeze([0xfff8e7,0xffcc42,0x51c39a,0x52b7ef,0xbb91ef,0xff9ba9,0x395170,0x98cd51,0xfa8c40,0x6866c9]);
const limits={color:birdColors.length,eyes:4,hat:5,outfit:4};
export function normalizeBird(input){
  const bird={};
  for(const key of Object.keys(limits)){
    const value=input?.[key];
    bird[key]=Number.isInteger(value)&&value>=0&&value<limits[key]?value:0;
  }
  return bird;
}
export const birdName=name=>Array.from(String(name||'').replace(/[^\p{L}\p{N}_ -]/gu,'').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,12).join('');
const key='northbank.goose.1';
let saved;
try{saved=globalThis.window?.swiftControls?.bird||JSON.parse(localStorage.getItem(key));}catch{}
let bird=normalizeBird(saved),name=birdName(saved?.name);
export const getBird=()=>bird;
export const getBirdName=()=>name||'白羽';
export function setBird(profile,nickname=name){
  bird=normalizeBird(profile);name=birdName(nickname)||'白羽';
  try{localStorage.setItem(key,JSON.stringify({...bird,name}));}catch{}
}
