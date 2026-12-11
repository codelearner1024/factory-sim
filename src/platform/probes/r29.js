"use strict";
/* ================= R29 · 读数口 / 探针 / 回归包 =================
 * __r29()：现金审计（余额构成四项）+ 季节当前值 + 最近一单四路因子明细 + 目标。
 * __r29Probe.cashRun()：贷款全周期实跑——放款到账差 = 本金、泵送后计提利息 >0、
 *   区间恒等（Δ余额 = Δ利润 + Δ净借款 + Δ应付利息，独立快照路径）≤¥0.5、到期
 *   自动结清、逾期路径（临时把还款下限抬到余额之上 → overdue + 告警在场 → 恢复
 *   下限后自动补还结清）。
 * __r29Probe.seasonRun()：同口径采样到达间隔生成器（满意度窗回先验、促销/爆单
 *   同条件）——夏季峰值日 vs 冬季谷值日各 20,000 次采样，到达率（1/均值间隔）
 *   之比与需求因子之比的相对误差须 <5%；现场（simMin/满意度窗）跑后恢复。
 * __r29Check() = R28 全家桶 + r29 读数 + navGate 透传。 */
window.__r29 = function(){
  var se = seasonInfo29(S.simMin);
  return { cash: cashAudit29(), season: { name: se.name, doy: se.doy, demand: Math.round(se.demand * 1000) / 1000, price: Math.round(se.price * 1000) / 1000 },
           factors: { interval: SEASON29.lastIntervalFactors, size: SEASON29.lastSizeFactors, lastArrival: SEASON29.lastArrival },
           cfg: CONFIG.r29 };
};
window.__r29Probe = {
  cashRun: function(){
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var out = {};
    var b0 = cashBalance29(), p0 = totalProfit(), nb0 = CASH.disbursed - CASH.repaidPrincipal, pay0 = interestPayable29();
    out.takeOk = takeLoan29(0);
    out.disburseDelta = Math.round((cashBalance29() - b0) * 100) / 100;
    var loan = CASH.loans[CASH.loans.length - 1];
    for(var k = 0; k < 6; k++) window.__pumpSim(120);
    out.interestAccrued = Math.round(loan.accrued * 100) / 100;
    var b1 = cashBalance29(), p1 = totalProfit(), nb1 = CASH.disbursed - CASH.repaidPrincipal, pay1 = interestPayable29();
    out.intervalDiff = Math.round(((b1 - b0) - ((p1 - p0) + (nb1 - nb0) + (pay1 - pay0))) * 100) / 100;
    loan.dueMin = S.simMin + 0.5;
    window.__pumpSim(30);
    out.afterMaturity = { status: loan.status, interestPaid: Math.round(CASH.interestPaid * 100) / 100, outstanding: Math.round(outstandingPrincipal29() * 100) / 100 };
    out.take2 = takeLoan29(2);
    var loan2 = CASH.loans[CASH.loans.length - 1];
    var keepFloor = CONFIG.r29.cashFloor; CONFIG.r29.cashFloor = 1e12;
    loan2.dueMin = S.simMin + 0.5;
    window.__pumpSim(30);
    out.overdue = { status: loan2.status, alert: alerts23().some(function(a){ return a.txt.indexOf("贷款逾期") >= 0; }) };
    CONFIG.r29.cashFloor = keepFloor;
    window.__pumpSim(60);
    out.afterCure = { status: loan2.status, outstanding: Math.round(outstandingPrincipal29() * 100) / 100 };
    out.audit = cashAudit29();
    out.ok = !!(out.takeOk && Math.abs(out.disburseDelta - CONFIG.r29.loanTiers[0].principal) < 0.01 && out.interestAccrued > 0 &&
      Math.abs(out.intervalDiff) <= 0.5 && out.afterMaturity.status === "repaid" && out.take2 &&
      out.overdue.status === "overdue" && out.overdue.alert && out.afterCure.status === "repaid");
    return out;
  },
  seasonRun: function(){
    var keepMin = S.simMin, keepNext = SAT.nextArrivalMin;
    var keepOut = SAT.orderOutcomes, keepQc = SAT.qcOutcomes;
    SAT.orderOutcomes = CONFIG.r18.sat.priorOnTime.slice(); SAT.qcOutcomes = CONFIG.r18.sat.priorQc.slice(); satRecompute();
    function sample(dayIdx){
      S.simMin = dayIdx * 1440 + 480;
      var n = 20000, sum = 0;
      for(var i = 0; i < n; i++) sum += satArrivalInterval();
      var se = seasonInfo29(S.simMin), meanIv = sum / n;
      return { season: se.name, demand: Math.round(se.demand * 1000) / 1000, price: Math.round(se.price * 1000) / 1000,
               meanInterval: Math.round(meanIv * 100) / 100, ratePerMin: Math.round(1 / meanIv * 10000) / 10000 };
    }
    var summer = sample(CONFIG.r29.season.peakDoy);
    var winter = sample(CONFIG.r29.season.peakDoy + CONFIG.r29.season.yearDays / 2);
    var rateRatio = summer.ratePerMin / winter.ratePerMin, factorRatio = summer.demand / winter.demand;
    var err = Math.abs(rateRatio - factorRatio) / factorRatio;
    S.simMin = keepMin; SAT.nextArrivalMin = keepNext; SAT.orderOutcomes = keepOut; SAT.qcOutcomes = keepQc; satRecompute();
    return { summer: summer, winter: winter, rateRatio: Math.round(rateRatio * 1000) / 1000,
             factorRatio: Math.round(factorRatio * 1000) / 1000, errPct: Math.round(err * 10000) / 100, ok: err < 0.05 };
  }
};
window.__r29Check = function(){
  var c28 = window.__r28Check();
  var out = {}; Object.keys(c28).forEach(function(k){ out[k] = c28[k]; });
  out.r29 = window.__r29();
  return out;
};

