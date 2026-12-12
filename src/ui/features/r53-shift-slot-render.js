"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r53-shift-slot.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderShift53(){
  var el = document.getElementById("shiftPerf53"); if(!el) return;
  var rows = shift53Rows();
  var sig = JSON.stringify(rows.map(function(r){ return [r.startMin, Math.round(r.delta.finished), r.delta.settled, r.delta.faultN]; })) + "|" + SHIFT53.hist.length;
  if(sig === __shift53Sig) return; __shift53Sig = sig;
  if(!rows.length){ el.textContent = "尚无班次数据。"; return; }
  var lines53 = rows.map(function(r){
    var d = r.delta;
    return (r.live ? "▶ " : "") + r.name + " " + fmtSimClock(r.startMin) + "→" + (r.live ? "进行中" : fmtSimClock(r.endMin))
      + " · 产量 " + fmt(Math.round(d.finished)) + " 瓶（1 号 " + fmt(Math.round(d.linesGood[0] || 0)) + " / 2 号 " + fmt(Math.round(d.linesGood[1] || 0)) + "）"
      + " · 订单 " + d.settled + " 单（迟交 " + d.late + " · 罚金 " + fmtMoney(d.fine) + "）"
      + " · 故障 " + d.faultN + " 次 / 停机 " + d.faultMin.toFixed(1) + " 分 · CIP " + d.cipN + " 次"
      + " · 能耗 电 " + fmt(Math.round(d.powerKwh)) + " kWh + 汽 " + fmt(Math.round(d.steamKg)) + " kg";
  });
  el.textContent = lines53.join("\n") + (SHIFT53.rebased ? "\n（注：本会话班次基线由旧存档导入时以当时累计量重新起算，导入前班次不回溯。）" : "");
}
function renderSlot53(){
  var sumEl = document.getElementById("slotTurn53Sum"), topEl = document.getElementById("slotTurn53Top"), zeroEl = document.getElementById("slotTurn53Zero");
  if(!sumEl || !topEl || !zeroEl) return;
  var t = slotTurn53();
  var sig = t.takenTotal + "|" + t.totalIn + "|" + t.totalOut + "|" + t.top.map(function(r){ return r.idx + ":" + Math.round((r.dwellNowMin || 0) / 10); }).join(",") + "|" + t.zero.length;
  if(sig === __slot53Sig) return; __slot53Sig = sig;
  sumEl.textContent = "占用 " + t.takenTotal + " / " + t.slotsTotal + " 位（与仓库总账货位实存对账差 " + (t.occDiff == null ? "—" : t.occDiff) + "）· 累计入库事件 " + t.totalIn + " 次 / 出库事件 " + t.totalOut + " 次（仅计真实 AGV 落位/叉起，期初种子托不计）";
  topEl.textContent = t.top.length ? t.top.map(function(r){ return r.label + " · " + (prodNameOf(r.productId) || "—") + " · 已滞留 " + (r.dwellNowMin >= 1440 ? (r.dwellNowMin / 1440).toFixed(1) + " 天" : Math.round(r.dwellNowMin) + " 分") + " · 该位入 " + r.inN + " / 出 " + r.outN + " 次" + (r.avgDwellMin != null ? " · 历史平均滞留 " + Math.round(r.avgDwellMin) + " 分" : ""); }).join("\n") : "当前无占用货位。";
  zeroEl.textContent = t.zero.length ? t.zero.slice(0, 12).map(function(r){ return r.label; }).join("、") + (t.zero.length > 12 ? " 等共 " + t.zero.length + " 位" : "（共 " + t.zero.length + " 位）") : "无：全部空置货位均在阈值内有过周转或尚未超时。";
}
