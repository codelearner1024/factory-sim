"use strict";
/* ================= R83 · 审计包生成即校验（读数口 / 探针 / 断言链） =================
 * 本体在 buildAuditPack35（manifest v7）/ auditVerify83 /
 * auditPackFinalize83 / csvBundleVerify83 与两个导出流程内（R35/R77 段）。
 * 探针纪律：变异只改序列化副本（深克隆包 → 改一份文件 content 的一个
 * 值 → 走 auditVerify83），活台账一字不动；干净/变异两路都以导出门
 * （exportAuditPack35 dryRun 的 released83）与 manifest 同源收口。 */
window.__r83 = function(){
  return { cfg: CONFIG.r83, packVersion: CONFIG.r83.auditPackVersion,
           last: AUDIT83.last ? { verdict: AUDIT83.last.verdict, ok: AUDIT83.last.ok, simMin: AUDIT83.last.simMin,
                                  fileCount: AUDIT83.last.fileCount, maxDiff: AUDIT83.last.maxDiff, bad: AUDIT83.last.bad } : null };
};
window.__r83Probe = {
  /* A 项探针：① 干净生成——finalize verdict ok、24 份产出逐份抽查
   * （每份 ≥3 值）重算最大差 ≤ tol、manifest v7 verification 块与校验
   * 结论一致、导出门 dryRun 放行（released83 真）；② 变异拦截——在序
   * 列化副本上改 ledgers.json 的 totals.profit 一个值再走校验，必须被
   * 抓出且点名文件与字段正确、门判定为阻断；CSV 文本变异（改现金
   * balance 一个值）同理被 csvBundleVerify83 抓出点名；③ 只读指纹——
   * 干净校验 + 变异校验全程生产指纹逐字不变；④ 旧口径复跑——既有
   * auditPackVerify35 的 sha/采购/利润等对账仍全 0（由 packRun83 附带）。 */
  packRun83: function(){
    var fp0 = ho82Fp();
    var pack = buildAuditPack35();
    var v = auditPackFinalize83(pack);
    var perFileMin = Math.min.apply(null, v.files.map(function(f){ return f.samples.length; }));
    var gate = exportAuditPack35(true);
    var man = gate.manifest;
    var manOk = man.version === 7 && man.round === "R83" && !!man.verification
             && man.verification.verdict === gate.verify83.verdict && man.verification.ok === gate.verify83.ok
             && man.verification.simMin === gate.verify83.simMin && man.verification.fileCount === 24;
    var legacy = auditPackVerify35(pack);
    var legacyOk = legacy.shaOk && legacy.procureDiff === 0 && (legacy.profitDiff === null || legacy.profitDiff === 0);
    var pure = ho82Fp() === fp0;
    return { verdict: v.verdict, ok: v.ok, fileCount: v.fileCount, perFileMin: perFileMin,
             maxDiff: v.maxDiff, bad: v.bad, gateReleased: gate.released83 === true, manOk: manOk,
             legacyOk: legacyOk, pure: pure,
             ok: v.ok && v.fileCount === 24 && perFileMin >= CONFIG.r83.samplesPerFile && v.maxDiff <= CONFIG.r83.tol
                 && gate.released83 === true && manOk && legacyOk && pure };
  },
  mutRun83: function(){
    var fp0 = ho82Fp();
    var pack = buildAuditPack35();
    var mut = JSON.parse(JSON.stringify(pack));
    var lf = mut.files.filter(function(f){ return f.name === "ledgers.json"; })[0];
    var lc = JSON.parse(lf.content);
    lc.totals.profit = audit83R2(lc.totals.profit + 12345);
    lf.content = JSON.stringify(lc, null, 1);
    var v = auditVerify83(mut);
    var named = v.bad.filter(function(b){ return b.file === "ledgers.json" && b.field === "totals.profit"; });
    var gateBlocked = v.ok === false;
    var txt = audit83BadText(v);
    var bundle = csvBundle77Build(buildAuditPack35());
    var m = bundle.text.match(/^balance,(-?[\d.]+)$/m);
    var mutText = m ? bundle.text.replace(m[0], "balance," + (parseFloat(m[1]) + 9999)) : bundle.text;
    var cv = csvBundleVerify83(mutText);
    var csvNamed = cv.bad.filter(function(b){ return b.field === "cash.balance"; });
    var pure = ho82Fp() === fp0;
    return { verdict: v.verdict, ok: v.ok, bad: v.bad, named: named.length, gateBlocked: gateBlocked,
             badTextNames: txt.indexOf("ledgers.json") >= 0 && txt.indexOf("totals.profit") >= 0,
             csvOk: cv.ok, csvNamed: csvNamed.length, csvBad: cv.bad, pure: pure,
             ok: v.ok === false && named.length === 1 && gateBlocked && txt.indexOf("ledgers.json") >= 0
                 && cv.ok === false && csvNamed.length === 1 && pure };
  }
};
window.__r83Check = function(){
  var c82 = window.__r82Check();
  var out = {}; Object.keys(c82).forEach(function(k){ out[k] = c82[k]; });
  var pack = buildAuditPack35();
  var v = auditPackFinalize83(pack);
  out.r83 = window.__r83();
  out.r83assert = {
    configOk: !!(CONFIG.r83 && CONFIG.r83.auditPackVersion === 7 && CONFIG.r83.samplesPerFile >= 3 && CONFIG.r83.tol > 0),
    panelOk: !!document.getElementById("auditPackBtn35") && !!document.getElementById("csvBundleBtn77") && !!document.getElementById("auditPackStatus35"),
    manifestOk: pack.manifest.version === 7 && pack.manifest.round === "R83" && ("verification" in pack.manifest)
             && pack.files.length === 23,
    cleanOk: v.ok === true && v.verdict === "ok" && v.fileCount === 24 && v.maxDiff <= CONFIG.r83.tol,
    manSameOk: !!pack.manifest.verification && pack.manifest.verification.verdict === v.verdict
             && pack.manifest.verification.simMin === v.simMin && pack.manifest.verification.fileCount === v.fileCount,
    whOk: window.__whCheck().ok
  };
  out.r83assert.ok = out.r83assert.configOk && out.r83assert.panelOk && out.r83assert.manifestOk
                  && out.r83assert.cleanOk && out.r83assert.manSameOk && out.r83assert.whOk;
  return out;
};

