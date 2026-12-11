"use strict";
/* ================= R24 · 读数口与探针包 =================
 * __r24()：码垛改造状态/运力对账 + 告警处置（当前告警带聚合计数与确认态、当日处置计数、处置历史）。
 * __r24Probe.palRun()：四线口径下改造全链——（未建第 4 线时先经真实入口建成）记改造前
 *   额定 vs 四线峰值运力比 → 经 startPalUpBuild 开工（扣款对账）→ 泵到完工，逐片记进料
 *   积压峰值 → 完工后继续泵，记积压清空耗时与下线暂存峰值/尾值、守恒。
 * __r24Probe.alertsRun()：把备件置 0 造既有告警 → 验聚合计数（重复 tick 不涨）、确认留痕
 *   （acked/ackMin/当日计数/历史）、按严重度排序首位为 bad 级；跑后还原备件。
 * __r24Probe.soak4Run(n)：四线状态下守恒长跑（默认 20,000 步，step 直推同 longRun 口径）。 */
window.__r24 = function(){
  var r2 = function(v){ return Math.round(v * 100) / 100; };
  var cur = alerts23().map(function(a){
    var it = ALERTC.items[a.key];
    return { key: a.key, cls: a.cls, txt: a.txt, count: it ? it.count : 0, acked: it ? it.acked : false, ackMin: it && it.acked ? Math.round(it.ackMin) : null };
  }).sort(function(a, b){ return (b.cls === "bad" ? 2 : 1) - (a.cls === "bad" ? 2 : 1); });
  return {
    palletUpgrade: { done: PALUP.done, buildingLeftMin: PALUP.building ? Math.round(PALUP.building.leftMin) : null, spent: PALUP.spent,
                     rateNow: CONFIG.r14.rateCasesPerMin, rateBefore: CONFIG.r24.palletUpgrade.rateBefore, rateAfter: CONFIG.r24.palletUpgrade.rateAfter,
                     peakCasesPerMin: Math.round(palPeakCasesPerMin()), lineCount: lines.length,
                     ratioNow: r2(CONFIG.r14.rateCasesPerMin / palPeakCasesPerMin()),
                     backlogCases: PAL.caseQueue + Math.ceil(PAL.bottleBank / CONFIG.r14.bottlesPerCase), queuePeak: PAL.queuePeak },
    alerts: { current: cur, currentCount: cur.length, unacked: alertUnackedCount24(),
              day: { trig: ALERTC.day.trig, ack: ALERTC.day.ack, maxUnackMin: Math.round(ALERTC.day.maxUnackMin * 10) / 10 },
              history: ALERTC.history.slice(0, 8), itemsTracked: Object.keys(ALERTC.items).length },
    cfg: CONFIG.r24
  };
};
window.__r24Probe = {
  palRun: function(){
    if(PALUP.done || PALUP.building) return { ok: false, note: "码垛已改造或改造中（重置后可重跑）", r24: window.__r24() };
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var line4BuiltInProbe = false;   /* R46 清剿：原「未建第 4 线时先经真实入口建成」前置整段删除——双线定版下该前置触发必崩且无业务意义；码垛口径改走现行双线峰值（palPeakCasesPerMin 按 CONFIG.lineCount=2 派生），line4BuiltInProbe 恒 false 如实标注。 */
    window.__pumpSim(120);   /* 先让生产流动起来，积压才有来源 */
    var peak = Math.round(palPeakCasesPerMin());
    var rateBefore = CONFIG.r14.rateCasesPerMin, ratioBefore = Math.round(rateBefore / peak * 100) / 100;
    var spent0 = PALUP.spent, fixed0 = curL().fixedCost;
    if(!startPalUpBuild()) return { ok: false, note: "码垛改造开工失败" };
    var chargeOk = Math.abs((PALUP.spent - spent0) - CONFIG.r24.palletUpgrade.costYuan) < 0.01 && Math.abs((curL().fixedCost - fixed0) - CONFIG.r24.palletUpgrade.costYuan) < 0.01;
    var backlogPeak = 0, guard = 0;
    while(PALUP.building && guard++ < 500){
      window.__pumpSim(10);
      var bl = PAL.caseQueue + Math.ceil(PAL.bottleBank / CONFIG.r14.bottlesPerCase);
      if(bl > backlogPeak) backlogPeak = bl;
    }
    var rateAfter = CONFIG.r14.rateCasesPerMin, ratioAfter = Math.round(rateAfter / Math.round(palPeakCasesPerMin()) * 100) / 100;
    /* 清空口径（如实）：完工后码垛机被下线暂存位钉满节流，实际排积压速率 = 入库 AGV 链
     * 净排速率（码垛完成托要等暂存位腾空才滑出）——故清空耗时按「积压回到 ≤3 箱」实测，
     * 窗口给足 3600 泵送秒；若窗口内未清完，则以「全程单调不增 + 末值 ≤ 峰值 60% + 净排
     * 速率 > 0」判定在清（drainPerMin 给数），不许把「还在清」说成「已清空」。 */
    var clearSec = 0, stagePeakRun = 0, cleared = false, backlogEnd = backlogPeak, prevBl = backlogPeak, rises = 0;
    while(clearSec < 3600){
      window.__pumpSim(25); clearSec += 25;
      if(LOGI.stage.length > stagePeakRun) stagePeakRun = LOGI.stage.length;
      var bl2 = PAL.caseQueue + Math.ceil(PAL.bottleBank / CONFIG.r14.bottlesPerCase);
      if(bl2 > prevBl + 2) rises++;
      prevBl = bl2; backlogEnd = bl2;
      if(bl2 <= 3){ cleared = true; break; }
    }
    var drainPerMin = clearSec > 0 ? Math.round((backlogPeak - backlogEnd) / (clearSec * CONFIG.simMinutesPerRealSecond) * 10) / 10 : 0;
    var stageSeries = [];
    for(var s = 0; s < 30; s++){ window.__pumpSim(10); stageSeries.push(LOGI.stage.length); if(LOGI.stage.length > stagePeakRun) stagePeakRun = LOGI.stage.length; }
    var stageMaxTail = Math.max.apply(null, stageSeries), stageTail = stageSeries[stageSeries.length - 1];
    var wh = window.__whCheck();
    return { line4BuiltInProbe: line4BuiltInProbe, lineCount: lines.length, peakCasesPerMin: peak,
             rateBefore: rateBefore, ratioBefore: ratioBefore, chargeOk: chargeOk,
             backlogPeakDuringBuild: backlogPeak, buildDone: PALUP.done, rateAfter: rateAfter, ratioAfter: ratioAfter,
             clearPumpSec: cleared ? clearSec : null, backlogEnd: backlogEnd, drainPerMin: drainPerMin, backlogRises: rises,
             stagePeakAfter: stagePeakRun, stageTail: stageTail, stageMaxTail: stageMaxTail,
             wh: wh,
             ok: chargeOk && PALUP.done && rateAfter >= 620 && ratioAfter >= 1.15 && backlogPeak > 0 && (cleared || (rises === 0 && backlogEnd <= backlogPeak * 0.6 && drainPerMin > 0)) && wh.ok };
  },
  alertsRun: function(){
    var keep = SPARES.stock; SPARES.stock = 0;
    alertCenterTick24();
    var spare = alerts23().filter(function(a){ return a.txt.indexOf("备件") >= 0; })[0];
    if(!spare){ SPARES.stock = keep; return { ok: false, note: "备件告警未出现", alerts: alerts23() }; }
    var it0 = ALERTC.items[spare.key];
    var count0 = it0 ? it0.count : 0, trig0 = ALERTC.day.trig;
    alertCenterTick24(); alertCenterTick24(); alertCenterTick24();
    var it1 = ALERTC.items[spare.key];
    var aggOk = !!it1 && it1.count === count0 && ALERTC.day.trig === trig0;   /* 持续存在不重复计数 = 聚合不刷屏 */
    var ack0 = ALERTC.day.ack, hist0 = ALERTC.history.length;
    var ackOk = ackAlert24(spare.key);
    var it2 = ALERTC.items[spare.key];
    var sorted = window.__r24().alerts.current;
    var res = { hit: true, key: spare.key, count: it2 ? it2.count : 0, aggOk: aggOk,
                ackOk: ackOk, acked: it2 ? it2.acked : false, ackMin: it2 && it2.acked ? Math.round(it2.ackMin) : null,
                dayTrig: ALERTC.day.trig, dayAckDelta: ALERTC.day.ack - ack0, histDelta: ALERTC.history.length - hist0,
                topCls: sorted.length ? sorted[0].cls : null, maxUnackMin: Math.round(ALERTC.day.maxUnackMin * 10) / 10 };
    SPARES.stock = keep;
    res.ok = res.hit && res.aggOk && res.ackOk && res.acked && res.dayAckDelta === 1 && res.histDelta === 1;
    return res;
  },
  soak4Run: function(n){
    n = n || 20000;
    if(!EXP4.built) return { ok: false, note: "第 4 条线未建成（先跑 palRun 或手动扩容后重跑）", lineCount: lines.length };
    if(!S.running){ S.running = true; var pb4 = $("playBtn"); if(pb4) pb4.textContent = "⏸ 暂停"; }
    var bad = [];
    for(var i = 0; i < n; i++){ step(0.55); if(i % 2000 === 1999) renderKpis(); }
    renderKpis();
    var nums = { finished: S.finished, rejected: S.rejected, profit: totalProfit(), stock: ASEPTIC.stock, simMin: Math.round(S.simMin) };
    Object.keys(nums).forEach(function(k){ if(!isFinite(nums[k]) || nums[k] < 0) bad.push(k + "=" + nums[k]); });
    PRODUCTS.forEach(function(p){ var L = ledger[p.id]; if(!isFinite(L.finished) || L.finished < -1e-9) bad.push(p.id + ".finished=" + L.finished); });
    var wh = window.__whCheck();
    return { steps: n, lineCount: lines.length, nums: nums, nanOrNeg: bad, wh: wh, ok: bad.length === 0 && wh.ok };
  }
};
window.__r24Check = function(){
  var c23 = window.__r23Check();
  return { wh: c23.wh, fineAudit: c23.fineAudit, traceCheck: c23.traceCheck, soda: c23.soda,
           cssSafeArea: c23.cssSafeArea, healthModel: c23.healthModel, market: c23.market,
           palletizer: c23.palletizer, marketAudit: c23.marketAudit, bigScreen: c23.bigScreen,
           sat: c23.sat, farCull: c23.farCull, r19: c23.r19, r20: c23.r20, r21: c23.r21, r22: c23.r22, r23: c23.r23, r24: window.__r24(), draw: c23.draw };
};

