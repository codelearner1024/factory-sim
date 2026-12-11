"use strict";
/* ================= [M1] R87 · 剧本扩容（读数口 / 探针 / 存档校验 / 断言） =================
 * 两新剧本（winter 极寒淡季 / battle 产线会战）的本体在 scen78Defs78 /
 * scen78Apply 的 R87 分支与 CONFIG.r87（沿 R78 规矩拼装，见 CONFIG.r87
 * 头注与交接文档 R87 节）。本段只加读数口、探针与断言链：__r87SaveCheck
 * 以扩展指纹（双线 / STER2 / 成品分产品在库）逐项往返把关两剧本局存档。 */
window.__r87 = function(){
  return { cfg: CONFIG.r87,
           defs: scen78Defs78().filter(function(d){ return d.round === "R87"; }).map(function(d){ return { id: d.id, name: d.name, deltas: d.deltas }; }),
           scen: { id: SCEN78.id, name: SCEN78.name, appliedAtMin: SCEN78.appliedAtMin },
           fingerprint: scen78Fingerprint() };
};
window.__r87SaveCheck = function(){
  var fpB = scen78Fingerprint(), scenB = JSON.stringify(SCEN78);
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!(env.payload.scen78 && env.payload.scen78.name === SCEN78.name);
  saveRestore(env.payload);
  var fpA = scen78Fingerprint();
  var keys = ["id", "name", "supplierBBlocked", "simMin", "queueTotal", "supSel", "rawLevel", "marketIdx", "spares", "cash"];
  var diff = keys.filter(function(k){ return JSON.stringify(fpB[k]) !== JSON.stringify(fpA[k]); });
  ["queue", "health", "lines", "ster2", "wh"].forEach(function(k){ if(JSON.stringify(fpB[k]) !== JSON.stringify(fpA[k])) diff.push(k); });
  return { ok: inPayload && diff.length === 0 && scenB === JSON.stringify(SCEN78),
           inPayload: inPayload, diff: diff, scen: SCEN78.name };
};
window.__r87Probe = {
  /* A 项探针（沿 scenRun78 路径扩展）：两新剧本各经 scen78Apply 真实复位
   * 路径开局一次，开局指纹与 CONFIG.r87 增量清单逐项核对；产线会战的预
   * 购与「标准局手动购买双灭菌」（真实 UI 两段点击：#ster2Btn 开确认 →
   * #ster2Confirm 确认投资）的现金差与台账条目逐项比对；极寒淡季推进
   * 2,000 步守恒本体真；两剧本存档往返保留剧本名与扩展指纹；测毕回标准
   * 局指纹与基线逐值同（零增量）。原三剧本由 scenRun78 复跑把关。 */
  scenRun87: function(){
    var C = CONFIG.r87, C37 = CONFIG.r37.ster2, res = { steps: [] };
    function chk(name, cond, detail){ res.steps.push({ name: name, ok: !!cond, detail: detail }); return !!cond; }
    scen78Apply("standard");
    var fpStd = scen78Fingerprint();
    chk("stdZero", fpStd.id === "standard" && fpStd.wh.taken === CONFIG.whBaseCases && fpStd.ster2.spent === 0 && !fpStd.ster2.buildingLeftMin
      && fpStd.lines.length === 2 && fpStd.lines[0].pid === "lemon" && fpStd.lines[1].pid === "orange" && !fpStd.lines[0].coTo && !fpStd.lines[1].coTo, fpStd.wh);
    /* ---- ④ 极寒淡季 ---- */
    scen78Apply("winter");
    var fpW = scen78Fingerprint(), seW = seasonInfo29(S.simMin);
    chk("winterSeason", fpW.doy === C.winterDoy && seW.name === "冬季" && Math.abs(seW.demand - (1 - CONFIG.r29.season.demandAmp)) < 1e-9 && Math.abs(seW.demand - 0.70) < 1e-9 && Math.abs(seW.price - (1 - CONFIG.r29.season.priceAmp)) < 1e-9,
        { doy: fpW.doy, season: seW.name, demand: seW.demand, price: seW.price });
    var expWh = {}; expWh[PRODUCTS[0].id] = CONFIG.whBaseCases;
    C.winterStockPallets.forEach(function(sp){ expWh[sp.pid] = (expWh[sp.pid] || 0) + sp.pallets; });
    var wTotal = C.winterStockPallets.reduce(function(a, s){ return a + s.pallets; }, 0);
    var whMatch = Object.keys(expWh).every(function(k){ return fpW.wh.byProd[k] === expWh[k]; })
      && fpW.wh.taken === CONFIG.whBaseCases + wTotal && fpW.wh.inCases === wTotal && fpW.wh.outCases === 0;
    chk("winterStock", whMatch && window.__whCheck().ok, { wh: fpW.wh, exp: expWh });
    chk("winterRawCashQueue", Math.abs(fpW.rawLevel - C.winterRawLevel) < 1e-9 && fpW.rawLevel > CONFIG.r13.raw.safetyFrac && fpW.cash === CONFIG.r29.initialCash && fpW.queue.length === 0,
        { raw: fpW.rawLevel, cash: fpW.cash, queue: fpW.queue.length });
    var svW = window.__r87SaveCheck();
    chk("winterSaveRoundTrip", svW.ok && svW.scen === "极寒淡季", svW);
    var runErr = null, whMid = null;
    try {
      var wasRunning = S.running; S.running = true; S.everRan = true;
      for(var i = 0; i < 2000; i++){ step(0.55); if(i % 500 === 499) renderKpis(); }
      renderKpis(); S.running = wasRunning;
      whMid = window.__whCheck();
    } catch(eR){ runErr = String(eR); }
    chk("winterRun2000", !runErr && whMid && whMid.ok && isFinite(S.finished) && isFinite(totalProfit()), { err: runErr, wh: whMid, finished: Math.round(S.finished), profit: Math.round(totalProfit()) });
    /* ---- ⑤ 产线会战 ---- */
    scen78Apply("battle");
    var fpB = scen78Fingerprint(), buyPid = product.id;
    chk("battlePurchase", fpB.ster2.spent === C37.costYuan && fpB.ster2.buildingLeftMin === C37.buildMinutes && !fpB.ster2.built && fpB.cash === CONFIG.r29.initialCash - C37.costYuan,
        { ster2: fpB.ster2, cash: fpB.cash });
    chk("battleLedger", ledger[buyPid].fixedCost === C37.costYuan && S.fixedCost === C37.costYuan,
        { pid: buyPid, ledgerFixed: ledger[buyPid].fixedCost, sFixed: S.fixedCost });
    chk("battleLines", fpB.lines.length === 2 && fpB.lines[0].coTo === C.battleLinePids[0] && fpB.lines[1].coTo === C.battleLinePids[1] && C.battleLinePids[0] !== C.battleLinePids[1], fpB.lines);
    var qOk = fpB.queue.length === C.battleOrders.length && C.battleOrders.every(function(o, i){ return fpB.queue[i].pid === o.pid && fpB.queue[i].target === o.target && fpB.queue[i].scen78; })
      && fpB.queue.every(function(q){ return q.dueMin > fpB.simMin; });
    chk("battleQueue", qOk, fpB.queue);
    var svB = window.__r87SaveCheck();
    chk("battleSaveRoundTrip", svB.ok && svB.scen === "产线会战", svB);
    /* ---- 预购平价：标准局手动购买双灭菌（真实 UI 路径）逐项比对 ---- */
    scen78Apply("standard");
    var cash0 = cashBalance29(), manPid = product.id;
    var fix0 = ledger[manPid].fixedCost, sFix0 = S.fixedCost;
    $("ster2Btn").click(); $("ster2Confirm").click();
    var par = { cashDelta: Math.round((cash0 - cashBalance29()) * 100) / 100, cashAfter: Math.round(cashBalance29() * 100) / 100,
                ledgerDelta: Math.round((ledger[manPid].fixedCost - fix0) * 100) / 100, sDelta: Math.round((S.fixedCost - sFix0) * 100) / 100,
                spent: STER2.spent, leftMin: STER2.building ? Math.round(STER2.building.leftMin) : null, pidSame: manPid === buyPid };
    chk("purchaseParity", par.pidSame && par.cashDelta === C37.costYuan && par.ledgerDelta === C37.costYuan && par.sDelta === C37.costYuan
      && par.spent === fpB.ster2.spent && par.leftMin === fpB.ster2.buildingLeftMin && par.cashAfter === fpB.cash, par);
    /* ---- 回标准局零增量 ---- */
    scen78Apply("standard");
    var fpStd2 = scen78Fingerprint();
    var stdKeys = ["id", "simMin", "doy", "queueTotal", "supSel", "rawLevel", "marketIdx", "spares", "cash"];
    var stdDiff = stdKeys.filter(function(k){ return JSON.stringify(fpStd[k]) !== JSON.stringify(fpStd2[k]); });
    var stdExtraOk = fpStd2.wh.taken === CONFIG.whBaseCases && fpStd2.ster2.spent === 0 && !fpStd2.ster2.buildingLeftMin
      && fpStd2.lines[0].pid === "lemon" && fpStd2.lines[1].pid === "orange" && !fpStd2.lines[0].coTo && !fpStd2.lines[1].coTo
      && fpStd2.health.every(function(h){ return h.health === CONFIG.r15.healthStart; });
    chk("stdUnchanged", stdDiff.length === 0 && fpStd2.queue.length === 0 && stdExtraOk, { diff: stdDiff });
    res.fp = { std: fpStd, winter: fpW, battle: fpB, std2: fpStd2 };
    res.ok = res.steps.every(function(s){ return s.ok; });
    return res;
  }
};
window.__r87Check = function(){
  var c86 = window.__r86Check();
  var out = {}; Object.keys(c86).forEach(function(k){ out[k] = c86[k]; });
  out.r87 = window.__r87();
  var defs = scen78Defs78();
  var fp = scen78Fingerprint();
  out.r87assert = {
    configOk: !!(CONFIG.r87 && CONFIG.r87.winterDoy === CONFIG.r78.peakDoy + CONFIG.r29.season.yearDays / 2
      && Math.abs((1 - CONFIG.r29.season.demandAmp) - 0.70) < 1e-9 && CONFIG.r87.winterRawLevel > CONFIG.r13.raw.safetyFrac && CONFIG.r87.winterRawLevel <= 1
      && CONFIG.r87.winterStockPallets.length === 4 && CONFIG.r87.winterStockPallets.every(function(s){ return s.pallets > 0 && !!prodById(s.pid); })
      && CONFIG.r87.battleLinePids.length === 2 && CONFIG.r87.battleLinePids[0] !== CONFIG.r87.battleLinePids[1] && CONFIG.r87.battleLinePids.every(function(p){ return !!prodById(p); })
      && CONFIG.r87.battleOrders.length === 3 && CONFIG.r87.battleOrders.reduce(function(a, o){ return a + o.target; }, 0) === 70000),
    panelOk: !!document.getElementById("scen78List") && defs.length === 6 && document.querySelectorAll("[data-scen78]").length === 5,
    defsOk: defs.every(function(d){ return d.deltas.length >= 1; }) && scen78Def78("winter").name === "极寒淡季" && scen78Def78("battle").name === "产线会战",
    stateOk: typeof scen87PostPallets87 === "function" && typeof scen78Apply === "function" && !!SCEN78 && typeof SCEN78.id === "string",
    fpOk: fp.lines.length === 2 && !!fp.ster2 && typeof fp.ster2.spent === "number" && fp.wh.taken >= CONFIG.whBaseCases && isFinite(fp.cash),
    saveFmtOk: CONFIG.r25.save.magic === "FSIM_SAVE" && CONFIG.r25.save.version === 1,
    whOk: window.__whCheck().ok
  };
  out.r87assert.ok = out.r87assert.configOk && out.r87assert.panelOk && out.r87assert.defsOk && out.r87assert.stateOk && out.r87assert.fpOk && out.r87assert.saveFmtOk && out.r87assert.whOk;
  return out;
};

