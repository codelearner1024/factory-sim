"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r57-cockpit.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderCockpit57(){
  var el = document.getElementById("ck57Fin"); if(!el) return;
  var c = cockpit57();
  var sig = [c.finished, c.ordSettled, c.ordLate, c.fine, c.profit, c.cash, c.critUnacked, c.coverDays,
             c.fcOrders, c.fcBottles, c.shiftKey, c.handPending ? 1 : 0,
             c.oee.map(function(o){ return o.oee == null ? "-" : Math.round(o.oee * 1000); }).join(","),
             Math.floor(S.simMin / 30)].join("|");
  if(sig === __ck57Sig) return; __ck57Sig = sig;
  el.textContent = fmt(c.finished) + " 瓶";
  var oeeEl = document.getElementById("ck57Oee");
  if(oeeEl) oeeEl.textContent = c.oee.map(function(o){ return o.line + " " + (o.oee == null ? "—" : (o.oee * 100).toFixed(1) + "%"); }).join(" · ");
  var ordEl = document.getElementById("ck57Ord");
  if(ordEl) ordEl.textContent = "完成 " + c.ordSettled + " 单 · 迟交 " + c.ordLate + " 单 · 罚金 " + fmtMoney(c.fine);
  var cashEl = document.getElementById("ck57Cash");
  if(cashEl) cashEl.textContent = fmtMoney(c.cash) + " · 当日利润 " + fmtMoney(c.profit);
  var almEl = document.getElementById("ck57Alm");
  if(almEl){ almEl.textContent = c.critUnacked + " 条" + (c.critUnacked > 0 ? "（点格去报警管理确认）" : "（无紧急未确认）"); almEl.style.color = c.critUnacked > 0 ? "#f87171" : ""; almEl.style.fontWeight = c.critUnacked > 0 ? "700" : ""; }
  var covEl = document.getElementById("ck57Cov");
  if(covEl) covEl.textContent = c.coverDays == null ? "数据积累中（日均消耗未建立）" : c.coverDays.toFixed(2) + " 天 · 预计断料 " + fmtSimClock(c.coverStockOutMin);
  var fcEl = document.getElementById("ck57Fc");
  if(fcEl) fcEl.textContent = "第 " + (c.fcDay + 1) + " 天约 " + c.fcOrders + " 单 / " + fmt(c.fcBottles) + " 瓶（修正 ×" + c.fcCorr + "）";
  var shEl = document.getElementById("ck57Shift");
  if(shEl) shEl.textContent = c.shiftName + " · 下一交接 " + fmtSimClock(c.nextHandoverMin) + (c.handPending ? " · 有交接待确认" : "");
}
