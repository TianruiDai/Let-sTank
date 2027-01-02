import {getBird,getBirdName} from './profile.js';
import {identity} from './identity.js';
import {getCharacter} from './models.js';
import {createBindings,groups} from './controls.js';
const key='lets-tank.controls.v1';
const el=id=>document.getElementById(id);
export function readPreferences(){
  try{return __WINDOWS_APP__?window.swiftControls:JSON.parse(localStorage.getItem(key));}catch{return null;}
}
export function settings({enter,leave,refresh}){
  const saved=readPreferences();
  const tank=identity(saved,()=>publish('车名已保存到本机'));
  const input=createBindings(saved),box=el('settings'),notice=el('prefNotice');
  const look=el('lookGain'),aim=el('aimGain'),buttons=new Map();
  let recording=null,pending=null,native=false;
  let raw=saved?.standardMouse!==true;
  const movementModes=[['sprint','toggleSprint'],['crouch','toggleCrouch']];
  function showModes(){
    for(const [id,mode] of movementModes){
      el(id+'Hold').setAttribute('aria-pressed',!input[mode]);
      el(id+'Toggle').setAttribute('aria-pressed',input[mode]);
    }
    const run=input.cap('ShiftLeft'),duck=(__WINDOWS_APP__?'Ctrl / ':'')+input.cap('KeyC');
    el('sprintKey').textContent=run;el('crouchKey').textContent=duck;
    el('moveHelp').textContent=(input.toggleSprint?'按一下 ':'按住 ')+run+
      (input.toggleSprint?' 切换跑步，':' 跑步，')+(input.toggleCrouch?'按一下 ':'按住 ')+
      duck+(input.toggleCrouch?' 切换蹲姿。':' 蹲下。');
  }
  for(const [id,mode] of movementModes){
    for(const toggle of [false,true]){
      el(id+(toggle?'Toggle':'Hold')).onclick=()=>{
        input.setToggle(mode,toggle);publish();
      };
    }
  }
  function mouseMode(){
    el('rawLook').setAttribute('aria-pressed',raw);
    el('systemLook').setAttribute('aria-pressed',!raw);
    el('inputHint').textContent=raw?'进场自动锁定鼠标，按 Esc 释放。步行时可连续转身。':'自动锁定鼠标，优先使用系统指针速度。按 Esc 释放。';
  }
  function setMouse(next){raw=next;mouseMode();publish();}
  el('rawLook').onclick=()=>setMouse(true);
  el('systemLook').onclick=()=>setMouse(false);
  mouseMode();
  function readout(){
    for(const slider of [look,aim]){
      slider.nextElementSibling.textContent=(slider.value/100).toFixed(2)+'×';
      slider.style.setProperty('--amount',(slider.value-20)/2.8+'%');
    }
  }
  function publish(info='已保存到本机'){
    try{
      const value=JSON.stringify({...input.serialize(),standardMouse:!raw,character:getCharacter(),vehicleName:tank.name,bird:{...getBird(),name:getBirdName()}});
      if(__WINDOWS_APP__)window.chrome.webview.postMessage('cabin:settings-'+value);
      else localStorage.setItem(key,value);
    }
    catch{info='当前环境无法保存，设置仅在本局生效';}
    notice.textContent=info;
    refresh(input);showModes();
  }
  function record(k){
    recording=k;pending=null;
    for(const [id,btn] of buttons){
      btn.classList.toggle('listen',id===k);
      btn.lastElementChild.textContent=id===k?'按键…':input.cap(id);
    }
    notice.textContent=k?'按下新的键位，Esc 取消':'选择一项，再按下新按键';
  }
  function sliders(){
    look.value=Math.round(input.gain(0)*100);
    aim.value=Math.round(input.gain(1)*100);
    readout();
  }
  for(const [group,items] of groups){
    const section=document.createElement('section'),h=document.createElement('h3');
    h.textContent=group;section.append(h);
    for(const [id,text] of Object.entries(items)){
      const btn=document.createElement('button');
      btn.textContent=text;
      btn.append(document.createElement('kbd'));
      btn.onclick=()=>record(recording===id?null:id);
      buttons.set(id,btn);section.append(btn);
    }
    el('bindings').append(section);
  }
  for(const slider of [look,aim]){
    slider.oninput=()=>{input.setSensitivity(look.value/100,aim.value/100);readout();publish();};
  }
  aim.title='在鼠标灵敏度的基础上调整瞄准速度';
  function tab(keys){
    record(null);
    if(!keys)notice.textContent='自动保存';
    el('bindings').hidden=!keys;el('screenPrefs').hidden=keys;
    el('tabKeys').setAttribute('aria-pressed',keys);
    el('tabLook').setAttribute('aria-pressed',!keys);
    el('prefBody').scrollTop=0;
  }
  el('tabLook').onclick=()=>tab(false);el('tabKeys').onclick=()=>tab(true);
  el('defaults').onclick=()=>{input.reset();sliders();record(null);publish('已重置跑步、蹲起、灵敏度和键位');};
  const active=()=>__WINDOWS_APP__?native:!!document.fullscreenElement;
  function updateScreen(){
    el('full').setAttribute('aria-pressed',active());
    el('full').textContent=active()?'退出全屏':'进入全屏';
  }
  document.addEventListener('fullscreenchange',updateScreen);
  window.addEventListener('swiftsettingsfailed',()=>{notice.textContent='无法写入本机，设置仅在本局生效';});
  window.addEventListener('swiftfullscreen',e=>{native=!!e.detail;updateScreen();});
  async function fullscreen(){
    try{
      if(__WINDOWS_APP__)window.chrome.webview.postMessage('cabin:fullscreen-'+(native?'off':'on'));
      else if(active())await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{
      if(!box.open)open();
      notice.textContent='当前窗口不支持全屏，请用桌面浏览器单独打开游戏';
    }
  }
  function open(){
    if(box.open)return;
    enter();sliders();tab(false);updateScreen();
    box.showModal();el("tabLook").focus({preventScroll:true});
  }
  function close(){
    if(!box.open)return;
    record(null);box.close();leave();
  }
  box.oncancel=e=>{e.preventDefault();if(recording)record(null);else close();};
  box.onpointerdown=e=>{if(recording&&!e.target.closest('#bindings button'))record(null);};
  box.onclick=e=>{if(e.target===box)close();};
  el('prefDone').onclick=close;
  el('full').onclick=fullscreen;
  for(const button of document.querySelectorAll('[data-settings]'))button.onclick=open;
  updateScreen();refresh(input);showModes();
  function handle(e){
    if(tank.open)return true;
    if(!box.open)return false;
    if(e.code==='Escape'){
      e.preventDefault();
      if(!e.repeat){if(recording)record(null);else close();}
    }else if(recording){
      e.preventDefault();
      if(!e.repeat&&!e.isComposing){
        const combo=e.ctrlKey||e.metaKey||e.altKey;
        const owner=!combo&&input.conflict(recording,e.code);
        if(owner&&pending!==e.code){
          pending=e.code;
          notice.textContent='已用于「'+owner+'」，再按一次即可交换';
          return true;
        }
        pending=null;
        const err=combo?'系统组合键不可绑定':input.bind(recording,e.code,true);
        if(err)notice.textContent=err;
        else {record(null);publish();}
      }
    }
    return true;
  }
  return {open,handle,input,saveCharacter:()=>publish(),get raw(){return raw;},get vehicleName(){return tank.name;},get visible(){return box.open||tank.open;}};
}
