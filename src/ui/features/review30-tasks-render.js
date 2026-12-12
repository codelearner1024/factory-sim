"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/review30-tasks.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderTasks30(){
  var card = $("taskCard"); if(!card) return;
  var tb = $("taskToggleBtn");
  if(tb) tb.textContent = TASKS30.hidden ? "🎯 新手任务链：已隐藏（点此显示）" : "🎯 新手任务链：显示中（点此隐藏）";
  if(TASKS30.hidden){ if(card.style.display !== "none") card.style.display = "none"; __tasksSig30 = "H"; return; }
  if(card.style.display === "none") card.style.display = "";
  var sig = "S|" + taskDoneCount30() + "|" + (TASKS30.celebrated ? "C" : "") + "|" + TASK_DEFS30.map(function(d){ return TASKS30.done[d.key] || 0; }).join(",");
  if(sig === __tasksSig30) return;
  __tasksSig30 = sig;
  var el = $("taskList"); if(!el) return;
  el.innerHTML = TASK_DEFS30.map(function(d){
    var t = TASKS30.done[d.key];
    return t != null
      ? '<div class="trow done"><span>✓</span><span>' + d.label + '</span><span class="tmeta">第 ' + (Math.floor(t / 1440) + 1) + ' 天 ' + fmtSimClock(t) + '</span></div>'
      : '<div class="trow"><span>○</span><span>' + d.label + '</span><span class="tmeta">待完成</span></div>';
  }).join("");
  var dl = $("taskDoneLine");
  if(dl) dl.textContent = TASKS30.celebrated ? "🎉 全部完成！从第一单到第一次投资，主要玩法已经走通一遍。" : ("进度 " + taskDoneCount30() + " / " + TASK_DEFS30.length + " · 完成时刻记在生产日志里，进度随存档导出/导入不丢失；判定全挂既有事件，不另设计数。");
}
