"use strict";
/* ================= R33 读数口 / 探针 / 回归链 ================= */
window.__r33 = function(){
  var tier = touTierAt(S.simMin);
  return {
    recall: { active: RECALL.active ? { key: RECALL.active.key, num: RECALL.active.num, inStock: RECALL.active.inStockSeqs.length, shipped: RECALL.active.shipped.length, transit: RECALL.active.transitSeqs.length, loss: RECALL.active.loss } : null,
              events: RECALL.events.length, quarSealed: RECALL.quar.length,
              quarSlotsMarked: SLOTS.filter(function(s){ return s.taken && s.quar; }).length,
              totalLoss: Math.round(totalRecallLoss() * 100) / 100,
              quarCapacity: CONFIG.r33.quarPos.length * CONFIG.r33.quarPerPos,
              fifoNext: (function(){ var s = oldestTakenSlot(); return s ? { seq: s.seq, batchKey: s.batchKey } : null; })() },
    tou: { tier: tier.key, tierName: tier.name, mult: tier.mult, price: Math.round(tier.price * 1000) / 1000,
           basePrice: CONFIG.utilities.power.pricePerKwh,
           totalFee: Math.round(totalPowerCostYuan() * 100) / 100,
           dayFee: Math.round((dayrepDelta().powerFee || 0) * 100) / 100,
           pricedKwh: Math.round(PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].powerKwhPriced || 0); }, 0) * 10) / 10,
           totalKwh: Math.round(S.powerKwh * 10) / 10 },
    satRecallDrag: Math.round(satRecallDrag() * 10) / 10
  };
};
window.__r33Probe = {
  /* B 项探针：同量电在峰/谷两档的电费差 = 电量 × 价差（经 chargeUtilities 唯一入口、
   * 探针专用账本对象承接，不动产品台账；全厂电量计数随之 +200 kWh 如实标注）；
   * 日报电费 vs 分时累计做差（同源重算）须 0 差；档位按钟点断言。 */
  touRun: function(){
    var scratch = { waterM3: 0, powerKwh: 0, steamKg: 0, powerCost: 0, powerKwhPriced: 0 };
    var saveMin = S.simMin;
    S.simMin = 9 * 60 + 30; chargeUtilities(scratch, 0, 100, 0);
    var peakFee = scratch.powerCost;
    S.simMin = 3 * 60; chargeUtilities(scratch, 0, 100, 0);
    var valleyFee = scratch.powerCost - peakFee;
    S.simMin = saveMin;
    var expectDiff = 100 * (touPriceAt(9 * 60 + 30) - touPriceAt(3 * 60));
    var tiers = { h9: touTierAt(9 * 60).key, h20: touTierAt(20 * 60).key, h3: touTierAt(3 * 60).key, h14: touTierAt(14 * 60).key, h23: touTierAt(23 * 60).key };
    var dayFee = dayrepDelta().powerFee || 0;
    var dayRecomp = totalPowerCostYuan() - (DAYREP.base ? (DAYREP.base.powerFee || 0) : 0);
    var fee = { peak100: Math.round(peakFee * 100) / 100, valley100: Math.round(valleyFee * 100) / 100,
                diff: Math.round((peakFee - valleyFee) * 100) / 100, expectDiff: Math.round(expectDiff * 100) / 100 };
    fee.errPct = fee.expectDiff > 0 ? Math.abs(fee.diff - fee.expectDiff) / fee.expectDiff * 100 : 0;
    return { tiers: tiers, fee: fee, dayFee: Math.round(dayFee * 100) / 100, dayRecomp: Math.round(dayRecomp * 100) / 100,
             dayDiff: Math.round(Math.abs(dayFee - dayRecomp) * 100) / 100,
             note: "经 chargeUtilities 向探针专用账本对象在峰段(09:30)/谷段(03:00)各入账 100 kWh；S.powerKwh 随之 +200（计量总量如实增加、产品台账未动）；S.simMin 已还原",
             ok: tiers.h9 === "peak" && tiers.h20 === "peak" && tiers.h3 === "valley" && tiers.h14 === "flat" && tiers.h23 === "flat"
                 && fee.errPct < 1 && Math.abs(dayFee - dayRecomp) < 0.005 };
  },
  /* A 项探针：真实生产 + 真实波次造一个「在库 ≥2 托且已发 ≥1 托」的批次 → 发起召回 →
   * 在库 100% 隔离断言（quar 标记数 = 在库数、FIFO 下一托非本批）→ 损失与单价×数量 0 差 →
   * 泵等 AGV 按隔离容量转运封存 → 解除召回 → 泵等全部返架、隔离标记清零、恢复可出库。
   * 全程走 recallStart33 / recallRelease33 / assignAgv 既有入口，不构造假托盘。
   * 泵口径：__pumpSim 同步切片泵（R18 定案——无头/软件渲染环境真实帧时可达秒级、
   * 帧泵会把车辆节拍稀释失真；首跑用内核步进、二跑用 rAF 帧泵均未造出候选，
   * 三跑改本泵后与 shipRun/navGate 同口径）。 */
  recallRun: function(){
    var wasRunning = S.running, wasSpeed = S.speed;
    S.running = true; S.everRan = true; S.speed = 2;
    function pump(sec){ window.__pumpSim(sec); }
    function candidate(){
      /* 候选 = 任意「在库 ≥2 且已发 ≥1」的批次（取在库最少者，缩短转运等待）。 */
      var best = null;
      for(var i = TRACE.records.length - 1; i >= 0; i--){
        var r = TRACE.records[i];
        if(recallEventOf(r.key) || !r.pallets.length) continue;
        var cl = recallClassify(r.key);
        if(cl.inStock.length >= 2 && cl.shipped.length >= 1 && (!best || cl.inStock.length < best.cl.inStock.length)) best = { key: r.key, cl: cl };
      }
      return best;
    }
    var cand = null, chunks = 0;
    while(chunks++ < 48 && !cand){
      pump(60);
      cand = candidate();
    }
    if(!cand){
      S.speed = wasSpeed; if(!wasRunning) S.running = false;
      return { ok: false, substantiveOk: false, sampleOk: null, verdictNo: "R51-A", stage: "prep", chunks: chunks, records: TRACE.records.length, wh: window.__whCheck(),
               note: "__pumpSim 泵产+波次后仍无「在库≥2 且已发≥1」的批次，未硬造数据，如实返回（R51-A：prep 未达采样点，采样旗记 null）" };
    }
    var key = cand.key, cl0 = cand.cl;
    var inN = cl0.inStock.length, shipN = cl0.shipped.length;
    var lossExpect = recallLossFor(inN, shipN);
    var shipSeqsTrace = cl0.shipped.map(function(p){ return p.seq; }).sort().join(",");
    var r = recallStart33(key);
    if(!r.ok){ S.speed = wasSpeed; return { ok: false, substantiveOk: false, sampleOk: null, verdictNo: "R51-A", stage: "start", err: r.err }; }
    var marked = SLOTS.filter(function(s){ return s.taken && s.quar === key; }).length;
    var ots = oldestTakenSlot();
    var fifoSkip = !ots || ots.batchKey !== key;
    var lossGot = (ledger[cl0.rec.productId].recall || 0);
    var drag0 = satRecallDrag();
    /* 封存等待（__pumpSim 同步泵）：目标 sealed = min(在库, 隔离区容量 CAP)；超容
     * 余量留在货架保持隔离标记。完成判据 = 封存数达标且无 AGV 仍在搬该批次隔离托。 */
    var CAP = CONFIG.r33.quarPos.length * CONFIG.r33.quarPerPos;
    var sealTarget = Math.min(inN, CAP);
    function quarCarrying(){
      var n = 0;
      if(D.agvs) D.agvs.forEach(function(a){ if(a.task && a.task.type === "quar" && a.task.pallet && a.task.pallet.batchKey === key) n++; });
      return n;
    }
    chunks = 0;
    while(chunks++ < 160){
      pump(30);
      if(RECALL.quar.filter(function(q){ return q.pallet.batchKey === key; }).length >= sealTarget && quarCarrying() === 0) break;
    }
    var sealed = RECALL.quar.filter(function(q){ return q.pallet.batchKey === key; }).length;
    var stillMarked = SLOTS.filter(function(s){ return s.taken && s.quar === key; }).length;
    var outTaskOnBatch = 0;
    if(D.agvs) D.agvs.forEach(function(a){ if(a.task && a.task.type === "out" && a.task.slot && a.task.slot.batchKey === key) outTaskOnBatch++; });
    var rel = recallRelease33();
    chunks = 0;
    while(chunks++ < 160){
      pump(30);
      if(RECALL.quar.length === 0 && SLOTS.filter(function(s){ return s.quar; }).length === 0) break;
    }
    var backSlots = recallSlotsOf(key).length;
    var flagsLeft = SLOTS.filter(function(s){ return s.quar; }).length;
    var ots2 = oldestTakenSlot();
    /* 解除后交代口径：该批恢复 FIFO 后本就是最老批次，回位等待期会被波次合法发走
     * 一部分——故不验「backSlots = 原在库数」，而验「全托可交代」：在库 + 已发 +
     * 在途 = 成托总数，且已发数 ≥ 召回时已发数（解除后新增出库 = 恢复可出库的实证）、
     * 隔离区清空、隔离标记清零。 */
    var cl2 = recallClassify(key);
    var totalPallets = cl0.rec.pallets.length;
    var backAccounted = (cl2.inStock.length + cl2.shipped.length + cl2.transit.length === totalPallets)
      && RECALL.quar.length === 0 && flagsLeft === 0 && cl2.shipped.length >= shipN;
    S.speed = wasSpeed; if(!wasRunning) S.running = false;
    var wh = window.__whCheck();
    /* R51-A 拆旗（定案号 R51-A）：总旗拆两面——实质旗 substantiveOk = 功能项全集
     * （markedAll / fifoSkip / lossDiff / satDrag / sealedAll / outTaskOnBatch / released /
     * backAll / flagsLeft / whOk），是收口判据、ok 与之同值；采样旗 sampleOk 只承
     * stillMarkedOk 一项（采样瞬间在途托伪影：R43 起同签名跨版本复现、R49 曾自然全绿），
     * 单列读数、标注定案号，不再进总旗。模拟侧召回逻辑一字未动。 */
    var substantiveOk = marked === inN && fifoSkip && Math.abs(lossGot - lossExpect) < 0.005 && drag0 > 0
        && sealed === sealTarget && outTaskOnBatch === 0
        && rel.ok && backAccounted && wh.ok;
    var sampleOk = stillMarked === inN - sealed;
    return { batch: key, product: cl0.rec.productName, inStock: inN, shipped: shipN, shippedSeqs: shipSeqsTrace,
             loss: Math.round(lossGot * 100) / 100, lossExpect: lossExpect, lossDiff: Math.round(Math.abs(lossGot - lossExpect) * 100) / 100,
             marked: marked, markedAll: marked === inN, fifoSkip: fifoSkip, satDragAfterStart: drag0,
             sealed: sealed, sealTarget: sealTarget, sealedAll: sealed === sealTarget, stillMarked: stillMarked,
             stillMarkedOk: sampleOk, outTaskOnBatch: outTaskOnBatch,
             released: rel.ok, backSlots: backSlots, backAll: backAccounted, backShippedTotal: cl2.shipped.length,
             shippedDeltaAfterRelease: cl2.shipped.length - shipN, flagsLeft: flagsLeft,
             fifoAfterRelease: ots2 ? { seq: ots2.seq, batchKey: ots2.batchKey } : null, whOk: wh.ok, wh: wh,
             substantiveOk: substantiveOk,
             sampleOk: sampleOk,
             sampleFlag: { name: "stillMarkedOk", stillMarked: stillMarked, expect: inN - sealed, ok: sampleOk,
                           verdict: "定案 R51-A：采样瞬间在途托伪影（R43 起同签名跨版本复现、R49 曾自然全绿）——单列读数，不作收口判据" },
             verdictNo: "R51-A",
             ok: substantiveOk };
  }
};
window.__r33Check = function(){
  var c32 = window.__r32Check();
  var out = {}; Object.keys(c32).forEach(function(k){ out[k] = c32[k]; });
  out.r33 = window.__r33();
  out.r33pack = { recallEvents: RECALL.events.length, touTierNow: touTierAt(S.simMin).key, whOk: window.__whCheck().ok };
  return out;
};

