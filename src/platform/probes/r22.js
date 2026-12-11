"use strict";
/* ================= R22 · 读数口与探针包 =================
 * __r22()：场景状态/记录 + 排班当前生效档位与三系数。
 * __r22Probe.stressRun(id, maxPumpSec)：经真实入口 startStress 触发，__pumpSim 推进
 * 直到 STRESS.active 清空（已恢复）或到界；返回恢复耗时/损失（取 records 末条）与
 * 基线判定（守恒 ok、无停电残留、无设备故障残留、暂存未钉满）。
 * __r22Probe.staffingRun()：维修对照——同一工位同一标称时长（30 分）故障，当前班
 * 档位先后切精简/加强实测修好耗时（理论比 = 1/0.6 : 1/1.5）；人工对照——两档各泵
 * 一段（≤ 当前班剩余），实测 Δ人工 ÷ Σ(段分钟 × 班单价) 与档位系数比对误差。
 * 探针会临时改 STAFF.sel 与 SPARES.stock（保底 2 件防紧急采购费污染时长口径），跑后还原。 */
window.__r22 = function(){
  return { stress: { active: STRESS.active ? { id: STRESS.active.id, name: STRESS.active.name, elapsedMin: Math.round((S.simMin - STRESS.active.triggerMin) * 10) / 10 } : null,
                     powerLeft: Math.round(STRESS.powerLeft * 10) / 10, powerRamp: Math.round((S.powerRamp || 0) * 10) / 10,
                     rawCutLeftMin: Math.max(0, Math.round((STRESS.rawCutUntil - S.simMin) * 10) / 10), surgeLeftMin: Math.max(0, Math.round((STRESS.surgeUntil - S.simMin) * 10) / 10),
                     records: STRESS.records, dayText: stressDayText() },
           staffing: { sel: { day: STAFF.sel.day, night: STAFF.sel.night },
                       current: { shift: currentShift().key, shiftName: currentShift().name, tier: STAFF.sel[currentShift().key],
                                  labor: staffLaborFactor(currentShift().key), repair: staffRepairFactor(), qc: staffQcFactor() },
                       totals: { dayLabor: Math.round(SHIFT.totals.day.laborCost * 100) / 100, nightLabor: Math.round(SHIFT.totals.night.laborCost * 100) / 100 } },
           wip: { supplyQ: Math.round(stations[0].queue), blendQ: Math.round(stations[1].queue), sterQ: Math.round(stations[2].queue),
                  asepticStock: Math.round(ASEPTIC.stock), linesWip: Math.round(lines.reduce(function(a, l){ return a + l.queue + l.capQ; }, 0)) },   /* R22 诊断：在制分布只读（停电报废池口径核对用） */
           cfg: CONFIG.r22 };
};
window.__r22Probe = {
  stressRun: function(id, maxPumpSec){
    maxPumpSec = maxPumpSec || 3600;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    if(STRESS.active) return { id: id, ok: false, note: "已有场景进行中" };
    var recN = STRESS.records.length;
    if(!startStress(id)) return { id: id, ok: false, note: "触发失败" };
    var pumped = 0;
    while(STRESS.active && pumped < maxPumpSec){ window.__pumpSim(25); pumped += 25; }
    var rec = STRESS.records.length > recN ? STRESS.records[STRESS.records.length - 1] : null;
    var anyFault = stations.some(function(st){ return st.faultLeft > 0; }) || lines.some(function(l){ return l.faultLeft > 0; });
    return { id: id, name: STRESS_DEFS[id].name, recovered: !STRESS.active && !!rec, pumpedSec: pumped,
             recoverMin: rec ? rec.recoverMin : null, lossYuan: rec ? rec.lossYuan : null,
             baseline: { whOk: window.__whCheck().ok, powerLeft: STRESS.powerLeft, anyFaultLeft: anyFault, stageLen: LOGI.stage.length },
             wh: window.__whCheck() };
  },
  staffingRun: function(){
    if(!S.running){ S.running = true; var pb2 = $("playBtn"); if(pb2) pb2.textContent = "⏸ 暂停"; }
    var key = currentShift().key, keepSel = { day: STAFF.sel.day, night: STAFF.sel.night }, keepFaultsOn = S.faultsOn;
    S.faultsOn = false;   /* 探针窗口关随机故障防污染（跑后还原） */
    if(SPARES.stock < 2) SPARES.stock = 2;   /* 保底备件：时长口径不被无备件 ×2.2 污染 */
    var st = stations[1];
    function repairTrial(tier){
      STAFF.sel[key] = tier;
      if(st.faultLeft > 0){ st.faultLeft = 0; st.faultMeta = null; }
      applyFaultStart(st, 30, st.name + "（排班探针）");
      var t0 = S.simMin, guard = 0;
      while(st.faultLeft > 0 && guard++ < 200){ window.__pumpSim(10); }
      return Math.round((S.simMin - t0) * 10) / 10;
    }
    var leanMin = repairTrial("lean"), reinfMin = repairTrial("reinforced");
    function laborTrial(tier){
      STAFF.sel.day = tier; STAFF.sel.night = tier;
      var d0 = SHIFT.totals.day.laborCost, n0 = SHIFT.totals.night.laborCost, dm0 = SHIFT.totals.day.minutes, nm0 = SHIFT.totals.night.minutes;
      var secs = 240; window.__pumpSim(secs);
      var dm = SHIFT.totals.day.minutes - dm0, nm = SHIFT.totals.night.minutes - nm0;
      var expBase = dm * (CONFIG.r13.shifts.dayLaborCostPerShift / CONFIG.r13.shifts.dayMinutes) + nm * (CONFIG.r13.shifts.nightLaborCostPerShift / CONFIG.r13.shifts.nightMinutes);
      var measured = (SHIFT.totals.day.laborCost - d0) + (SHIFT.totals.night.laborCost - n0);
      var expected = expBase * CONFIG.r22.staffing.tiers[tier].labor;
      return { tier: tier, minutes: Math.round((dm + nm) * 10) / 10, measured: Math.round(measured * 100) / 100,
               expected: Math.round(expected * 100) / 100, errPct: expected > 0 ? Math.round(Math.abs(measured - expected) / expected * 10000) / 100 : null };
    }
    var labLean = laborTrial("lean"), labReinf = laborTrial("reinforced");
    STAFF.sel.day = keepSel.day; STAFF.sel.night = keepSel.night; S.faultsOn = keepFaultsOn;
    renderStressStatus();
    return { shiftKey: key, repair: { leanMin: leanMin, reinforcedMin: reinfMin, ratio: Math.round(leanMin / Math.max(0.1, reinfMin) * 100) / 100, expectedRatio: Math.round((1 / 0.6) / (1 / 1.5) * 100) / 100 },
             labor: { lean: labLean, reinforced: labReinf },
             ok: leanMin > reinfMin && labLean.errPct < 2 && labReinf.errPct < 2 };
  }
};
window.__r22Check = function(){
  var c21 = window.__r21Check();
  return { wh: c21.wh, fineAudit: c21.fineAudit, traceCheck: c21.traceCheck, soda: c21.soda,
           cssSafeArea: c21.cssSafeArea, healthModel: c21.healthModel, market: c21.market,
           palletizer: c21.palletizer, marketAudit: c21.marketAudit, bigScreen: c21.bigScreen,
           sat: c21.sat, farCull: c21.farCull, r19: c21.r19, r20: c21.r20, r21: c21.r21, r22: window.__r22(), draw: c21.draw };
};
