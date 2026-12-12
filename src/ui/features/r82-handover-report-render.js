"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r82-handover-report.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderHo82(){
  var out = document.getElementById("ho82Out"); if(!out) return;
  var d = ho82Build();
  var sig = [d.win.startMin, Math.round(d.prod.finished), d.ord.settled, d.ord.arr, d.alm.passed, d.alm.suppressed, Math.round(d.cash.now), d.todos.recalls.length, d.todos.overdue.length, d.todos.tanks.length, Math.floor(S.simMin / 60)].join("|");
  if(sig === __ho82Sig && HO82.last) return;
  HO82.last = d; __ho82Sig = sig;
  out.innerHTML = d.sections.map(function(s){
    return '<div style="margin:0 0 10px"><div style="font-weight:700;font-size:13px">' + s.title + '</div>'
      + '<div style="opacity:.65;font-size:11.5px;margin:1px 0 3px">数据来源：' + s.src + ' · 统计窗口：' + s.win + '</div>'
      + s.lines.map(function(x){ return '<div style="font-size:12.5px;line-height:1.7">' + x + '</div>'; }).join("") + '</div>';
  }).join("");
  var dl = document.getElementById("ho82DlBtn"); if(dl) dl.disabled = false;
}
