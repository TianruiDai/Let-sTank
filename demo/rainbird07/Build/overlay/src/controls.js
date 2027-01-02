// Physical bindings live on this client. Keep logical codes stable for the
// simulation and wire protocol, including the contextual controls below.
export const groups=[
  ['移动',{KeyW:'前进',KeyS:'后退',KeyA:'向左',KeyD:'向右',ShiftLeft:'跑步',KeyC:'蹲起'}],
  ['常用操作',{Space:'跳跃',KeyE:'进出舱 / 右倾',KeyF:'近战',KeyR:'换弹 / 驾驶位启停',KeyM:'地图',KeyI:'检视武器'}],
  ['车组协作',{KeyB:'信号站联络',KeyG:'搜刮 / 交付',KeyH:'灭火 / 修灯',KeyY:'包扎队友'}]
];
const names={
  ...Object.assign({},...groups.map(g=>g[1])),
  KeyQ:'左倾 / 动作 / 频道',Tab:'导览 / 工坊',
  KeyZ:'瞄具变倍',KeyX:'归还枪械',
  Digit1:'物品栏 1',Digit2:'物品栏 2',Digit3:'物品栏 3',Digit4:'物品栏 4',Digit5:'物品栏 5',Digit6:'物品栏 6'
};
const defaults=Object.keys(names);
const labels={ShiftLeft:'Shift',Space:'空格',Tab:'Tab',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'};
export const label=k=>labels[k]||k.replace(/^(Key|Digit)/,'');
const canonical=k=>k==='ShiftRight'?'ShiftLeft':k.replace(/^Numpad([1-6])$/,'Digit$1');
const assignable=k=>/^(Key[A-Z]|Digit[0-9]|ShiftLeft|Tab|Space)$/.test(k);
const factor=v=>Number.isFinite(v)?Math.min(3,Math.max(.2,v)):1;
export function createBindings(saved={}){
  const keys=new Map(defaults.map(k=>[k,k]));
  // Discard retired commands, not a whole old layout. If a basic action
  // used the old camera key, recover the physical key it traded away.
  const taken=new Set();
  const legacy=saved?.bindings;
  for(const k of defaults){
    let v=legacy?.[k];
    if(v==='Backquote')v=legacy.Backquote;
    if(v==='KeyV'&&legacy.KeyV===k)v=k;
    if(typeof v==='string'&&assignable(v)&&!taken.has(v)){
      keys.set(k,v);taken.add(v);
    }else keys.set(k,null);
  }
  // Reserve available defaults before repairing incomplete or duplicate saves.
  for(const k of defaults)if(!keys.get(k)&&!taken.has(k)){keys.set(k,k);taken.add(k);}
  const spare=defaults.filter(k=>!taken.has(k));
  for(const k of defaults)if(!keys.get(k))keys.set(k,spare.shift());
  let look=factor(saved?.look),aim=factor(saved?.aim);
  // Only the selected modes are saved. A latched action is per session.
  let toggleSprint=saved?.toggleSprint===true,toggleCrouch=saved?.toggleCrouch===true;
  function setToggle(action,enabled){
    if(action==='toggleSprint')toggleSprint=enabled===true;
    if(action==='toggleCrouch')toggleCrouch=enabled===true;
  }
  const reverse=new Map();
  function index(){reverse.clear();for(const [k,v] of keys)reverse.set(v,k);}
  index();
  function bind(k,value,swap=false){
    const v=canonical(value),owner=reverse.get(v);
    if(!keys.has(k)||!assignable(v))return '请使用字母、数字、Shift、Tab 或空格';
    if(owner&&owner!==k){
      if(!swap)return label(v)+' 已用于「'+names[owner]+'」，请先改绑该项';
      keys.set(owner,keys.get(k));
    }
    keys.set(k,v);index();return '';
  }
  function resolve(physical){
    const k=canonical(physical);
    return reverse.get(k)??(/^(Escape|Arrow(Up|Down|Left|Right)|Control(Left|Right))$/.test(k)?k:'');
  }
  const cap=k=>label(keys.get(k)??k);
  function hint(s){
    return String(s).replace(/WASD|1[–—-][46]|空格|\b(?:Shift|Tab|[A-Z1-6])\b/g,word=>{
      if(word==='WASD')return [...word].map(c=>cap('Key'+c)).join('');
      if(word.length===3&&word[0]==='1'){
        const end=word[2]==='6'?6:4,nums=Array.from({length:end},(_,i)=>cap('Digit'+(i+1)));
        return nums.join('')===Array.from({length:end},(_,i)=>i+1).join('')?word:nums.join('/');
      }
      return cap(({Shift:'ShiftLeft',Tab:'Tab','空格':'Space'})[word]||(/[1-6]/.test(word)?'Digit':'Key')+word);
    });
  }
  function reset(){for(const k of defaults)keys.set(k,k);look=aim=1;toggleSprint=toggleCrouch=false;index();}
  return {resolve,bind,cap,hint,reset,setToggle,
    get toggleSprint(){return toggleSprint;},get toggleCrouch(){return toggleCrouch;},
    conflict:(k,v)=>{const owner=reverse.get(canonical(v));return owner!==k?names[owner]:null;},
    setSensitivity(a,b){look=factor(a);aim=factor(b);},
    gain(zoom){return look+(aim-look)*zoom;},
    serialize:()=>({look,aim,toggleSprint,toggleCrouch,bindings:Object.fromEntries(keys)})};
}
