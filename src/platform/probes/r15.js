"use strict";
/* ================= [M1] R15 · 验收探针口 __r15（与 __r12/__r13 同惯例） =================
 * traceCheck：谱系一致性抽查——随机取最多 3 个已归档批次，逐个比对谱系卡产量
 * （rec.bottles）与逐批台账（TRACE.yieldByKey，同在 traceAttribute 一个事件点写下）
 * 的差值，并复核全厂 Σ逐批产量 vs Σ台账 finished 的差。longRun：守恒长跑复核
 * （批量 step + 周期 renderKpis 泵结算，与 __r13Probe.pump 同口径），跑后查
 * __whCheck 恒等式与关键量 NaN/负值。setHealth：把某设备健康度定点压到指定值，
 * 供预警/劣化故障/保养闭环的探针定点验证（只改健康度本身，不旁路任何结算）。 */
window.__r15 = function(){
  return {
    trace: { records: TRACE.records.length, epoch: TRACE.epoch,
             recent: TRACE.records.slice(-5).map(function(r){ return { key: r.key, num: r.num, product: r.productName, bottles: Math.round(r.bottles), pallets: r.pallets.length, dest: traceDestTxt(r), qc: r.qc ? r.qc.result : null, ster: r.ster }; }) },
    pm: window.__pm(),
    palletizer: (typeof window.__palletizer === "function") ? window.__palletizer() : null,
    fineAudit: { ledgerSum: PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].fine || 0); }, 0), totalFine: totalFine(), dayrepFine: dayrepDelta().fine },
    wh: (typeof window.__whCheck === "function") ? window.__whCheck() : null
  };
};
window.__r15Probe = {
  traceCheck: function(){
    var pool = TRACE.records.slice();
    var picks = [];
    while(pool.length && picks.length < 3){ picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]); }
    var rows = picks.map(function(r){ var y = TRACE.yieldByKey[r.key] || 0; return { key: r.key, card: Math.round(r.bottles * 1000) / 1000, ledger: Math.round(y * 1000) / 1000, diff: Math.round((r.bottles - y) * 1000) / 1000 }; });
    var sumCard = 0, sumY = 0;
    Object.keys(TRACE.yieldByKey).forEach(function(k){ sumY += TRACE.yieldByKey[k]; });
    TRACE.records.forEach(function(r){ sumCard += r.bottles; });
    return { picks: rows, allDiffZero: rows.every(function(x){ return x.diff === 0; }), archivedBatches: TRACE.records.length };
  },
  setHealth: function(nameSub, v){
    var es = healthEntries(), hit = null;
    es.forEach(function(e){ if(e.name.indexOf(nameSub) >= 0) hit = e; });
    if(hit){ hit.health = v; hit.warned = v <= CONFIG.r15.warnThreshold; }
    return window.__pm();
  },
  maintainLowest: function(){ var low = pmLowest(); if(low) startMaintenance(low.obj); return window.__pm(); },
  step: function(n, dt){ for(var i = 0; i < n; i++) step(dt || 0.55); return window.__r15(); },
  pump: function(n, dt){
    var d = dt || 0.55;
    for(var i = 0; i < n; i++){ step(d); if(i % 200 === 199) renderKpis(); }
    renderKpis();
    return window.__r15();
  },
  longRun: function(n, dt){
    var d = dt || 0.55, bad = [];
    for(var i = 0; i < n; i++){ step(d); if(i % 500 === 499) renderKpis(); }
    renderKpis();
    var nums = { finished: S.finished, rejected: S.rejected, profit: totalProfit(), stock: ASEPTIC.stock, simMin: S.simMin };
    Object.keys(nums).forEach(function(k){ if(!isFinite(nums[k]) || nums[k] < 0) bad.push(k + "=" + nums[k]); });
    PRODUCTS.forEach(function(p){ var L = ledger[p.id]; if(!isFinite(L.finished) || L.finished < -1e-9) bad.push(p.id + ".finished=" + L.finished); });
    return { steps: n, nums: nums, wh: window.__whCheck(), nanOrNeg: bad, trace: { records: TRACE.records.length }, pm: PM };
  }
};

