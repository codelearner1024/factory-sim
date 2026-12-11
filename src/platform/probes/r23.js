"use strict";
/* ================= R23 · 读数口与探针包 =================
 * __r23()：告警列表/条数 + 班次目标状态 + 停机归因六桶与运行时长。
 * __r23Probe.alertsRun()：把备件临时置 0，验告警中心出现备件耗尽告警（与大屏同源），跑后还原。
 * __r23Probe.downRun()：经真实入口 applyFaultStart 给杀菌机 30 分故障（备件保底、关随机
 *   故障防污染），泵到修好，验 DOWN23.fault 增量 ≥20 分（30 分故障按步分类、边界步略损）。
 * __r23Probe.targetRun()：泵 120 秒，验班次目标 target>0 且 done 不倒退、pct 与 done/target 一致。 */
window.__r23 = function(){
  var r1 = function(v){ return Math.round(v * 10) / 10; };
  var tot = DOWN23.fault + DOWN23.cip + DOWN23.changeover + DOWN23.maint + DOWN23.outage + DOWN23.starved;
  return { alerts: alerts23(), alertCount: alerts23().length,
           target: shiftTargetState23(),
           downtime: { fault: r1(DOWN23.fault), cip: r1(DOWN23.cip), changeover: r1(DOWN23.changeover), maint: r1(DOWN23.maint),
                       outage: r1(DOWN23.outage), starved: r1(DOWN23.starved), total: r1(tot), runMin: r1(DOWN23.runMin),
                       topText: downTopText(DOWN23) },
           line4: { built: EXP4.built, buildingLeftMin: EXP4.building ? Math.round(EXP4.building.leftMin) : null, spent: EXP4.spent,
                    lineCount: lines.length, configLineCount: CONFIG.lineCount, nominalCapPerMin: Math.round(nominalCapPerMin(product)),
                    dueFor300k: dueOffsetMin(300000, 0, product), palPeakCases: Math.round(palPeakCasesPerMin()),
                    palUtil: Math.round(palUtilization23() * 100) / 100, lineZ: LINE_Z.slice() },
           trend: { days: DAYREP.history.length, withData: DAYREP.history.filter(function(h){ return !!h.data; }).length,
                    cap: CONFIG.r23.trend.historyCap, summary: trendSummary(), metric: TREND.metric },
           cfg: CONFIG.r23 };
};
window.__r23Probe = {
  alertsRun: function(){
    var keep = SPARES.stock; SPARES.stock = 0;
    var list = alerts23();
    var hit = list.some(function(a){ return a.txt.indexOf("备件已耗尽") >= 0 || a.txt.indexOf("备件") >= 0; });
    SPARES.stock = keep;
    return { count: list.length, spareAlertHit: hit, alerts: list, ok: hit };
  },
  downRun: function(){
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var keepFaults = S.faultsOn; S.faultsOn = false;
    if(SPARES.stock < 2) SPARES.stock = 2;
    var st = stations[2];
    if(st.faultLeft > 0){ st.faultLeft = 0; st.faultMeta = null; }
    var f0 = DOWN23.fault;
    applyFaultStart(st, 30, st.name + "（R23 停机探针）");
    var guard = 0;
    while(st.faultLeft > 0 && guard++ < 400) window.__pumpSim(10);
    S.faultsOn = keepFaults;
    var added = Math.round((DOWN23.fault - f0) * 10) / 10;
    return { faultMinAdded: added, runMin: Math.round(DOWN23.runMin * 10) / 10, ok: added >= 20 };
  },
  targetRun: function(){
    var s0 = shiftTargetState23();
    if(!S.running){ S.running = true; var pb2 = $("playBtn"); if(pb2) pb2.textContent = "⏸ 暂停"; }
    window.__pumpSim(120);
    var s1 = shiftTargetState23();
    return { before: s0, after: s1, ok: s1.target > 0 && s1.done >= s0.done && Math.abs(s1.pct - s1.done / s1.target) < 0.01 };
  },
  /* lineRun（A 项）：扩容全链——先把上游拉满使灌装成名义瓶颈，记扩容前名义产能与
   * 300k 单交期；经真实入口 startLine4Build 开工（扣款+重排+施工），__pumpSim 泵到完工；
   * 记扩容后名义产能/交期（应升/应短）；再隔离只开第 4 条线泵 600 秒，验新线 done>0
   * 且成品/入库/库存链有增量、守恒 ok。跑后还原 S 参数与开线状态。 */
  lineRun: function(){
    /* R46 改指现行双线口径：原 A 项扩容全链（startLine4Build → 泵到 completeLine4）随
     * R36 撤线已无业务意义且触发必崩，本探针改作「陈旧触发场景自证」——依次直调
     * completeLine4() 与 startLine4Build() 两个陈旧入口，断言：不抛错、均返回 false、
     * lines/lineCount/EXP4 三者零改动、守恒 ok。扩容口径的历史数字见 R23 节存档。 */
    var threw = null, r1 = null, r2 = null;
    try { r1 = completeLine4(); } catch(e){ threw = String(e && e.message || e); }
    try { r2 = startLine4Build(); } catch(e2){ threw = (threw ? threw + "; " : "") + String(e2 && e2.message || e2); }
    var wh = window.__whCheck();
    return { dormant: true, threw: threw, completeRet: r1, startRet: r2,
             linesAfter: lines.length, lineCountAfter: CONFIG.lineCount,
             building: !!EXP4.building, built: EXP4.built, wh: wh,
             note: "R46：双线定版——第 4 线入口休眠守卫自证（原四线扩容全链已撤，见 STALE46 登记）",
             ok: !threw && r1 === false && r2 === false && lines.length === 2 && CONFIG.lineCount === 2 && !EXP4.building && !EXP4.built && wh.ok };
  },
  /* trendRun（B 项）：泵一段生产后经真实归档入口 archiveDay 连归两天，验归档条数、
   * data 结构与月度汇总（trendSummary 与逐条手算求和一致）。 */
  trendRun: function(){
    var n0 = DAYREP.history.length;
    if(!S.running){ S.running = true; var pb3 = $("playBtn"); if(pb3) pb3.textContent = "⏸ 暂停"; }
    window.__pumpSim(300);
    archiveDay(); archiveDay();
    var es = DAYREP.history, s = trendSummary();
    var manual = es.filter(function(h){ return !!h.data; }).reduce(function(a, h){ return a + (h.data.finished || 0); }, 0);
    return { before: n0, after: es.length, withData: es.filter(function(h){ return !!h.data; }).length, cap: CONFIG.r23.trend.historyCap,
             summaryFinished: s ? s.finished : null, manualFinished: manual,
             ok: es.length === Math.min(n0 + 2, CONFIG.r23.trend.historyCap) && !!s && Math.abs(s.finished - manual) < 0.01 };
  },
  /* soakRun（C 项）：100,000 步浸泡——直接 step(0.55) 推进（与 __r15Probe.longRun 同
   * 口径），每 20,000 步换一个产品（startChangeover 真实换型）、第 30,000 步触发一次
   * 爆单演练、第 55,000 步给杀菌机一次故障（applyFaultStart 真实入口），事件混跑。
   * 跑后查守恒/NaN/负库存与期末对象池规模（托盘/谱系/订单/采购留痕/归档是否有界）。 */
  soakRun: function(steps){
    steps = steps || 100000;
    if(!S.running){ S.running = true; var pb4 = $("playBtn"); if(pb4) pb4.textContent = "⏸ 暂停"; }
    var keepFaults = S.faultsOn; S.faultsOn = true;
    var d = CONFIG.simMinutesPerRealSecond, events = [], pi = 0;
    for(var i = 0; i < steps; i++){
      step(d);
      if(i % 2000 === 1999) renderKpis();
      if(i > 0 && i % 20000 === 0 && pi < PRODUCTS.length - 1){
        pi++;
        if(!S.changeover){ startChangeover(prodById(PRODUCTS[pi].id)); events.push("@" + i + " 换型→" + PRODUCTS[pi].name); }
      }
      if(i === 30000 && !STRESS.active){ if(startStress("surge")) events.push("@30000 爆单演练"); }
      if(i === 55000){ applyFaultStart(stations[2], 30, stations[2].name + "（浸泡故障）"); events.push("@55000 杀菌故障"); }
    }
    renderKpis();
    S.faultsOn = keepFaults;
    var nums = { finished: S.finished, rejected: S.rejected, profit: totalProfit(), stock: ASEPTIC.stock, simMin: Math.round(S.simMin) };
    var bad = [];
    /* R47 判据拆分（R46 定案）：profit 是经营结果、无人值守默认跑可为负，不再混入守恒本体的
     * NaN/负值扫描——守恒本体（库存/产量类量 + whCheck + 池有界）与利润正负分开报、分开判。 */
    Object.keys(nums).forEach(function(k){ if(k === "profit") return; if(!isFinite(nums[k]) || nums[k] < 0) bad.push(k + "=" + nums[k]); });
    if(!isFinite(nums.profit)) bad.push("profit=NaN");
    PRODUCTS.forEach(function(p){ var L = ledger[p.id]; if(!isFinite(L.finished) || L.finished < -1e-9) bad.push(p.id + ".finished=" + L.finished); });
    var taken = SLOTS.filter(function(s){ return s.taken; }).length;
    if(taken > SLOTS.length) bad.push("slotsTaken>slots");
    var pools = { stagePallets: LOGI.stage.length, stageCap: CONFIG.r9.stagePos.length, slotsTaken: taken, slotsTotal: SLOTS.length,
                  traceRecords: TRACE.records.length, traceCap: CONFIG.r15.traceArchiveCap, orderQueue: ORDERQ.length,
                  buysLog: MARKET.buysLog.length, satArrivals: SAT.arrivals.length, dayHistory: DAYREP.history.length };
    var bounded = pools.stagePallets <= pools.stageCap && pools.traceRecords <= pools.traceCap && pools.slotsTaken <= pools.slotsTotal;
    var whR = window.__whCheck();
    var conservationOk = bad.length === 0 && whR.ok && bounded;   /* R47：守恒本体判据（不含利润正负） */
    return { steps: steps, events: events, nums: nums, nanOrNeg: bad, wh: whR, pools: pools, poolsBounded: bounded,
             conservationOk: conservationOk, whOk: whR.ok,
             profit: nums.profit, profitNegative: nums.profit < 0,   /* R47：利润单列报（负利润是经营结果、非守恒失败） */
             ok: conservationOk };
  }
};
window.__r23Check = function(){
  var c22 = window.__r22Check();
  return { wh: c22.wh, fineAudit: c22.fineAudit, traceCheck: c22.traceCheck, soda: c22.soda,
           cssSafeArea: c22.cssSafeArea, healthModel: c22.healthModel, market: c22.market,
           palletizer: c22.palletizer, marketAudit: c22.marketAudit, bigScreen: c22.bigScreen,
           sat: c22.sat, farCull: c22.farCull, r19: c22.r19, r20: c22.r20, r21: c22.r21, r22: c22.r22, r23: window.__r23(), draw: c22.draw };
};
