"use strict";
/* ================= [M1] R21 · 促销出货（PROMO，与 R20 滞销预警闭环） =================
 * PROMO.active = { pid, endsAtMin } 或 null。开启只经确认弹窗（openPromoConfirm →
 * startPromo，折扣/时长/选品在弹窗明示，默认选临期+滞销托最多的产品）。生效三点
 * 同源：① 收入结算（step 良品点：促销产品收入按价 ×(1−discount) 入账、让利额进
 * 该产品台账 promo 字段 + PROMO 会话累计）；② 客户单到达（satArrivalInterval ×
 * intervalFactor、选品 productShare 概率倾斜、促销产品单规模 ×sizeFactor；满意度
 * 公式与回路不动、两因子并存相乘）；③ 出货计数（装车兑现点：促销产品托
 * PROMO.shipPallets/totalShipPallets++）。到期由 promoTick 在 step 内自动结束、
 * 恢复原价（时间基准总表第 20 项：仿真分钟）。日报当日做差（快照 promoYuan =
 * Σ ledger.promo、promoShip = totalShipPallets）。重置 promoReset 清零。 */
var PROMO = { active: null, sessions: 0, totalDiscountYuan: 0, shipPallets: 0, totalShipPallets: 0, arrivals: 0, selPid: null };
function promoDiscountTotal(){ return PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].promo || 0); }, 0); }
function promoDefaultPid(){
  var sum = ageSummary(), best = null, bestN = -1;
  sum.per.forEach(function(r){ var n = r.warn + r.stale; if(n > bestN){ bestN = n; best = r.pid; } });
  return best || product.id;
}
function openPromoConfirm(){
  var m = $("promoModal"); if(!m) return;
  if(PROMO.active){
    PROMO.selPid = "__end__";
    var ap = prodById(PROMO.active.pid), b = $("promoBody");
    if(b) b.innerHTML = "促销进行中：「" + ap.name + "」让利 " + Math.round(CONFIG.r21.promo.discount * 100) + "% · 剩 " + Math.max(0, Math.ceil(PROMO.active.endsAtMin - S.simMin)) + " 仿真分钟 · 本场已让利 " + fmtMoney(PROMO.totalDiscountYuan) + " · 已促销出货 " + PROMO.shipPallets + " 托。可提前结束（立即恢复原价）。";
    var cf = $("promoConfirm"); if(cf) cf.textContent = "提前结束促销";
    renderPromoChips(); m.classList.add("show"); return;
  }
  PROMO.selPid = promoDefaultPid();
  var cf2 = $("promoConfirm"); if(cf2) cf2.textContent = "确认开启促销";
  renderPromoChips(); m.classList.add("show");
}
function renderPromoChips(){
  var box = $("promoChips"); if(!box) return;
  if(PROMO.active){ box.innerHTML = ""; return; }
  box.innerHTML = PRODUCTS.map(function(p){
    return '<button class="trace-chip" data-promo-pid="' + p.id + '"' + (PROMO.selPid === p.id ? ' style="border-color:var(--accent);color:var(--accent)"' : '') + '>' + p.name + " · ¥" + p.price.toFixed(2) + '</button>';
  }).join("");
  syncPromoBody();
}
function syncPromoBody(){
  var b = $("promoBody"); if(!b || PROMO.active) return;
  var p = prodById(PROMO.selPid || product.id), C = CONFIG.r21.promo, sum = ageSummary(), row = null;
  sum.per.forEach(function(r){ if(r.pid === p.id) row = r; });
  b.innerHTML = "对「" + p.name + "」开启限时促销 <b>" + C.durationMin + " 仿真分钟</b>：成交价 ¥" + p.price.toFixed(2) + " → <b>¥" + (p.price * (1 - C.discount)).toFixed(2) + "</b>（让利 " + Math.round(C.discount * 100) + "%，让利额单列进该产品台账与日报）。促销期该产品客户单到达更密（间隔 ×" + C.intervalFactor + "）、规模 ×" + C.sizeFactor + "、选品倾斜 " + Math.round(C.productShare * 100) + "%；到期自动恢复原价。当前该产品在库 " + (row ? row.pallets : 0) + " 托（临期 " + (row ? row.warn : 0) + " · 滞销 " + (row ? row.stale : 0) + "）——促销正是用来先消化这批老货（出库仍严格 FIFO）。";
}
function startPromo(){
  var m = $("promoModal"); if(m) m.classList.remove("show");
  if(PROMO.selPid === "__end__"){ endPromo("手动提前结束"); return; }
  if(PROMO.active) return;
  var p = prodById(PROMO.selPid || product.id), C = CONFIG.r21.promo;
  PROMO.active = { pid: p.id, endsAtMin: S.simMin + C.durationMin };
  PROMO.sessions++; PROMO.shipPallets = 0; PROMO.totalDiscountYuan = 0;
  log("🏷 促销出货开启：「" + p.name + "」让利 " + Math.round(C.discount * 100) + "%（成交价 ¥" + (p.price * (1 - C.discount)).toFixed(2) + "），时长 " + C.durationMin + " 仿真分钟——该产品客户单将更密更大，专清临期/滞销库存。", "warn");
  renderPromoBtn();
}
function endPromo(why){
  if(!PROMO.active) return;
  var p = prodById(PROMO.active.pid);
  log("🏷 促销结束（" + why + "）：「" + p.name + "」恢复原价 ¥" + p.price.toFixed(2) + "；本场让利 " + fmtMoney(PROMO.totalDiscountYuan) + "、促销出货 " + PROMO.shipPallets + " 托。", "good");
  PROMO.active = null; renderPromoBtn();
}
function promoTick(){ if(PROMO.active && S.simMin >= PROMO.active.endsAtMin) endPromo("到期自动结束"); }
function renderPromoBtn(){
  var b = $("promoBtn"); if(!b) return;
  if(PROMO.active){ var p = prodById(PROMO.active.pid); b.textContent = "🏷 促销中：" + p.name + " −" + Math.round(CONFIG.r21.promo.discount * 100) + "% · 剩 " + Math.max(0, Math.ceil(PROMO.active.endsAtMin - S.simMin)) + " 分"; b.classList.add("on"); b.setAttribute("aria-pressed", "true"); }
  else { b.textContent = "🏷 促销出货：关"; b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); }
}
function promoReset(){
  PROMO.active = null; PROMO.sessions = 0; PROMO.totalDiscountYuan = 0; PROMO.shipPallets = 0; PROMO.totalShipPallets = 0; PROMO.arrivals = 0; PROMO.selPid = null;
  var m = $("promoModal"); if(m) m.classList.remove("show"); renderPromoBtn();
}
$("promoBtn").addEventListener("click", function(){ openPromoConfirm(); });
$("promoCancel").addEventListener("click", function(){ $("promoModal").classList.remove("show"); });
$("promoConfirm").addEventListener("click", function(){ startPromo(); });
$("promoModal").addEventListener("click", function(e){ if(e.target === this) this.classList.remove("show"); });
$("promoChips").addEventListener("click", function(e){ var b = e.target && e.target.closest ? e.target.closest("[data-promo-pid]") : null; if(!b) return; PROMO.selPid = b.getAttribute("data-promo-pid"); renderPromoChips(); });

