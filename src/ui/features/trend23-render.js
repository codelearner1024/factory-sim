"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/trend23.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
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
