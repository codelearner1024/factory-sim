"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r52-oee.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderOee52(){
  var grid = document.getElementById("oee52Grid"); if(!grid) return;
  function pct(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; }
  function cells(win, label){
    var a = oee52Agg(win);
    return lines.map(function(l, i){
      var c = a.sums[i], r = oee52Rates(c);
      return "<div class=\"dcell\"><div class=\"l\">" + l.name + "（" + lineProd36(l).name + "）· " + label + (win === "week" ? " · 覆盖 " + a.days + " 天" : "") + "</div>"
        + "<div class=\"v mono\" style=\"font-size:13px\">OEE " + pct(r.oee) + " ＝ 可用 " + pct(r.avail) + " × 性能 " + pct(r.perf) + " × 合格 " + pct(r.qual) + "</div>"
        + "<div class=\"v mono\" style=\"font-size:11.5px;line-height:1.55;font-weight:500\">计划 " + fmt(Math.round(c.plan)) + " 分 − 故障 " + c.fault.toFixed(1) + " / 保养 " + c.maint.toFixed(1) + " / 换型 " + c.co.toFixed(1) + " / 停电 " + c.outage.toFixed(1) + " 分<br>产出 " + fmt(Math.round(c.act)) + " / 理论 " + fmt(Math.round(c.theo)) + " 瓶 · 良品 " + fmt(Math.round(c.good)) + " 瓶</div></div>";
    }).join("");
  }
  grid.innerHTML = cells("day", "当日") + cells("week", "近 7 日");
}
