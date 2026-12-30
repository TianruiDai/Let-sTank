const initial='雨燕号',limit=12;
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
export function analyseName(raw){
  const clean=typeof raw==='string'?raw.normalize('NFC').replace(/[<>\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,'').replace(/^[\s\u200d\u200c]+|[\s\u200d\u200c]+$/gu,'').replace(/\s+/gu,' '):'';
  const parts=segmenter?Array.from(segmenter.segment(clean),u=>u.segment):Array.from(clean);
  const tooLong=parts.length>limit||new TextEncoder().encode(clean).length>192;
  return {clean,parts,length:parts.length,tooLong};
}
export function sanitizeName(value){
  const {parts}=analyseName(value);
  let clean='';
  for(const part of parts.slice(0,limit)){
    if(new TextEncoder().encode(clean+part).length>192)break;
    clean+=part;
  }
  return clean.trim()||initial;
}
export function identity(saved,publish){
  let name=sanitizeName(saved?.vehicleName);
  const dialog=document.createElement('dialog');
  dialog.id='rbIdentity';dialog.setAttribute('aria-labelledby','rbNameTitle');
  dialog.innerHTML=`<form>
    <header><span>M4A3　 /　 07</span><i></i></header>
    <label id="rbNameTitle" for="rbTankInput">坦克名称</label>
    <div class="rbEntry"><input id="rbTankInput" aria-describedby="rbNameNote" autocomplete="off" spellcheck="false" maxlength="192" placeholder="雨燕号"><output></output></div>
    <p id="rbNameNote" role="status"></p>
    <footer><button type="button" id="rbResetName">恢复默认</button><button type="button" id="rbCancelName">取消</button><button id="rbSaveName" type="submit">保存</button></footer>
  </form>`;
  document.body.append(dialog);
  const find=q=>dialog.querySelector(q),field=find('input'),save=find('[type=submit]');
  function display(){
    for(const node of document.querySelectorAll('[data-tank-name],.callsign h1')){
      node.textContent=name;node.title=name;node.dir='auto';
    }
  }
  function validate(){
    const value=analyseName(field.value);
    find('output').textContent=value.length+' / '+limit;
    save.disabled=value.tooLong||!value.length;
    field.setAttribute('aria-invalid',save.disabled);
    find('p').textContent=value.tooLong?'请将名称缩短到 12 个字以内':!value.length?'请输入名称，或选择恢复默认':'仅在本机显示，车组昵称保持不变。';
    return value;
  }
  function edit(){
    if(dialog.open)return;
    field.value=name;validate();dialog.showModal();field.select();
  }
  for(const id of ['rbNameEdit','rbNameSettings'])document.getElementById(id).onclick=edit;
  let composing=false;
  field.oncompositionstart=()=>composing=true;
  field.oncompositionend=()=>{composing=false;validate();};
  field.oninput=validate;
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.onkeyup=e=>e.stopPropagation();
  dialog.onclose=()=>composing=false;
  find('#rbCancelName').onclick=()=>dialog.close();
  find('#rbResetName').onclick=()=>{field.value=initial;validate();field.select();};
  find('form').onsubmit=e=>{
    e.preventDefault();
    if(composing)return;
    const value=validate();if(save.disabled)return;
    name=value.clean;display();dialog.close();publish();
  };
  display();
  return {get name(){return name;},get open(){return dialog.open;}};
}
