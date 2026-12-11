"use strict";
/* ================= [M1] R76 · 批次全生命周期档案 + 审计包四刷（读数口 / 探针 / 断言） =================
 * 档案本体在 [M5] R76 段（ba76Archive / renderBa76，落点 = 追溯区谱系卡后）；
 * 审计包四刷在 buildAuditPack35 / auditPackVerify35 的 R76 段。本段只加读
 * 数口、探针与断言链，不新增任何状态：档案零新增存档字段（数据源 TRACE /
 * STER37 / SLOTS 均已随档往返，__r76SaveCheck 以档案汇算逐字往返把关）。 */
window.__r76 = function(){
  return { cfg: CONFIG.r76,
    archive: { records: TRACE.records.length,
               keys: TRACE.records.map(function(r){ return r.key; }),
               viewing: BA76.viewKey },
    audit: { files: buildAuditPack35().manifest.files.map(function(f){ return f.name; }) } };
};
window.__r76Probe = {
  /* A 项探针：样本不足时先真实泵送攒至 ≥3 个已出料批次；随后抽最近 3 批，
   * 档案全部字段与源台账逐字段独立对账（探针自遍历 TRACE 原始记录 /
   * STER37 原始段账 / SLOTS 实存现算期望，不走 ba76Archive 的汇算路径）；
   * 时间线单调性（主链 + 灭菌段链）逐批断言；检索不存在批次号显空态不报
   * 错；汇算 + 渲染指纹 pure；DOM 同源与懒登记把关。 */
  archiveRun76: function(){
    var wasRunning = S.running, wasSpeed = S.speed;
    var guard = 0;
    function discharged(){ return TRACE.records.filter(function(r){ return r.dischargeMin != null; }); }
    if(discharged().length < 3 && typeof window.__pumpSim === "function"){
      S.running = true; S.everRan = true; if(S.speed < 2) S.speed = 2;
      while(discharged().length < 3 && guard++ < 80) window.__pumpSim(120);
    }
    S.running = wasRunning; S.speed = wasSpeed;
    var pool = discharged();
    var picks = pool.slice(-3);
    function near(a, b, tol){ if(a == null && b == null) return true; if(a == null || b == null) return false; return Math.abs(a - b) <= tol; }
    var fieldDiff = 0, fieldN = 0, monoConsistent = true, monoAll = true, monoExplainedAll = true, details = [], monoInfo = [];
    picks.forEach(function(rec){
      var a = ba76Archive(rec.key);
      if(!a){ fieldDiff++; details.push(rec.key + ":archive-null"); return; }
      var seg = null, segLive = false;
      STER37.segs.forEach(function(x){ if(x.key === rec.key){ seg = x; segLive = true; } });
      if(!seg) STER37.doneSegs.forEach(function(x){ if(x.key === rec.key && !seg) seg = x; });
      var slotBySeq = {};
      SLOTS.forEach(function(sl){ if(sl.taken && sl.batchKey === rec.key) slotBySeq[sl.seq] = sl; });
      function chk(name, got, exp, tol){
        fieldN++;
        var okc = (tol != null) ? near(got, exp, tol) : (got === exp);
        if(!okc){ fieldDiff++; details.push(rec.key + ":" + name + " got=" + got + " exp=" + exp); }
      }
      chk("num", a.num, rec.num); chk("productId", a.productId, rec.productId);
      chk("bornMin", a.bornMin, rec.bornMin, 0.001); chk("dischargeMin", a.dischargeMin, rec.dischargeMin, 0.001);
      chk("fillStart", a.fillStart, rec.fillStart, 0.001); chk("fillEnd", a.fillEnd, rec.fillEnd, 0.001);
      chk("bottles", a.bottles, Math.round(rec.bottles));
      chk("lines", a.lines.join(","), rec.lines.join(","));
      chk("qcNull", a.qc === null, rec.qc === null);
      if(rec.qc && a.qc){ chk("qcResult", a.qc.result, rec.qc.result); chk("qcAtMin", a.qc.atMin, rec.qc.atMin, 0.001); chk("qcSampleNo", a.qc.sampleNo, rec.qc.sampleNo); }
      chk("qcCount", a.qcCount, rec.qcCount);
      chk("rawLotIds", a.rawLotIds.join(","), (rec.rawLotIds || []).join(","));
      var expDwell = (rec.dischargeMin != null && rec.fillEnd != null) ? Math.round((rec.fillEnd - rec.dischargeMin) * 10) / 10 : null;
      chk("dwellMin", a.dwellMin, expDwell, 0.001);
      chk("tankNo", a.tankNo, null);
      chk("segNull", a.seg === null, seg === null);
      if(seg && a.seg){
        chk("segBorn", a.seg.bornMin, seg.bornMin, 0.001);
        chk("segStarted", a.seg.startedMin, seg.startedMin, 0.001);
        chk("segDone", a.seg.doneMin, seg.doneMin, 0.001);
        var expWait = (seg.bornMin != null && seg.startedMin != null) ? Math.round((seg.startedMin - seg.bornMin) * 10) / 10 : null;
        chk("segWait", a.seg.waitMin, expWait, 0.001);
        chk("segChain", a.seg.chain, segLive ? (seg.chain >= 0 ? seg.chain + 1 : null) : null);
        chk("segLive", a.seg.live, segLive);
      }
      chk("stagesLen", a.stages.length, activeStages(prodById(rec.productId) || product).length);
      chk("palletsLen", a.pallets.length, rec.pallets.length);
      rec.pallets.forEach(function(pl, pi){
        var ap = a.pallets[pi]; if(!ap){ fieldDiff++; details.push(rec.key + ":pallet" + pi + "-missing"); return; }
        chk("palSeq" + pi, ap.seq, pl.seq); chk("palSlot" + pi, ap.slotLabel, pl.slotLabel);
        chk("palWave" + pi, ap.wave, pl.wave); chk("palTrip" + pi, ap.trip, pl.trip);
        var sl = slotBySeq[pl.seq] || null;
        chk("palInAt" + pi, ap.inAtMin, sl ? sl.inAtMin : null, 0.001);
        chk("palAge" + pi, ap.ageMin, sl && sl.inAtMin != null ? Math.round((S.simMin - sl.inAtMin) * 10) / 10 : null, 0.001);
      });
      /* 单调性：探针侧独立重算主链 + 段链，与档案 monoOk 严格对照；
       * 另按 R76 定案拆旗——唯一容许的逆序是开局预存归属（fillStart 早于
       * dischargeMin，STER_FEED 初始指针归属首批）：去掉 fillStart 后主链
       * 仍须全序、fillStart 须 ≤ fillEnd、段链须全序（monoExplainedAll）。 */
      var ch = [rec.bornMin, rec.dischargeMin, rec.fillStart, rec.fillEnd].filter(function(x){ return x != null; });
      var pm = true; for(var i = 1; i < ch.length; i++) if(ch[i] < ch[i - 1] - 1e-9) pm = false;
      var segMono = true;
      if(seg){ var sc = [seg.bornMin, seg.startedMin, seg.doneMin].filter(function(x){ return x != null; });
        for(var j = 1; j < sc.length; j++) if(sc[j] < sc[j - 1] - 1e-9) segMono = false; }
      pm = pm && segMono;
      var chNF = [rec.bornMin, rec.dischargeMin, rec.fillEnd].filter(function(x){ return x != null; });
      var pex = segMono && (rec.fillStart == null || rec.fillEnd == null || rec.fillStart <= rec.fillEnd + 1e-9);
      for(var q = 1; q < chNF.length; q++) if(chNF[q] < chNF[q - 1] - 1e-9) pex = false;
      monoInfo.push({ key: rec.key, main: ch, seg: seg ? [seg.bornMin, seg.startedMin, seg.doneMin] : null, mono: pm, explained: pex });
      if(a.monoOk !== pm) monoConsistent = false;
      if(!pm) monoAll = false;
      if(!pex) monoExplainedAll = false;
    });
    /* 空态：检索不存在的批次号如实显空态、不报错 */
    var emptyOk = false, emptyErr = null;
    try {
      var r999 = ba76OpenByNum(999999);
      var box = $("ba76Result");
      emptyOk = (r999 === null) && !!box && box.textContent.indexOf("未找到批次 999999") >= 0 && ba76Archive("none@0#999999") === null;
    } catch(eE){ emptyErr = String(eE); }
    /* 指纹 pure：汇算 + 渲染不改任何源状态 */
    function fp76(){ return [S.simMin, S.finished, TRACE.records.length, STER37.segs.length, STER37.doneSegs.length, MARKET.buysLog.length, SLOTS.filter(function(x){ return x.taken; }).length].join("|"); }
    var fpA = fp76();
    picks.forEach(function(rec){ ba76Archive(rec.key); });
    if(picks.length) renderBa76(picks[picks.length - 1].key);
    var pure = fp76() === fpA;
    /* DOM 同源：打开最近一批后，档案区含产品名/批次号与单调校验行 */
    var domOk = false;
    if(picks.length){
      var last = picks[picks.length - 1];
      renderBa76(last.key);
      var bx = $("ba76Result");
      domOk = !!bx && bx.textContent.indexOf(last.productName) >= 0 && bx.textContent.indexOf("#" + last.num) >= 0 && bx.textContent.indexOf("时间线校验") >= 0;
    }
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe76");
    renderBa76Chips();
    var chipsOk = !!$("ba76Chips") && (TRACE.records.length === 0 || $("ba76Chips").children.length > 0);
    var ok = picks.length >= 3 && fieldDiff === 0 && monoConsistent && monoExplainedAll && emptyOk && pure && domOk && chipsOk   /* monoAll（严格全序）双记在 monoInfo：开局首批因预存归属 fillStart 早于 dischargeMin 为已知口径（R76 定案），不撤销原值 */
             && LAZY59.active && CONFIG.r59.lazySections59.indexOf("ba76") >= 0;
    return { pumpedGuard: guard, pool: pool.length, picks: picks.map(function(r){ return r.key; }),
             fieldN: fieldN, fieldDiff: fieldDiff, details: details.slice(0, 8),
             monoConsistent: monoConsistent, monoAll: monoAll, monoExplainedAll: monoExplainedAll, monoInfo: monoInfo,
             emptyOk: emptyOk, emptyErr: emptyErr, pure: pure, domOk: domOk, chipsOk: chipsOk,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("ba76") >= 0 },
             ok: ok };
  },
  /* B 项探针：审计包四刷严格口径接棒（沿 audit66Run 先例）——23 份齐、四份
   * 新文件在册 + suppliers 内嵌记分卡、manifest v5/R76、verify 校验和全对 +
   * 既有对账组 + 新增四项对账（tankDiff/supDiff/monthDiff/chalDiff）全 = 0、
   * batches76 行数 = TRACE 在册批数、包内首批档案与 ba76Archive 现读再比对。 */
  audit76Run: function(){
    var pack = buildAuditPack35();
    var v = auditPackVerify35(pack);
    var names = pack.files.map(function(f){ return f.name; });
    var has = function(n){ return names.indexOf(n) >= 0; };
    var bF = pack.files.filter(function(f){ return f.name === "batches76.json"; })[0];
    var baInd = null;
    if(bF && TRACE.records.length){ try {
      var bc = JSON.parse(bF.content);
      var a0 = ba76Archive(TRACE.records[TRACE.records.length - 1].key);
      var p0 = bc.archives[bc.archives.length - 1];
      baInd = Math.max(Math.abs(bc.archives.length - TRACE.records.length),
                       Math.abs((p0 ? p0.bottles : -1) - (a0 ? a0.bottles : -2)),
                       (p0 && a0 && p0.key === a0.key) ? 0 : 1);
    } catch(eA76){} }
    var sF = pack.files.filter(function(f){ return f.name === "suppliers.json"; })[0];
    var supCardOk = false;
    if(sF){ try { var scp = JSON.parse(sF.content); supCardOk = !!(scp.scorecard74 && scp.scorecard74.d30 && scp.scorecard74.all); } catch(eS76){} }
    return { fileCount: names.length, files: names, verify: v, round: pack.manifest.round, version: pack.manifest.version,
             hasTanks: has("tanks.json"), hasMonthly: has("monthly.json"), hasChallenges: has("challenges.json"), hasBatches: has("batches76.json"),
             hasSuppliers: has("suppliers.json"), supCardOk: supCardOk, baInd: baInd,
             excludedNoted: !!(pack.manifest.excluded && pack.manifest.excluded.length),
             ok: names.length === 23 && has("tanks.json") && has("monthly.json") && has("challenges.json") && has("batches76.json") && supCardOk
                 && pack.manifest.version >= 5 && v.shaOk   /* R77 口径更新：清单升版（v6/R77、文件仍 23 份）后 version 改下限判定，沿 R66/R76 先例；现行严格口径（v6/R77）由 __r77Probe.csvRun77 接棒 */
                 && v.tankDiff === 0 && v.supDiff === 0 && v.monthDiff === 0 && v.chalDiff === 0
                 && v.ordDiff !== null && v.ordDiff < 0.01 && v.coDiff !== null && v.coDiff < 0.01 && v.ageDiff !== null && v.ageDiff < 0.01
                 && baInd === 0 && !!(pack.manifest.excluded && pack.manifest.excluded.length) };
  }
};
window.__r76SaveCheck = function(){
  var before = TRACE.records.map(function(r){ return JSON.stringify(ba76Archive(r.key)); }).join("|");
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!env.payload.trace;
  saveRestore(env.payload);
  var after = TRACE.records.map(function(r){ return JSON.stringify(ba76Archive(r.key)); }).join("|");
  return { ok: inPayload && before === after, inPayload: inPayload, archKept: before === after,
           records: TRACE.records.length };
};
window.__r76Check = function(){
  var c75 = window.__r75Check();
  var out = {}; Object.keys(c75).forEach(function(k){ out[k] = c75[k]; });
  var pack = buildAuditPack35();
  var v = auditPackVerify35(pack);
  var names = pack.files.map(function(f){ return f.name; });
  out.r76 = window.__r76();
  out.r76assert = {
    configOk: !!(CONFIG.r76 && CONFIG.r76.auditPackVersion === 5 && CONFIG.r76.auditNewFiles.length === 4
      && CONFIG.r76.auditNewFiles.join(",") === "tanks.json,monthly.json,challenges.json,batches76.json"
      && CONFIG.r76.auditUpgradedFiles.indexOf("suppliers.json") >= 0),
    panelOk: !!document.getElementById("ba76Result") && !!document.getElementById("ba76Btn") && !!document.getElementById("ba76Chips") && !!document.getElementById("ba76Input"),
    lazyOk: CONFIG.r59.lazySections59.indexOf("ba76") >= 0,
    auditOk: names.length === 23 && pack.manifest.version >= 5 && v.shaOk   /* R77 口径更新：清单升版 v6/R77 后 version 改下限判定（沿 R66 先例），严格口径由 r77assert 接棒 */
      && v.tankDiff === 0 && v.supDiff === 0 && v.monthDiff === 0 && v.chalDiff === 0,
    archiveOk: TRACE.records.every(function(r){ var a = ba76Archive(r.key); return !!a && a.key === r.key && typeof a.monoOk === "boolean" && a.tankNo === null; }),
    emptyOk: ba76Archive("none@0#999999") === null && ba76FindByNum(999999) === null,
    whOk: window.__whCheck().ok
  };
  out.r76assert.ok = out.r76assert.configOk && out.r76assert.panelOk && out.r76assert.lazyOk && out.r76assert.auditOk && out.r76assert.archiveOk && out.r76assert.emptyOk && out.r76assert.whOk;
  return out;
};


