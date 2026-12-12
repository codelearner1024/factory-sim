"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r55-demand-cost.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderFc55(){
  var out = document.getElementById("fc55Out"), bt = document.getElementById("fc55Bt");
  if(!out || !bt) return;
  if(typeof renderFca70 === "function") renderFca70();   /* R70：精度台账小节同节同节奏刷新（自带签名守卫） */
  var f = fc55Forecast(), b = fc55Backtest();
  var sig = [f.dayIdx, f.orders, f.bottles, f.corr, b.samples, b.mape, b.bias, SAT.arrivals.length].join("|") + "@" + Math.floor(S.simMin / 60);
  if(sig === __fc55Sig) return; __fc55Sig = sig;
  var ci = f.corrInfo || {};
  var lines = ["下一生产日：第 " + (f.dayIdx + 1) + " 个生产日（simMin 第 " + f.dayIdx + " 天）· 季节需求因子 ×" + f.seasonDemand + " · 满意度 " + f.sat + "（到达模型当前口径）",
    "模型基线（季节中性）：单 " + f.baseOrders + " · " + fmt(f.baseBottles) + " 瓶 → ×季节² ×修正 " + f.corr + " 后：",
    "合计预测：单 " + f.orders + " · " + fmt(f.bottles) + " 瓶（预测值，非承诺）"];
  f.perProduct.forEach(function(r){ lines.push("· " + r.name + "：单 " + r.orders + " · " + fmt(r.bottles) + " 瓶"); });
  lines.push(ci.ok ? "修正系数 " + f.corr + " = 窗口实际到达 " + fmt(ci.actual) + " 瓶 ÷ 模型期望 " + fmt(ci.expected) + " 瓶（窗口跨度 " + fmt(ci.spanMin) + " 分、原始比 " + ci.raw + "、钳制 [0.5, 2.0]）"
                   : "修正系数 1.00（窗口可用跨度 " + fmt(ci.spanMin || 0) + " 分 < " + CONFIG.r55.fcMinSpanMin + " 分，样本不足不硬算）");
  out.textContent = lines.join("\n");
  if(!b.samples){
    bt.textContent = "尚无完整历史生产日可回测（到达台账实有 " + Object.keys(FC55.days).length + " 天、完整日 0 天）——跨过至少一个完整生产日后逐日重演对账。样本不足如实标注，不硬报精度。";
  } else {
    var bl = ["回测样本 " + b.samples + " 个完整生产日（台账实有）· MAPE " + (b.mape == null ? "—" : (b.mape * 100).toFixed(1) + "%") + " · 偏差 " + (b.bias == null ? "—" : (b.bias >= 0 ? "+" : "") + (b.bias * 100).toFixed(1) + "%") + "（" + b.biasDir + "）"];
    b.rows.forEach(function(r){ bl.push("· 第 " + (r.day + 1) + " 个生产日：预测 " + fmt(r.fcBottles) + " 瓶 / 实际 " + fmt(r.actBottles) + " 瓶（" + r.actOrders + " 单）· 误差 " + (r.ape == null ? "—" : (r.ape * 100).toFixed(1) + "%") + " · 当日修正 " + r.corr + (r.corrOk ? "" : "（样本不足取 1）")); });
    bt.textContent = bl.join("\n");
  }
}
function renderUc55(){
  var el = document.getElementById("uc55Out"); if(!el) return;
  var d = uc55Agg("day"), w = uc55Agg("week");
  var sig = [Math.round(d.cats.total), d.good, Math.round(w.cats.total), w.good, w.days].join("|") + "@" + Math.floor(S.simMin / 60);
  if(sig === __uc55Sig) return; __uc55Sig = sig;
  function block(title, a){
    var L = [title + "：总成本 " + fmtMoney(a.cats.total) + " · 良品产量 " + fmt(a.good) + " 瓶（OEE52 良品口径）· 单瓶合计 " + (a.per.total == null ? "—（暂无良品产量）" : "¥" + a.per.total.toFixed(4))];
    UC55CATS.forEach(function(c){ L.push("· " + c[1] + "：" + fmtMoney(a.cats[c[0]]) + (a.per[c[0]] == null ? "" : "（¥" + a.per[c[0]].toFixed(4) + "/瓶）")); });
    return L;
  }
  var lines = block("当日", d);
  lines.push("对账：分项合计 − 成本总账当日增量 差 = ¥" + (d.sumDiff == null ? "—" : d.sumDiff.toFixed(3)) + "（两条独立聚合路径同源对账，取整内）");
  lines = lines.concat(block("近 7 日（覆盖 " + w.days + " 天）", w));
  el.textContent = lines.join("\n");
}
