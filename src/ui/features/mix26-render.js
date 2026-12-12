"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/mix26.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderMix(){
  var t = $("mixText"); if(!t) return;
  var s = mixSuggest();
  if(MIX.defaultPid) t.textContent = "已采纳：下一次手动下单默认「" + prodNameOf(MIX.defaultPid) + "」（入队后自动恢复当前产品）。当前建议：" + s.text;
  else t.textContent = s.text;
  t.className = "supply-alert " + (s.ok ? "ok" : "warn");
  var b = $("mixAdoptBtn");
  if(b){ var already = s.ok && MIX.defaultPid === s.pid; b.disabled = !s.ok || already; b.textContent = already ? "已采纳（下一次手动下单默认）" : "采纳建议（设为下一次手动下单默认）"; }
  var eb = $("enqueueBtn");
  if(eb) eb.textContent = MIX.defaultPid ? "＋ 把『" + prodNameOf(MIX.defaultPid) + "』（组合建议默认）+ 目标加入订单队列" : "＋ 把当前产品 + 目标加入订单队列";
}
