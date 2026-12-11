"use strict";
/* ================= R10 绑定：订单入队 / 队列撤销 / 日报下载 / 新手速览 ================= */
$("enqueueBtn").addEventListener("click", function(){ enqueueCurrentOrder(); });
$("orderQueueList").addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-qi]") : null;
  if(!b) return;
  var i = parseInt(b.getAttribute("data-qi"), 10);
  if(ORDERQ[i]){
    var q = ORDERQ.splice(i, 1)[0];
    if(typeof fn68OnCancel68 === "function") fn68OnCancel68(q);   /* R68：被撤销订单在漏斗台账打标单列、不混入漏斗人口 */
    log("已撤销排队订单：「"+prodById(q.pid).full+"」目标 "+fmt(q.target)+" 瓶。");
    renderOrderQueue();
  }
});
function archiveDay(){   /* R23：抽成命名函数（「新的一天」钮与趋势探针共用同一入口，归档口径不分叉） */
  taskMark30("archive");   /* R30：新手任务「归档一份日报」挂归档事件 */
  var d = dayrepDelta();
  var line = dayrepSummaryLine(d);   /* R13：先取行（含班次小计）再清班次当日累计，顺序不可反 */
  DAYREP.history.unshift({ at: fmtSimClock(S.simMin), line: line, data: archiveDayData(d), dayIdx: Math.floor(S.simMin / 1440) });   /* R23：结构化 data 与摘要同刻同源（趋势/月度汇总只读 data）；R72：归档时点生产日序号落账（月度评审按此归属自然月；旧归档无此字段按序位推定） */
  if(DAYREP.history.length > CONFIG.r23.trend.historyCap) DAYREP.history.length = CONFIG.r23.trend.historyCap;   /* R23：归档上限 7 → 30 天 */
  DAYREP.base = dayrepSnapshot();
  alertDayReset24();   /* R24：告警当日处置计数随日报翻页清零（摘要行已在上方取走，顺序不可反） */
  if(typeof uc55ArchiveDay === "function") uc55ArchiveDay();   /* R55：单瓶成本当日分项落 hist + dayBase 翻页（须在 oee52ArchiveDay 翻 OEE dayBase 之前取当日良品，顺序不可反） */
  oee52ArchiveDay();   /* R52：OEE 当日子账落 hist + dayBase 翻页（当日记录已在上方由 oee52Today 取走，顺序不可反） */
  if(typeof bn66ArchiveDay66 === "function") bn66ArchiveDay66();   /* R66：瓶颈雷达当日窗口同点翻页（dayBase 快照 + 窗口时长/低液位时长清零） */
  if(typeof lu67ArchiveDay67 === "function") lu67ArchiveDay67();   /* R67：物流忙时账当日窗口同点翻页（dayBase 快照 + 车辆窗口时长清零） */
  if(typeof fca70ArchiveDay70 === "function") fca70ArchiveDay70();   /* R70：预测精度台账在日报翻页（日结）同点补落账已完整生产日（与跨日判定点同一落账函数、幂等） */
  if(typeof chal64OnDayArchive === "function") chal64OnDayArchive();   /* R64：覆盖安全挑战在生产日结束（归档）同点判定（R54 cover54 口径，覆盖天数取归档前现值） */
  if(typeof chal75OnDayArchive === "function") chal75OnDayArchive();   /* R75：挑战第四季在生产日结束（归档）同点做月度结算扫描与各条留痕判定（口径见 CONFIG.r75） */
  satDayReset();   /* R18：满意度当日归因/均值采样随日报翻页清零（满意度本身跨日延续） */
  SHIFT.totals.day = newShiftTotals(); SHIFT.totals.night = newShiftTotals();   /* R13：班次小计是当前生产日口径，随翻页清零（班次本身不间断） */
  log("生产日报翻页：当日已归档（" + line + "），新的一天从此刻重新分段汇总。历史最多留 " + CONFIG.r23.trend.historyCap + " 行。","good");
  renderDayHistory(); renderKpis();
}
$("newDayBtn").addEventListener("click", archiveDay);
$("reportDlBtn").addEventListener("click", function(){
  var dd = dayrepDelta();
  var dTotOut = dd.finished + dd.rejected;
  var rejRate = dTotOut > 0 ? (dd.rejected / dTotOut * 100).toFixed(2) : "0.00";
  var oNow = oee();
  var linesTxt = [
    "饮料工厂 · 生产日报（当前生产日）",
    "生成时刻：" + fmtSimClock(S.simMin),
    "当日总产量（良品）：" + fmt(dd.finished) + " 瓶",
    "各产品产量：" + PRODUCTS.map(function(p, i){ return p.name + " " + fmt(dd.perProd[i]) + " 瓶"; }).join(" · "),
    "当日实际报废率：" + rejRate + "%（报废 " + fmt(dd.rejected) + " 瓶）",
    "OEE（当前）：" + (oNow === null ? "—" : Math.round(oNow*100) + "%"),
    "当日利润：" + fmtMoney(dd.profit),
    "当日水/电/汽总耗：水 " + dd.water.toFixed(1) + " m³ · 电 " + fmt(dd.power) + " kWh · 蒸汽 " + fmt(dd.steam) + " kg",
    "当日电费（分时计价 · R33）：" + fmtMoney(dd.powerFee || 0) + "（峰 ×" + CONFIG.r33.touPeakMult + "（08–11 / 18–22 时）· 谷 ×" + CONFIG.r33.touValleyMult + "（00–06 时）· 平 ×1，基准 ¥" + CONFIG.utilities.power.pricePerKwh + "/kWh；按每次入账的发生时刻档位价累计，与台账 powerCost 做差 0 差；历史归档不回溯）",
    "批次召回（当日 · R33）：损失 " + fmtMoney(dd.recall || 0) + "（台账 recall 单列）" + (RECALL.active ? " · 进行中：「" + RECALL.active.productName + "」批次 #" + RECALL.active.num + "（在库隔离 " + RECALL.active.inStockSeqs.length + " 托 · 已流出 " + RECALL.active.shipped.length + " 托 · 隔离区封存 " + RECALL.quar.length + " 托）" : " · 当前无进行中召回") + " · 累计召回损失 " + fmtMoney(totalRecallLoss()),
    "原料召回（当日 · R34 上游段）：损失 " + fmtMoney(dd.rawRecall || 0) + "（台账 rawRecall 单列，与成品段分开列账）" + ((typeof RAWREC34 !== "undefined" && RAWREC34.active) ? " · 进行中：原料批 #" + RAWREC34.active.lot + "（冻结在制 " + RAWREC34.active.frozenKeys.length + " 批 · 成品段批次 " + RAWREC34.active.finishedKeys.length + " 批 · 罐存隔离 " + fmt(Math.round(RAWREC34.active.tankQty)) + " 瓶当量）" : " · 当前无进行中原料召回") + " · 累计上游段损失 " + fmtMoney(totalRawRecallLoss34()),
    dd.finished > 0 ? "当日单瓶耗（每千瓶）：水 " + (dd.water / dd.finished * 1000 * 1000).toFixed(0) + " L · 电 " + (dd.power / dd.finished * 1000).toFixed(1) + " kWh · 汽 " + (dd.steam / dd.finished * 1000).toFixed(1) + " kg" : "当日单瓶耗：尚无产出",
    "环境（当日 · ESG · R26）：碳排 " + fmt(Math.round(esgFromDelta(dd).carbonKg)) + " kg CO₂ · 单瓶碳排 " + (esgFromDelta(dd).perBottleG == null ? "—" : esgFromDelta(dd).perBottleG.toFixed(1) + " g/瓶") + " · 废水 " + esgFromDelta(dd).wasteM3.toFixed(2) + " m³ · 单瓶废水 " + (esgFromDelta(dd).wastePerBottleL == null ? "—" : esgFromDelta(dd).wastePerBottleL.toFixed(2) + " L/瓶") + "（因子：电 " + CONFIG.r26.esg.gridKgPerKwh + " kg CO₂/kWh · 汽 " + CONFIG.r26.esg.steamKgPerKg + " kg CO₂/kg；废水 = CIP/换产清洗水 × " + CONFIG.r26.esg.wasteFactor + "）",
    "当日换型：立即 " + dd.coI + " 次 · 排空 " + dd.coD + " 次",
    "平均换型时长（会话累计 · SMED 三段实测）：立即 " + (smedAvg("immediate") === null ? "—" : smedAvg("immediate").toFixed(1) + " 分钟（" + SMED.stats.immediate.n + " 次）") + " · 排空 " + (smedAvg("drained") === null ? "—" : smedAvg("drained").toFixed(1) + " 分钟（" + SMED.stats.drained.n + " 次）"),
    "当日延误罚金：" + fmtMoney(dd.fine) + "（口径 ¥" + CONFIG.r12.penaltyPerMinute + "/逾期分钟 · 已从利润扣除）",
    "客户满意度（当日 · R18）：" + satDayText() + " · 新单到达间隔 ×" + satIntervalFactor().toFixed(2) + " · 规模 ×" + satSizeFactor().toFixed(2),
    "ECO 累计节省（会话）：" + fmtMoney(ECO.savedYuan) + " · 电 " + fmt(ECO.savedKwh) + " kWh · 汽 " + fmt(ECO.savedSteamKg) + " kg",
    "故障与备件（会话累计）：故障 " + FAULTLOG.events + " 次 · MTBF " + (mtbfMin() === null ? "—" : Math.round(mtbfMin()) + " 分") + " · MTTR " + (mttrMin() === null ? "—" : mttrMin().toFixed(1) + " 分") + " · 备件库存 " + SPARES.stock + " 件（领用 " + SPARES.used + " · 补货 " + SPARES.restocked + " · 紧急采购 " + SPARES.emergency + " 次）",
    "预测性维护（会话累计 · R15）：健康预警 " + PM.warnings + " 次 · 保养 " + PM.maintenances + " 次（费用 " + fmtMoney(PM.maintCost) + "）· 劣化故障 " + PM.degFaults + " 次 · 当前最低健康度 " + (pmLowest() ? Math.round(pmLowest().health) + "（" + pmLowest().name + "）" : "—"),
    "批次追溯（R15）：已归档谱系 " + TRACE.records.length + " 批" + (TRACE.records.length ? " · 最近一批 " + TRACE.records[TRACE.records.length-1].productName + " #" + TRACE.records[TRACE.records.length-1].num + "（良品 " + fmt(TRACE.records[TRACE.records.length-1].bottles) + " 瓶 · " + traceDestTxt(TRACE.records[TRACE.records.length-1]) + "）" : ""),
    "当日发货波次：" + dd.waves + " 波 · 已发 " + dd.trips + " 车",
    "班次小计 · 白班：产量 " + fmt(SHIFT.totals.day.finished) + " 瓶 · 利润 " + fmtMoney(SHIFT.totals.day.profit) + " · 人工成本 " + fmtMoney(SHIFT.totals.day.laborCost),
    "班次小计 · 夜班：产量 " + fmt(SHIFT.totals.night.finished) + " 瓶 · 利润 " + fmtMoney(SHIFT.totals.night.profit) + " · 人工成本 " + fmtMoney(SHIFT.totals.night.laborCost) + "（夜班津贴 ×1.30 · 产能系数 ×" + CONFIG.r13.shifts.nightCapacityFactor + "）",
    "原料供应（当日）：补料下单 " + dd.rawOrders + " 次 · 断料 " + dd.rawStockouts + " 次 / " + dd.rawStockoutMin.toFixed(1) + " 分 · 当前液位 " + Math.round(RAW.level*100) + "% · 预计耗尽 " + rawEtaText(),
    "原料采购（当日 · R16）：采购额 " + fmtMoney(dd.buySpent) + " · 到货 " + fmt(dd.buyQty) + " 瓶当量 · 当日均价指数 " + marketDayAvgIdx().toFixed(2) + " · 现价指数 " + MARKET.idx.toFixed(2) + "（采购额已按到货量 × 到货时指数计入成本台账）",
    "资金（当日 · R29）：期末现金 " + fmtMoney(dd.cashBal || 0) + " · 当日净现金流 " + fmtMoney(dd.cashFlow || 0) + " · 当日计提利息 " + fmtMoney(dd.cashIntDay || 0) + " · 未偿本金 " + fmtMoney(outstandingPrincipal29()) + " / 应付利息 " + fmtMoney(interestPayable29()) + "（现金 = 期初 + 累计利润 + 净借款 + 应付利息，与抽屉资金行同源）",
    "季节（当日 · R29）：" + seasonInfo29(S.simMin).name + " · 需求因子 ×" + seasonInfo29(S.simMin).demand.toFixed(2) + " · 价格因子 ×" + seasonInfo29(S.simMin).price.toFixed(2) + "（年内第 " + (seasonInfo29(S.simMin).doy + 1) + " 天；夏季旺季量价齐升、冬季回落）",
    "仓库扩容（当日 · R20）：支出 " + fmtMoney(dd.expand) + "（会话累计 " + fmtMoney(EXP.spent) + " · 已扩 " + EXP.done + " 次 · 当前货位 " + SLOTS.length + " 位）",
    "促销出货（当日 · R21）：让利 " + fmtMoney(dd.promoYuan || 0) + " · 促销期出货 " + (dd.promoShip || 0) + " 托（让利已按促销价结算进收入、单列于此；产品台账 promo 字段同源）",
    "压力测试（当日 · R22）：" + stressDayText() + "（恢复耗时自触发计、损失 = 报废/罚金/备件既有台账做差）",
    "排班人力（当日 · R22）：白班「" + staffTier("day").name + "」人工 " + fmtMoney(SHIFT.totals.day.laborCost) + " · 夜班「" + staffTier("night").name + "」人工 " + fmtMoney(SHIFT.totals.night.laborCost) + "（SHIFT.totals 为当前生产日口径、随翻页清零；档位系数见 CONFIG.r22.staffing）",
    "告警与停机（当日 · R23）：当前告警 " + alerts23().length + " 条 · 当日停机归因：" + downTopText(dd.down) + "（当日运行 " + dd.down.runMin.toFixed(0) + " 分）· 班次目标：" + shiftTargetState23().shift + " " + fmt(shiftTargetState23().done) + " / " + fmt(shiftTargetState23().target) + " 瓶（" + Math.round(shiftTargetState23().pct * 100) + "%）",
    "产能扩容（当日 · R23）：第 4 条线投资 " + fmtMoney(dd.line4 || 0) + "（会话累计 " + fmtMoney(EXP4.spent) + "）· 灌装线 " + lines.length + " 条" + (EXP4.building ? " · 施工中剩 " + Math.ceil(EXP4.building.leftMin) + " 分" : EXP4.built ? " · 已上线" : " · 未扩容"),
    "码垛扩容（当日 · R24）：高速化改造投资 " + fmtMoney(dd.palUp || 0) + "（会话累计 " + fmtMoney(PALUP.spent) + "）· 额定 " + CONFIG.r14.rateCasesPerMin + " 箱/分" + (PALUP.done ? " · 已改造" : PALUP.building ? " · 施工中" : " · 未改造"),
    "告警处置（当日 · R24）：" + alertDayText24(),
    "最老在库批次库龄（R20）：" + ageOldestText(),
    "当前库存：" + WH.stockCases + " 托",
    "质检抽检（累计）：" + QC.samples + " 次（不合格 " + QC.fails + " · 临界 " + QC.marginals + "）· 当前有效良品率 " + (effQuality()*100).toFixed(1) + "%"
  ];
  var blob = new Blob([linesTxt.join("\n")], { type: "text/plain;charset=utf-8" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "生产日报.txt";
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
  log("班次日报已生成下载（数据与抽屉日报卡同源）。","good");
});
(function bindOnboard(){
  var ob = $("onboard");
  if(!ob) return;
  ob.classList.add("show");
  function close(){ ob.classList.remove("show"); }
  $("obClose").addEventListener("click", close);
  ob.addEventListener("click", function(e){ if(e.target === ob) close(); });
  $("obStart").addEventListener("click", function(){ close(); if(!S.running) $("playBtn").click(); });
  $("obTour").addEventListener("click", function(){ close(); $("tourBtn").click(); });
  $("obData").addEventListener("click", function(){ close(); openDrawer(); });
  /* R59 B：续档提示——检测口径见 resumeEnv59（本会话留存且过 saveValidate 的 FSIM_SAVE 信封）；无档不显示 */
  var rb59 = $("obResumeBtn59");
  if(rb59) rb59.addEventListener("click", function(){ if(resumeApply59()) close(); });
  refreshResume59();
})();
/* R10 自检（PDCA Check 证据口）：控制台读 window.__pdcaCheck() —— 仓库守恒 / 队列 / 抽检 / 巡游站数 / 货位占用 */
window.__pdcaCheck = function(){
  var taken = 0;
  if(typeof SLOTS !== "undefined") SLOTS.forEach(function(s){ if(s.taken) taken++; });
  return {
    wh: (typeof window.__whCheck === "function") ? window.__whCheck() : null,
    slotsTaken: taken,
    orderQueueLen: ORDERQ.length, ordersDone: ORDERS_DONE,
    qc: window.__qcState(),
    tourStops: (typeof TOUR_STOPS !== "undefined") ? TOUR_STOPS.length : 0,
    tourStopUs: window.__tourStopUs || null,
    effQuality: effQuality()
  };
};
function completeChangeover(){
  var np = S.changeover.to;
  var wasDrained = !!S.changeover.drained;
  S.changeover = null;
  if(SMED.cur){   /* R11：SMED 清洗期收表，转入「等首件」——首件在 step 里新产品良品首次下线时定版 */
    SMED.cur.clean = S.simMin - SMED.cur.cleanT0;
    SMED.cur.firstT0 = S.simMin;
    SMED.cur.baseFinished = ledger[np.id].finished;
    SMED.awaiting = SMED.cur; SMED.cur = null;
  }
  ledger[np.id].coCost += CO_FEE;
  var he = CONFIG.utilities.changeoverEvent;
  ESG.coN = (ESG.coN || 0) + 1; if(typeof tk73StationEvt73 === "function") tk73StationEvt73("co");   /* R73：换产清洗在 ESG.coN 既有落账点同点记 TK73 站级事件（窗口计数与 ESG 全程累计同源） */
  chargeUtilities(ledger[np.id], he.waterM3, he.powerKwh, he.steamKg, he.waterM3 * CONFIG.r26.esg.wasteFactor); // 换产 CIP 冲洗；R50：换产清洗事件计数（水平衡事件源）的水/蒸汽/电计入新产品账本（与换型费同口径）；R26：冲洗水按排放系数拆入废水子账
  applyProduct(np);
  SHIP.nextWaveAt = CONFIG.r2.shipWaveOrderStep;   /* R2：新订单的发货波次节点从头计（仓库成品库存不清，属已入库成品） */
  S.orderDone = 0; S.orderDoneLogged = false;
  /* R12：新单交期——队列接单的异产品单沿用入队时核定的交期（pendingDueMin），其余（手动换产）按新单量与当前产能重新核定 */
  if(S.pendingDueMin){ S.orderDueMin = S.pendingDueMin; S.pendingDueMin = null; } else setCurrentOrderDue();
  log("换型完成！已切换到「"+np.name+"」，新订单开始计数（目标 "+fmt(S.orderTarget)+" 瓶），该产品单独记账。换产清洗消耗水 "+he.waterM3+" m³ · 蒸汽 "+he.steamKg+" kg · 电 "+he.powerKwh+" kWh 已计入其账本。"+(wasDrained?"（本次为排空换型：结算小结见数据抽屉订单区，在制报废按排空后余量如实列出。）":""),"good");
  renderAll();
}
