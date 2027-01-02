// Shared by the title, pause menu and lobby. A modal keeps key presses
// (especially Escape) from falling through to the game below it.
export function exitFlow(crew){
  const get=id=>document.getElementById(id),box=get('leaveCheck');
  let action=null;
  const cancel=()=>{action=null;box.close();};
  const ask=(title,body,label,confirm)=>{
    if(box.open)return;
    action=confirm;
    get('leaveTitle').textContent=title;
    get('leaveText').textContent=body;
    get('leaveYes').textContent=label;
    box.showModal();get('leaveNo').focus();
  };
  box.oncancel=e=>{e.preventDefault();cancel();};
  box.onkeydown=e=>e.stopPropagation();
  get('leaveNo').onclick=cancel;
  get('leaveYes').onclick=()=>{
    const fn=action;cancel();fn?.();
  };
  function exit(){
    ask('退出游戏？',crew.ownsRoom?'房间将解散，所有队员都会断开连接。':
      crew.active?'你会离开当前车组，游戏将关闭。':'游戏将关闭，当前任务进度不会保留。','退出到桌面',()=>{
      if(crew.active)crew.quit();
      if(window.chrome?.webview?.postMessage)window.chrome.webview.postMessage('cabin:exit-game');
      else window.close();
    });
  }
  for(const id of ['titleExit','pauseExit','roomExit'])get(id).onclick=exit;
  get('crewBack').onclick=()=>{
    if(!crew.ready)return crew.quit(crew.active?"连接已取消":"");
    const host=crew.ownsRoom;
    ask(host?'解散房间？':'离开车组？',host?'所有队员都将断开连接。':'你将返回主菜单，其他队员可以继续游戏。',
      host?'解散房间':'离开房间',()=>crew.quit());
  };
  get('regroup').onclick=()=>ask('重新集结？','所有队员将回到铸钟厂。房间和邀请保持有效，本局进度会重置。','重新集结',crew.regroup);
}
