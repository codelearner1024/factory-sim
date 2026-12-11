"use strict";
/* ================= R20 · 读数口与探针包 =================
 * __r20()：本轮单一读数口（扩容状态/货位对账 + 库龄分布/预警/周转）。
 * __r20Probe.expandRun：完整扩容实跑——确认扣款三方（台账 fixedCost 增量 =
 * 日报当日扩容增量 = EXP.spent）、施工中程断言（货位总数不变、无新排货位、
 * freeSlotForPut 只够既有排）、泵到完工后对账（+33 且渲染位 = 账本货位）、
 * FIFO 全局序复核（oldestTakenSlot = 全局 seq 最小）。
 * __r20Probe.expandAgvRun：把基础排临时占满（占位托走真实账本 inCases，
 * 测完撤账），泵送生产，验入库 AGV 真把托送进新排且守恒不破。
 * __r20Probe.ageRun：定点回拨两托 inAtMin 到保质期 60%/85%，验临期/滞销
 * 预警与货架红标记（ageMarks）随之出现（与 FIFO 最老先出同托）。 */
window.__r20 = function(){
  var sum = ageSummary(), adv = ageAdviceTick(sum);
  return { expand: { done: EXP.done, builds: EXP.builds, spent: EXP.spent,
                     building: EXP.building ? { rack: EXP.building.rack, name: rackNameOf(EXP.building.rack), leftMin: Math.round(EXP.building.leftMin * 10) / 10 } : null,
                     slots: SLOTS.length, renderedSlots: (typeof D !== "undefined" && D.whCasePos) ? D.whCasePos.length : null,
                     slotsEqual: (typeof D !== "undefined" && D.whCasePos) ? SLOTS.length === D.whCasePos.length : null,
                     baseSlots: (typeof D !== "undefined" && D.baseSlotCount) ? D.baseSlotCount : null,
                     maxSlots: 99 + CONFIG.r20.expand.maxExpansions * CONFIG.r20.slotsPerRack },
           age: { per: sum.per.map(function(r){ return { name: r.name, pallets: r.pallets, avgDays: Math.round(r.avgDays * 10) / 10, oldestDays: Math.round(r.oldestDays * 10) / 10, oldestLabel: r.oldestLabel, warn: r.warn, stale: r.stale }; }),
                  oldest: sum.oldest ? { label: sum.oldest.label, name: sum.oldest.name, days: Math.round(sum.oldest.days * 10) / 10, frac: Math.round(sum.oldest.frac * 100) / 100, seq: sum.oldest.seq } : null,
                  warn: sum.warn, stale: sum.stale, taken: sum.taken,
                  turnoverDays: sum.turnoverDays === null ? null : Math.round(sum.turnoverDays * 10) / 10,
                  advice: adv.advice, ageMarks: (typeof D !== "undefined" && D.ageMarks) ? D.ageMarks.count : null },
           dayrepExpand: dayrepDelta().expand };
};
window.__r20Probe = {
  expandRun: function(){
    var C = CONFIG.r20.expand;
    var out = { before: { slots: SLOTS.length, rendered: D.whCasePos.length } };
    out.before.equal = out.before.slots === out.before.rendered;
    if(EXP.building || EXP.done >= C.maxExpansions){ out.skipped = "施工中或已达上限（done=" + EXP.done + "），请重置后重跑"; return out; }
    var ledger0 = curL().fixedCost, dayBase = dayrepDelta().expand, spent0 = EXP.spent;
    out.started = startExpansionBuild();
    out.charge = { cost: C.costYuan, ledgerDelta: Math.round((curL().fixedCost - ledger0) * 100) / 100,
                   dayrepDelta: Math.round((dayrepDelta().expand - dayBase) * 100) / 100, spentDelta: EXP.spent - spent0 };
    out.charge.ok = out.charge.ledgerDelta === C.costYuan && out.charge.dayrepDelta === C.costYuan && out.charge.spentDelta === C.costYuan;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var half = Math.ceil(C.buildMinutes * 0.5 / 0.55);
    for(var i = 0; i < half; i++) step(0.55);
    var freeMid = freeSlotForPut();
    out.during = { slots: SLOTS.length, rendered: D.whCasePos.length, building: !!EXP.building,
                   leftMin: EXP.building ? Math.round(EXP.building.leftMin) : 0,
                   maxRack: Math.max.apply(null, SLOTS.map(function(s){ return s.rack; })),
                   freeSlotRack: freeMid ? freeMid.rack : null, slotsUnchanged: SLOTS.length === out.before.slots };
    var guard = 0;
    while(EXP.building && guard < 4000){ step(0.55); guard++; }
    out.after = { slots: SLOTS.length, rendered: D.whCasePos.length, done: EXP.done, stepsToFinish: guard };
    out.after.equal = out.after.slots === out.after.rendered;
    out.growth = out.after.slots - out.before.slots;
    var minSeq = Infinity; SLOTS.forEach(function(s){ if(s.taken && s.seq < minSeq) minSeq = s.seq; });
    var oldest = oldestTakenSlot();
    out.fifo = { minSeq: minSeq, oldestSeq: oldest ? oldest.seq : null, ok: !!oldest && oldest.seq === minSeq };
    out.wh = window.__whCheck();
    out.ok = out.before.equal && out.charge.ok && out.during.slotsUnchanged && out.during.maxRack <= 2 && out.after.equal && out.growth === CONFIG.r20.slotsPerRack && out.fifo.ok && out.wh.ok;
    return out;
  },
  expandAgvRun: function(pumpSec){
    pumpSec = pumpSec || 240;
    if(EXP.done < 1) return { ok: false, note: "尚未扩容，先跑 expandRun" };
    if(!S.running){ S.running = true; var pb2 = $("playBtn"); if(pb2) pb2.textContent = "⏸ 暂停"; }
    var filled = [];
    SLOTS.forEach(function(s){
      if(s.rack < 3 && !s.taken && !s.reserved){ s.taken = true; s.seq = LOGI.nextSeq++; s.productId = product.id; s.batchKey = null; s.inAtMin = S.simMin; filled.push(s); WH.inCases++; }   /* reserved = 在途入库任务的目标位，跳过防撞车 */
    });
    syncWhStock(); LOGI.rackDirty = true;
    var whFull = window.__whCheck();
    window.__pumpSim(pumpSec);
    var newTaken = SLOTS.filter(function(s){ return s.rack >= 3 && s.taken; });
    var res = { filledBase: filled.length, whAtFullOk: whFull.ok, pumpSec: pumpSec,
                newRackTaken: newTaken.length, newRackLabels: newTaken.slice(0, 4).map(function(s){ return slotLabel(s); }),
                wh: window.__whCheck() };
    var back = 0;
    filled.forEach(function(s){ if(s.taken){ s.taken = false; s.seq = 0; s.productId = null; s.inAtMin = null; back++; } });
    WH.inCases -= back; syncWhStock(); LOGI.rackDirty = true;
    res.restored = back; res.whAfterRestore = window.__whCheck();
    res.ok = res.newRackTaken >= 1 && res.wh.ok && res.whAfterRestore.ok;
    return res;
  },
  ageRun: function(){
    var taken = SLOTS.filter(function(s){ return s.taken; });
    if(!taken.length) return { ok: false, note: "无在库托盘" };
    var C = CONFIG.r20.age;
    var s1 = taken[0], life1 = C.shelfLifeDays[s1.productId] || 180;
    s1.inAtMin = S.simMin - life1 * 1440 * 0.6;         /* 60% 保质期 → 临期档 */
    var sumA = ageSummary();
    var hitA = sumA.warnSlots.filter(function(w){ return w.slot === s1; })[0] || null;
    var s2 = taken.length > 1 ? taken[1] : s1, life2 = C.shelfLifeDays[s2.productId] || 180;
    s2.inAtMin = S.simMin - life2 * 1440 * 0.85;        /* 85% 保质期 → 滞销档 */
    LOGI.rackDirty = true;
    window.__pumpSim(0.1);                              /* 强制一帧渲染，让 ageMarks 落数 */
    var sumB = ageSummary();
    var oldestNow = oldestTakenSlot();
    var out = { warnCase: { label: slotLabel(s1), name: prodNameOf(s1.productId), fracSet: 0.6, hit: !!hitA, frac: hitA ? Math.round(hitA.frac * 100) / 100 : null },
                staleCase: { label: slotLabel(s2), name: prodNameOf(s2.productId), fracSet: 0.85, frac: Math.round(slotAgeFrac(s2) * 100) / 100, stale: slotAgeFrac(s2) >= C.staleFrac },
                totals: { warn: sumB.warn, stale: sumB.stale, oldestDays: sumB.oldest ? Math.round(sumB.oldest.days * 10) / 10 : null },
                ageMarksRendered: (typeof D !== "undefined" && D.ageMarks) ? D.ageMarks.count : null,
                fifoOldestSeq: oldestNow ? oldestNow.seq : null };
    out.ok = out.warnCase.hit && out.staleCase.stale && out.ageMarksRendered >= sumB.warn;
    return out;
  }
};
window.__r20Check = function(){
  var c19 = window.__r19Check();
  return { wh: c19.wh, fineAudit: c19.fineAudit, traceCheck: c19.traceCheck, soda: c19.soda,
           cssSafeArea: c19.cssSafeArea, healthModel: c19.healthModel, market: c19.market,
           palletizer: c19.palletizer, marketAudit: c19.marketAudit, bigScreen: c19.bigScreen,
           sat: c19.sat, farCull: c19.farCull, r19: c19.r19, r20: window.__r20(), draw: drawProfile16() };
};
