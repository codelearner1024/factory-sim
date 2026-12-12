"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r84-health.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderHc84(){
  var sumEl = document.getElementById("hc84Summary"); if(!sumEl) return;
  var d = HC84.last;
  var sig = d ? [d.atMin, d.passN, d.allOk ? 1 : 0].join("|") : "none";
  if(sig === __hc84Sig) return; __hc84Sig = sig;
  if(!d) return;   /* 未运行时保留 HTML 占位文案 */
  sumEl.textContent = "最近运行：" + fmtSimClock(d.atMin) + " · " + d.passN + " / 7 项通过" + (d.allOk ? " · 全部通过 ✅" : " · 异常项：" + d.items.filter(function(i){ return !i.pass; }).map(function(i){ return i.name; }).join("、"));
  d.items.forEach(function(it, ix){
    var el = document.getElementById("hc84C" + (ix + 1)); if(!el) return;
    el.textContent = (it.pass ? "✅ 通过" : "✘ 异常") + " · " + it.text;
  });
}
