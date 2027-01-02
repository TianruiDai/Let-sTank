// Pause is local. A connected crew keeps its simulation and transport running.
const get=id=>document.getElementById(id);
const maps={
  combatMap:['国王大道试玩',true,true,false],
  practiceMap:['射击场',true,true,true]
};
export function fieldNotes(s,online=false){
  const drill=s.range?.drill;
  const id=drill?'practiceMap':s.range?.combat?'combatMap':s.range?'desert':'empty';
  const seat=s.external?'车外步行':['车内步行','驾驶台','车首机枪','主炮瞄具','车长观察镜'][s.seat];
  let hints=[['E','出舱'],['按住 Tab','设备位置'],['左键','操作设备']];
  if(drill)hints=[['1–4','换枪'],['G','选枪桌'],['右键','瞄准']];
  else if(s.external)hints=[['E','车侧进舱'],['F','近战'],['按住 Y','包扎']];
  else if(s.seat===1)hints=[['R','发动机启停'],['空格','制动'],['E','出舱']];
  else if(s.seat===2)hints=[['左键','连射'],['R','换带'],['E','出舱']];
  else if(s.seat===3)hints=[['左键','开火'],['Z','变倍'],['E','出舱']];
  else if(s.seat===4)hints=[['鼠标','环视'],['F','炮塔对准视线'],['E','出舱']];
  else if(s.holding==='wrench')hints=[['1–4','收起扳手'],['右键','放下'],['E','空手出舱']];
  else if(s.holding==='canA'||s.holding==='canB')hints=s.cans?.[s.holding]===0?
    [['按住 Tab','找油桶架'],['左键','放回油桶'],['F','补满油桶']]:
    [['按住 Tab','找加油口'],['按住左键','加油'],['右键','放下']];
  else if(s.holding)hints=[['滚轮','调节距离'],['按住左键','装填'],['右键','放下']];
  if(s.range?.run){
    if(s.external)hints=[['G','搜刮 / 卸货'],['按住 Y','包扎队友'],['E','车侧进舱']];
    else if(!s.seat&&!s.holding)hints=[['H','灭火 / 修灯'],['按住 Y','包扎队友'],['E','出舱']];
    hints=hints.filter(h=>h[1]!=='补满油桶');
  }
  return {id,mode:maps[id]?.[0]??(id==='desert'?'沙地试车':'车舱'),seat:online?'联机仍在进行':drill?'射击线':seat,hints};
}

// Re-evaluate permissions at click time. Multiplayer doesn't stop behind the menu.
export function trainingActions(s,shared,host,airborne){
  const r=s.range,items=[];
  if(shared&&!host||r?.run&&(r.goalReached||r.run.failed))return items;
  if(r?.combat)items.push(['cease',r.ceasefire?'恢复交战':'敌军停火',r.ceasefire?'敌军恢复射击。':'敌军停止射击，仍会移动。']);
  if(r?.drill)items.push(['restart','重置练习','计分清零并返回射击线，保留配枪和停火状态。']);
  else if(r&&!r.run)items.push(['restore','复原场景',shared?'全员回舱后可用。保留车况和物品。':'恢复战场，保留车况、位置和物品。']);
  if(!shared&&r?.street&&!r.drill&&!s.external&&s.hp&&!s.holding&&!s.climb&&!s.motion&&!s.work&&!s.bandage&&!airborne){
    const moving=Math.abs(s.speed)>.01;
    for(const [n,name,tip] of [[1,'驾驶位','WASD 驾驶，空格制动'],[3,'主炮位','左键开炮，R 装穿甲弹，F 装榴弹'],[2,'机枪位','按住左键连射，R 换带']]){
      if(s.seat!==n)items.push(['testSeat'+n,'换到'+name,moving?'先制动停车，再切换岗位。':tip,moving]);
    }
  }
  if(!shared&&!r?.drill&&!r?.run){
    const canHurt=s.hp&&!s.seat&&!s.holding&&!s.climb&&!s.motion&&!s.work&&!s.bandage&&!airborne;
    items.push(['hurt','模拟受伤',canHurt?'生命减少 25 点，按住 Y 包扎。':'离座后空手站稳再试。',!canHurt]);
    const driver=s.seat===1;
    const stopped=driver&&Math.abs(s.speed)<=.01&&!s.throttle&&!s.steer;
    items.push(['fuel','缺油演练',!stopped?'坐上驾驶位并停车。':s.fuel<=1?'剩余燃油不超过 1 升。':'将油量降至 1 升，练习手动加油。',!stopped||s.fuel<=1]);
  }
  return items;
}
export function pauseMenu({s,audio,online,hosting,airborne,train,resume,room,begin,home}){
  const box=get('overlay'),rest=get('rest'),leaf=get('leaf'),manual=get('manual');
  const dialog=box.querySelector('.field');
  let active=null,previous=null,target=null,keys;
  function sound(){
    get('pauseSound').setAttribute('aria-pressed',!audio.muted);
    get('pauseSound').title=(audio.muted?'开启':'关闭')+'音效';
  }
  get('pauseSound').onclick=()=>{audio.toggle();sound();};
  function shortcuts(input){
    keys=input;
    if(active==='pause')snapshot();
  }
  const actions=()=>trainingActions(s,online(),hosting(),airborne());
  function training(){
    get('training').replaceChildren(...actions().map(([id,name,info,disabled])=>{
      const button=document.createElement('button'),detail=document.createElement('small');
      button.dataset.training=id;
      button.disabled=!!disabled;
      detail.textContent=keys.hint(info);
      button.append(name,detail);
      button.onclick=()=>{
        if(active==='training'&&actions().some(a=>a[0]===id&&!a[3]))train(id);
      };
      return button;
    }));
  }
  function snapshot(){
    sound();
    const shared=online(),notes=fieldNotes(s,shared);
    get('title').lastElementChild.textContent=shared?'游戏菜单':'游戏暂停';
    get('pauseMode').textContent=notes.mode;
    get('pauseSeat').textContent=notes.seat;
    get('pauseSeat').classList.toggle('live',shared);
    get('pauseRoom').hidden=!shared;
    get('pauseTraining').hidden=!actions().length;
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
      if(was==='training')focus='pauseTraining';
      if(was==='modes')focus='pauseModes';
      if(was==='decision')focus=target==='home'?'menuHome':'pauseReset';
    }else{
      manual.hidden=view!=='help';
      get('training').hidden=view!=='training';
      if(view==='training')training();
      get('modes').hidden=view!=='modes';get('decision').hidden=!confirm;
      get('leafTitle').textContent=view==='training'?'训练选项':view==='help'?'操作指南':view==='modes'?'切换模式':'确认操作';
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
      ['返回主菜单？','本局进度将清除。','返回主菜单']:
      action==='reset'||action===fieldNotes(s).id?
      ['重新开始「'+name+'」？',s.range?.drill?'回到射击线，保留配枪并重新计分。':'车组、坦克、弹药和战场将全部重置。','重新开始']:
      ['切换到「'+maps[action][0]+'」？','当前的「'+name+'」将结束。','切换模式'];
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
  get('pauseTraining').onclick=()=>select('training');
  get('pauseModes').onclick=()=>select('modes');
  get('pauseReset').onclick=()=>decide('reset');
  get('menuHome').onclick=()=>decide('home');
  get('confirm').onclick=()=>{
    if(online()||active!=='decision')return;
    if(target==='home'){home();return;}
    const [,africa,combat,drill]=maps[target==='reset'?fieldNotes(s).id:target]??[null,!!s.range,false,false];
    begin(africa,true,combat,drill);
  };
  for(const id of Object.keys(maps))get(id).onclick=()=>decide(id);
  function key(e){
    if(e.code==='Escape'){
      e.preventDefault();if(!e.repeat)back();return;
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
