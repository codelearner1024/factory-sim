"use strict";
/* ================= R77 · CSV 导出包（六表合并捆绑下载） =================
 * 选型（记入交接文档 R77 节）：六表合并为单个 .csv、以注释行分隔各表
 * ——CSV 的用途是带去表格软件再加工，合并单文件一次下载最省事、不必
 * 引入压缩打包；与 R61 周报的自包含 HTML 分工（HTML 给人读、CSV 给
 * 机器读）。同源同值构造：cash / esg / water / procure 四表直接取同
 * 一次 buildAuditPack35 的包内文件内容（cash.json / esg.json 解析、
 * procure.csv 原文），oee 表直读 OEE52 日账（hist 逐日逐线 + 当日、
 * 三率经 oee52Rates 同式）、accuracy 表直读 FCA70.rows——数值与 JSON
 * 包同源同值由 __r77Probe.csvRun77 抽 3 表各 3 值逐值比对把关。 */
function csvBundle77Build(pack){
  pack = pack || buildAuditPack35();
  function getF(n){ return pack.files.filter(function(f){ return f.name === n; })[0]; }
  function r2(x){ return x == null ? "" : Math.round(x * 100) / 100; }
  function r4(x){ return x == null ? "" : Math.round(x * 10000) / 10000; }
  var sections = {};
  var cash = JSON.parse(getF("cash.json").content);
  var cashRows = [["balance", cash.balance], ["initial", cash.initial], ["profit", cash.profit], ["netBorrowed", cash.netBorrowed],
                  ["interestPayable", cash.interestPayable], ["interestExpensed", cash.interestExpensed], ["interestPaid", cash.interestPaid],
                  ["outstanding", cash.outstanding], ["floor", cash.floor]]
                 .concat((cash.loans || []).map(function(l){ return ["loan#" + l.id + " principal", l.principal]; }));
  sections.cash = { title: "现金台账（源 cash.json / cashAudit29，与审计包同源同值）", header: ["field", "value"], rows: cashRows };
  var proc = getF("procure.csv");
  sections.procure = { title: "采购流水逐笔（与审计包内 procure.csv 同文）", raw: proc ? proc.content : "" };
  var esgT = JSON.parse(getF("esg.json").content).totals;
  sections.esg = { title: "ESG 总量（源 esg.json totals，与审计包同源同值）", header: ["field", "value"],
    rows: [["powerKwh", esgT.powerKwh], ["steamKg", esgT.steamKg], ["finished", esgT.finished], ["carbonKg", esgT.carbonKg],
           ["perBottleG", esgT.perBottleG], ["wasteM3", esgT.wasteM3], ["pvGenKwh", esgT.pvGenKwh], ["pvSelfUseKwh", esgT.pvSelfUseKwh], ["netGridKwh", esgT.netGridKwh]] };
  var wb = esgT.waterBal || {};
  sections.water = { title: "水平衡（源 esg.json totals.waterBal / R50 台账，与审计包同源同值；分摊为建模口径非实测分表）", header: ["field", "value"],
    rows: [["totalM3", wb.totalM3], ["productM3", wb.productM3], ["cipM3", wb.cipM3], ["boilerM3", wb.boilerM3], ["coolM3", wb.coolM3],
           ["domesticM3", wb.domesticM3], ["lossM3", wb.lossM3], ["identDiff", wb.identDiff], ["wasteCrossDiff", wb.wasteCrossDiff], ["cipEvents", wb.cipEvents]] };
  var oeeRows = [];
  function oeeRow(day, at, cells){ cells.forEach(function(c, i){ if(!c) return; var rt = oee52Rates(c);
    oeeRows.push([day, at, i + 1, r2(c.plan), r2(c.fault), r2(c.maint), r2(c.co), r2(c.outage), r2(c.theo), r2(c.act), r2(c.good), r4(rt.avail), r4(rt.perf), r4(rt.qual), r4(rt.oee)]); }); }
  var hist = (typeof OEE52 !== "undefined" ? OEE52.hist : []).slice().reverse();   /* hist 为新→旧存储，导出按旧→新 */
  hist.forEach(function(h, hi){ oeeRow("archived-" + (hi + 1), h.at, h.lines); });
  if(typeof oee52Today === "function") oeeRow("today", fmtSimClock(S.simMin), oee52Today());
  sections.oee = { title: "OEE 日表（OEE52 日账逐日逐线 + 当日，三率经 oee52Rates 同式；与在页 OEE 节同源）", header: ["day", "at", "line", "planMin", "faultMin", "maintMin", "changeoverMin", "outageMin", "theoBottles", "actBottles", "goodBottles", "avail", "perf", "qual", "oee"], rows: oeeRows };
  var accRows = (typeof FCA70 !== "undefined" ? FCA70.rows : []).map(function(r){ return [r.day, r.predOrders, r.predBottles, r.actOrders, r.actBottles, r.ape == null ? "" : r.ape]; });
  sections.accuracy = { title: "预测精度台账（FCA70 逐日落账行：生成时点留存预测 vs 实际到达，R70 口径；与在页预测节同源）", header: ["dayIdx", "predOrders", "predBottles", "actOrders", "actBottles", "ape"], rows: accRows };
  var order = CONFIG.r77.csvTables;
  var parts = ["# FSIM 台账 CSV 捆绑（R77）· 导出仿真时刻 " + fmtSimClock(S.simMin) + "（第 " + (Math.floor(S.simMin / 1440) + 1) + " 天）· 与审计包 JSON 同源同值（manifest version " + pack.manifest.version + " / round " + pack.manifest.round + "）· 数值口径见各表标题行"];
  order.forEach(function(name){
    var s = sections[name]; if(!s) return;
    parts.push("");
    parts.push("# ===== table: " + name + " · " + s.title + " =====");
    if(s.raw != null){ parts.push(s.raw); }
    else {
      parts.push(s.header.map(auditCsvCell35).join(","));
      s.rows.forEach(function(r){ parts.push(r.map(auditCsvCell35).join(",")); });
    }
  });
  return { text: parts.join("\n"), sections: sections, tables: order.filter(function(n){ return !!sections[n]; }) };
}
function downloadCsvBundle77(){
  var pack = buildAuditPack35();
  var bundle = csvBundle77Build(pack);
  var bv83 = csvBundleVerify83(bundle.text);   /* R83：CSV 包同理——序列化后从字节重解析抽查，不一致即阻断并点名 */
  if(!bv83.ok){
    var elC = $("auditPackStatus35");
    if(elC) elC.textContent = "⛔ CSV 台账包自校验未通过（R83 生成即校验），已阻断下载——不一致：" + bv83.bad.slice(0, 6).map(function(b){ return "文件 " + b.file + " 字段 " + b.field + "（包内 " + b.pack + " ≠ 活台账 " + b.live + "）"; }).join("；") + "。";
    log("⛔ CSV 台账包自校验拦截（R83）：从字节重解析抽查发现不一致，已阻断下载。", "bad");
    return { bundle: bundle, verify: bv83, released: false };
  }
  var blob = new Blob(["\ufeff" + bundle.text], { type: "text/csv;charset=utf-8" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "factory-ledgers-csv-day" + (Math.floor(S.simMin / 1440) + 1) + "-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".csv";
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
  var el = $("auditPackStatus35");
  if(el) el.textContent = "已导出 CSV 捆绑（" + a.download + "）：六表合并单文件（现金 / 采购 " + MARKET.buysLog.length + " 笔 / ESG / 水平衡 / OEE 日表 " + bundle.sections.oee.rows.length + " 行 / 精度台账 " + bundle.sections.accuracy.rows.length + " 行），与审计包 JSON（manifest v" + pack.manifest.version + " / " + pack.manifest.round + "）同源同值；R83 生成即校验 verdict " + bv83.verdict + "（从字节重解析抽查最大差 " + bv83.maxDiff + "）。";
  log("⬇ CSV 捆绑已导出（R77）：现金/采购/ESG/水平衡/OEE 日表/精度台账六表合并单文件，与审计包 JSON 同源同值（抽 3 表各 3 值比对由 csvRun77 把关）。", "good");
  return bundle;
}
$("csvBundleBtn77").addEventListener("click", function(){ downloadCsvBundle77(); });
syncSupSeg35();   /* R35：首屏即按当前选择同步供应商段/下单钮文案（默认甲与旧文案数值一致） */
window.__auditPack35 = buildAuditPack35;
window.__r35 = function(){
  return { sel: SUP35.sel,
           suppliers: { a: Object.assign({ cfg: supCfg35("a"), leadEff: supLeadEff35("a") }, supDerived35("a")),
                        b: Object.assign({ cfg: supCfg35("b"), leadEff: supLeadEff35("b") }, supDerived35("b")) },
           leadEffDiff: supLeadEff35("b") - supLeadEff35("a"),
           lotsBySupplier: { a: rawLotsBySupplier35("a"), b: rawLotsBySupplier35("b"), unset: rawLotsBySupplier35(null) },
           buysBySupplier: MARKET.buysLog.reduce(function(m, b){ var k = b.supplier || "a"; m[k] = (m[k] || 0) + 1; return m; }, {}) };
};
window.__r35Probe = {
  /* A 项探针：两家各下 n 单（走真实 orderRawNow → stepR2 到场/卸料/计价链，
   * __pumpSim 同步泵；补料量必须用「补满」——「仅应急」到货液位 25% 低于安全线
   * 42%，罐车离场即被自动单连锁触发、永不 idle，探针首跑实证 idle 等待环空烧）
   * ——断言：甲逐笔准时且零少送、pm=1；乙实测准时率落 [0.20, 0.97]（设定 0.65
   * 的同数量级带，n=14 时全准时概率 ≈0.24%）、实到/应到比落 [0.74, 1.0]（短缺
   * 上限 25% 的镜像）、pm=0.88；供应商台账分列额与 buysLog 分组重算做差 0、
   * 合计与 MARKET.buySpent 本段增量做差 0；风险提前期差 = 32 分（乙加宽量）。 */
  supRun: function(nB, nA){
    nB = nB || 14; nA = nA || 4;
    var wasRunning = S.running, wasSpeed = S.speed, wasSel = SUP35.sel, wasMode = RAW.orderMode;
    S.running = true; S.everRan = true; S.speed = 2;
    RAW.orderMode = "full";
    function pump(sec){ window.__pumpSim(sec); }
    function restore(){ SUP35.sel = wasSel; syncSupSeg35(); RAW.orderMode = wasMode; S.speed = wasSpeed; if(!wasRunning) S.running = false; }
    var stats0 = JSON.parse(JSON.stringify(SUP35.stats));
    var log0 = MARKET.buysLog.length, spent0 = MARKET.buySpent;
    var lotsA0 = rawLotsBySupplier35("a").length, lotsB0 = rawLotsBySupplier35("b").length;
    function oneOrder(sup){
      SUP35.sel = sup; syncSupSeg35();
      var guard = 0;
      while(RAW.tanker !== "idle" && guard++ < 120) pump(20);
      if(window.__r13Probe && window.__r13Probe.setRawLevel) window.__r13Probe.setRawLevel(0.03);
      rawLotResync34();
      var before = MARKET.buysLog.length;
      orderRawNow("manual");
      guard = 0;
      while(MARKET.buysLog.length <= before && guard++ < 200) pump(20);
      guard = 0;
      while(RAW.tanker !== "idle" && guard++ < 120) pump(20);
      return MARKET.buysLog.length - before;
    }
    var madeA = 0, madeB = 0, i;
    for(i = 0; i < nA; i++) madeA += oneOrder("a");
    for(i = 0; i < nB; i++) madeB += oneOrder("b");
    var seg = MARKET.buysLog.slice(log0);
    var segA = seg.filter(function(b){ return (b.supplier || "a") === "a"; });
    var segB = seg.filter(function(b){ return b.supplier === "b"; });
    function grp(list){ return list.reduce(function(a, b){ return a + b.qty * b.base * b.idx * (b.pm || 1); }, 0); }
    var dA = SUP35.stats.a.spent - stats0.a.spent, dB = SUP35.stats.b.spent - stats0.b.spent;
    var splitDiffA = Math.abs(dA - grp(segA)), splitDiffB = Math.abs(dB - grp(segB));
    var totalDiff = Math.abs((MARKET.buySpent - spent0) - seg.reduce(function(a, b){ return a + b.spent; }, 0));
    var aOk = segA.length >= nA && segA.every(function(b){ return b.onTime === true && (b.shortFrac || 0) === 0 && (b.pm || 1) === 1; });
    var bOnTime = segB.length ? segB.filter(function(b){ return b.onTime; }).length / segB.length : 0;
    var bPlan = segB.reduce(function(a, b){ return a + (b.planQty || b.qty); }, 0), bGot = segB.reduce(function(a, b){ return a + b.qty; }, 0);
    var bRatio = bPlan > 0 ? bGot / bPlan : 1;
    var bPmOk = segB.every(function(b){ return b.pm === CONFIG.r35.suppliers.b.priceMult; });
    var lotsOk = (rawLotsBySupplier35("a").length - lotsA0) >= madeA && (rawLotsBySupplier35("b").length - lotsB0) >= madeB;   /* 每车交付各立一批且带供应商字段（增量口径，含期间自动单同供应商建批） */
    var leadWiden = supLeadEff35("b") - supLeadEff35("a");
    restore();
    return { madeA: madeA, madeB: madeB, segA: segA.length, segB: segB.length,
             aOk: aOk, bOnTimeRate: Math.round(bOnTime * 1000) / 10, bLate: segB.filter(function(b){ return !b.onTime; }).length,
             bShortEvents: segB.filter(function(b){ return (b.shortFrac || 0) > 0.005; }).length,
             bGotRatio: Math.round(bRatio * 1000) / 10, bPmOk: bPmOk,
             splitDiffA: Math.round(splitDiffA * 100) / 100, splitDiffB: Math.round(splitDiffB * 100) / 100,
             totalDiff: Math.round(totalDiff * 100) / 100, leadWiden: leadWiden, lotsOk: lotsOk,
             stats: window.__r35().suppliers,
             ok: aOk && segB.length >= nB && bOnTime >= 0.20 && bOnTime <= 0.97 && bRatio >= 0.74 && bRatio <= 1.0 && bPmOk
                 && splitDiffA < 0.01 && splitDiffB < 0.01 && totalDiff < 0.01 && leadWiden === 32 && lotsOk };
  },
  /* B 项探针：构建审计包并逐项复验——manifest 校验和重算全对、procure.csv 金额
   * 列求和与页面台账 procure 做差 0、谱系行数 = TRACE.records 实数、分文件齐全。 */
  auditRun: function(){
    var pack = buildAuditPack35();
    var v = auditPackVerify35(pack);
    return { files: pack.manifest.files, verify: v,
             ok: v.shaOk && v.procureDiff < 0.01 && v.genealogyRowsOk && v.fileCount >= 16
                 && v.shiftDiff !== null && v.shiftDiff < 0.01 && v.forecastDiff !== null && v.forecastDiff < 0.01
                 && v.almDiff !== null && v.almDiff < 0.01 && v.evDiff !== null && v.evDiff < 0.01 };
  }
};
window.__r35Check = function(){
  var c34 = window.__r34Check();
  var out = {}; Object.keys(c34).forEach(function(k){ out[k] = c34[k]; });
  var pack = buildAuditPack35();
  var v = auditPackVerify35(pack);
  out.r35 = window.__r35();
  out.r35pack = { selNow: SUP35.sel, selDefault: CONFIG.r35.defaultSupplier,
                  leadEffA: supLeadEff35("a"), leadEffB: supLeadEff35("b"), leadWiden: supLeadEff35("b") - supLeadEff35("a"),
                  auditShaOk: v.shaOk, auditFiles: v.fileCount, auditProcureDiff: v.procureDiff, auditGenealogyOk: v.genealogyRowsOk,
                  whOk: window.__whCheck().ok };
  return out;
};

/* R36 回归包：沿 R35 全家桶 + 双线定版断言（线数定版 / 每线一产品合法 / 罐群单产品
 * 对账 / 分区合计 = 总量 / 第 4 条线投资下架且 EXP4 休眠 / 码垛峰值按双线派生）。
 * 动态探针（dualRun / starveRun / drainSwapRun / migTest / navGate）由当轮在活页面
 * 实跑、数字写交付汇报，与既有各轮口径一致。 */
window.__r36Check = function(){
  var c35 = window.__r35Check();
  var out = {}; Object.keys(c35).forEach(function(k){ out[k] = c35[k]; });
  var r36 = window.__r36();
  var bpSum = 0; Object.keys(r36.asepticByProd || {}).forEach(function(k){ bpSum += r36.asepticByProd[k] || 0; });
  var b36 = document.getElementById("line4Btn");
  out.r36 = r36;
  out.r36assert = {
    lineCount2: CONFIG.lineCount === 2 && lines.length === 2,
    linePidsValid: lines.every(function(l){ return !!prodById(l.pid); }),
    tankAuditOk: r36.tankAuditOk === true,
    byProdSumsToTotal: Math.abs(bpSum - r36.asepticTotal) < 0.01,
    exp4Dormant: !(typeof EXP4 !== "undefined" && (EXP4.built || EXP4.building)),
    line4BtnDisabled: !!b36 && b36.disabled === true,
    palPeakCases: Math.round(palPeakCasesPerMin()),
    palPeakIsTwoLine: Math.abs(palPeakCasesPerMin() - 2 * CONFIG.packRate / CONFIG.r14.bottlesPerCase) < 0.01,
    whOk: window.__whCheck().ok
  };
  out.r36assert.ok = out.r36assert.lineCount2 && out.r36assert.linePidsValid && out.r36assert.tankAuditOk &&
    out.r36assert.byProdSumsToTotal && out.r36assert.exp4Dormant && out.r36assert.line4BtnDisabled &&
    out.r36assert.palPeakIsTwoLine && out.r36assert.whOk;
  return out;
};

