"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r71-calibration.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderFcal71(){
  var el = document.getElementById("fcal71Out"); if(!el) return;
  var c = fcal71(), C = CONFIG.r71;
  var sig = [c.state, c.n, c.valid, c.coef, c.mape, c.bias, c.calMape, FCA70.rows.length].join("|") + "@" + Math.floor(S.simMin / 60);
  if(sig === __fcal71Sig) return; __fcal71Sig = sig;
  function pct(x){ return x == null ? "—" : (x * 100).toFixed(1) + "%"; }
  function spct(x){ return x == null ? "—" : (x >= 0 ? "+" : "") + (x * 100).toFixed(1) + "%"; }
  var L = [];
  if(c.state === "insufficient"){
    L.push("样本不足，暂不给校准建议：校准窗口（近 " + C.winDays + " 个已落账日）内已落账 N=" + c.n + " 日（有效样本 " + c.valid + " 日" + (c.skippedZero ? "、实际 0 跳过 " + c.skippedZero + " 日" : "") + "），需 N ≥ " + C.minSamples + " 个已落账日才汇算建议系数。开局读数（R70 首测滚动偏差 +149.6–153.3% 系统性高估）为 N=2 小样本，先积累样本再谈校准，不拿两天数据定系数。");
  } else if(c.state === "tolerated"){
    L.push("偏差在容差内，无需校准：近 " + c.n + " 个已落账日滚动偏差 " + spct(c.bias) + "（|偏差| < 容差 " + (C.biasTol * 100).toFixed(0) + "%）、MAPE " + pct(c.mape) + "（有效样本 " + c.valid + " 日" + (c.skippedZero ? "、实际 0 跳过 " + c.skippedZero + " 日" : "") + "）。此幅度的系统性偏差与单日随机波动同量级，硬套系数只会拟合噪声——维持现行预测、继续积累样本复看。");
  } else {
    L.push("建议校准系数 ×" + c.coef.toFixed(3) + "：= 窗口 Σ实际 " + fmt(c.sumAct) + " 瓶 ÷ Σ预测 " + fmt(c.sumPred) + " 瓶（原始比 " + c.coefRaw.toFixed(3) + (c.clamped ? "，超出钳制区间 [" + C.coefLo + ", " + C.coefHi + "]、已钳至 " + c.coef.toFixed(3) : "，在钳制区间 [" + C.coefLo + ", " + C.coefHi + "] 内") + "）。当前滚动偏差 " + spct(c.bias) + "（" + (c.bias > 0 ? "系统性高估" : "系统性低估") + "）、原始 MAPE " + pct(c.mape) + "（窗口 " + c.n + " 日、有效样本 " + c.valid + " 日" + (c.skippedZero ? "、实际 0 跳过 " + c.skippedZero + " 日" : "") + "）。");
    L.push("样本内回测（把系数套回同窗已落账日逐日重算）：MAPE " + pct(c.mape) + " → " + pct(c.calMape) + "、偏差 " + spct(c.bias) + " → " + spct(c.calBias) + "。⚠ 样本内回测，效果待新样本验证——系数与验证同出一批数据、结果必然偏乐观，禁止当作未来精度承诺；真实效果看后续新落账日的 R70 滚动读数是否收敛。");
  }
  L.push("纪律：本建议只展示——绝不自动改动 R55 预测函数的任何输出，是否采纳、采纳多少由人决定；系数与回测全部由 FCA70 精度台账既有落账行汇算、不新采数据（参数 CONFIG.r71：窗口 " + C.winDays + " 日 / 样本下限 " + C.minSamples + " / 钳制 [" + C.coefLo + ", " + C.coefHi + "] / 偏差容差 " + (C.biasTol * 100).toFixed(0) + "%）。");
  el.textContent = L.join("\n");
}
