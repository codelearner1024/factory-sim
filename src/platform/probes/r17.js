"use strict";
/* ================= R17 · 读数口与回归探针包 =================
 * __r17()：本轮三项交付的单一读数口（DrawCall 分区实测 + 大屏状态 + 市场核对结论）。
 * __r17Probe.marketAuditRun：市场账目核对的实跑探针——固定日报分段基线后，保生产
 * 推进仿真直到新增 ≥N 笔罐车交付落账（首车手动下单、后续由安全库存自动单与消耗
 * 驱动，全部走真实 step），再校验本段三方：交付逐笔重算额 = 台账 procure 增量 =
 * 日报 buySpent 增量（日报基线在探针起点由 dayrepDelta() 懒初始化定版），并附
 * marketAudit() 全量结论。__r17Check()：例行回归的页面侧现成结论包（R16 八项 +
 * 市场核对 + 大屏自检 + DrawCall 分区），动态项（20,000 步长跑 / 三段补证 / AGV
 * 会车 / 健康度时序）仍走既有探针口，由当轮实跑取数。 */
window.__r17 = function(){
  return { draw: drawProfile16(), perf: window.__perfSnapshot(), bigScreen: window.__bigScreen(), marketAudit: marketAudit(),
           palletFix: { stageNow: LOGI.stage.length, stageCap: CONFIG.r9.stagePos.length, stagePeak: PAL.stagePeak,
                        inboundAgvs: (typeof D !== "undefined" && D.agvs) ? D.agvs.filter(function(a){ return a.role === "inbound"; }).length : null,
                        fleetSize: (typeof D !== "undefined" && D.agvs) ? D.agvs.length : null,
                        agvSpeed: CONFIG.r9.agvSpeed, xferSeconds: CONFIG.r9.xferSeconds } };
};
window.__r17Probe = {
  step: function(n, dt){ for(var i = 0; i < n; i++) step(dt || 0.55); return window.__r17(); },
  marketAuditRun: function(minDeliveries, maxSteps){
    var need = minDeliveries || 2, cap = maxSteps || 30000, steps = 0;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    dayrepDelta();   /* 定版日报分段基线（懒初始化），本段增量自此可比 */
    var ledgerProcure0 = PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].procure || 0); }, 0);
    var log0 = MARKET.buysLog.length;
    if(RAW.tanker === "idle" && MARKET.buysLog.length - log0 < need) orderRawNow("manual");
    while(MARKET.buysLog.length - log0 < need && steps < cap){
      step(0.55); steps++;
      if(steps % 200 === 199) renderKpis();
    }
    renderKpis();
    var runBuys = MARKET.buysLog.slice(log0);
    var runRecomputed = 0;
    runBuys.forEach(function(b){ runRecomputed += b.qty * b.base * b.idx * (b.pm || 1); });   /* R35：同 marketAudit 乘供应商倍率 pm */
    var ledgerDelta = PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].procure || 0); }, 0) - ledgerProcure0;
    var dayDelta = dayrepDelta();
    var seg = {
      deliveries: runBuys.length,
      buys: runBuys.map(function(b){ return { t: Math.round(b.t), qty: Math.round(b.qty), base: b.base, idx: Math.round(b.idx * 1000) / 1000, spent: auditRound2(b.spent), productId: b.productId, mode: b.mode }; }),
      recomputed: auditRound2(runRecomputed),
      ledgerDelta: auditRound2(ledgerDelta),
      dayrepDelta: auditRound2(dayDelta.buySpent),
      diffLedger: auditRound2(ledgerDelta - runRecomputed),
      diffDayrep: auditRound2(dayDelta.buySpent - runRecomputed)
    };
    seg.ok = seg.deliveries >= need && Math.abs(seg.diffLedger) <= CONFIG.r17.marketAudit.tolYuan && Math.abs(seg.diffDayrep) <= CONFIG.r17.marketAudit.tolYuan;
    return { stepsUsed: steps, segment: seg, audit: marketAudit() };
  }
};
window.__r17Check = function(){
  var c16 = window.__r16Check();
  return {
    wh: c16.wh, fineAudit: c16.fineAudit, traceCheck: c16.traceCheck, soda: c16.soda,
    cssSafeArea: c16.cssSafeArea, healthModel: c16.healthModel, market: c16.market, palletizer: c16.palletizer,
    marketAudit: marketAudit(),
    bigScreen: window.__bigScreen(),
    draw: drawProfile16()
  };
};
