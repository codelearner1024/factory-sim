"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r61-weekly.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderWeekly61(){
  var out = document.getElementById("weekly61Out"); if(!out) return;
  var d = weekly61Build();
  var sig = [d.days, d.finished, Math.round(d.cash), d.alm.trig, d.alm.active, d.alm.recovered, d.ucDays, Math.floor(S.simMin / 60)].join("|");
  if(sig === __weekly61Sig && WEEKLY61.last) return;
  WEEKLY61.last = d; __weekly61Sig = sig;
  out.innerHTML = d.sections.map(function(s){
    return '<div style="margin:0 0 10px"><div style="font-weight:700;font-size:13px">' + s.title + '</div>'
      + '<div style="opacity:.65;font-size:11.5px;margin:1px 0 3px">数据来源：' + s.src + ' · 统计窗口：' + s.win + '</div>'
      + s.lines.map(function(x){ return '<div style="font-size:12.5px;line-height:1.7">' + x + '</div>'; }).join("") + '</div>';
  }).join("");
  var dl = document.getElementById("weekly61DlBtn"); if(dl) dl.disabled = false;
}
