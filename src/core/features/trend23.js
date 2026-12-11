"use strict";
/* ================= [M1] R23 · 多日经营趋势（TREND） =================
 * 数据唯一来源 = DAYREP.history 归档条目的 data 字段（archiveDay 在归档一刻以
 * 当日做差 d 与当日满意度采样均值定版，与摘要行同源同刻）。旧格式归档（无 data，
 * 如本轮之前的 7 天档）保留显示于历史列表，趋势统计自动跳过并在峰值行注明条数。
 * 月度汇总 = 对带 data 的归档求和/均值（产量/利润/罚金/采购求和、OEE 取均值）。 */
var TREND = { metric: "finished" };
var TREND_METRICS = {
  finished: { label: "日产量", fmt: function(v){ return fmt(v) + " 瓶"; } },
  profit:   { label: "日利润", fmt: function(v){ return fmtMoney(v); } },
  satAvg:   { label: "满意度（日均）", fmt: function(v){ return v == null ? "—" : v.toFixed(1) + " 分"; } },
  perPower: { label: "单瓶电耗", fmt: function(v){ return v == null ? "—" : v.toFixed(1) + " kWh/千瓶"; } },
  perCarbonG: { label: "单瓶碳排", fmt: function(v){ return v == null ? "—" : v.toFixed(1) + " g/瓶"; } }   /* R26 */
};
function archiveDayData(d){
  var esg26 = esgFromDelta(d);   /* R26：归档带碳排/废水与分产品当日量（趋势单瓶碳排 + 组合建议的数据源） */
  return { finished: d.finished, profit: Math.round(d.profit * 100) / 100,
           oee: (oee() == null ? null : Math.round(oee() * 1000) / 1000),
           fine: Math.round((d.fine || 0) * 100) / 100, buySpent: Math.round((d.buySpent || 0) * 100) / 100,
           satAvg: (SAT.accN > 0 ? Math.round(SAT.accV / SAT.accN * 10) / 10 : Math.round(SAT.value * 10) / 10),
           perPower: d.finished > 0 ? Math.round(d.power / d.finished * 1000 * 10) / 10 : null,
           carbonKg: Math.round(esg26.carbonKg * 100) / 100,
           perCarbonG: esg26.perBottleG == null ? null : Math.round(esg26.perBottleG * 10) / 10,
           wasteM3: Math.round(esg26.wasteM3 * 1000) / 1000,
           pvGenKwh: Math.round((esg26.pvGenKwh || 0) * 100) / 100, pvSelfUseKwh: Math.round((esg26.pvSelfUseKwh || 0) * 100) / 100, netGridKwh: Math.round((esg26.netGridKwh || 0) * 100) / 100,   /* R47：光伏三行当日量随归档落盘（估算口径） */
           perProd: PRODUCTS.map(function(p, i){ return { fin: d.perProd[i] || 0, profit: Math.round(((d.perProdProfit || [])[i] || 0) * 100) / 100 }; }),
           cashEnd: Math.round((d.cashBal || 0) * 100) / 100, cashFlow: Math.round((d.cashFlow || 0) * 100) / 100, cashInt: Math.round((d.cashIntDay || 0) * 100) / 100,   /* R29：归档带期末现金/当日净现金流/当日计提利息（与资金行同源做差） */
           promoYuan: Math.round((d.promoYuan || 0) * 100) / 100,   /* R30：复盘让利口径（R30 前旧归档无此字段、复盘按覆盖数标注） */
           powerFee: Math.round((d.powerFee || 0) * 100) / 100, recallLossDay: Math.round((d.recall || 0) * 100) / 100, rawRecallLossDay: Math.round((d.rawRecall || 0) * 100) / 100,   /* R33：当日分时电费/召回损失（与当日做差同源定版）；R34：上游召回段当日做差同源定版 */
           revenue: Math.round((d.rev || 0) * 100) / 100, ordersSettled: d.ordSettled || 0, ordersLate: d.ordLate || 0,   /* R50：月度目标汇算源（营收/结算单/迟交单当日定版；R50 前旧归档无此三字段、月度汇算按覆盖天数标注） */
           powerKwh: Math.round((d.power || 0) * 100) / 100, steamKg: Math.round((d.steam || 0) * 100) / 100, waterM3: Math.round((d.water || 0) * 1000) / 1000,   /* R50：月度单位能耗汇算源（电/汽/水当日量定版） */
           alertsBad: (typeof ALERTC !== "undefined" && ALERTC.day) ? (ALERTC.day.badTrig || 0) : 0,   /* R32：当日 P0（bad 级）告警触发数——归档一刻与 ALERTC.day 同源定版（翻页清零点在 archiveDay 之后）；R32 前旧归档无此字段、挑战判定按覆盖数标注 */
           down: { fault: Math.round((d.down ? d.down.fault : 0) * 10) / 10, cip: Math.round((d.down ? d.down.cip : 0) * 10) / 10, changeover: Math.round((d.down ? d.down.changeover : 0) * 10) / 10, maint: Math.round((d.down ? d.down.maint : 0) * 10) / 10, outage: Math.round((d.down ? d.down.outage : 0) * 10) / 10, starved: Math.round((d.down ? d.down.starved : 0) * 10) / 10, runMin: Math.round((d.down ? d.down.runMin : 0) * 10) / 10 } };   /* R30：复盘停机六桶口径（与当日做差同源） */
}
function trendSummary(){
  var es = DAYREP.history.filter(function(h){ return !!h.data; });
  if(!es.length) return null;
  var s = { days: es.length, finished: 0, profit: 0, fine: 0, buySpent: 0, oeeSum: 0, oeeN: 0 };
  es.forEach(function(h){
    s.finished += h.data.finished || 0; s.profit += h.data.profit || 0;
    s.fine += h.data.fine || 0; s.buySpent += h.data.buySpent || 0;
    if(h.data.oee != null){ s.oeeSum += h.data.oee; s.oeeN++; }
  });
  s.avgOee = s.oeeN ? s.oeeSum / s.oeeN : null;
  return s;
}
function renderTrend(){
  var sumEl = $("trendSummary"); if(!sumEl) return;
  document.querySelectorAll(".trend-btn").forEach(function(b){ b.classList.toggle("on", b.dataset.trend === TREND.metric); });
  var es = DAYREP.history.filter(function(h){ return !!h.data; });
  var oldN = DAYREP.history.length - es.length;
  var m = TREND_METRICS[TREND.metric];
  var line = $("trendLine"), area = $("trendArea"), dot = $("trendDot"), mx = $("trendMax");
  var pts = es.slice().reverse().map(function(h){ return h.data[TREND.metric]; });
  if(!pts.length){
    if(line) line.setAttribute("d", ""); if(area) area.setAttribute("d", ""); if(dot) dot.setAttribute("cx", -10);
    if(mx) mx.textContent = "峰值 — · 暂无带数据的归档";
  } else {
    var vals = pts.map(function(v){ return v == null ? 0 : v; });
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals.concat([0]));
    if(max <= min) max = min + 1;
    var W = 640, H = 150, pad = 12;
    var coords = pts.map(function(v, i){
      var x = pts.length === 1 ? W / 2 : pad + (W - 2 * pad) * (i / (pts.length - 1));
      var y = H - pad - (H - 2 * pad) * (((v == null ? min : v) - min) / (max - min));
      return [x, y];
    });
    var dstr = coords.map(function(p, i){ return (i === 0 ? "M" : "L") + p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
    if(line) line.setAttribute("d", dstr);
    if(area) area.setAttribute("d", dstr + " L" + coords[coords.length - 1][0].toFixed(1) + "," + (H - pad) + " L" + coords[0][0].toFixed(1) + "," + (H - pad) + " Z");
    if(dot){ dot.setAttribute("cx", coords[coords.length - 1][0]); dot.setAttribute("cy", coords[coords.length - 1][1]); }
    if(mx) mx.textContent = m.label + " 峰值 " + m.fmt(max) + " · 共 " + es.length + " 天归档" + (oldN ? "（另有 " + oldN + " 条旧格式归档无结构化数据）" : "");
  }
  var s = trendSummary();
  sumEl.textContent = s ? ("近 " + s.days + " 天汇总：总产量 " + fmt(s.finished) + " 瓶 · 总利润 " + fmtMoney(s.profit) + " · 平均 OEE " + (s.avgOee == null ? "—" : Math.round(s.avgOee * 100) + "%") + " · 罚金合计 " + fmtMoney(s.fine) + " · 采购合计 " + fmtMoney(s.buySpent)) : "尚无归档 · 点「新的一天」归档后出趋势";
}
/* R23 控件绑定（调度台第 4 条线钮 + 确认弹窗 + 趋势指标切换） */
$("line4Btn").addEventListener("click", function(){ openLine4Confirm(); });
$("line4Confirm").addEventListener("click", function(){ startLine4Build(); });
$("line4Cancel").addEventListener("click", function(){ $("line4Modal").classList.remove("show"); });
$("line4Modal").addEventListener("click", function(e){ if(e.target === this) this.classList.remove("show"); });
document.querySelectorAll(".trend-btn").forEach(function(b){
  b.addEventListener("click", function(){ TREND.metric = b.dataset.trend; renderTrend(); });
});

