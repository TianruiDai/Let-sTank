import {roadPath,roadAction,path,upgrade} from './roads.js';
import {preview} from './preview.js';
import {stroke,relief,readout} from './brush.js';
import {dunes} from './terrain.js';
import {preset,saved,kinds,valid,storageKey} from './layout.js';
import {whole,zoom,pan,move,locationOf,duplicate,historyOf} from './tools.js';

export function editor(play){
  const dlg=document.createElement('dialog');
  dlg.id='cartography';
  dlg.innerHTML=`<header><div><small>RAIN SWIFT　/　地图编辑器 0.5</small><h2>失联的运输队</h2></div>
    <button data-act="exit">返回</button><button data-act="store">保存地图</button><button data-act="run">保存并试驾 ↗</button></header>
    <section><div class="atlas">
    <div class="tools"><button data-act="plan" aria-pressed="true">平面</button><button data-act="space">三维</button><button data-act="out" aria-label="缩小">−</button><button data-act="fit">全图</button><button data-act="in" aria-label="放大">＋</button>
    <button data-act="markers" hidden>隐藏标记</button><output id="scale"></output><label>吸附 <select id="grid"><option value="1">1 m</option><option selected value="5">5 m</option><option value="10">10 m</option><option value="25">25 m</option></select></label></div>
    <div class="mapframe"><canvas hidden id="heightmap" width="1000" height="600"></canvas><svg viewBox="-100 -600 2000 1200" aria-label="路线编辑画布"></svg><canvas hidden id="landview"></canvas><output id="altimeter"></output></div>
    <footer id="controls">北 →　滚轮缩放 · 拖空白平移 · 拖白点修路 · 按住 Alt 临时使用 1 米精度</footer>
    <footer>01　车队记录 +600　 /　 02　秘密档案 +200　 /　 绿洲镇 +300</footer></div>
    <aside><b>路网</b><select id="roadIndex"></select>
<div class="pairs"><button data-act="newRoad">新建支路</button><button data-act="curve">切换曲线</button>
<button data-act="grade">平整路基</button><button data-act="removeRoad">删除支路</button></div>
<div id="roadDraft" hidden><p id="draftTip"></p><button data-act="finishRoad">完成</button><button data-act="backRoad">退一点</button><button data-act="cancelRoad">取消</button></div>
<hr><b>地形</b>
<select id="brush"><option value="">选择与移动</option><option value="raise">抬升</option><option value="lower">降低</option><option value="level">整平至目标高度</option><option value="smooth">平滑</option></select>
<div id="brushParams" hidden><label>半径 <output id="radiusVal"></output><input type="range" id="radius" min="20" max="200" value="80" step="10"></label>
<label>力度 <output id="powerVal"></output><input type="range" id="power" min="1" max="10" value="3"></label>
<label id="targetRow">目标 m <input id="level" type="number" min="-40" max="120" value="0"></label></div>
<div class="pairs"><button data-act="dunes">生成沙丘</button><button data-act="flat">清平地形</button></div>
<hr><b>场景物件</b><output id="count"></output><select id="pick"><option value="">选择与移动</option></select>
    <p>选择物件后点击地图放置，按住 Shift 连续放置。选中后按 R 旋转，Shift + R 反转。</p>
    <div id="inspect"><strong id="which"></strong>
    <div class="fields"><label>东向 m<input id="east" type="number" step="1"></label><label>北向 m<input id="north" type="number" step="1"></label></div>
    <div id="angles"><label>旋转 ° <input id="degrees" type="number" step="1"></label>
    <button data-act="left">−15°</button><button data-act="right">+15°</button>
    <button data-act="copy">复制 D</button><button data-act="delete">删除 Del</button></div></div>
    <div class="pairs"><button data-act="undo">撤销</button><button data-act="redo">重做</button>
    <button data-act="load">导入地图</button><button data-act="save">导出 JSON</button></div>
    <button data-act="reset">恢复预设</button>
    <input hidden type="file" accept=".json"><p role="status"></p></aside></section>`;
  document.body.append(dlg);
  const get=q=>dlg.querySelector(q),svg=get('svg'),pick=get('#pick'),file=get('[type=file]');
  for(const [k,v] of Object.entries(kinds))pick.add(new Option(v,k));
  const history=historyOf(),say=t=>get('[role=status]').textContent=t;
  let m=saved(),sel='',view=whole(),drag=null;
  const canvas=get('#landview'),brush=get('#brush'),controls=get('#controls'),help=controls.textContent;
  let three=null,spatial=false,hideMarks=false;
  let draft=null,curved=true,roadIndex=0;
  const roads=get('#roadIndex');
  roads.onchange=()=>{roadIndex=Number(roads.value);sel='';draw();};
  const settings=()=>({mode:brush.value,radius:+get('#radius').value,power:+get('#power').value,target:Math.min(120,Math.max(-40,+get('#level').value||0))});
  function params(){
    const b=settings();
    get('#radiusVal').textContent=b.radius+' m';get('#powerVal').textContent=b.power;
    get('#brushParams').hidden=!brush.value;get('#targetRow').hidden=b.mode!=='level';
  }
  brush.onchange=()=>{draft=null;pick.value='';params();draw();};
  pick.onchange=()=>{draft=null;brush.value='';params();draw();};
  get('#radius').oninput=get('#power').oninput=params;params();
  const grid=e=>e.altKey?1:Number(get('#grid').value);
  const snapshot=()=>structuredClone({m,sel});
  function change(fn){
    const before=snapshot();fn();
    if(!valid(m)){({m,sel}=before);say('坐标或角度无效');}
    else if(JSON.stringify(before.m)!==JSON.stringify(m)){history.record(before);say('有未保存的更改');}
    draw();
  }
  function draw(){
    if(sel[0]==='r')roadIndex=Number(sel.slice(1).split('-')[0]);
    roadIndex=Math.min(roadIndex,m.roads.length-1);
    roads.innerHTML=m.roads.map((_,i)=>'<option value="'+i+'" '+(i===roadIndex?'selected':'')+'>'+(i?'支路 '+i:'主路')+' · '+(m.version===2&&m.curves[i]?'曲线':'折线')+'</option>').join('');
    roads.disabled=!!draft;
    get('#roadDraft').hidden=!draft;
    get('[data-act=removeRoad]').disabled=!roadIndex||!!draft;
    get('[data-act=grade]').disabled=!!draft;
    get('[data-act=newRoad]').disabled=!!draft;
    get('[data-act=curve]').textContent=(draft?curved:m.version===2&&m.curves[roadIndex])?'改为折线':'改为曲线';
    if(draft)get('#draftTip').textContent='点击放点 · '+draft.length+' / 64 · '+(curved?'曲线':'折线')+' · 端点 12 m 内自动接路';
    const {x,y,z}=view,unit=z>=14?5:z>=5?10:z>=2?50:100;
    svg.setAttribute('viewBox',[x,y,2000/z,1200/z].join(' '));
    const lines=[`<defs><pattern id="sandgrid" width="${unit}" height="${unit}" patternUnits="userSpaceOnUse"><path d="M${unit} 0H0V${unit}" stroke="#967952" stroke-width="${2/z}" opacity=".46" fill="none"/></pattern></defs>
      <rect x="-100" y="-600" width="2000" height="1200" fill="url(#sandgrid)"/>
      <rect x="0" y="-550" width="1800" height="1100" fill="none" stroke="#927140" stroke-width="${2/z}" stroke-dasharray="${10/z}"/>`];
    const marks=[];
    function mark(id,e,n,color,label,r,angle){
      const active=id&&id===sel;
      const arrow=angle===undefined?'':`<path transform="rotate(${angle})" d="M23 -9L43 0L23 9Z" fill="#193f3b"/>`;
      marks.push({active:!!active,html:`<g data-id="${id}" transform="translate(${n} ${e}) scale(${1/z})">
        ${active?'<circle r="41" fill="#ffd46b" stroke="#182e2b" stroke-width="3"/>':''}
        ${arrow}<circle r="${r}" fill="${color}" stroke="#413821" stroke-width="3"/>
        <text y="10" text-anchor="middle" font-weight="700" font-size="30" fill="#fff">${label}</text></g>`});
    }
    m.roads.forEach((road,i)=>{
      const points=roadPath(m,i).map(([e,n])=>n+','+e).join(' ');
      lines.push(`<polyline points="${points}" fill="none" stroke="${i===roadIndex?'#126d72':i?'#a08253':'#415650'}" stroke-width="${Math.max((i?12:18)/z,i?8:11)}" stroke-linejoin="round"/>`);
      road.forEach(([e,n],k)=>{if(i||k&&k<road.length-1)mark('r'+i+'-'+k,e,n,'#fff9dc','',17);});
    });
    for(const [d,label] of [[0,'南部补给站'],[1800,'绿洲镇']]){
      mark('',0,d,'#265a51','★',32);
      lines.push(`<text x="${d}" y="${-56/z}" text-anchor="middle" font-size="${34/z}" fill="#203f38">${label}</text>`);
    }
    m.props.forEach(([k,e,n,a=0],i)=>mark('p'+i,e,n,'#526353',kinds[k][0],24,a));
    m.sites.forEach(([e,n],i)=>mark('s'+i,e,n,'#ac4824','0'+(i+1),34));
    const sketch=draft?.length?path(draft,curved):[];
    if(sketch.length){
      lines.push('<polyline points="'+sketch.map(([e,n])=>n+','+e).join(' ')+'" fill="none" stroke="#c34919" stroke-width="'+10/z+'"/>');
      draft.forEach(([e,n])=>mark('',e,n,'#c34919','',16));
    }
    if(spatial)three.update(m,sel,!!brush.value||hideMarks,sketch);
    else relief(get('#heightmap'),m,view);
    svg.innerHTML=lines.join('')+marks.sort((a,b)=>a.active-b.active).map(v=>v.html).join('');
    if(brush.value)svg.insertAdjacentHTML('beforeend','<circle id="stamp" visibility="hidden" fill="#fff0ad40" stroke="#814221" pointer-events="none" />');
    get('#scale').textContent=spatial?'透视':Math.round(z*100)+'% · 每格 '+unit+' m';
    get('#count').textContent=m.props.length+' / 80';
    get('[data-act=undo]').disabled=!history.canUndo;
    get('[data-act=redo]').disabled=!history.canRedo;
    get('#angles').hidden=sel[0]!=='p';
    get('.fields').hidden=!sel;
    const p=sel[0]==='p'?m.props[+sel.slice(1)]:null;
    get('#which').textContent=p?kinds[p[0]]+' · '+(+sel.slice(1)+1):sel[0]==='r'?'道路控制点':sel==='s0'?'车队记录':sel==='s1'?'秘密档案':'点击标记编辑坐标';
    if(sel){
      const [e,n]=locationOf(m,sel);
      get('#east').value=e;get('#north').value=n;
      if(p)get('#degrees').value=p[3]??0;
    }
  }
  function world(e){
    return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  }
  function magnify(f,p={x:view.x+1000/view.z,y:view.y+600/view.z}){
    view=zoom(view,f,p.x,p.y);draw();
  }
  svg.onwheel=e=>{e.preventDefault();if(!drag)magnify(e.deltaY<0?1.3:1/1.3,world(e));};
  const hit=e=>e.target?.closest('[data-id]')?.dataset.id||'';
  function pointer(e){
    return spatial?three.point(e):{p:world(e),id:hit(e)};
  }
  function cursor(p,dirty=false){
    if(p)get('#altimeter').textContent=readout(m,p);
    if(spatial){three.cursor(p,settings().radius,dirty);return;}
    if(dirty)relief(get('#heightmap'),m,view);
    const ring=get('#stamp');if(!ring)return;
    ring.setAttribute('visibility',p?'visible':'hidden');
    if(p)for(const [k,v] of Object.entries({cx:p.x,cy:p.y,r:settings().radius,'stroke-width':3/view.z}))ring.setAttribute(k,v);
  }
  canvas.onwheel=e=>{e.preventDefault();if(!drag)three.zoom(e.deltaY<0?1.2:1/1.2,pointer(e).p);};
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerleave=svg.onpointerleave=()=>{if(!drag&&brush.value)cursor(null);};
  canvas.onpointerdown=svg.onpointerdown=e=>{
    if(drag||e.button>1&&!spatial)return;
    e.preventDefault();dlg.ownerDocument.activeElement?.blur();
    const {p:point,id:hitId}=pointer(e),surface=spatial?canvas:svg,id=e.button===0?hitId:'';
    if(draft&&point&&e.button===0){
      const g=grid(e);
      const p=[Math.max(-550,Math.min(550,Math.round(point.y/g)*g)),Math.max(0,Math.min(1800,Math.round(point.x/g)*g))];
      if(draft.length<64&&(!draft.length||Math.hypot(p[0]-draft.at(-1)[0],p[1]-draft.at(-1)[1])>=2))draft.push(p);
      draw();return;
    }
    if(e.button===0&&point&&brush.value){
      drag={id:'brush',pointer:e.pointerId,before:snapshot(),moved:true,paint:stroke(m,point,settings())};
      surface.setPointerCapture(e.pointerId);cursor(point,true);return;
    }
    if(spatial&&(e.button!==0||(!id&&!pick.value)||!point)){
      drag={nav:true,orbit:e.button===2,px:e.clientX,py:e.clientY,pointer:e.pointerId};
      canvas.setPointerCapture(e.pointerId);return;
    }
    if(pick.value&&e.button===0){
      if(m.props.length>=80)return say('物件已满');
      change(()=>{
        sel='p'+m.props.length;m.props.push([pick.value,0,0,0]);
        move(m,sel,point.y,point.x,grid(e));
      });
      if(!e.shiftKey)pick.value='';return;
    }
    if(id)sel=id;
    drag={id,pointer:e.pointerId,point,before:snapshot(),source:id&&locationOf(m,id),moved:false};
    surface.setPointerCapture(e.pointerId);draw();
  };
  canvas.onpointermove=svg.onpointermove=e=>{
    if(drag&&e.pointerId!==drag.pointer)return;
    if(drag?.nav){
      three.shift(e.clientX-drag.px,e.clientY-drag.py,drag.orbit);
      drag.px=e.clientX;drag.py=e.clientY;return;
    }
    const p=pointer(e).p;
    if(!p)return;
    if(!drag||drag.paint){
      if(brush.value)cursor(p,drag?.paint?.(p));
      else get('#altimeter').textContent=readout(m,p);
      return;
    }
    const {point,id,source}=drag,dx=p.x-point.x,dy=p.y-point.y;
    if(!spatial&&!drag.moved&&Math.hypot(dx,dy)*view.z<3)return;
    drag.moved=true;
    if(!id)view=pan(view.z,view.x-dx,view.y-dy);
    else {if(id[0]==='r')upgrade(m);move(m,id,source[0]+dy,source[1]+dx,grid(e));}
    if(spatial){three.cursor(p,3);get('#altimeter').textContent=readout(m,p);}else draw();
  };
  function finish(cancel=false){
    if(!drag)return;
    if(drag.nav){drag=null;return;}
    const {before,id,moved}=drag;drag=null;
    if(cancel)m=before.m;
    else if(id&&JSON.stringify(before.m)!==JSON.stringify(m)){history.record(before);say('有未保存的更改');}
    else if(!id&&!moved)sel='';
    draw();
  }
  canvas.onpointerup=canvas.onlostpointercapture=svg.onpointerup=svg.onlostpointercapture=()=>finish();
  canvas.onpointercancel=svg.onpointercancel=()=>finish(true);
  svg.oncontextmenu=e=>{e.preventDefault();if(!drag&&hit(e).startsWith('p')){sel=hit(e);act('delete');}};
  function rotate(angle){
    if(sel[0]==='p'&&Number.isFinite(angle))change(()=>m.props[+sel.slice(1)][3]=((angle%360)+360)%360);
  }
  get('#degrees').onchange=e=>rotate(e.target.valueAsNumber);
  get('#east').onchange=get('#north').onchange=()=>{
    if(sel)change(()=>{if(sel[0]==='r')upgrade(m);move(m,sel,get('#east').valueAsNumber,get('#north').valueAsNumber);});
  };
  file.onchange=async()=>{
    const f=file.files[0];if(!f)return;
    try{
      if(f.size>512000)throw Error();
      const data=JSON.parse(await f.text());if(!valid(data))throw Error();
      view=whole();pick.value='';change(()=>{m=data;sel='';});say('已导入，可保存或试驾');
    }catch{say('文件格式或坐标无效，保留当前地图');}
    file.value='';
  };
  function act(action){
    if(!action||drag)return;
    const i=+sel.slice(1),prop=sel[0]==='p'&&m.props[i];
    if(action==='plan'||action==='space'){
      spatial=action==='space';
      if(spatial&&!three){
        try{three=preview(canvas);}catch{spatial=false;say('无法初始化三维视图，请检查 WebGL 支持');}
      }
      get('[data-act=markers]').hidden=!spatial;
      if(spatial&&three&&view.z>1)three.focus(view.y+600/view.z,view.x+1000/view.z,1520/view.z);
      canvas.hidden=!spatial;svg.hidden=spatial;
      get('#heightmap').hidden=spatial;
      controls.textContent=spatial?'右键旋转 · 中键或方向键平移 · 滚轮缩放 · 左键编辑 · 白点为道路，绿点为物件':help;
      get('[data-act=plan]').setAttribute('aria-pressed',String(!spatial));
      get('[data-act=space]').setAttribute('aria-pressed',String(spatial));
      draw();return;
    }
    if(spatial&&['fit','in','out'].includes(action)){
      if(action==='fit')three.focus();else three.zoom(action==='in'?1.5:1/1.5);
      return;
    }
    if(draft&&!['exit','curve','finishRoad','backRoad','cancelRoad','fit','in','out'].includes(action))return say('请先完成或取消道路');
    switch(action){
      case 'newRoad':
        brush.value=pick.value='';params();sel='';draft=[];curved=true;draw();break;
      case 'cancelRoad':draft=null;draw();break;
      case 'backRoad':draft.pop();draw();break;
      case 'finishRoad':{
        if(draft.length<2)return say('请至少放置两个控制点');
        const next=structuredClone(m);
        roadAction(next,['road-add',draft,curved]);
        if(!valid(next))return say('路口过近或超过道路上限，请调整末点');
        change(()=>{m=next;draft=null;roadIndex=m.roads.length-1;sel='';});break;
      }
      case 'curve':
        if(draft){curved=!curved;draw();}
        else change(()=>roadAction(m,['road-curve',roadIndex,!(m.version===2&&m.curves[roadIndex])]));
        break;
      case 'grade':change(()=>roadAction(m,['road-grade',roadIndex]));break;
      case 'removeRoad':if(roadIndex)change(()=>{roadAction(m,['road-remove',roadIndex]);sel='';roadIndex=0;});break;
      case 'markers':
        hideMarks=!hideMarks;
        get('[data-act=markers]').textContent=hideMarks?'显示标记':'隐藏标记';
        draw();break;
      case 'dunes':change(()=>dunes(m));break;
      case 'flat':change(()=>delete m.terrain);break;
      case 'exit':dlg.close();break;
      case 'fit':view=whole();draw();break;
      case 'in':magnify(1.5);break;
      case 'out':magnify(1/1.5);break;
      case 'store':case 'run':
        try{localStorage.setItem(storageKey,JSON.stringify(m));say('地图已保存到本机');}
        catch{say('本机存储不可用，请导出 JSON 备份');if(action==='store')return;}
        if(action==='run'){dlg.close();play(structuredClone(m));}break;
      case 'undo':case 'redo':
        ({m,sel}=history[action](snapshot()));draw();say('请保存当前版本');break;
      case 'left':case 'right':if(prop)rotate((prop[3]||0)+(action==='left'?-15:15));break;
      case 'copy':if(prop)change(()=>{
        const id=duplicate(m,i,+get('#grid').value);
        if(id){
          sel=id;
          const [e,n]=locationOf(m,id);
          if(n<view.x+45/view.z||n>view.x+1955/view.z||e<view.y+45/view.z||e>view.y+1155/view.z)
            view=pan(view.z,n-1000/view.z,e-600/view.z);
        }else say('物件已满');
      });break;
      case 'delete':if(prop)change(()=>{m.props.splice(i,1);sel='';});break;
      case 'reset':view=whole();pick.value='';change(()=>{m=preset();sel='';});break;
      case 'load':file.click();break;
      case 'save':{
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([JSON.stringify(m,null,2)],{type:'application/json'}));
        link.download='convoy.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
      }
    }
  }
  dlg.onclick=e=>act(e.target.dataset.act);
  dlg.onkeydown=e=>{
    if(e.target.matches('input,select')||drag)return;
    if(spatial&&!e.ctrlKey&&!e.metaKey){
      const dir=({ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[1,0],ArrowRight:[-1,0]})[e.code];
      if(dir){
        e.preventDefault();three.shift(dir[0]*25,dir[1]*25,false);return;
      }
    }
    const a=e.ctrlKey||e.metaKey?({KeyZ:e.shiftKey?'redo':'undo',KeyY:'redo',KeyD:'copy',KeyS:'store'})[e.code]:
      ({KeyR:e.shiftKey?'left':'right',KeyD:'copy',Delete:'delete',Digit0:'fit'})[e.code];
    if(a){e.preventDefault();act(a);}
  };
  dlg.onclose=()=>{if(drag)finish(true);};
  return ()=>{dlg.showModal();draw();};
}
