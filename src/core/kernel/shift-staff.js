"use strict";
/* ================= [M1] R13 · 班次与夜班（SHIFT） =================
 * 班次是 S.simMin 的纯派生：dayStartMinute 起白班、dayMinutes 后夜班、nightMinutes 后回白班，
 * 两班各 720 分钟（12 小时）。派生意味着交接不触发任何状态重置——在制批次 BP、换型、
 * AGV/叉车任务、订单与队列全都不受影响（step 只在跨界时多写一条交接日志）。
 * 人工成本：step 顶部按区间分段（shiftSegments 把跨界区间切开）逐段计入当前产品台账
 * fixedCost 与 S.fixedCost，单价 = 每班人工 ÷ 班时长（夜班含 30% 津贴）；产能系数经
 * shiftCapacityFactor() 乘到供应/调配/杀菌/灌装四处额定速率与名义产能（交期）上。
 * 分班小计 SHIFT.totals（当前生产日口径，随「新的一天」/重置清零）：产量/报废/利润增量
 * 由 step 首尾快照做差、按段时长权重分摊（跨界步才需要分摊，普通步整段归一班）。 */
function newShiftTotals(){ return { minutes: 0, finished: 0, rejected: 0, profit: 0, laborCost: 0 }; }
var SHIFT = { totals: { day: newShiftTotals(), night: newShiftTotals() }, changes: 0 };
function shiftInfoAt(min){
  var C = CONFIG.r13.shifts;
  var cycle = C.dayMinutes + C.nightMinutes;
  var cyc = ((min - C.dayStartMinute) % cycle + cycle) % cycle;
  var isDay = cyc < C.dayMinutes;
  var len = isDay ? C.dayMinutes : C.nightMinutes;
  var pos = isDay ? cyc : cyc - C.dayMinutes;   /* 班内位置（0..len）：夜班必须先减白班时长，remain 才成立 */
  var cost = isDay ? C.dayLaborCostPerShift : C.nightLaborCostPerShift;
  return { key: isDay ? "day" : "night", name: isDay ? C.dayName : C.nightName,
           pos: pos, len: len, remain: len - pos,
           laborPerMin: cost / len, capFactor: isDay ? C.dayCapacityFactor : C.nightCapacityFactor };
}
function currentShift(){ return shiftInfoAt(S.simMin); }
function shiftCapacityFactor(){ return shiftInfoAt(S.simMin).capFactor; }
function shiftSegments(fromMin, dtMin){
  var segs = [], t = fromMin, left = dtMin, guard = 0;
  while(left > 1e-9 && guard++ < 8){
    var inf = shiftInfoAt(t);
    var take = Math.min(left, Math.max(1e-9, inf.remain));
    segs.push({ key: inf.key, name: inf.name, minutes: take, laborPerMin: inf.laborPerMin });
    left -= take; t += take;
  }
  return segs;
}
/* ================= [M1] R22 · 排班档位（STAFF） =================
 * STAFF.sel 按班选档（day/night 各 standard/lean/reinforced，默认 standard = 系数全 1、
 * 与 R21 及以前逐值一致）。三路影响全部同源于此：人工成本 accrueShiftLabor 按段乘
 * labor；故障/保养倒计时按当前班 repair 速度推进（精简慢、加强快，恢复耗时实测可差）；
 * 抽检 elapsed 按 qc 系数累计（精简班抽检变稀）。切换只改系数、不动任何在制量。 */
var STAFF = { sel: { day: "standard", night: "standard" } };
function staffTier(shiftKey){ var t = CONFIG.r22.staffing.tiers[STAFF.sel[shiftKey] || "standard"]; return t || CONFIG.r22.staffing.tiers.standard; }
function staffLaborFactor(shiftKey){ return staffTier(shiftKey).labor; }
function staffRepairFactor(){ return staffTier(currentShift().key).repair; }
function staffQcFactor(){ return staffTier(currentShift().key).qc; }
function accrueShiftLabor(segs){
  segs.forEach(function(sg){
    var cost = sg.minutes * sg.laborPerMin * staffLaborFactor(sg.key);   /* R22：排班档位人工系数按段乘（standard=1 与旧口径一致） */
    if(cost <= 0) return;
    S.fixedCost += cost;
    curL().fixedCost += cost;
    SHIFT.totals[sg.key].laborCost += cost;
    SHIFT.totals[sg.key].minutes += sg.minutes;
  });
}
function settleShiftStats(segs, fin0, rej0, prof0){
  var totMin = segs.reduce(function(a, sg){ return a + sg.minutes; }, 0);
  if(totMin <= 0) return;
  var dFin = S.finished - fin0, dRej = S.rejected - rej0, dProf = totalProfit() - prof0;
  segs.forEach(function(sg){
    var w = sg.minutes / totMin, T = SHIFT.totals[sg.key];
    T.finished += dFin * w; T.rejected += dRej * w; T.profit += dProf * w;
  });
}
/* 夜班视觉混合量（0=白天 / 1=深夜）：在交接点前后 visualTransitionMinutes 内线性过渡，
 * updateScene 据此插值日光/半球/环境光强、曝光、雾色与窗光/灯带发光强度。 */
function nightMixAt(min){
  var T = CONFIG.r13.shifts.visualTransitionMinutes;
  var mod = ((min % 1440) + 1440) % 1440;
  var dusk = CONFIG.r13.shifts.dayStartMinute + CONFIG.r13.shifts.dayMinutes;   /* 夜班起点（分钟/日） */
  var dawn = CONFIG.r13.shifts.dayStartMinute;                                   /* 白班起点 */
  if(mod >= dusk + T / 2 || mod < dawn - T / 2) return 1;
  if(mod >= dawn + T / 2 && mod < dusk - T / 2) return 0;
  if(mod >= dawn - T / 2 && mod < dawn + T / 2) return 1 - (mod - (dawn - T / 2)) / T;
  return (mod - (dusk - T / 2)) / T;
}
window.__r13 = function(){
  return {
    products: PRODUCTS.map(function(p){ return { id: p.id, name: p.name, color: p.color, capColor: p.capColor, labelColor: p.labelColor,
      recipe: !!CONFIG.recipes[p.id], ster: sterProcOf(p), ledgerFinished: ledger[p.id].finished, ledgerFine: ledger[p.id].fine || 0 }; }),
    currentProduct: product.id,
    shift: { now: shiftInfoAt(S.simMin), capacityFactor: shiftCapacityFactor(), changes: SHIFT.changes, nightMix: nightMixAt(S.simMin),
             totals: { day: SHIFT.totals.day, night: SHIFT.totals.night } },
    raw: { level: RAW.level, etaMin: isFinite(RAW.etaMin) ? RAW.etaMin : null, useRate: RAW.useRate,
           tanker: RAW.tanker, tankerLeft: RAW.tankerLeft, orders: RAW.orders, arrivals: RAW.arrivals,
           stockouts: RAW.stockouts, stockoutMin: RAW.stockoutMin, stockoutActive: RAW.stockoutActive,
           alert: rawAlertState(), minLevel: RAW.minLevel },
    fineAudit: { ledgerSum: PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].fine || 0); }, 0),
                 totalFine: totalFine(), dayrepFine: dayrepDelta().fine },
    perf: (typeof window.__perfSnapshot === "function") ? window.__perfSnapshot() : null,
    drawBreakdown: (typeof drawCallBreakdown === "function") ? drawCallBreakdown() : null
  };
};
/* R13 验收探针口（与既有 __pdcaCheck/__r12 同惯例）：harness 用它定点推进内核/帧、
 * 压低罐存与跳班次时刻，全部走真实 step/updateScene，不旁路任何结算。 */
window.__r13Probe = {
  step: function(n, dt){ for(var i = 0; i < n; i++) step(dt || 0.55); return window.__r13(); },
  /* pump = step 批量推进 + 周期性 renderKpis：订单完成/罚金结算/队列接单都挂在 renderKpis
   * 的订单分支上（与主循环 8 帧节奏同源），无头环境帧冻结时靠它把结算泵出来，口径与实页一致。 */
  pump: function(n, dt){
    var d = dt || 0.55;
    for(var i = 0; i < n; i++){ step(d); if(i % 200 === 199) renderKpis(); }
    renderKpis();
    return window.__r13();
  },
  frames: function(n, dt){
    var d = dt || 0.05, t0 = 1000;
    for(var i = 0; i < n; i++){
      if(S.running) step(d * CONFIG.simMinutesPerRealSecond * S.speed);
      updateScene(d, t0 + i * d);
      if(i % 8 === 7) renderKpis();
    }
    renderKpis();
    return window.__r13();
  },
  setRawLevel: function(f){ RAW.level = Math.max(0, Math.min(0.98, f)); RAW.minLevel = Math.min(RAW.minLevel, RAW.level); return window.__r13().raw; },
  setSimMin: function(m){ S.simMin = m; return shiftInfoAt(S.simMin); },
  snapshot: function(){ return window.__r13(); }
};
