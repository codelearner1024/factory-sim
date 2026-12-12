"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/dayrep.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderDayHistory(){
  var el = $("dayHistory");
  if(!el) return;
  if(!DAYREP.history.length){ el.innerHTML = '<div class="qempty">暂无归档 · 点「新的一天」把当前生产日存为一行摘要（最多留 30 行）</div>'; return; }
  el.innerHTML = DAYREP.history.map(function(h, i){
    return '<div class="qrow"><span>📅</span><span>第 ' + (DAYREP.history.length - i) + ' 日（归档于 ' + h.at + '）</span><span class="qmeta">' + h.line + '</span></div>';
  }).join("");
}
