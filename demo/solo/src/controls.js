// Physical bindings live on this client. The sim, replays and the wire
// protocol always use the original logical key codes.
export const groups=[
  ['移动与互动',{
    KeyW:'前进',KeyS:'后退',KeyA:'向左',KeyD:'向右',ShiftLeft:'奔跑',KeyC:'蹲起 / 归中',
    Space:'跳跃 / 制动 / 开火',KeyE:'互动 / 启停',KeyF:'匕首 / 功能键',KeyY:'包扎 / 自救',
    KeyQ:'动作 / 上一频道',Tab:'导览 / 工坊'
  }],
  ['装备与战斗',{
    KeyR:'换弹 / 下一频道',KeyZ:'瞄具变倍',KeyX:'归还枪械',KeyB:'呼叫增援',
    Digit1:'物品栏 1',Digit2:'物品栏 2',Digit3:'物品栏 3',Digit4:'物品栏 4'
  }],
  ['车舱与系统',{
    KeyI:'驾驶台',KeyJ:'车首机枪',KeyT:'无线电',KeyG:'枪架',KeyK:'工具箱',KeyL:'油桶架',
    KeyV:'舱盖',KeyM:'地图',KeyH:'帮助 / 房间',KeyN:'声音',KeyO:'敌军停火',KeyP:'重置场景',KeyU:'模拟受伤'
  }]
];
const names=Object.assign({},...groups.map(g=>g[1]));
const defaults=Object.keys(names);
const labels={ShiftLeft:'Shift',Space:'空格',Tab:'Tab',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'};
export const label=k=>labels[k]||k.replace(/^(Key|Digit)/,'');
const canonical=k=>k==='ShiftRight'?'ShiftLeft':k.replace(/^Numpad([1-4])$/,'Digit$1');
const assignable=k=>/^(Key[A-Z]|Digit[0-9]|ShiftLeft|Tab|Space)$/.test(k);
const factor=v=>Number.isFinite(v)?Math.min(3,Math.max(.2,v)):1;
export function createBindings(saved={}){
  const keys=new Map(defaults.map(k=>[k,k]));
  const incoming=defaults.map(k=>saved?.bindings?.[k]);
  if(incoming.every(k=>typeof k==='string'&&assignable(k))&&new Set(incoming).size===keys.size)
    defaults.forEach((k,i)=>keys.set(k,incoming[i]));
  let look=factor(saved?.look),aim=factor(saved?.aim);
  const reverse=new Map();
  function index(){reverse.clear();for(const [k,v] of keys)reverse.set(v,k);}
  index();
  function bind(k,value){
    const v=canonical(value),owner=reverse.get(v);
    if(!keys.has(k)||!assignable(v))return '请使用字母、数字、Shift、Tab 或空格';
    if(owner&&owner!==k)return label(v)+' 已用于「'+names[owner]+'」，请先改绑该项';
    keys.set(k,v);index();return '';
  }
  function resolve(physical){
    const k=canonical(physical);
    return reverse.get(k)??(keys.has(k)?'':physical);
  }
  const cap=k=>label(keys.get(k)??k);
  function hint(s){
    return String(s).replace(/WASD|1[–—-]4|空格|\b(?:Shift|Tab|[A-Z1-4])\b/g,word=>{
      if(word==='WASD')return [...word].map(c=>cap('Key'+c)).join('');
      if(word.length===3&&word[0]==='1'){
        const nums=[1,2,3,4].map(i=>cap('Digit'+i));
        return nums.join('')==='1234'?word:nums.join('/');
      }
      return cap(({Shift:'ShiftLeft',Tab:'Tab','空格':'Space'})[word]||(/[1-4]/.test(word)?'Digit':'Key')+word);
    });
  }
  function reset(){for(const k of defaults)keys.set(k,k);look=aim=1;index();}
  return {resolve,bind,cap,hint,reset,
    setSensitivity(a,b){look=factor(a);aim=factor(b);},
    gain(zoom){return look+(aim-look)*zoom;},
    serialize:()=>({look,aim,bindings:Object.fromEntries(keys)})};
}
