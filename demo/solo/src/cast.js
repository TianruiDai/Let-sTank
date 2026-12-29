// Only these short IDs are accepted in local settings or a room.
export const cast=Object.freeze([
  {id:'player',label:'祀',look:'原装',credit:'PMX'},
  {id:'ceobe',label:'小刻',look:'Sugar Rush',credit:'Ceobe'},
  {id:'tide',label:'小刻',look:'Champagne Tide',credit:'tide'},
  {id:'kokoro',label:'心',look:'Casual Denim Dress',credit:'kokoro'},
  {id:'miyabi',label:'星见雅',look:'JK Uniform',credit:'miyabi'}
]);
export const member=id=>cast.find(c=>c.id===id);
export const handId=id=>id==='player'||!member(id)?'hands':id+'Hands';
export const artPrefix=id=>id==='player'?'':id+'-';
