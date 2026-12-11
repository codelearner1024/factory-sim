"use strict";
/* ================= R71 · 预测校准建议（顾问式 · 只建议不自动改预测） =================
 * 承 R70 精度台账：台账测出系统性偏差后，本节把偏差变成一条可执行建议，
 * 闭合预测 PDCA（测 → 校 → 再测）。铁律：只展示建议，绝不自动改动 R55
 * 预测函数（fc55Forecast / fc55ForecastDay）的任何输出——预测节其余读数
 * 与本轮前逐值一致（探针以「同输入同输出」回归断言 + 指纹自证）。
 * fcal71FromRows 为纯函数：入参 = 精度行数组（实测传 FCA70.rows、探针传
 * 构造行），窗口 = 末 winDays 行；有效行 = ape 非空（实际 > 0，与 R70 统
 * 计同口径、实际 0 跳过并计数）。三态：insufficient（窗口已落账 N <
 * minSamples 或无有效行/分母为 0 → 不给系数）/ tolerated（N 够但 |bias|
 * < biasTol → 不给系数）/ advise（给系数 + 样本内回测对照）。建议系数 =
 * Σ实际 ÷ Σ预测（有效行总量比），钳制 [coefLo, coefHi]；样本内回测 =
 * 以（钳制后、取整到千分位的）系数逐日重算校准后预测的 MAPE / bias，
 * 与原始 fca70Stats70 同式。汇算纯只读、不新采数据、无新落账与存档字段
 * （校准是台账的纯派生）；渲染 renderFcal71 由 renderFca70 同节奏带刷、
 * 自带签名守卫（fc55 懒节内、不新增懒登记与几何、零 DrawCall）。计时无
 * 新增（时间基准总表第 69 项）。 */
function fcal71FromRows(rows){
  var C = CONFIG.r71;
  var win = rows.slice(-C.winDays);
  var valid = win.filter(function(r){ return r.ape != null; });
  var out = { state: "insufficient", n: win.length, valid: valid.length, skippedZero: win.length - valid.length,
              winDays: C.winDays, sumPred: 0, sumAct: 0, coef: null, coefRaw: null, clamped: false,
              mape: null, bias: null, calMape: null, calBias: null };
  valid.forEach(function(r){ out.sumPred += r.predBottles; out.sumAct += r.actBottles; });
  if(win.length < C.minSamples || !valid.length || out.sumPred <= 0 || out.sumAct <= 0) return out;
  var st = fca70Stats70(win);
  out.mape = st.mape; out.bias = st.bias;
  if(st.bias == null){ out.state = "insufficient"; return out; }
  if(Math.abs(st.bias) < C.biasTol){ out.state = "tolerated"; return out; }
  var raw = out.sumAct / out.sumPred;
  out.coefRaw = Math.round(raw * 1000) / 1000;
  out.coef = Math.round(Math.min(C.coefHi, Math.max(C.coefLo, raw)) * 1000) / 1000;
  out.clamped = out.coef !== out.coefRaw;
  var sumCalP = 0, sumApe = 0;
  valid.forEach(function(r){ var cp = r.predBottles * out.coef; sumCalP += cp; sumApe += Math.abs(cp - r.actBottles) / r.actBottles; });
  out.calMape = Math.round(sumApe / valid.length * 1000) / 1000;
  out.calBias = Math.round((sumCalP - out.sumAct) / out.sumAct * 1000) / 1000;
  out.state = "advise";
  return out;
}
function fcal71(){ return fcal71FromRows(FCA70.rows); }
var __fcal71Sig = "";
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

window.__r55 = function(){
  return { cfg: CONFIG.r55, forecast: fc55Forecast(), backtest: fc55Backtest(),
           fcDays: Object.keys(FC55.days).length, arrivals: SAT.arrivals.length,
           ucDay: uc55Agg("day"), ucWeek: uc55Agg("week") };
};
window.__r55Probe = {
  /* A 项探针：① 到达台账逐日对账——FC55.days 与 SAT.arrivals 独立重数逐日比
   * （样本天数与逐日单数/瓶数差 = 0）；② 恒等断言——修正 = 1 且季节中性时预
   * 测 ≡ 到达模型期望；③ 预测/回测读数零副作用（指纹前后相等）。
   * 样本不足时先真实开跑泵送攒到达（__pumpSim 同步泵，与 coverRun 同法）。 */
  fcRun: function(){
    var pumpedMin = 0;
    function ready(){ return fc55Backtest().samples >= 1 && SAT.arrivals.length >= 3; }
    if(!ready() && typeof window.__pumpSim === "function"){
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var keepSpeed = S.speed; S.speed = 4;
      var m0 = S.simMin, guard = 0;
      while(guard++ < 300 && !ready()) window.__pumpSim(60);
      pumpedMin = Math.round(S.simMin - m0);
      S.speed = keepSpeed;
    }
    var recount = {};
    SAT.arrivals.forEach(function(a){ var d = Math.floor(a.t / 1440); var R = recount[d] || (recount[d] = { n: 0, bottles: 0 }); R.n++; R.bottles += a.target; });
    var dayDiff = 0;
    Object.keys(FC55.days).forEach(function(k){ var D = FC55.days[k], R = recount[k] || { n: 0, bottles: 0 }; dayDiff = Math.max(dayDiff, Math.abs(D.n - R.n), Math.abs(D.bottles - R.bottles)); });
    var curDay = Math.floor(S.simMin / 1440);
    var samplesRecount = Object.keys(recount).filter(function(d){ return +d < curDay; }).length;
    var bt = fc55Backtest();
    var idF = fc55ForecastDay(curDay + 1, { sat: SAT.value, season: 1, corr: 1 });
    var idE = fc55Expect(SAT.value, 1);
    var identityDiff = Math.round(Math.abs(idF.bottles - idE.bottlesPerDay) * 1000) / 1000;
    var fpA = fp55(); var f1 = fc55Forecast(); var b1 = fc55Backtest(); var fpB = fp55();
    return { pumpedMin: pumpedMin, arrivals: SAT.arrivals.length, ledgerDays: Object.keys(FC55.days).length,
             dayDiff: dayDiff, btSamples: bt.samples, samplesRecount: samplesRecount, sampleDiff: Math.abs(bt.samples - samplesRecount),
             mape: bt.mape, bias: bt.bias, biasDir: bt.biasDir, identityDiff: identityDiff,
             corrNow: f1.corr, corrOk: f1.corrInfo ? f1.corrInfo.ok : null, pure: fpA === fpB,
             ok: dayDiff === 0 && bt.samples === samplesRecount && bt.samples >= 1 && identityDiff <= 0.5 && fpA === fpB };
  },
  /* B 项探针：① 分项合计与成本总账对账——uc55CatTotals 与 Σ ledgerCost 两条
   * 独立聚合路径差 = 0（取整内）；② 方向断言——探针构造数据（不改生产）：同
   * 一成本下产量翻倍，固定性分摊项（固定费用/罚金/召回）单瓶值恰减半、合计
   * 单瓶下降；③ 汇算零副作用（指纹前后相等）。 */
  ucRun: function(){
    var cats = uc55CatTotals(), lt = uc55LedgerTotal();
    var sumDiff = Math.round(Math.abs(cats.total - lt) * 1000) / 1000;
    var day = uc55Agg("day"), week = uc55Agg("week");
    var fake = { raw: 1000, power: 800, steam: 300, water: 100, fine: 200, recall: 100, varc: 900, fixed: 2000, co: 150, spare: 50, total: 5600 };
    var p1 = uc55PerBottle(fake, 10000), p2 = uc55PerBottle(fake, 20000);
    var dirOk = Math.abs(p2.fixed - p1.fixed / 2) < 1e-12 && Math.abs(p2.fine - p1.fine / 2) < 1e-12 && Math.abs(p2.recall - p1.recall / 2) < 1e-12 && p2.total < p1.total;
    var fpA = fp55(); var x = uc55Agg("day"); var y = uc55Agg("week"); var fpB = fp55();
    return { sumDiff: sumDiff, dayGood: day.good, dayTotal: Math.round(day.cats.total * 100) / 100,
             dayPerTotal: day.per.total == null ? null : Math.round(day.per.total * 10000) / 10000,
             daySumDiff: day.sumDiff, weekDays: week.days, weekGood: week.good,
             dirOk: dirOk, pure: fpA === fpB,
             ok: sumDiff < 0.01 && (day.sumDiff == null || day.sumDiff < 0.01) && dirOk && fpA === fpB };
  }
};
window.__r55Check = function(){
  var c54 = window.__r54Check();
  var out = {}; Object.keys(c54).forEach(function(k){ out[k] = c54[k]; });
  out.r55 = window.__r55();
  var cats = uc55CatTotals();
  var idF = fc55ForecastDay(Math.floor(S.simMin / 1440) + 1, { sat: SAT.value, season: 1, corr: 1 });
  var idE = fc55Expect(SAT.value, 1);
  out.r55assert = { configOk: !!(CONFIG.r55 && CONFIG.r55.fcWindowMin === 2880 && CONFIG.r55.fcMinSpanMin === 120 && CONFIG.r55.ucWeekDays === 7),
                    fcPanel: !!document.getElementById("fc55Out"), btPanel: !!document.getElementById("fc55Bt"), ucPanel: !!document.getElementById("uc55Out"),
                    identityDiff: Math.round(Math.abs(idF.bottles - idE.bottlesPerDay) * 1000) / 1000,
                    ucSumDiff: Math.round(Math.abs(cats.total - uc55LedgerTotal()) * 1000) / 1000,
                    catsNamed: UC55CATS.length, fcCats: ["raw", "power", "steam", "fine", "recall"].every(function(k){ return cats[k] != null; }),
                    whOk: window.__whCheck().ok };
  out.r55assert.ok = out.r55assert.configOk && out.r55assert.fcPanel && out.r55assert.btPanel && out.r55assert.ucPanel && out.r55assert.identityDiff <= 0.5 && out.r55assert.ucSumDiff < 0.01 && out.r55assert.fcCats && out.r55assert.whOk;
  return out;
};
try { uc55Ensure(); } catch(e55){}   /* R59：数据基线 ensure 保持急切（单瓶成本分段基线口径）；两节首渲改由懒构建门在激活后同节奏完成 */

