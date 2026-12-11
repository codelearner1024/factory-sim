"use strict";
/* ================= R34 读数口 / 探针 / 回归链 ================= */
window.__r34 = function(){
  var lotSum = 0, avail = 0;
  RAWLOTS34.lots.forEach(function(L){ lotSum += L.qty; if(!L.quar) avail += L.qty; });
  return {
    lots: RAWLOTS34.lots.map(function(L){ return { lot: L.lot, label: lotLabel34(L.lot), qty: Math.round(L.qty), quar: L.quar, arrivedMin: L.arrivedMin, startMin: L.startMin, endMin: L.endMin, supplier: L.supplier || null }; }),   /* R35：批账供应商字段进读数口 */
    lotSum: Math.round(lotSum), tankBottleEquiv: Math.round(RAW.level * CONFIG.r2.rawTankBottlesPerFull),
    lotTankDiff: Math.round(Math.abs(lotSum - RAW.level * CONFIG.r2.rawTankBottlesPerFull)),
    availQty: Math.round(avail), pendingLots: RAWLOTS34.pending.slice(),
    rawRecall: { active: RAWREC34.active ? { lot: RAWREC34.active.lot, finished: RAWREC34.active.finishedKeys.length, frozen: RAWREC34.active.frozenKeys.length, tankQty: Math.round(RAWREC34.active.tankQty), lossFinished: Math.round(RAWREC34.active.lossFinished * 100) / 100, lossUpstream: Math.round(RAWREC34.active.lossUpstream * 100) / 100 } : null,
                 events: RAWREC34.events.length, frozenKeys: Object.keys(RAWREC34.frozen),
                 totalUpstreamLoss: Math.round(totalRawRecallLoss34() * 100) / 100,
                 dayUpstreamLoss: Math.round((dayrepDelta().rawRecall || 0) * 100) / 100 },
    audit: TRACEAUDIT34.atMin === null ? null : { atMin: Math.round(TRACEAUDIT34.atMin), ok: TRACEAUDIT34.ok,
             fields: TRACEAUDIT34.fields.map(function(f){ return { field: f.field, fillRate: f.fillRate, ok: f.ok, pop: f.pop }; }),
             checks: TRACEAUDIT34.checks }
  };
};
window.__r34Probe = {
  /* A 项探针：先泵出已发货 + 在库并存的谱系样本，再跑常驻自检——硬断言三项
   * （已发货波次/车次、在库货位一致、应检抽检）须全过且逐字段填充率有数；
   * 样本不足时如实返回（不硬造谱系）。 */
  auditRun: function(){
    var wasRunning = S.running, wasSpeed = S.speed;
    S.running = true; S.everRan = true; S.speed = 2;
    function hasSample(){
      var ship = false, slot = false;
      TRACE.records.forEach(function(r){ r.pallets.forEach(function(p){ if(p.trip != null) ship = true; if(p.slotLabel) slot = true; }); });
      return ship && slot;
    }
    var chunks = 0;
    while(chunks++ < 40 && !hasSample()) window.__pumpSim(45);
    var A = traceAudit34();
    S.speed = wasSpeed; if(!wasRunning) S.running = false;
    return { fields: A.fields.map(function(f){ return { field: f.field, fillRate: f.fillRate, ok: f.ok, pop: f.pop, source: f.source, risk: f.risk }; }),
             checks: A.checks, atMin: Math.round(A.atMin), sampled: hasSample(),
             ok: A.ok && A.fields.length === CONFIG.r34.auditFieldCount };
  },
  /* B 项探针：构造一个原料批横跨三态——压低罐存后订一车新料（新批成为罐存
   * 主体），泵生产至「该批已有成托成品批 + 在制批归属含该批 + 罐存仍有余量」，
   * 发起原料召回后逐项断言：三档处置计数与谱系反查集合 0 差、在库隔离标记数
   * = 成品段在库合计、罐存整批隔离且可用量恰扣除该批、冻结批在解除前 bottles /
   * 成托数 / 批次号零增长（绝不进灌装）、两段损失与台账增量 0 差；解除后泵至
   * 封存托全返架、冻结清零、罐存解隔。全程走 rawRecallStart34 / rawRecallRelease34
   * / 既有 AGV 转运链，不构造假托盘。 */
  rawRun: function(){
    var wasRunning = S.running, wasSpeed = S.speed;
    S.running = true; S.everRan = true; S.speed = 2;
    function pump(sec){ window.__pumpSim(sec); }
    function restore(){ S.speed = wasSpeed; if(!wasRunning) S.running = false; }
    if(RAWREC34.active){ restore(); return { ok: false, stage: "busy", note: "已有原料召回进行中，探针不叠加" }; }
    if(window.__r13Probe && window.__r13Probe.setRawLevel) window.__r13Probe.setRawLevel(0.04);
    rawLotResync34();
    var arr0 = RAW.arrivals, chunks = 0;
    while(chunks++ < 60 && RAW.tanker !== "idle") pump(20);
    if(RAW.tanker === "idle") orderRawNow("manual");
    chunks = 0;
    while(chunks++ < 120 && RAW.arrivals <= arr0) pump(20);
    chunks = 0;
    while(chunks++ < 120 && RAW.tanker === "unloading") pump(20);
    var lot = RAW.arrivals, lotE = rawLotById34(lot);
    if(!lotE || lotE.qty <= 0){ restore(); return { ok: false, stage: "lot", lot: lot, note: "新料车次未形成原料批建账，如实返回" }; }
    function spanning(){
      var fin = TRACE.records.some(function(r){ return (r.rawLotIds || []).indexOf(lot) >= 0 && r.pallets.length > 0; });
      var feedRec = TRACE.byKey[traceFeedKey()];
      var inproc = traceRawLotsLive34().indexOf(lot) >= 0 || (feedRec && (feedRec.rawLotIds || []).indexOf(lot) >= 0);
      var tank = (rawLotById34(lot) || { qty: 0 }).qty > 100;
      return fin && inproc && tank;
    }
    chunks = 0;
    while(chunks++ < 90 && !spanning()) pump(45);
    if(!spanning()){ restore(); return { ok: false, stage: "span", lot: lot, lotQty: Math.round(lotE.qty), note: "泵产后该批未横跨成品+在制+罐存三态，未硬造数据，如实返回" }; }
    var aff0 = rawAffected34(lot);
    var expFinKeys = aff0.finished.map(function(r){ return r.key; });
    var expFrozen = {};
    aff0.inproc.forEach(function(r){ expFrozen[r.key] = true; });
    aff0.finished.forEach(function(r){ if(r.key === traceFeedKey() || r.key === traceCurrentKey()) expFrozen[r.key] = true; });
    var expMarked = aff0.finished.reduce(function(a, r){ return a + recallClassify(r.key).inStock.length; }, 0);
    var tankQty0 = rawLotById34(lot).qty, avail0 = rawAvailQty34();
    var recallLoss0 = totalRecallLoss(), rawLoss0 = totalRawRecallLoss34();
    var feedKey0 = traceFeedKey(), feedRec0 = TRACE.byKey[feedKey0];
    var feedBottles0 = feedRec0 ? feedRec0.bottles : 0, feedPallets0 = feedRec0 ? feedRec0.pallets.length : 0, bpBatch0 = BP.batch;
    var r = rawRecallStart34(lot);
    if(!r.ok){ restore(); return { ok: false, stage: "start", err: r.err }; }
    var marked = SLOTS.filter(function(s){ return s.taken && s.quar && expFinKeys.indexOf(s.batchKey) >= 0; }).length;
    var tankQuar = rawLotById34(lot).quar === true;
    var availDrop = avail0 - rawAvailQty34();
    var tankExcluded = Math.abs(availDrop - tankQty0) < 1.5;
    var frozenSetOk = r.ev.frozenKeys.slice().sort().join(",") === Object.keys(expFrozen).sort().join(",");
    var finSetOk = r.ev.finishedKeys.slice().sort().join(",") === expFinKeys.slice().sort().join(",");
    pump(25);   /* 冻结观察窗（≈27 仿真分钟）：冻结批绝不进灌装 */
    var feedRec1 = TRACE.byKey[feedKey0];
    var frozenHeld = RAWREC34.frozen[feedKey0] ? (feedRec1 && feedRec1.bottles === feedBottles0 && feedRec1.pallets.length === feedPallets0) : null;
    var bpHeld = expFrozen[traceCurrentKey()] ? (BP.batch === bpBatch0) : null;
    var finDiff = Math.abs((totalRecallLoss() - recallLoss0) - r.ev.lossFinished);
    var upDiff = Math.abs((totalRawRecallLoss34() - rawLoss0) - r.ev.lossUpstream);
    var rel = rawRecallRelease34();
    chunks = 0;
    while(chunks++ < 160){
      pump(30);
      if(RECALL.quar.filter(function(q){ return expFinKeys.indexOf(q.pallet.batchKey) >= 0; }).length === 0
        && !SLOTS.some(function(s){ return s.quar && expFinKeys.indexOf(s.batchKey) >= 0; })) break;
    }
    var backOk = RECALL.quar.filter(function(q){ return expFinKeys.indexOf(q.pallet.batchKey) >= 0; }).length === 0
      && Object.keys(RAWREC34.frozen).length === 0 && rawLotById34(lot).quar === false;
    var wh = window.__whCheck();
    restore();
    return { lot: lot, finishedBatches: expFinKeys.length, frozenBatches: r.ev.frozenKeys.length, tankQty: Math.round(tankQty0),
             finSetOk: finSetOk, frozenSetOk: frozenSetOk, marked: marked, expMarked: expMarked, markedOk: marked === expMarked,
             tankQuar: tankQuar, tankExcluded: tankExcluded, frozenHeld: frozenHeld, bpHeld: bpHeld,
             lossFinished: Math.round(r.ev.lossFinished * 100) / 100, lossUpstream: Math.round(r.ev.lossUpstream * 100) / 100,
             finDiff: Math.round(finDiff * 100) / 100, upDiff: Math.round(upDiff * 100) / 100,
             released: rel.ok, backOk: backOk, whOk: wh.ok, wh: wh,
             ok: finSetOk && frozenSetOk && marked === expMarked && tankQuar && tankExcluded
                 && frozenHeld !== false && bpHeld !== false && finDiff < 0.01 && upDiff < 0.01
                 && rel.ok && backOk && wh.ok };
  }
};
window.__r34Check = function(){
  var c33 = window.__r33Check();
  var out = {}; Object.keys(c33).forEach(function(k){ out[k] = c33[k]; });
  var A = traceAudit34();   /* R34：谱系自检进每轮回归包（与 navGate 同级常驻） */
  out.r34 = window.__r34();
  out.r34pack = { auditOk: A.ok, auditFields: A.fields.length, auditChecks: A.checks,
                  lotTankDiff: out.r34.lotTankDiff, rawRecallEvents: RAWREC34.events.length, whOk: window.__whCheck().ok };
  return out;
};

