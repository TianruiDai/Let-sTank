// Pause is local. A connected crew keeps its simulation and transport running.
const get=id=>document.getElementById(id);
const maps={
  empty:['自由练车',false,false,false],
  combatMap:['北非交战',true,true,false],
  desert:['北非试验场',true,false,false],
  practiceMap:['练枪房',true,true,true]
};
export function fieldNotes(s,online=false){
  const drill=s.range?.drill;
  const id=drill?'practiceMap':s.range?s.range.combat?'combatMap':'desert':'empty';
  const seat=s.external?'车外步行':['车内步行','驾驶台','车首机枪','主炮瞄具','观察镜'][s.seat];
  let hints=[['I','驾驶台'],['T','无线电'],['V','舱盖']];
  if(drill)hints=[['1–4','换枪'],['R','换弹'],['O',s.range.ceasefire?'恢复交战':'停火']];
  else if(s.external)hints=[['E','登车'],['F','匕首'],['Y','包扎']];
  else if(s.seat===1)hints=[['W S','行驶'],['空格','制动'],['右键','离座']];
  else if(s.seat===2)hints=[['左键','连射'],['R','换带'],['右键','离座']];
  else if(s.seat===3)hints=[['左键','开火'],['Z','变倍'],['右键','离座']];
  else if(s.seat===4)hints=[['鼠标','环视'],['F','对准炮塔'],['右键','离座']];
  else if(s.holding==='wrench')hints=[['V','舱盖'],['右键','放下'],['K','工具箱']];
  else if(s.holding==='canA'||s.holding==='canB')hints=[['L','加油口'],['左键','倾倒'],['右键','放下']];
  else if(s.holding)hints=[['滚轮','伸缩'],['左键','装填'],['右键','放下']];
  return {id,mode:maps[id][0],seat:online?'联机仍在进行':drill?'射击线':seat,hints};
}

export function pauseMenu({s,audio,online,resume,room,begin,home}){
  const box=get('overlay'),rest=get('rest'),leaf=get('leaf'),manual=get('manual');
  const dialog=box.querySelector('.field');
  let active=null,previous=null,target=null,keys;
  function sound(){
    get('pauseSound').setAttribute('aria-pressed',!audio.muted);
    get('pauseSound').title=keys.hint((audio.muted?'开启':'关闭')+'音效 N');
  }
  get('pauseSound').onclick=()=>{audio.toggle();sound();};
  function shortcuts(input){
    keys=input;
    get('pauseGuide').querySelector('kbd').textContent=input.cap('KeyH');
    get('pauseRoom').querySelector('kbd').textContent=input.cap('KeyH');
    if(active==='pause')snapshot();
  }
  function snapshot(){
    sound();
    const shared=online(),notes=fieldNotes(s,shared);
    get('title').lastElementChild.textContent=shared?'游戏菜单':'游戏暂停';
    get('pauseMode').textContent=notes.mode;
    get('pauseSeat').textContent=notes.seat;
    get('pauseSeat').classList.toggle('live',shared);
    get('pauseRoom').hidden=!shared;
    get('pauseGuide').querySelector('kbd').hidden=shared;
    for(const id of ['pauseReset','pauseModes','menuHome'])get(id).hidden=shared;
    get('pauseHints').replaceChildren(...notes.hints.map(([key,text])=>{
      const item=document.createElement('span'),cap=document.createElement('kbd');
      cap.textContent=keys.hint(key);item.append(cap,text);return item;
    }));
  }
  function select(view){
    const was=active;
    active=view;
    box.hidden=!view;
    get('game').classList.toggle('atRest',!!view);
    if(!view){previous=target=null;document.activeElement?.blur();return;}
    const front=view==='pause',confirm=view==='decision';
    rest.hidden=!front;leaf.hidden=front;
    dialog.setAttribute('aria-labelledby',front?'title':confirm?'askTitle':'leafTitle');
    box.dataset.view=view;
    let focus='close';
    if(front){
      snapshot();
      if(was==='help')focus='pauseGuide';
      if(was==='modes')focus='pauseModes';
      if(was==='decision')focus=target==='home'?'menuHome':'pauseReset';
    }else{
      manual.hidden=view!=='help';
      get('modes').hidden=view!=='modes';get('decision').hidden=!confirm;
      get('leafTitle').textContent=view==='help'?'操作指南':view==='modes'?'切换模式':'确认操作';
      focus=confirm?'no':'backLeaf';
      if(view==='modes'){
        for(const id of Object.keys(maps))get(id).classList.toggle('current',fieldNotes(s).id===id);
        get('modes').scrollTop=0;
        if(was==='decision'&&target in maps)focus=target;
      }
      if(view==='help'){
        const sections=manual.querySelectorAll('details[name=guide]');
        const index=s.range?.drill?0:s.seat===1?3:s.seat===2||s.seat===3?4:s.range?1:2;
        sections[index].open=true;
        manual.scrollTop=0;
        const top=sections[index].getBoundingClientRect().top-manual.getBoundingClientRect().top;
        if(top>Math.min(142,manual.clientHeight*.43))manual.scrollTop=top-6;
      }
    }
    get(focus).focus({preventScroll:true});
  }
  function decide(action){
    if(online())return;
    target=action;previous=active;
    const name=fieldNotes(s).mode;
    const [heading,detail,button]=action==='home'?
      ['返回主菜单？','离开后，本局进度会清除。','返回主菜单']:
      action==='reset'||action===fieldNotes(s).id?
      ['重新开始「'+name+'」？',s.range?.drill?'回到射击线，重新计分并补满弹药。':'车组、坦克、弹药和场景将恢复到初始状态。','重新开始']:
      ['切换到「'+maps[action][0]+'」？','切换模式会结束当前的「'+name+'」。','切换模式'];
    get('askTitle').textContent=heading;
    get('confirmText').textContent=detail;get('confirm').textContent=button;
    select('decision');
  }
  function back(){
    if(active==='pause')resume();
    else if(active==='decision')select(previous||'pause');
    else select('pause');
  }
  function open(mode){
    if(mode==='reset'){active=null;decide('reset');}
    else select(mode);
  }
  get('backLeaf').onclick=get('no').onclick=back;
  get('close').onclick=resume;
  get('pauseRoom').onclick=room;
  get('pauseGuide').onclick=()=>select('help');
  get('pauseModes').onclick=()=>select('modes');
  get('pauseReset').onclick=()=>decide('reset');
  get('menuHome').onclick=()=>decide('home');
  get('confirm').onclick=()=>{
    if(online()||active!=='decision')return;
    if(target==='home'){home();return;}
    const [,africa,combat,drill]=maps[target==='reset'?fieldNotes(s).id:target];
    begin(africa,true,combat,drill);
  };
  for(const id of Object.keys(maps))get(id).onclick=()=>decide(id);
  function key(e){
    const code=keys.resolve(e.code);
    if(code==='KeyN'){
      e.preventDefault();if(!e.repeat)get('pauseSound').click();return;
    }
    if(code==='Escape'||code==='KeyH'){
      e.preventDefault();if(e.repeat)return;
      if(code==='Escape')back();
      else if(online())room();
      else if(active==='help')resume();
      else if(active==='pause')select('help');
      return;
    }
    // Only actual Tab moves focus. A custom game binding cannot hijack navigation.
    if(!['Tab','ArrowUp','ArrowDown'].includes(e.code))return;
    if(active==='help'&&e.code!=='Tab')return;
    e.preventDefault();
    const list=[...box.querySelectorAll('button,summary')].filter(o=>o.getClientRects().length&&!o.disabled);
    const i=list.indexOf(document.activeElement),dir=e.shiftKey||e.code==='ArrowUp'?-1:1;
    list[(i+dir+list.length)%list.length]?.focus();
  }
  return {open,shortcuts,key};
}
