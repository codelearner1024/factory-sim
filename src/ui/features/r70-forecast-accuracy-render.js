"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r70-forecast-accuracy.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderFca70(){
  var el = document.getElementById("fca70Out"); if(!el) return;
  if(typeof renderFcal71 === "function") renderFcal71();   /* R71：校准建议小节同节同节奏刷新（自带签名守卫） */
  var a = fca70Agg(), C = CONFIG.r70;
  var sig = [a.n, a.roll.mape, a.roll.bias, a.snaps].join("|") + "@" + Math.floor(S.simMin / 60);
  if(sig === __fca70Sig) return; __fca70Sig = sig;
  if(!a.n){
    el.textContent = "精度台账尚无已落账生产日（N=0）：每个生产日在开工时点留存当日预测（只用当日 00:00 原点之前的数据生成、冻结不改），日终（跨日 / 日报翻页）与到达台账实际对账落账一行——样本随游玩天数积累，不事后重算冒充当时预测。";
    return;
  }
  var r = a.roll, L = [];
  L.push("已落账样本 N=" + a.n + " 个生产日（已留存预测 " + a.snaps + " 日）" + (a.lowSample ? " —— 样本积累中（N < " + C.minSamples + "），精度读数仅供参考" : ""));
  L.push("滚动近 " + r.n + " 个已落账日：MAPE " + (r.mape == null ? "—" : (r.mape * 100).toFixed(1) + "%") + " · 平均偏差 " + (r.bias == null ? "—" : (r.bias >= 0 ? "+" : "") + (r.bias * 100).toFixed(1) + "%") + "（" + r.biasDir + "）" + (r.skippedZero ? " · 实际为 0 跳过 " + r.skippedZero + " 日（计数披露）" : ""));
  L.push("口径：MAPE = 逐日 |预测−实际| ÷ 实际 的均值；平均偏差 = Σ(预测−实际) ÷ Σ实际（正 = 系统性高估、负 = 系统性低估，与 R55 回测偏差同式）；实际为 0 的日子跳过并计数。预测 = 该日开工时点以原点之前数据留存的冻结值，非事后重算（参数 CONFIG.r70）。");
  L.push("逐日精度（最近 " + a.table.length + " 日 · 预测 / 实际 / 误差%）：");
  a.table.forEach(function(row){
    var perTxt = row.per.map(function(p){
      var nm = p.pid; for(var i = 0; i < PRODUCTS.length; i++) if(PRODUCTS[i].id === p.pid) nm = PRODUCTS[i].name;
      return nm + " " + (p.ape == null ? "—" : (p.ape * 100).toFixed(1) + "%");
    }).join(" · ");
    L.push("· 第 " + (row.day + 1) + " 个生产日：预测 " + fmt(row.predBottles) + " 瓶（" + row.predOrders + " 单）/ 实际 " + fmt(row.actBottles) + " 瓶（" + row.actOrders + " 单）· 误差 " + (row.ape == null ? "—（实际 0，按口径跳过）" : (row.ape * 100).toFixed(1) + "%") + "｜各产品误差 " + perTxt);
  });
  el.textContent = L.join("\n");
}
