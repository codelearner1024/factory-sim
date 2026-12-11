"use strict";
/* ================= [M1] R77 · 报警洪水分析 + CSV 导出包（读数口 / 探针 / 断言） =================
 * 洪水汇算本体在 R56 段后（flood77From / flood77Agg / renderFlood77，数据源
 * ALM56.log77 逐次触发日志、almTick56 触发同点增记）；CSV 捆绑在审计包段
 * （csvBundle77Build / downloadCsvBundle77）。本段只加读数口、探针与断言链。
 * 存档：log77 随 alm56 字段整体往返（恢复点显式回填、旧档缺失按空日志起
 * 算），__r77SaveCheck 以日志逐字往返把关；除 log77 外零新增存档字段。 */
window.__r77 = function(){
  var pack = buildAuditPack35();
  return { cfg: CONFIG.r77, flood: flood77Agg(),
           csvTables: csvBundle77Build(pack).tables,
           audit: { files: pack.files.length, version: pack.manifest.version, round: pack.manifest.round } };
};
window.__r77Probe = {
  /* A 项探针：先真实泵送积累逐次触发日志（尽力攒至 ≥6 次、攒不满按实
   * 际样本验）；四项与探针侧朴素独立重算（峰值逐点全扫、洪水用区间扫
   * 描线并集，与 flood77From 的双指针/合并实现不同路）逐项做差；构造
   * 聚集触发工况（12 次/5.5 分同源聚集 + 1 次孤立）经纯函数直测，手
   * 工期望：峰值 12、洪水并集 [1000,1011) = 11 分、抖动重复 11 次 /
   * 最短间隔 0.5 分、分级 46.2/46.2/7.7 合计 100（取整内）；日志落账
   * 一致性 Σitems.count 与 log77 长度（logKeep 截断口径）；汇算 + 渲染
   * 指纹 pure；DOM 与汇算同源。 */
  floodRun77: function(){
    var wasRunning = S.running, wasSpeed = S.speed, guard = 0;
    if(typeof window.__pumpSim === "function"){
      S.running = true; S.everRan = true; if(S.speed < 2) S.speed = 2;
      while((ALM56.log77 || []).length < 6 && guard++ < 25) window.__pumpSim(120);
    }
    S.running = wasRunning; S.speed = wasSpeed;
    var C = CONFIG.r77, now = S.simMin;
    var agg = flood77Agg();
    var ws = Math.max(0, now - C.winDays * 1440), span = Math.max(0, now - ws);
    var evs = (ALM56.log77 || []).filter(function(e){ return e && e.min >= ws && e.min <= now; }).slice().sort(function(a, b){ return a.min - b.min; });
    var n = evs.length, i, j;
    var pk = 0;
    for(i = 0; i < n; i++){ var c1 = 0; for(j = i; j < n && evs[j].min - evs[i].min < C.peakWinMin; j++) c1++; if(c1 > pk) pk = c1; }
    var ivs = [];
    for(i = 0; i < n; i++){ var c2 = 0; for(j = i; j < n && evs[j].min - evs[i].min < C.floodWinMin; j++) c2++;
      if(c2 >= C.floodMinCount) ivs.push([evs[i].min, Math.min(now, evs[i].min + C.floodWinMin)]); }
    var pts = []; ivs.forEach(function(iv){ pts.push([iv[0], 1]); pts.push([iv[1], -1]); });
    pts.sort(function(a, b){ return (a[0] - b[0]) || (a[1] - b[1]); });
    var depth = 0, prev = null, fMin = 0;
    pts.forEach(function(p){ if(prev !== null && depth > 0) fMin += p[0] - prev; depth += p[1]; prev = p[0]; });
    fMin = Math.round(fMin * 100) / 100;
    var lvN = { crit: 0, warn: 0, info: 0 };
    evs.forEach(function(e){ if(lvN[e.level] != null) lvN[e.level]++; else lvN.info++; });
    var bySrc = {};
    evs.forEach(function(e){ (bySrc[e.source] = bySrc[e.source] || []).push(e.min); });
    var chN = Object.keys(bySrc).map(function(src){
      var ts = bySrc[src], reps = 0, mg = null;
      for(var q = 1; q < ts.length; q++){ var g = Math.round((ts[q] - ts[q - 1]) * 100) / 100; if(mg === null || g < mg) mg = g; if(g < C.chatterGapMin) reps++; }
      return { source: src, triggers: ts.length, repeats: reps, minGapMin: mg };
    }).filter(function(c){ return c.repeats > 0; }).sort(function(a, b){ return (b.repeats - a.repeats) || (b.triggers - a.triggers); }).slice(0, C.chatterTopN);
    var dailyInd = span > 0 ? Math.round(n / (span / 1440) * 100) / 100 : 0;
    var floodPctInd = span > 0 ? Math.round(fMin / span * 10000) / 100 : 0;
    var diffs = { n: Math.abs(agg.n - n), daily: Math.abs(agg.dailyAvg - dailyInd), peak: Math.abs(agg.peakHourly - pk),
                  floodMin: Math.abs(agg.floodMin - fMin), floodPct: Math.abs(agg.floodPct - floodPctInd),
                  lvCrit: Math.abs(agg.levels.crit.n - lvN.crit), lvWarn: Math.abs(agg.levels.warn.n - lvN.warn), lvInfo: Math.abs(agg.levels.info.n - lvN.info),
                  chatter: Math.abs(JSON.stringify(agg.chatter).length - JSON.stringify(chN).length) + (JSON.stringify(agg.chatter) === JSON.stringify(chN) ? 0 : 1) };
    var maxDiff = Math.max.apply(null, Object.keys(diffs).map(function(k){ return diffs[k]; }));
    /* 构造聚集工况（纯函数直测、手工期望） */
    var syn = [];
    for(var q2 = 0; q2 < 12; q2++) syn.push({ min: 1000 + q2 * 0.5, key: "syn" + q2, source: "构造来源", level: q2 < 6 ? "crit" : "warn" });
    syn.push({ min: 1500, key: "synL", source: "另一来源", level: "info" });
    var sa = flood77From(syn, 2000);
    var lvSum = sa.levels.crit.pct + sa.levels.warn.pct + sa.levels.info.pct;
    var synOk = sa.n === 13 && sa.peakHourly === 12 && sa.floodMin === 11 && Math.abs(sa.floodPct - 0.55) < 0.001
      && sa.chatter.length === 1 && sa.chatter[0].source === "构造来源" && sa.chatter[0].repeats === 11 && sa.chatter[0].minGapMin === 0.5
      && sa.levels.crit.pct === 46.2 && sa.levels.warn.pct === 46.2 && sa.levels.info.pct === 7.7 && Math.abs(lvSum - 100) <= 0.3;
    /* 日志落账一致性：每次 count++ 同点一条日志（截断口径除外） */
    var sumCounts = Object.keys(ALM56.items).reduce(function(a, k){ return a + (ALM56.items[k].count || 0); }, 0);
    var logOk = (ALM56.log77 || []).length === Math.min(sumCounts, C.logKeep);
    /* 指纹 pure + DOM 同源 */
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe77");
    var fpA = maintFp54(), logB = JSON.stringify(ALM56.log77 || []);
    flood77Agg(); renderFlood77();
    var pure = maintFp54() === fpA && JSON.stringify(ALM56.log77 || []) === logB;
    var el = $("alm77Flood");
    var domOk = !!el && (agg.n === 0 ? el.textContent.indexOf("暂无逐次触发记录") >= 0
                                    : (el.textContent.indexOf("峰值小时报警率 " + agg.peakHourly) >= 0 && el.textContent.indexOf("日均 " + agg.dailyAvg) >= 0));
    var ok = maxDiff === 0 && synOk && logOk && pure && domOk && LAZY59.active && CONFIG.r59.lazySections59.indexOf("alm56") >= 0;
    return { pumpedGuard: guard, agg: agg, diffs: diffs, maxDiff: maxDiff,
             syn: { n: sa.n, peak: sa.peakHourly, floodMin: sa.floodMin, floodPct: sa.floodPct, chatter: sa.chatter, lvSum: lvSum }, synOk: synOk,
             sumCounts: sumCounts, logLen: (ALM56.log77 || []).length, logOk: logOk,
             pure: pure, domOk: domOk, lazy: { wasActive: wasActive, active: LAZY59.active }, ok: ok };
  },
  /* B 项探针：CSV 捆绑与 JSON 包同源同值——同一次 buildAuditPack35 构
   * 造捆绑，抽 3 表（现金/ESG/水平衡）各 3 值与包内 JSON 逐值比对差
   * = 0、9 值原文均落入捆绑文本、procure 表与包内 procure.csv 同文、
   * 六表齐备、manifest v6/R77 + csvBundle 注明、包仍 23 份、shaOk、
   * 构造指纹 pure。 */
  csvRun77: function(){
    var pack = buildAuditPack35();
    var v = auditPackVerify35(pack);
    var bundle = csvBundle77Build(pack);
    function getJ(nm){ return JSON.parse(pack.files.filter(function(f){ return f.name === nm; })[0].content); }
    function rowVal(sec, field){ var s = bundle.sections[sec]; if(!s || !s.rows) return null;
      for(var i = 0; i < s.rows.length; i++) if(s.rows[i][0] === field) return s.rows[i][1]; return null; }
    var cashJ = getJ("cash.json"), esgJ = getJ("esg.json");
    var checks = [
      ["cash.balance", rowVal("cash", "balance"), cashJ.balance], ["cash.profit", rowVal("cash", "profit"), cashJ.profit], ["cash.outstanding", rowVal("cash", "outstanding"), cashJ.outstanding],
      ["esg.powerKwh", rowVal("esg", "powerKwh"), esgJ.totals.powerKwh], ["esg.carbonKg", rowVal("esg", "carbonKg"), esgJ.totals.carbonKg], ["esg.finished", rowVal("esg", "finished"), esgJ.totals.finished],
      ["water.totalM3", rowVal("water", "totalM3"), esgJ.totals.waterBal.totalM3], ["water.cipM3", rowVal("water", "cipM3"), esgJ.totals.waterBal.cipM3], ["water.lossM3", rowVal("water", "lossM3"), esgJ.totals.waterBal.lossM3]
    ];
    var diffs = {}, maxDiff = 0;
    checks.forEach(function(c){ var d = (c[1] == null || c[2] == null) ? (c[1] === c[2] ? 0 : 999) : Math.abs(c[1] - c[2]); diffs[c[0]] = Math.round(d * 1000) / 1000; if(d > maxDiff) maxDiff = d; });
    var textOk = checks.every(function(c){ return bundle.text.indexOf(String(c[2])) >= 0; });
    var procF = pack.files.filter(function(f){ return f.name === "procure.csv"; })[0];
    var procOk = !!procF && bundle.sections.procure.raw === procF.content && bundle.text.indexOf("# ===== table: procure") >= 0;
    var fpA = maintFp54(); csvBundle77Build(pack); var pure = maintFp54() === fpA;
    var ok = maxDiff === 0 && textOk && procOk && pure && bundle.tables.length === 6
      && pack.files.length === 23 && pack.manifest.version >= CONFIG.r77.auditPackVersion && pack.manifest.round >= "R77"   /* R83 口径更新：清单升版 v7/R83 后改下限判定（沿 R66/R76/R77 先例），严格 v7/R83 口径由 r83assert / packRun83 接棒；9 值比对与结构判据不变 */
      && !!(pack.manifest.csvBundle && pack.manifest.csvBundle.tables.length === 6) && v.shaOk;
    return { tables: bundle.tables, nChecks: checks.length, diffs: diffs, maxDiff: Math.round(maxDiff * 1000) / 1000,
             textOk: textOk, procOk: procOk, pure: pure, fileCount: pack.files.length,
             version: pack.manifest.version, round: pack.manifest.round,
             oeeRows: bundle.sections.oee.rows.length, accRows: bundle.sections.accuracy.rows.length, ok: ok };
  }
};
window.__r77SaveCheck = function(){
  var logB = JSON.stringify(ALM56.log77 || []);
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!(env.payload.alm56 && Object.prototype.toString.call(env.payload.alm56.log77) === "[object Array]");
  saveRestore(env.payload);
  var logA = JSON.stringify(ALM56.log77 || []);
  return { ok: inPayload && logB === logA, inPayload: inPayload, logKept: logB === logA, logLen: (ALM56.log77 || []).length };
};
window.__r77Check = function(){
  var c76 = window.__r76Check();
  var out = {}; Object.keys(c76).forEach(function(k){ out[k] = c76[k]; });
  var pack = buildAuditPack35();
  var v = auditPackVerify35(pack);
  var agg = flood77Agg();
  var bundle = csvBundle77Build(pack);
  out.r77 = window.__r77();
  out.r77assert = {
    configOk: !!(CONFIG.r77 && CONFIG.r77.winDays === 7 && CONFIG.r77.floodWinMin === 10 && CONFIG.r77.floodMinCount === 10
      && CONFIG.r77.peakWinMin === 60 && CONFIG.r77.chatterGapMin === 10 && CONFIG.r77.auditPackVersion === 6
      && CONFIG.r77.csvTables.join(",") === "cash,procure,esg,water,oee,accuracy"),
    panelOk: !!document.getElementById("alm77Flood") && !!document.getElementById("csvBundleBtn77"),
    logOk: Object.prototype.toString.call(ALM56.log77) === "[object Array]",
    aggOk: isFinite(agg.dailyAvg) && isFinite(agg.floodPct) && agg.peakHourly >= 0
      && (agg.n === 0 || Math.abs(agg.levels.crit.pct + agg.levels.warn.pct + agg.levels.info.pct - 100) <= 0.3),
    csvOk: bundle.tables.length === 6 && !!bundle.sections.cash && !!bundle.sections.procure && !!bundle.sections.oee && !!bundle.sections.accuracy,
    auditOk: pack.files.length === 23 && pack.manifest.version >= 6 && v.shaOk   /* R83 口径更新：清单升版 v7/R83 后 version 改下限判定（沿 R66/R76 先例），严格 v7/R83 口径由 r83assert 接棒；文件数/校验和/CSV 捆绑判据不变 */
      && !!(pack.manifest.csvBundle && pack.manifest.csvBundle.tables.length === 6),
    whOk: window.__whCheck().ok
  };
  out.r77assert.ok = out.r77assert.configOk && out.r77assert.panelOk && out.r77assert.logOk && out.r77assert.aggOk && out.r77assert.csvOk && out.r77assert.auditOk && out.r77assert.whOk;
  return out;
};

