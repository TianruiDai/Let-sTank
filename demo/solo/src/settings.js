import {createBindings,groups} from './controls.js';
const key='lets-tank.controls.v1';
const el=id=>document.getElementById(id);
export function settings({enter,leave,refresh}){
  let saved;
  try{saved=__WINDOWS_APP__?window.swiftControls:JSON.parse(localStorage.getItem(key));}catch{}
  const input=createBindings(saved),box=el('settings'),notice=el('prefNotice');
  const look=el('lookGain'),aim=el('aimGain'),buttons=new Map();
  let recording=null,native=false;
  function readout(){
    for(const slider of [look,aim]){
      slider.nextElementSibling.textContent=(slider.value/100).toFixed(2)+'×';
      slider.style.setProperty('--amount',(slider.value-20)/2.8+'%');
    }
  }
  function publish(info='已保存到本机'){
    try{
      const value=JSON.stringify(input.serialize());
      if(__WINDOWS_APP__)window.chrome.webview.postMessage('cabin:settings-'+value);
      else localStorage.setItem(key,value);
    }
    catch{info='当前环境无法保存，设置仅在本局生效';}
    notice.textContent=info;
    refresh(input);
  }
  function record(k){
    recording=k;
    for(const [id,btn] of buttons){
      btn.classList.toggle('listen',id===k);
      btn.lastElementChild.textContent=id===k?'按键…':input.cap(id);
    }
    notice.textContent=k?'按下新的键位，Esc 取消':'点击键位修改 · Esc 返回';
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
  function tab(keys){
    record(null);
    if(!keys)notice.textContent='调整后自动保存 · Esc 返回';
    el('bindings').hidden=!keys;el('screenPrefs').hidden=keys;
    el('tabKeys').setAttribute('aria-pressed',keys);
    el('tabLook').setAttribute('aria-pressed',!keys);
    el('prefBody').scrollTop=0;
  }
  el('tabLook').onclick=()=>tab(false);el('tabKeys').onclick=()=>tab(true);
  el('defaults').onclick=()=>{input.reset();sliders();record(null);publish('已恢复默认灵敏度和键位');};
  const active=()=>__WINDOWS_APP__?native:!!document.fullscreenElement;
  function updateScreen(){
    el('full').setAttribute('aria-pressed',active());
    el('full').textContent=active()?'退出全屏':'进入全屏';
    el('quickFull').title=el('full').textContent;
    el('quickFull').setAttribute('aria-label',el('full').textContent);
    el('quickFull').classList.toggle('isFull',active());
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
    box.showModal();
  }
  function close(){
    if(!box.open)return;
    record(null);box.close();leave();
  }
  box.oncancel=e=>{e.preventDefault();if(recording)record(null);else close();};
  box.onpointerdown=e=>{if(recording&&!e.target.closest('#bindings button'))record(null);};
  box.onclick=e=>{if(e.target===box)close();};
  el('prefDone').onclick=close;
  el('full').onclick=el('quickFull').onclick=fullscreen;
  for(const button of document.querySelectorAll('[data-settings]'))button.onclick=open;
  updateScreen();refresh(input);
  function handle(e){
    if(!box.open)return false;
    if(e.code==='Escape'){
      e.preventDefault();
      if(!e.repeat){if(recording)record(null);else close();}
    }else if(recording){
      e.preventDefault();
      if(!e.repeat&&!e.isComposing){
        const err=e.ctrlKey||e.metaKey||e.altKey?'系统组合键不可绑定':input.bind(recording,e.code);
        if(err)notice.textContent=err;
        else {record(null);publish();}
      }
    }
    return true;
  }
  return {open,handle,input,get visible(){return box.open;}};
}
