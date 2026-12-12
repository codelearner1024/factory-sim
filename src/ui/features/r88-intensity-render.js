"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r88-intensity.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderInt88(){
  var meta = document.getElementById("int88Meta"); if(!meta) return;
  document.querySelectorAll("#int88Seg button").forEach(function(b){ b.classList.toggle("on", b.dataset.i88win === INT88.win); });
  var a = int88Agg();
  var sig = [a.win, a.archDays, a.main.finished, a.main.metrics.power.num, a.main.metrics.steam.num, a.main.metrics.carbon.num, a.main.metrics.water.num, a.prev.finished].join("|");
  if(sig === __int88Sig) return; __int88Sig = sig;
  function fmtN(x){ return Math.round(x).toLocaleString("en-US"); }
  meta.textContent = "窗口 " + a.label + "（已归档生产日 · 不含当日未归档段）· 已归档共 " + a.archDays + " 天：主窗 " + a.main.days + " / " + a.days + " 天 · 对照窗 " + a.prev.days + " / " + a.days + " 天（紧邻主窗之前、同长不重叠）\n"
    + "主窗成品 " + fmtN(a.main.finished) + " 瓶 · 分子：净购电 " + fmtN(a.main.metrics.power.num) + " kWh · 蒸汽 " + fmtN(a.main.metrics.steam.num) + " kg · 净碳排 " + fmtN(a.main.metrics.carbon.num) + " kg · 总用水 " + a.main.metrics.water.num.toFixed(1) + " m³\n"
    + "对照窗成品 " + fmtN(a.prev.finished) + " 瓶 · 分子：净购电 " + fmtN(a.prev.metrics.power.num) + " kWh · 蒸汽 " + fmtN(a.prev.metrics.steam.num) + " kg · 净碳排 " + fmtN(a.prev.metrics.carbon.num) + " kg · 总用水 " + a.prev.metrics.water.num.toFixed(1) + " m³\n"
    + "强度 = 分子 ÷ 同窗成品 × 1,000（每千瓶）· 只做全厂总体口径、不分产品分摊";
  INT88_METRICS.forEach(function(m){
    var el = document.getElementById(m.cell); if(!el) return;
    var cur = a.main.metrics[m.key], old = a.prev.metrics[m.key], chg = a.change[m.key];
    var cov = cur.covDays < a.main.days ? "（分子覆盖 " + cur.covDays + " / " + a.main.days + " 天 · 缺字段日分子分母同剔除）" : "";
    if(cur.intensity == null){
      el.textContent = "无产量样本（主窗成品 " + fmtN(cur.den) + " 瓶）" + cov;
      return;
    }
    var t = cur.intensity.toFixed(m.dec) + " " + m.unit;
    if(old.intensity == null) t += " · 对照无产量样本、不计增减幅";
    else if(chg == null) t += " · 对照 " + old.intensity.toFixed(m.dec) + " " + m.unit + "（对照强度为 0、不计增幅）";
    else t += " · 对照 " + old.intensity.toFixed(m.dec) + " " + m.unit + " · 增减幅 " + (chg >= 0 ? "+" : "−") + Math.abs(chg).toFixed(1) + "%";
    el.textContent = t + cov;
  });
}
