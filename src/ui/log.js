"use strict";
/* ================= log ================= */
function log(msg, cls){
  var li = document.createElement("li");
  if(cls) li.className = cls;
  var day = Math.floor(S.simMin/1440)+1;
  var hh = String(Math.floor((S.simMin%1440)/60)).padStart(2,"0");
  var mm = String(Math.floor(S.simMin%60)).padStart(2,"0");
  li.innerHTML = '<span class="t">D'+day+' '+hh+':'+mm+'</span><span></span>';
  li.lastChild.textContent = msg;
  var ul = $("log");
  ul.insertBefore(li, ul.firstChild);
  while(ul.children.length>16) ul.removeChild(ul.lastChild);
  if(typeof ev56OnLog === "function"){ try { ev56OnLog(msg, cls || ""); } catch(e56log){} }   /* R56：关键事件在日志落账同点记入事件流（回放时间轴同源） */
}

