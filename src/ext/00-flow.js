// Pause, quit, restart and input-safety (phase 1).
function llClearInput(){for(let k in fn)fn[k]=!1;Ts=Ta=!1}
function llPause(m){A.mode="paused",llClearInput(),ge("pauseTag").textContent=m||(A.pvp?"TEAM BATTLE":A.rush?"LUMEN RUSH · "+LR.kills+" KILLS":"WAVE "+A.wave+" · "+A.score+" PTS"),ge("restart").style.display=A.pvp?"none":"",ge("quit").textContent=A.pvp?"Leave battle":"Quit to menu",ge("pause").classList.remove("hide"),document.pointerLockElement&&document.exitPointerLock&&document.exitPointerLock()}
function llLockFailed(){rd&&!document.pointerLockElement&&A.mode==="play"&&llPause("CLICK RESUME AGAIN TO CONTINUE")}
function llMenu(){if(A.pvp){location.reload();return}if(A.rush)lrExit();document.pointerLockElement&&document.exitPointerLock&&document.exitPointerLock(),oS(),A.mode="menu",llClearInput(),["pause","over","hud"].forEach(i=>ge(i).classList.add("hide")),ge("menu").classList.remove("hide")}
document.addEventListener("pointerlockerror",llLockFailed);
addEventListener("blur",()=>{llClearInput(),A.mode==="play"&&llPause()});
document.addEventListener("visibilitychange",()=>{document.hidden&&(llClearInput(),A.mode==="play"&&llPause())});
addEventListener("keydown",i=>{A.mode==="play"&&(i.code==="KeyP"||i.code==="Escape"&&!document.pointerLockElement)&&llPause()});
ge("restart").addEventListener("click",()=>{if(A.rush){lrStart();return}A.mode="over",ba()});
ge("quit").addEventListener("click",llMenu);
ge("overMenu").addEventListener("click",llMenu);
window.__game.pause=llPause;window.__game.quitToMenu=llMenu;
