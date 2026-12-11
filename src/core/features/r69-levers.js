"use strict";
/* ================= [M1] R69 · 推演扩杠杆（R48 what-if 续作） =================
 * 两根杠杆全部落在 R48 推演内（wi48Params / wi48Simulate / wi48Run / wi48Render
 * 的 R69 段），口径见 CONFIG.r69 注释：加班 = 到达窗后续产 + 工时账人力；
 * 扩链 = 灭菌吞吐 ×1.95 实测折算（未建成时）、投资仅参考标注不入当日成本。
 * 本段只加读数口 / 探针 / 断言链，不新增任何状态（WI48.ster2 为面板态、
 * 与 peak 同纪律不进存档）。探针 leverRun69 四验：① 中立位回退恒等——
 * 显式中立参数与 R48 默认参数两路 scenario/smooth/profitLo/profitHi 逐值差 0；
 * ② 加班 0→1→2 小时完成单数与产出瓶数单调非减、加班人力随档递增；
 * ③ 扩链灭菌等待 ≤ 单链基线、吞吐比与 1.95× 折算一致（已建成时比 = 1 并
 * 如实标注无增量）；④ 组合（加班 2 小时 + 扩链）输出全有限、毛利区间
 * lo ≤ hi、完成单数不低于中立位；全程状态指纹不变（纯读数）。 */
window.__r69 = function(){
  return { cfg: CONFIG.r69, built: wi69SterBuilt69(),
           thruNow: Math.round(wi69SterThru69(product, false) * 10) / 10,
           thruLever: Math.round(wi69SterThru69(product, true) * 10) / 10,
           capNow: Math.round(wi69CapPerMin69(product, false)), capLever: Math.round(wi69CapPerMin69(product, true)),
           otLaborPerHour: wi69OtLabor69(S.simMin, CONFIG.r48.whatif.horizonMin, 60),
           panel: { ot: !!document.getElementById("wiOt69"), sterBtn: !!document.getElementById("wiSterBtn69"), sterOn: WI48.ster2 },
           last: WI48.last ? { params: WI48.last.params, marginal69: WI48.last.marginal69 } : null };
};
window.__r69Probe = {
  leverRun69: function(){
    var f0 = wi48Fingerprint();
    var neutral = wi48Run({ otHours: 0, ster2: false });
    var legacy = wi48Run({});
    var scenDiff = 0;
    ["doneOrders", "arrivedOrders", "fine", "profit", "producedTotal", "stallMin", "sterWaitAvg", "sterBacklogEnd", "backlogLeft", "fixedCost", "otLaborCost"].forEach(function(k){
      scenDiff = Math.max(scenDiff, Math.abs(neutral.scenario[k] - legacy.scenario[k]), Math.abs(neutral.smooth[k] - legacy.smooth[k]));
    });
    var neutralDiff = Math.max(scenDiff, Math.abs(neutral.profitLo - legacy.profitLo), Math.abs(neutral.profitHi - legacy.profitHi));
    var ot0 = wi48Run({ otHours: 0 }), ot1 = wi48Run({ otHours: 1 }), ot2 = wi48Run({ otHours: 2 });
    var otMono = ot1.scenario.doneOrders >= ot0.scenario.doneOrders && ot2.scenario.doneOrders >= ot1.scenario.doneOrders
              && ot1.scenario.producedTotal >= ot0.scenario.producedTotal && ot2.scenario.producedTotal >= ot1.scenario.producedTotal;
    var otLaborMono = ot0.scenario.otLaborCost === 0 && ot1.scenario.otLaborCost > 0 && ot2.scenario.otLaborCost >= ot1.scenario.otLaborCost;
    var sterOff = wi48Run({ ster2: false }), sterOn = wi48Run({ ster2: true });
    var waitOk = sterOn.scenario.sterWaitAvg <= sterOff.scenario.sterWaitAvg + 1e-9;
    var thruBase = wi69SterThru69(product, false), thruLev = wi69SterThru69(product, true);
    var ratio = thruBase > 0 ? Math.round(thruLev / thruBase * 1000) / 1000 : null;
    var ratioExp = wi69SterBuilt69() ? 1 : CONFIG.r69.ster2Factor;
    var ratioOk = ratio !== null && Math.abs(ratio - ratioExp) < 0.002;
    var combo = wi48Run({ otHours: 2, ster2: true });
    var fin = function(v){ return typeof v === "number" && isFinite(v); };
    var comboOk = fin(combo.scenario.doneOrders) && fin(combo.scenario.fine) && fin(combo.profitLo) && fin(combo.profitHi)
               && combo.profitLo <= combo.profitHi + 1e-9 && combo.scenario.doneOrders >= neutral.scenario.doneOrders
               && combo.scenario.sterWaitAvg <= neutral.scenario.sterWaitAvg + 1e-9 && isFinite(combo.marginal69);
    var pure = JSON.stringify(f0) === JSON.stringify(wi48Fingerprint());
    var ok = neutralDiff === 0 && otMono && otLaborMono && waitOk && ratioOk && comboOk && pure;
    return { neutralDiff: neutralDiff, built: wi69SterBuilt69(),
             otDone: [ot0.scenario.doneOrders, ot1.scenario.doneOrders, ot2.scenario.doneOrders],
             otProduced: [ot0.scenario.producedTotal, ot1.scenario.producedTotal, ot2.scenario.producedTotal],
             otLabor: [ot0.scenario.otLaborCost, ot1.scenario.otLaborCost, ot2.scenario.otLaborCost],
             otMono: otMono, otLaborMono: otLaborMono,
             sterWait: { off: sterOff.scenario.sterWaitAvg, on: sterOn.scenario.sterWaitAvg }, waitOk: waitOk,
             thruRatio: ratio, ratioExp: ratioExp, ratioOk: ratioOk,
             combo: { done: combo.scenario.doneOrders, fine: combo.scenario.fine, profitLo: Math.round(combo.profitLo), profitHi: Math.round(combo.profitHi), marginal: combo.marginal69 }, comboOk: comboOk,
             pure: pure, ok: ok };
  }
};
window.__r69Check = function(){
  var c68 = window.__r68Check();
  var out = {}; Object.keys(c68).forEach(function(k){ out[k] = c68[k]; });
  var lv = window.__r69Probe.leverRun69();
  out.r69 = window.__r69();
  out.r69assert = {
    configOk: !!(CONFIG.r69 && CONFIG.r69.ster2Factor === 1.95 && CONFIG.r69.overtimeHours.length === 3 && CONFIG.r69.ster2CostYuan === CONFIG.r37.ster2.costYuan && CONFIG.r69.ster2BuildMin === CONFIG.r37.ster2.buildMinutes),
    panelOk: !!document.getElementById("wiOt69") && !!document.getElementById("wiSterBtn69") && !!document.getElementById("wiOut48"),
    leverOk: lv.ok, neutralDiff: lv.neutralDiff, otMono: lv.otMono, waitOk: lv.waitOk, ratioOk: lv.ratioOk, comboOk: lv.comboOk, pure: lv.pure,
    whOk: window.__whCheck().ok
  };
  out.r69assert.ok = out.r69assert.configOk && out.r69assert.panelOk && out.r69assert.leverOk && out.r69assert.whOk;
  return out;
};

window.__r70 = function(){
  return { cfg: CONFIG.r70, agg: fca70Agg(), rows: FCA70.rows.length, snaps: Object.keys(FCA70.snaps).length,
           lastDay: FCA70.lastDay, panel: !!document.getElementById("fca70Out") };
};
window.__r70Probe = {
  /* A 项探针：① 留存时点自证——抽最近 2 个已落账日，留存快照与「以当日
   * 00:00 原点之前数据重演的生成时点预测」（fc55ForecastDay + fc55SatAt /
   * fc55Corr 原点口径）逐项（总瓶数/总单数/逐产品瓶数）差 = 0，且留存时刻
   * atMin 落在该生产日内、精度行预测与快照逐值一致——证明落账的是当时留
   * 存值、非事后用当日数据重算；② 实际对账——精度行实际（总量 + 逐产品）
   * 与 SAT.arrivals 逐单独立重放差 = 0（到达台账同源）；③ 滚动 MAPE/bias
   * 与精度行逐行独立重算差 = 0、实际为 0 跳过计数一致；④ 留存不漂移——当
   * 日快照在当日新到达泵送后逐字不变；⑤ 样本计数口径（N = 已落账行数、
   * lowSample 与 CONFIG.minSamples 一致）+ 汇算/渲染指纹纯度。
   * 样本不足时先真实开跑泵送攒已落账日（__pumpSim 同步泵、跨日由 tick 落
   * 账，与 fcRun 同法）。 */
  accRun70: function(){
    var pumpedMin = 0;
    if(FCA70.rows.length < 2 && typeof window.__pumpSim === "function"){
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var keepSpeed = S.speed; S.speed = 4;
      var m0 = S.simMin, guard = 0;
      while(guard++ < 400 && FCA70.rows.length < 2) window.__pumpSim(60);
      pumpedMin = Math.round(S.simMin - m0);
      S.speed = keepSpeed;
    }
    var sample = FCA70.rows.slice(-2);
    var retentionDiff = 0, satOriginDiff = 0, corrOriginDiff = 0, atMinOk = sample.length >= 2;
    sample.forEach(function(row){
      var snap = FCA70.snaps[row.day];
      if(!snap){ retentionDiff = 999; atMinOk = false; return; }
      var origin = row.day * 1440;
      /* 完整性：留存值 ≡ 以留存输入（satV/corr）走同一纯函数的输出、行与快照逐值一致 */
      var f = fc55ForecastDay(row.day, { sat: snap.satV, corr: snap.corr });
      retentionDiff = Math.max(retentionDiff, Math.abs(f.bottles - snap.bottles), Math.abs(f.orders - snap.orders), Math.abs(row.predBottles - snap.bottles), Math.abs(row.predOrders - snap.orders));
      f.perProduct.forEach(function(pp, i){ if(snap.per[i]) retentionDiff = Math.max(retentionDiff, Math.abs(pp.bottles - snap.per[i].bottles), Math.abs(pp.orders - snap.per[i].orders)); });
      /* 出处：原点之前已有到达记录时，留存 satV 必须与原点口径重读逐值一致（证明
       * 输入取自原点、非当日数据）；无原点前记录的日子（开局日）sat 取生成时点
       * 现值、构造上无从泄漏当日数据，以 corr 出处与留存时刻代证。corr 只依赖
       * 原点之前到达（窗口右端 = 原点、台账不回滚），任意时点重算同值。 */
      var hasPre = SAT.arrivals.length && SAT.arrivals[0].t < origin;
      if(hasPre) satOriginDiff = Math.max(satOriginDiff, Math.abs(fc55SatAt(origin) - snap.satV));
      corrOriginDiff = Math.max(corrOriginDiff, Math.abs(fc55Corr(origin, snap.satV).corr - snap.corr));
      if(!(snap.atMin >= origin && snap.atMin < origin + 1440)) atMinOk = false;
    });
    var actDiff = 0;
    sample.forEach(function(row){
      var n = 0, b = 0, byPid = {};
      SAT.arrivals.forEach(function(a2){ if(Math.floor(a2.t / 1440) === row.day){ n++; b += a2.target; var P = byPid[a2.pid] || (byPid[a2.pid] = { n: 0, bottles: 0 }); P.n++; P.bottles += a2.target; } });
      actDiff = Math.max(actDiff, Math.abs(n - row.actOrders), Math.abs(b - row.actBottles));
      row.per.forEach(function(p){ var P = byPid[p.pid] || { n: 0, bottles: 0 }; actDiff = Math.max(actDiff, Math.abs(P.n - p.actOrders), Math.abs(P.bottles - p.actBottles)); });
    });
    var agg = fca70Agg();
    var rollRows = FCA70.rows.slice(-CONFIG.r70.rollDays);
    var valid = rollRows.filter(function(r){ return r.actBottles > 0; });
    var mape2 = valid.length ? Math.round(valid.reduce(function(a2, r){ return a2 + Math.abs(r.predBottles - r.actBottles) / r.actBottles; }, 0) / valid.length * 1000) / 1000 : null;
    var sumP = valid.reduce(function(a2, r){ return a2 + r.predBottles; }, 0), sumA = valid.reduce(function(a2, r){ return a2 + r.actBottles; }, 0);
    var bias2 = sumA > 0 ? Math.round((sumP - sumA) / sumA * 1000) / 1000 : null;
    var mapeDiff = (agg.roll.mape === null || mape2 === null) ? (agg.roll.mape === mape2 ? 0 : 999) : Math.abs(agg.roll.mape - mape2);
    var biasDiff = (agg.roll.bias === null || bias2 === null) ? (agg.roll.bias === bias2 ? 0 : 999) : Math.abs(agg.roll.bias - bias2);
    var skippedOk = agg.roll.skippedZero === (rollRows.length - valid.length);
    var curDay = Math.floor(S.simMin / 1440);
    fca70Capture70(curDay);
    var snapBefore = JSON.stringify(FCA70.snaps[curDay]);
    if(typeof window.__pumpSim === "function"){
      var ks = S.speed; S.speed = 4;
      for(var pi = 0; pi < 3; pi++) window.__pumpSim(30);
      S.speed = ks;
    }
    var driftOk = JSON.stringify(FCA70.snaps[curDay]) === snapBefore && Math.floor(S.simMin / 1440) === curDay;
    var nOk = agg.n === FCA70.rows.length && agg.lowSample === (agg.n < CONFIG.r70.minSamples);
    var fpA = fp70(); var a1 = fca70Agg(); renderFca70(); var fpB = fp70();
    var ok = sample.length >= 2 && retentionDiff === 0 && satOriginDiff === 0 && corrOriginDiff === 0 && atMinOk && actDiff === 0 && mapeDiff === 0 && biasDiff === 0 && skippedOk && driftOk && nOk && fpA === fpB;
    return { pumpedMin: pumpedMin, rows: FCA70.rows.length, sampledDays: sample.map(function(r){ return r.day; }),
             retentionDiff: retentionDiff, satOriginDiff: satOriginDiff, corrOriginDiff: corrOriginDiff, atMinOk: atMinOk, actDiff: actDiff, mapeDiff: mapeDiff, biasDiff: biasDiff,
             skippedOk: skippedOk, driftOk: driftOk, nOk: nOk, mape: agg.roll.mape, bias: agg.roll.bias, biasDir: agg.roll.biasDir,
             lowSample: agg.lowSample, pure: fpA === fpB, ok: ok };
  }
};
window.__r70Check = function(){
  var c69 = window.__r69Check();
  var out = {}; Object.keys(c69).forEach(function(k){ out[k] = c69[k]; });
  out.r70 = window.__r70();
  /* 公式口径自检：构造行走纯函数 fca70Stats70（不改生产）——MAPE 均值、bias
   * 同式、实际 0 跳过且计数披露三项逐值验。 */
  var fake = [{ day: 1, predBottles: 110, actBottles: 100, ape: 0.1 }, { day: 2, predBottles: 90, actBottles: 100, ape: 0.1 }, { day: 3, predBottles: 50, actBottles: 0, ape: null }];
  var fs = fca70Stats70(fake);
  var formulaOk = fs.n === 3 && fs.valid === 2 && fs.skippedZero === 1 && Math.abs(fs.mape - 0.1) < 1e-9 && Math.abs(fs.bias) < 1e-9 && fs.biasDir === "无明显系统性偏差";
  var fpA = fp70(); var ag = fca70Agg(); var fpB = fp70();
  out.r70assert = {
    configOk: !!(CONFIG.r70 && CONFIG.r70.rollDays === 7 && CONFIG.r70.tableDays === 10 && CONFIG.r70.minSamples === 5 && CONFIG.r70.rowsCap >= 30),
    panelOk: !!document.getElementById("fca70Out"),
    formulaOk: formulaOk, aggPure: fpA === fpB,
    captureOk: !!FCA70.snaps[Math.floor(S.simMin / 1440)],
    whOk: window.__whCheck().ok
  };
  out.r70assert.ok = out.r70assert.configOk && out.r70assert.panelOk && out.r70assert.formulaOk && out.r70assert.aggPure && out.r70assert.captureOk && out.r70assert.whOk;
  return out;
};
window.__r70SaveCheck = function(){
  var fcaB = JSON.stringify({ snaps: FCA70.snaps, rows: FCA70.rows, lastDay: FCA70.lastDay });
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!(env.payload.fca70 && env.payload.fca70.rows && env.payload.fca70.snaps);
  saveRestore(env.payload);
  var fcaA = JSON.stringify({ snaps: FCA70.snaps, rows: FCA70.rows, lastDay: FCA70.lastDay });
  return { ok: inPayload && fcaA === fcaB, inPayload: inPayload, fcaKept: fcaA === fcaB,
           rows: FCA70.rows.length, snaps: Object.keys(FCA70.snaps).length };
};

window.__r71 = function(){
  return { cfg: CONFIG.r71, calib: fcal71(), rows: FCA70.rows.length,
           panel: !!document.getElementById("fcal71Out") };
};
window.__r71Probe = {
  /* A 项探针：① 建议系数与样本内回测同窗独立重算差 = 0（探针自遍历
   * FCA70.rows 窗口行汇算 Σ实际/Σ预测 + 逐行套系数重算 MAPE/bias，不走
   * fcal71FromRows）；样本不足时先真实开跑泵送攒已落账日（与 accRun70
   * 同法），攒满后窗口偏差若在容差内则 advise 态不强求、以构造行代证；
   * ② 双态构造实测——临时以构造行替换 FCA70.rows（测毕逐字还原）：N<5
   * 高偏差行 → state=insufficient 且 DOM 文案「样本不足，暂不给校准建
   * 议」；N≥5 低偏差行 → state=tolerated 且 DOM 文案「偏差在容差内，无需
   * 校准」；N≥5 高偏差行 → state=advise 且 DOM 含系数与样本内回测标注；
   * ③ 预测输出不变——构造/汇算/渲染全程前后 fc55Forecast() 同输入同输
   * 出逐字一致 + 台账指纹 fp70 不变（建议只展示、绝不改预测的回归断
   * 言）；④ 还原后 rows 逐字复原。 */
  calRun71: function(){
    var pumpedMin = 0;
    if(FCA70.rows.length < CONFIG.r71.minSamples && typeof window.__pumpSim === "function"){
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var keepSpeed = S.speed; S.speed = 4;
      var m0 = S.simMin, guard = 0;
      while(guard++ < 1600 && FCA70.rows.length < CONFIG.r71.minSamples) window.__pumpSim(60);
      pumpedMin = Math.round(S.simMin - m0);
      S.speed = keepSpeed;
    }
    var fcBefore = JSON.stringify(fc55Forecast());
    var fpBefore = fp70();
    var c = fcal71();
    /* 独立重算（探针自有汇算，不走 fcal71FromRows） */
    var C = CONFIG.r71, win = FCA70.rows.slice(-C.winDays);
    var valid = win.filter(function(r){ return r.ape != null; });
    var sumP = 0, sumA = 0;
    valid.forEach(function(r){ sumP += r.predBottles; sumA += r.actBottles; });
    var coefDiff = 0, btDiff = 0;
    if(c.state === "advise"){
      var coef2 = Math.round(Math.min(C.coefHi, Math.max(C.coefLo, sumA / sumP)) * 1000) / 1000;
      coefDiff = Math.abs(coef2 - c.coef);
      var scp = 0, sape = 0;
      valid.forEach(function(r){ var cp = r.predBottles * coef2; scp += cp; sape += Math.abs(cp - r.actBottles) / r.actBottles; });
      btDiff = Math.max(Math.abs(Math.round(sape / valid.length * 1000) / 1000 - c.calMape),
                        Math.abs(Math.round((scp - sumA) / sumA * 1000) / 1000 - c.calBias));
    }
    var liveState = c.state;
    /* 双态 + advise 态构造实测（替换 → 渲染读 DOM → 还原） */
    var savedRows = FCA70.rows, savedJson = JSON.stringify(savedRows);
    var el = document.getElementById("fcal71Out");
    function mkRows(n, pred, act){ var A = []; for(var i = 0; i < n; i++) A.push({ day: 900 + i, predBottles: pred, actBottles: act, ape: act > 0 ? Math.round(Math.abs(pred - act) / act * 1000) / 1000 : null }); return A; }
    function domFor(rows){ FCA70.rows = rows; __fcal71Sig = ""; renderFcal71(); return { st: fcal71().state, txt: el ? el.textContent : "" }; }
    var low = domFor(mkRows(3, 300, 100));
    var lowOk = low.st === "insufficient" && low.txt.indexOf("样本不足，暂不给校准建议") >= 0 && fcal71().coef === null;
    var tol = domFor(mkRows(6, 101, 100));
    var tolOk = tol.st === "tolerated" && tol.txt.indexOf("偏差在容差内，无需校准") >= 0 && fcal71().coef === null;
    var adv = domFor(mkRows(6, 200, 100));
    var advOk = adv.st === "advise" && Math.abs(fcal71().coef - 0.5) < 1e-9 && adv.txt.indexOf("样本内回测，效果待新样本验证") >= 0;
    FCA70.rows = savedRows; __fcal71Sig = ""; renderFcal71();
    var restoredOk = JSON.stringify(FCA70.rows) === savedJson;
    var fcAfter = JSON.stringify(fc55Forecast());
    var fpAfter = fp70();
    var fcSame = fcBefore === fcAfter, pure = fpBefore === fpAfter && restoredOk;
    var ok = coefDiff === 0 && btDiff === 0 && lowOk && tolOk && advOk && fcSame && pure;
    return { pumpedMin: pumpedMin, rows: FCA70.rows.length, liveState: liveState,
             coef: c.coef, coefRaw: c.coefRaw, clamped: c.clamped, bias: c.bias, mape: c.mape,
             calMape: c.calMape, calBias: c.calBias, coefDiff: coefDiff, btDiff: btDiff,
             lowOk: lowOk, tolOk: tolOk, advOk: advOk, restoredOk: restoredOk,
             fcSame: fcSame, pure: pure, ok: ok };
  }
};
window.__r71Check = function(){
  var c70 = window.__r70Check();
  var out = {}; Object.keys(c70).forEach(function(k){ out[k] = c70[k]; });
  out.r71 = window.__r71();
  /* 公式/状态机自检：构造行走纯函数 fcal71FromRows（不改生产）——高偏差
   * 给系数且样本内回测把 MAPE/bias 压到 0、越界比钳制、N<5 不给系数、
   * 低偏差容差内三态逐值验。 */
  function mk(n, pred, act){ var A = []; for(var i = 0; i < n; i++) A.push({ day: i + 1, predBottles: pred, actBottles: act, ape: act > 0 ? Math.abs(pred - act) / act : null }); return A; }
  var adv = fcal71FromRows(mk(6, 200, 100));
  var coefOk = adv.state === "advise" && adv.coef === 0.5 && adv.coefRaw === 0.5 && adv.clamped === false;
  var btOk = adv.calMape === 0 && adv.calBias === 0 && adv.mape === 1 && adv.bias === 1;
  var clamp = fcal71FromRows(mk(6, 1000, 100));
  var clampOk = clamp.state === "advise" && clamp.coefRaw === 0.1 && clamp.coef === CONFIG.r71.coefLo && clamp.clamped === true;
  var lowS = fcal71FromRows(mk(3, 300, 100));
  var tolS = fcal71FromRows(mk(6, 101, 100));
  var zeroS = fcal71FromRows(mk(6, 100, 0));
  var statesOk = lowS.state === "insufficient" && lowS.coef === null && tolS.state === "tolerated" && tolS.coef === null
                 && zeroS.state === "insufficient" && zeroS.skippedZero === 6;
  var fpA = fp70(); var cc = fcal71(); var fpB = fp70();
  var fcA = JSON.stringify(fc55Forecast()); var cc2 = fcal71FromRows(FCA70.rows); var fcB = JSON.stringify(fc55Forecast());
  out.r71assert = {
    configOk: !!(CONFIG.r71 && CONFIG.r71.winDays === 7 && CONFIG.r71.minSamples === 5 && CONFIG.r71.coefLo === 0.5 && CONFIG.r71.coefHi === 2.0 && CONFIG.r71.biasTol > 0 && CONFIG.r71.biasTol < 0.2),
    panelOk: !!document.getElementById("fcal71Out"),
    coefOk: coefOk, backtestOk: btOk, clampOk: clampOk, statesOk: statesOk,
    aggPure: fpA === fpB, fcInvariant: fcA === fcB,
    whOk: window.__whCheck().ok
  };
  out.r71assert.ok = out.r71assert.configOk && out.r71assert.panelOk && out.r71assert.coefOk && out.r71assert.backtestOk && out.r71assert.clampOk && out.r71assert.statesOk && out.r71assert.aggPure && out.r71assert.fcInvariant && out.r71assert.whOk;
  return out;
};


window.__r45Check = function(){
  var c44 = window.__r44Check();
  var out = {}; Object.keys(c44).forEach(function(k){ out[k] = c44[k]; });
  out.r45 = window.__r45();
  var dr = window.__r45Probe.doorRun(), ar = window.__r45Probe.airlockRun();
  out.r45assert = {
    configOk: !!(CONFIG.r45 && CONFIG.r45.navDet.gateRuns === 5 && CONFIG.r45.draw.idleTarget === 620),
    doorsOk: dr.ok, airlockOk: ar.ok,
    atlasOk: PLATEATLAS45.done && PLATEATLAS45.merged === 1 && PLATEATLAS45.faces >= 30,
    tagsOk: TAGS45MERGED45.planes === 6 && TAGS45MERGED45.hangers >= 5,
    linkDoors: linkRegistry44().filter(function(e){ return !!e.door; }).length,
    whOk: window.__whCheck().ok
  };
  out.r45assert.ok = out.r45assert.configOk && out.r45assert.doorsOk && out.r45assert.airlockOk && out.r45assert.atlasOk && out.r45assert.tagsOk && out.r45assert.linkDoors >= 4 && out.r45assert.whOk;
  return out;
};
document.addEventListener("click", function(ev){
  if(ev.target && ev.target.id === "airlockDemoBtn45"){ startAirlock45(); }
  if(ev.target && ev.target.id === "doorToggleBtn45" && S.selected && S.selected.kind === "door45"){
    triggerDoor45(S.selected.id);
    setTimeout(function(){ if(S.selected && S.selected.kind === "door45") renderInfo(); }, (CONFIG.r45.doors.swingSec + CONFIG.r45.doors.airlockSlideSec * 4 + CONFIG.r45.doors.airlockBlowSec + 1.2) * 1000);
  }
});

