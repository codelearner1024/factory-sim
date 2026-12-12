"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/promo21.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderPromoChips(){
  var box = $("promoChips"); if(!box) return;
  if(PROMO.active){ box.innerHTML = ""; return; }
  box.innerHTML = PRODUCTS.map(function(p){
    return '<button class="trace-chip" data-promo-pid="' + p.id + '"' + (PROMO.selPid === p.id ? ' style="border-color:var(--accent);color:var(--accent)"' : '') + '>' + p.name + " · ¥" + p.price.toFixed(2) + '</button>';
  }).join("");
  syncPromoBody();
}
function renderPromoBtn(){
  var b = $("promoBtn"); if(!b) return;
  if(PROMO.active){ var p = prodById(PROMO.active.pid); b.textContent = "🏷 促销中：" + p.name + " −" + Math.round(CONFIG.r21.promo.discount * 100) + "% · 剩 " + Math.max(0, Math.ceil(PROMO.active.endsAtMin - S.simMin)) + " 分"; b.classList.add("on"); b.setAttribute("aria-pressed", "true"); }
  else { b.textContent = "🏷 促销出货：关"; b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); }
}
