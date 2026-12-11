"use strict";
/* ================= R83 · 审计包生成即校验（序列化后逐份重解析抽查） =================
 * 口径见 CONFIG.r83 头注：auditVerify83 把包序列化成字节后从字节重解析，
 * 每份文件经 audit83Samples 抽 ≥3 个关键值与活台账独立重算核对（活值
 * 全部现读既有台账/汇算函数，不取包内值自证）；第 24 份产出 = R77 的
 * CSV 台账包，由 csvBundleSamples83 从其文本字节同式抽查。校验纯只读。 */
var AUDIT83 = { last: null };
function audit83R2(x){ return Math.round((+x || 0) * 100) / 100; }
function audit83R3(x){ return Math.round((+x || 0) * 1000) / 1000; }
function audit83Smp(field, pack, live){
  var d;
  if(typeof pack === "string" || typeof live === "string") d = (pack === live) ? 0 : 1;
  else if(pack == null && live == null) d = 0;
  else if(pack == null || live == null) d = null;
  else d = Math.round(Math.abs(pack - live) * 10000) / 10000;
  return { field: field, pack: pack, live: live, diff: d };
}
function audit83SumObj(o){ return Object.keys(o || {}).reduce(function(a, k){ return a + (+o[k] || 0); }, 0); }
function audit83Cnt(x){ return Array.isArray(x) ? x.length : Object.keys(x || {}).length; }
function audit83Samples(name, c){
  /* c = 从字节重解析出的文件内容（JSON 对象；procure.csv 走 audit83SamplesCsv） */
  function ledSum(k){ return PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id][k] || 0); }, 0); }
  switch(name){
    case "ledgers.json": return [
      audit83Smp("totals.procure", c.totals.procure, audit83R2(ledSum("procure"))),
      audit83Smp("totals.profit", c.totals.profit, audit83R2(totalProfit())),
      audit83Smp("totals.fine", c.totals.fine, audit83R2(totalFine())),
      audit83Smp("totals.recall", c.totals.recall, audit83R2(totalRecallLoss())) ];
    case "cash.json": return [
      audit83Smp("balance", c.balance, audit83R2(cashBalance29())),
      audit83Smp("profit", c.profit, audit83R2(totalProfit())),
      audit83Smp("outstanding", c.outstanding, audit83R2(outstandingPrincipal29())),
      audit83Smp("interestPayable", c.interestPayable, audit83R2(interestPayable29())),
      audit83Smp("loans.length", (c.loans || []).length, CASH.loans.length) ];
    case "dayrep.json": return [
      audit83Smp("length", c.length, DAYREP.history.length),
      audit83Smp("Σdata.finished", audit83R2(c.reduce(function(a, h){ return a + ((h.data && h.data.finished) || 0); }, 0)),
                 audit83R2(DAYREP.history.reduce(function(a, h){ return a + ((h.data && h.data.finished) || 0); }, 0))),
      audit83Smp("Σdata.cashEnd", audit83R2(c.reduce(function(a, h){ return a + ((h.data && h.data.cashEnd) || 0); }, 0)),
                 audit83R2(DAYREP.history.reduce(function(a, h){ return a + ((h.data && h.data.cashEnd) || 0); }, 0))) ];
    case "genealogy.json": return [
      audit83Smp("records.length", (c.records || []).length, TRACE.records.length),
      audit83Smp("palletCount", c.palletCount, TRACE.records.reduce(function(a, r){ return a + (r.pallets ? r.pallets.length : 0); }, 0)),
      audit83Smp("Σrecords.bottles", audit83R2((c.records || []).reduce(function(a, r){ return a + (r.bottles || 0); }, 0)),
                 audit83R2(TRACE.records.reduce(function(a, r){ return a + (r.bottles || 0); }, 0))) ];
    case "alerts.json": return [
      audit83Smp("history.length", (c.history || []).length, ALERTC.history.length),
      audit83Smp("day.trig", c.day ? c.day.trig : null, ALERTC.day.trig),
      audit83Smp("day.badTrig", c.day ? c.day.badTrig : null, ALERTC.day.badTrig),
      audit83Smp("tracked.count", audit83Cnt(c.tracked), audit83Cnt(ALERTC.items)) ];
    case "esg.json": {
      var et = esgFromDelta({ power: S.powerKwh, steam: S.steamKg, finished: S.finished, waste: ESG.wasteM3, pvGen: ESG.pvGenKwh || 0 });
      var wb = waterBalance50();
      return [
        audit83Smp("totals.carbonKg", c.totals.carbonKg, et.carbonKg),
        audit83Smp("totals.powerKwh", c.totals.powerKwh, S.powerKwh),
        audit83Smp("totals.pvSelfUseKwh+netGridKwh", audit83R2((c.totals.pvSelfUseKwh || 0) + (c.totals.netGridKwh || 0)), audit83R2(S.powerKwh)),
        audit83Smp("totals.waterBal.totalM3", c.totals.waterBal ? c.totals.waterBal.totalM3 : null, audit83R3(wb.total)) ]; }
    case "recalls.json": return [
      audit83Smp("totalFinishedLoss", c.totalFinishedLoss, audit83R2(totalRecallLoss())),
      audit83Smp("totalUpstreamLoss", c.totalUpstreamLoss, audit83R2(totalRawRecallLoss34())),
      audit83Smp("events.count", (c.finishedRecall || []).length + (c.rawRecall || []).length, RECALL.events.length + RAWREC34.events.length) ];
    case "rawlots.json": return [
      audit83Smp("lots.length", (c.lots || []).length, RAWLOTS34.lots.length),
      audit83Smp("bySupplier.a", c.bySupplier ? c.bySupplier.a : null, rawLotsBySupplier35("a").length),
      audit83Smp("bySupplier.b", c.bySupplier ? c.bySupplier.b : null, rawLotsBySupplier35("b").length),
      audit83Smp("supStats.a.spent", c.supStats && c.supStats.a ? c.supStats.a.spent : null, SUP35.stats.a.spent) ];
    case "lines.json": return [
      audit83Smp("asepticTotal", c.asepticTotal, Math.round(ASEPTIC.stock)),
      audit83Smp("ΣasepticByProd", audit83R2(audit83SumObj(c.asepticByProd)), audit83R2(audit83SumObj(ASEPTIC.byProd))),
      audit83Smp("lines[0].ledgerFinished", (c.lines && c.lines[0]) ? c.lines[0].ledgerFinished : null,
                 (c.lines && c.lines[0]) ? Math.round(ledger[c.lines[0].pid] ? ledger[c.lines[0].pid].finished : 0) : null) ];
    case "suppliers.json": return [
      audit83Smp("a.spent", c.a ? c.a.spent : null, supDerived35("a").spent),
      audit83Smp("b.orders", c.b ? c.b.orders : null, supDerived35("b").orders),
      audit83Smp("scorecard74.d30.totals.n", c.scorecard74 ? c.scorecard74.d30.totals.n : null, sup74Agg("d30").totals.n),
      audit83Smp("scorecard74.all.totals.spent", c.scorecard74 ? c.scorecard74.all.totals.spent : null, sup74Agg("all").totals.spent) ];
    case "handover.json": return [
      audit83Smp("records.length", (c.records || []).length, (typeof HAND49 !== "undefined" ? HAND49.records.length : 0)),
      audit83Smp("records.acked.count", (c.records || []).filter(function(r){ return r.ackedMin != null; }).length,
                 (typeof HAND49 !== "undefined" ? HAND49.records : []).filter(function(r){ return r.ackedMin != null; }).length),
      audit83Smp("records.unacked.count", (c.records || []).filter(function(r){ return r.ackedMin == null; }).length,
                 (typeof HAND49 !== "undefined" ? HAND49.records : []).filter(function(r){ return r.ackedMin == null; }).length) ];
    case "shifts53.json": {
      var rows = shift53Rows();
      var sF = rows.reduce(function(a, r){ var d = r.delta || {}; return a + (d.finished || 0); }, 0);
      var sS = rows.reduce(function(a, r){ var d = r.delta || {}; return a + (d.settled || 0); }, 0);
      var sFine = rows.reduce(function(a, r){ var d = r.delta || {}; return a + (d.fine || 0); }, 0);
      return [
        audit83Smp("totals.finished", c.totals.finished, audit83R2(sF)),
        audit83Smp("totals.settled", c.totals.settled, sS),
        audit83Smp("totals.fine", c.totals.fine, audit83R2(sFine)),
        audit83Smp("totals.histCount", c.totals.histCount, SHIFT53.hist.length) ]; }
    case "forecast55.json": {
      var ft = Object.keys(FC55.days).reduce(function(a, k){ var D = FC55.days[k]; return { n: a.n + (D.n || 0), bottles: a.bottles + (D.bottles || 0) }; }, { n: 0, bottles: 0 });
      return [
        audit83Smp("totals.orders", c.totals.orders, ft.n),
        audit83Smp("totals.bottles", c.totals.bottles, ft.bottles),
        audit83Smp("totals.dayCount", c.totals.dayCount, Object.keys(FC55.days).length),
        audit83Smp("backtest.samples", c.backtest ? c.backtest.samples : null, fc55Backtest().samples) ]; }
    case "alarms56.json": {
      var raised = Object.keys(ALM56.items).reduce(function(a, k){ return a + (ALM56.items[k].count || 0); }, 0);
      return [
        audit83Smp("alarms.totals.raised", c.alarms.totals.raised, raised),
        audit83Smp("alarms.totals.recoveredCount", c.alarms.totals.recoveredCount, ALM56.recovered.length),
        audit83Smp("events.stream.length", (c.events.stream || []).length, EV56.stream.length),
        audit83Smp("events.seq", c.events.seq, EV56.seq),
        audit83Smp("alarms.log77.length", (c.alarms.log77 || []).length, (ALM56.log77 || []).length) ]; }
    case "orders.json": {
      var od = ord63Agg("day"), ow = ord63Agg("week");
      return [
        audit83Smp("day.arrivals", c.day ? c.day.arrivals : null, od.arrivals),
        audit83Smp("day.bottles", c.day ? c.day.bottles : null, od.bottles),
        audit83Smp("week.bottles", c.week ? c.week.bottles : null, ow.bottles),
        audit83Smp("week.lateTotal", c.week ? c.week.lateTotal : null, ow.lateTotal) ]; }
    case "changeover.json": {
      var ca = co64Agg();
      return [
        audit83Smp("total", c.total, ca.total),
        audit83Smp("lossTotal", c.lossTotal, ca.lossTotal),
        audit83Smp("top.length", (c.top || []).length, ca.top.length) ]; }
    case "age.json": {
      var aa = age65Agg();
      return [
        audit83Smp("age.takenN", c.age ? c.age.takenN : null, aa.takenN),
        audit83Smp("age.bottles", c.age ? c.age.bottles : null, aa.bottles),
        audit83Smp("age.outWinTotal", c.age ? c.age.outWinTotal : null, aa.outWinTotal) ]; }
    case "tanks.json": {
      var ta = tk73Agg();
      return [
        audit83Smp("agg.totalCycles", c.agg ? c.agg.totalCycles : null, ta.totalCycles),
        audit83Smp("agg.dwell.n", c.agg && c.agg.dwell ? c.agg.dwell.n : null, ta.dwell.n),
        audit83Smp("agg.batchDoneWin", c.agg ? c.agg.batchDoneWin : null, ta.batchDoneWin) ]; }
    case "monthly.json": {
      var mv = monthly72Build();
      return [
        audit83Smp("cur.finished", c.cur ? c.cur.finished : null, mv.cur ? mv.cur.finished : null),
        audit83Smp("cur.days", c.cur ? c.cur.days : null, mv.cur ? mv.cur.days : null),
        audit83Smp("sections.length", (c.sections || []).length, (mv.sections || []).length) ]; }
    case "challenges.json": return [
      audit83Smp("totals.done", c.totals.done, chalDoneCount32() + chal64DoneCount() + chal75DoneCount()),
      audit83Smp("totals.total", c.totals.total, CHAL_DEFS32.length + CHAL_DEFS64.length + CHAL_DEFS75.length),
      audit83Smp("season2.doneCount", c.season2 ? c.season2.doneCount : null, chalDoneCount32()) ];
    case "batches76.json": return [
      audit83Smp("archives.length", (c.archives || []).length, TRACE.records.length),
      audit83Smp("archives[0].key", (c.archives && c.archives[0]) ? c.archives[0].key : null, TRACE.records.length ? TRACE.records[0].key : null),
      audit83Smp("Σarchives.bottles", audit83R2((c.archives || []).reduce(function(a, r){ return a + (r.bottles || 0); }, 0)),
                 audit83R2(TRACE.records.reduce(function(a, r){ return a + Math.round(r.bottles || 0); }, 0))) ];   /* 档案 bottles 经 ba76Archive 逐批取整，活值同式取整后比对 */
    case "saves.json": return [
      audit83Smp("slots", c.slots, SLOTS.length),
      audit83Smp("dayrepDays", c.dayrepDays, DAYREP.history.length),
      audit83Smp("currentEnvelope.magic", c.currentEnvelope ? c.currentEnvelope.magic : null, CONFIG.r25.save.magic),
      audit83Smp("currentEnvelope.version", c.currentEnvelope ? c.currentEnvelope.version : null, CONFIG.r25.save.version) ];
  }
  return [ audit83Smp("(无抽查口径)", 0, 1) ];
}
function audit83SamplesCsv(content){
  var lines = content.split("\n");
  var data = lines.slice(1).filter(function(ln){ return !!ln; });
  var spent = 0, qty = 0;
  data.forEach(function(ln){ var cc = ln.split(","); var v = parseFloat(cc[9]); if(isFinite(v)) spent += v; var q = parseFloat(cc[4]); if(isFinite(q)) qty += q; });
  return [
    audit83Smp("rows", data.length, MARKET.buysLog.length),
    audit83Smp("Σspent列", audit83R2(spent), audit83R2(MARKET.buysLog.reduce(function(a, b){ return a + (b.spent || 0); }, 0))),
    audit83Smp("Σspent列 vs 台账procure", audit83R2(spent), audit83R2(PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].procure || 0); }, 0))),
    audit83Smp("Σqty列", audit83R2(qty), audit83R2(MARKET.buysLog.reduce(function(a, b){ return a + (b.qty || 0); }, 0))) ];
}
function csvBundleSamples83(text){
  var secs = {};
  var parts = text.split(/^# ===== table: /m).slice(1);
  parts.forEach(function(p){ var nl = p.indexOf("\n"); var nm = p.slice(0, nl).split(" ")[0]; secs[nm] = p.slice(nl + 1); });
  function fieldVal(sec, field){
    var lines = (secs[sec] || "").split("\n");
    for(var i = 0; i < lines.length; i++){ if(lines[i].indexOf(field + ",") === 0){ var v = parseFloat(lines[i].slice(field.length + 1)); return isFinite(v) ? v : null; } }
    return null;
  }
  function dataRows(sec){
    var lines = (secs[sec] || "").split("\n").filter(function(l){ return !!l; });
    return Math.max(0, lines.length - 1);   /* 去表头行 */
  }
  var et = esgFromDelta({ power: S.powerKwh, steam: S.steamKg, finished: S.finished, waste: ESG.wasteM3, pvGen: ESG.pvGenKwh || 0 });
  var wb = waterBalance50();
  var oeeLive = 0;
  (typeof OEE52 !== "undefined" ? OEE52.hist : []).forEach(function(h){ h.lines.forEach(function(cc){ if(cc) oeeLive++; }); });
  if(typeof oee52Today === "function") oee52Today().forEach(function(cc){ if(cc) oeeLive++; });
  return [
    audit83Smp("tables.count", parts.length, CONFIG.r77.csvTables.length),
    audit83Smp("cash.balance", fieldVal("cash", "balance"), audit83R2(cashBalance29())),
    audit83Smp("cash.outstanding", fieldVal("cash", "outstanding"), audit83R2(outstandingPrincipal29())),
    audit83Smp("esg.carbonKg", fieldVal("esg", "carbonKg"), et.carbonKg),
    audit83Smp("esg.powerKwh", fieldVal("esg", "powerKwh"), S.powerKwh),
    audit83Smp("water.totalM3", fieldVal("water", "totalM3"), audit83R3(wb.total)),
    audit83Smp("oee.rows", dataRows("oee"), oeeLive),
    audit83Smp("accuracy.rows", dataRows("accuracy"), (typeof FCA70 !== "undefined" ? FCA70.rows.length : 0)) ];
}
function audit83Judge(samples){
  var bad = samples.filter(function(s){ return !(s.diff != null && s.diff <= CONFIG.r83.tol); });
  var maxDiff = samples.reduce(function(a, s){ return Math.max(a, s.diff == null ? 999 : s.diff); }, 0);
  return { bad: bad, maxDiff: maxDiff };
}
function csvBundleVerify83(text){
  var samples = csvBundleSamples83(text);
  var j = audit83Judge(samples);
  return { ok: j.bad.length === 0, verdict: j.bad.length === 0 ? "ok" : "fail", samples: samples,
           bad: j.bad.map(function(s){ return { file: "csv-bundle(R77六表)", field: s.field, pack: s.pack, live: s.live }; }), maxDiff: j.maxDiff };
}
function auditVerify83(pack){
  var bytes = JSON.stringify({ manifest: pack.manifest, files: pack.files }, null, 1);
  var simMin = Math.round(S.simMin);
  var reparsed;
  try { reparsed = JSON.parse(bytes); }
  catch(eP){ return { ok: false, verdict: "fail", simMin: simMin, simClock: fmtSimClock(S.simMin), fileCount: 0, maxDiff: 999,
                      files: [], bad: [{ file: "(整包)", field: "JSON.parse", pack: "序列化字节", live: String(eP) }] }; }
  var results = [];
  reparsed.files.forEach(function(f){
    var samples;
    try {
      samples = (f.name === "procure.csv") ? audit83SamplesCsv(f.content) : audit83Samples(f.name, JSON.parse(f.content));
    } catch(eS){ samples = [ audit83Smp("(抽查执行异常)", String(eS), "无异常") ]; }
    var j = audit83Judge(samples);
    results.push({ name: f.name, ok: j.bad.length === 0, samples: samples,
                   badFields: j.bad.map(function(s){ return s.field; }) });
  });
  var bundle = csvBundle77Build(pack);
  var bv = csvBundleVerify83(bundle.text);
  results.push({ name: "csv-bundle(R77六表)", ok: bv.ok, samples: bv.samples,
                 badFields: bv.bad.map(function(b){ return b.field; }) });
  var bad = [];
  results.forEach(function(r){ r.samples.forEach(function(s){ if(!(s.diff != null && s.diff <= CONFIG.r83.tol)) bad.push({ file: r.name, field: s.field, pack: s.pack, live: s.live, diff: s.diff }); }); });
  var maxDiff = results.reduce(function(a, r){ return r.samples.reduce(function(x, s){ return Math.max(x, s.diff == null ? 999 : s.diff); }, a); }, 0);
  return { ok: bad.length === 0, verdict: bad.length === 0 ? "ok" : "fail", simMin: simMin, simClock: fmtSimClock(S.simMin),
           fileCount: results.length, maxDiff: maxDiff, files: results, bad: bad };
}
function auditPackFinalize83(pack){
  var v = auditVerify83(pack);
  pack.manifest.verification = { verdict: v.verdict, ok: v.ok, simMin: v.simMin, simClock: v.simClock,
    fileCount: v.fileCount, maxDiff: v.maxDiff, bad: v.bad,
    files: v.files.map(function(f){ return { name: f.name, ok: f.ok, samples: f.samples }; }),
    note: "R83 生成即校验：序列化成字节后逐份重解析、每份 ≥" + CONFIG.r83.samplesPerFile + " 个关键值与活台账独立重算核对（容差 " + CONFIG.r83.tol + "）；verdict 非 ok 时导出已在界面阻断、本包不应存在于下载流" };
  AUDIT83.last = v;
  return v;
}
function audit83BadText(v){
  if(!v || v.ok) return "";
  return v.bad.slice(0, 6).map(function(b){ return "文件 " + b.file + " 字段 " + b.field + "（包内 " + b.pack + " ≠ 活台账 " + b.live + "）"; }).join("；")
       + (v.bad.length > 6 ? "；等共 " + v.bad.length + " 处" : "");
}
function exportAuditPack35(dryRun83){
  var pack = buildAuditPack35();
  var v83 = auditPackFinalize83(pack);
  pack.verify83 = v83;
  if(!v83.ok){
    pack.released83 = false;
    var elB = $("auditPackStatus35");
    if(elB) elB.textContent = "⛔ 审计包自校验未通过（R83 生成即校验），已阻断下载——不一致：" + audit83BadText(v83) + "。数值与活台账对不上时宁可不发，校验结果已写入 manifest.verification（verdict fail）。";
    log("⛔ 审计包自校验拦截（R83）：序列化后逐份重解析抽查发现不一致，已阻断下载——" + audit83BadText(v83), "bad");
    return pack;
  }
  var v = auditPackVerify35(pack);
  if(dryRun83){ pack.released83 = true; return pack; }
  var blob = new Blob([JSON.stringify({ manifest: pack.manifest, files: pack.files }, null, 1)], { type: "application/json" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "factory-audit-pack-day" + (Math.floor(S.simMin / 1440) + 1) + "-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".json";
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
  var el = $("auditPackStatus35");
  if(el) el.textContent = "已导出审计包（" + a.download + "）：共 " + pack.files.length + " 份文件（procure.csv " + MARKET.buysLog.length + " 行采购流水 / 谱系 " + TRACE.records.length + " 批 / 日报归档 " + DAYREP.history.length + " 天），manifest 含每份行数与校验和；自验：校验和 " + (v.shaOk ? "全对" : "有误") + " · 采购额与台账差 ¥" + v.procureDiff.toFixed(2) + "；R83 生成即校验 verdict " + v83.verdict + "（24 份产出逐份从字节重解析抽查、最大差 " + v83.maxDiff + "，结果已写入 manifest.verification v7）。";
  log("⬇ 审计包已导出（R35 建 · R49 清单刷新 · R58 二刷 · R66 三刷 · R76 四刷）：期间内全部台账（采购/成本/罚金/促销/召回两段/现金与利息/日报/谱系/告警/ESG 含光伏三行/双线归属/双供应商分账/交接记录/班次汇算/预测台账/报警与事件流/订单结构/换型矩阵/库龄分析/罐组运营/月度评审/挑战二三四季/批次档案/存档清单）打包为 " + pack.files.length + " 份文件 + manifest（行数与校验和），采购额与页面台账抽验差 ¥" + v.procureDiff.toFixed(2) + "、利润对账差 ¥" + (v.profitDiff === null ? "—" : v.profitDiff.toFixed(2)) + "、R58 新文件对账差（班次/预测/报警/事件）" + [v.shiftDiff, v.forecastDiff, v.almDiff, v.evDiff].map(function(x){ return x === null ? "—" : x; }).join("/") + "、R66 新文件对账差（订单/换型/库龄）" + [v.ordDiff, v.coDiff, v.ageDiff].map(function(x){ return x === null ? "—" : x; }).join("/") + "、R76 新文件对账差（罐组/供应商记分卡/月度/挑战）" + [v.tankDiff, v.supDiff, v.monthDiff, v.chalDiff].map(function(x){ return x === null ? "—" : x; }).join("/") + "；情景推演为纯读数不进包（R49 已定理由沿用，见 manifest.excluded）。", "good");
  return pack;
}
$("auditPackBtn35").addEventListener("click", function(){ exportAuditPack35(); });
