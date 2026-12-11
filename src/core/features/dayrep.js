"use strict";
/* ================= [M1] R10 细化 · 生产日报分段（DAYREP）+ 换型/波次计数 =================
 * 日报按「当前生产日」分段：DAYREP.base 是本段起点对全厂累计量的快照（懒初始化，
 * 首次渲染或「新的一天」/重置后取当时累计值），当日量 = 当前累计 − base，全程与台账
 * 同源做差，不另立第二套账。换型计数 CO_STATS 在 startChangeover 按 drained 分开计；
 * 波次计数 WAVES 在 stepR2 波次激活点 +1（与 SHIP.trips 已发车次分开：形成 ≠ 发出）。 */
var CO_STATS = { immediate: 0, drained: 0 };
var WAVES = 0;
var DAYREP = { base: null, history: [] };
function dayrepSnapshot(){
  return {
    simMin: S.simMin,   /* R16：日报分段的仿真时刻（当日均价按此时刻后的价格点求均值） */
    finished: S.finished, rejected: S.rejected,
    water: S.waterM3, power: S.powerKwh, steam: S.steamKg,
    profit: totalProfit(), trips: SHIP.trips, waves: WAVES,
    fine: totalFine(),
    coI: CO_STATS.immediate, coD: CO_STATS.drained,
    rawOrders: RAW.orders, rawStockouts: RAW.stockouts, rawStockoutMin: RAW.stockoutMin,   /* R13：原料下单/断料当日做差 */
    buyQty: (typeof MARKET !== "undefined") ? MARKET.buyQty : 0, buySpent: (typeof MARKET !== "undefined") ? MARKET.buySpent : 0,   /* R16：原料采购当日做差 */
    expandSpent: (typeof EXP !== "undefined" && EXP) ? EXP.spent : 0,   /* R20：扩容支出当日做差 */
    promoYuan: (typeof promoDiscountTotal === "function") ? promoDiscountTotal() : 0, promoShip: (typeof PROMO !== "undefined" && PROMO) ? PROMO.totalShipPallets : 0,   /* R21：促销让利/出货当日做差 */
    down: (typeof DOWN23 !== "undefined") ? { fault: DOWN23.fault, cip: DOWN23.cip, changeover: DOWN23.changeover, maint: DOWN23.maint, outage: DOWN23.outage, starved: DOWN23.starved, runMin: DOWN23.runMin } : null,   /* R23：停机归因当日做差 */
    line4Spent: (typeof EXP4 !== "undefined" && EXP4) ? EXP4.spent : 0,   /* R23：第 4 条线投资当日做差 */
    palUpSpent: (typeof PALUP !== "undefined" && PALUP) ? PALUP.spent : 0,   /* R24：码垛改造投资当日做差 */
    perProd: PRODUCTS.map(function(p){ return ledger[p.id].finished; }),
    perProdProfit: PRODUCTS.map(function(p){ return ledgerProfit(ledger[p.id]); }),   /* R26：分产品利润快照（组合建议的近 N 天单瓶毛利做差来源） */
    waste: (typeof ESG !== "undefined") ? ESG.wasteM3 : 0,   /* R26：废水子账快照（当日废水做差） */
    pvGen: (typeof ESG !== "undefined") ? (ESG.pvGenKwh || 0) : 0,   /* R47：光伏发电估算子账快照（当日发电做差，旧 base 无此字段按 0） */
    cashBal: (typeof CASH !== "undefined" && CASH) ? cashBalance29() : 0, cashInt: (typeof CASH !== "undefined" && CASH) ? CASH.interestExpensed : 0,   /* R29：现金余额/累计计提利息快照（当日净现金流做差） */
    powerFee: (typeof totalPowerCostYuan === "function") ? totalPowerCostYuan() : 0, recallLoss: (typeof totalRecallLoss === "function") ? totalRecallLoss() : 0,   /* R33：分时电费累计/召回损失累计快照（当日做差 = 逐时计价累计/当日召回损失，0 差同源） */
    rawRecallLoss: (typeof totalRawRecallLoss34 === "function") ? totalRawRecallLoss34() : 0,   /* R34：上游召回损失段累计快照（当日做差与成品段分开列账） */
    rev: totalRevenue50(), ordSettled: ORD50.settled, ordLate: ORD50.late,   /* R50：当日营收/结算单/迟交单做差源（月度目标汇算） */
    cipM3: (typeof ESG !== "undefined") ? (ESG.cipM3 || 0) : 0, coldMin: (typeof ESG !== "undefined") ? (ESG.coldMin || 0) : 0, elMin: (typeof ESG !== "undefined") ? (ESG.elMin || 0) : 0   /* R50：当日水平衡事件源做差（CIP 水量/制冷分钟/时长） */
  };
}
function downDelta23(b){   /* R23：停机归因当日做差（base 无 down 快照时按全量计） */
  var z = { fault: 0, cip: 0, changeover: 0, maint: 0, outage: 0, starved: 0, runMin: 0 };
  if(typeof DOWN23 === "undefined") return z;
  var s = (b && b.down) || z;
  ["fault", "cip", "changeover", "maint", "outage", "starved", "runMin"].forEach(function(k){ z[k] = Math.max(0, DOWN23[k] - (s[k] || 0)); });
  return z;
}
function dayrepDelta(){
  if(!DAYREP.base) DAYREP.base = dayrepSnapshot();
  var b = DAYREP.base;
  return {
    finished: S.finished - b.finished, rejected: S.rejected - b.rejected,
    water: S.waterM3 - b.water, power: S.powerKwh - b.power, steam: S.steamKg - b.steam,
    profit: totalProfit() - b.profit, trips: SHIP.trips - b.trips, waves: WAVES - b.waves,
    fine: totalFine() - (b.fine || 0),
    rawOrders: RAW.orders - (b.rawOrders || 0), rawStockouts: RAW.stockouts - (b.rawStockouts || 0), rawStockoutMin: RAW.stockoutMin - (b.rawStockoutMin || 0),   /* R13 */
    buyQty: ((typeof MARKET !== "undefined") ? MARKET.buyQty : 0) - (b.buyQty || 0), buySpent: ((typeof MARKET !== "undefined") ? MARKET.buySpent : 0) - (b.buySpent || 0),   /* R16 */
    expand: ((typeof EXP !== "undefined" && EXP) ? EXP.spent : 0) - (b.expandSpent || 0),   /* R20 */
    promoYuan: ((typeof promoDiscountTotal === "function") ? promoDiscountTotal() : 0) - (b.promoYuan || 0), promoShip: ((typeof PROMO !== "undefined" && PROMO) ? PROMO.totalShipPallets : 0) - (b.promoShip || 0),   /* R21 */
    down: downDelta23(b),   /* R23 */
    line4: ((typeof EXP4 !== "undefined" && EXP4) ? EXP4.spent : 0) - (b.line4Spent || 0),   /* R23 */
    palUp: ((typeof PALUP !== "undefined" && PALUP) ? PALUP.spent : 0) - (b.palUpSpent || 0),   /* R24 */
    coI: CO_STATS.immediate - b.coI, coD: CO_STATS.drained - b.coD,
    perProd: PRODUCTS.map(function(p, i){ return ledger[p.id].finished - b.perProd[i]; }),
    perProdProfit: PRODUCTS.map(function(p, i){ return ledgerProfit(ledger[p.id]) - ((b.perProdProfit || [])[i] || 0); }),   /* R26 */
    waste: ((typeof ESG !== "undefined") ? ESG.wasteM3 : 0) - (b.waste || 0),   /* R26：当日废水（旧 base 无此字段按 0） */
    pvGen: ((typeof ESG !== "undefined") ? (ESG.pvGenKwh || 0) : 0) - (b.pvGen || 0),   /* R47：当日光伏发电（估算，旧 base 按 0） */
    powerFee: ((typeof totalPowerCostYuan === "function") ? totalPowerCostYuan() : 0) - (b.powerFee || 0),   /* R33：当日电费 = 分时累计做差（与逐时计价累计同源 0 差；旧 base 无字段按全量计） */
    recall: ((typeof totalRecallLoss === "function") ? totalRecallLoss() : 0) - (b.recallLoss || 0),   /* R33：当日召回损失做差 */
    rawRecall: ((typeof totalRawRecallLoss34 === "function") ? totalRawRecallLoss34() : 0) - (b.rawRecallLoss || 0),   /* R34：当日上游召回损失段做差（与成品段分开） */
    rev: totalRevenue50() - (b.rev || 0), ordSettled: ORD50.settled - (b.ordSettled || 0), ordLate: ORD50.late - (b.ordLate || 0),   /* R50：当日营收/结算/迟交做差（旧 base 无字段按 0） */
    cipM3: ((typeof ESG !== "undefined") ? (ESG.cipM3 || 0) : 0) - (b.cipM3 || 0), coldMin: ((typeof ESG !== "undefined") ? (ESG.coldMin || 0) : 0) - (b.coldMin || 0), elMin: ((typeof ESG !== "undefined") ? (ESG.elMin || 0) : 0) - (b.elMin || 0),   /* R50：当日水平衡事件源做差 */
    cashFlow: ((typeof CASH !== "undefined" && CASH) ? cashBalance29() : 0) - (b.cashBal == null ? ((typeof CASH !== "undefined" && CASH) ? cashBalance29() : 0) : b.cashBal),   /* R29：当日净现金流 = 期末余额 − 日初快照（旧 base 无字段时按 0 计） */
    cashIntDay: ((typeof CASH !== "undefined" && CASH) ? CASH.interestExpensed : 0) - (b.cashInt || 0),   /* R29：当日计提利息 */
    cashBal: (typeof CASH !== "undefined" && CASH) ? cashBalance29() : 0   /* R29：期末现金余额（归档/资金行同源） */
  };
}
/* R26：ESG 派生——碳排与单瓶口径全部由当日水/电/汽做差量 × CONFIG.r26.esg 因子
 * 现算（ECO 打折后的实耗、车辆高速补偿附加电耗都已在电耗台账内，天然进碳账）。 */
function pvDaylightFactor47(simMin){
  var C = CONFIG.r47.pv, h = ((simMin / 60) % 24 + 24) % 24;
  if(h <= C.sunrise || h >= C.sunset) return 0;
  return Math.sin(Math.PI * (h - C.sunrise) / (C.sunset - C.sunrise));
}
function pvTick47(dtMin){
  /* R47：光伏发电估算积分——装机 × 日照正弦曲线 × 保守 derate，随仿真分钟推进（总表第 45 项）。
   * 估算口径：非实测、无辐照度传感器数据；自用/净外购在 esgFromDelta 三行对账。 */
  ESG.pvGenKwh += CONFIG.r47.pv.capacityKw * pvDaylightFactor47(S.simMin) * CONFIG.r47.pv.derate * (dtMin / 60);
  ESG.elMin = (ESG.elMin || 0) + dtMin;   /* R50：仿真时长累计（水平衡生活与清洗分项的事件源；pvTick47 每 step 恰调一次，同点累计不另立时钟） */
}
function esgFromDelta(d){
  var C = CONFIG.r26.esg;
  /* R47 三行对账：发电（估算）pvGen / 自用抵减 pvSelfUse = min(发电, 用电) / 净外购 netGrid = 用电 − 自用；
   * 三行恒等 自用 + 净外购 ≡ 用电（pvRun 断言差 = 0）；碳排按净外购电量计（R47 起口径，R26 前为总用电）。 */
  var pvGen = d.pvGen || 0;
  var pvSelfUse = Math.min(pvGen, d.power);
  var netGrid = Math.max(d.power - pvGen, 0);
  var carbonKg = netGrid * C.gridKgPerKwh + d.steam * C.steamKgPerKg;
  return { carbonKg: carbonKg,
           perBottleG: d.finished > 0 ? carbonKg * 1000 / d.finished : null,
           wasteM3: d.waste || 0,
           wastePerBottleL: d.finished > 0 ? (d.waste || 0) * 1000 / d.finished : null,
           pvGenKwh: pvGen, pvSelfUseKwh: pvSelfUse, netGridKwh: netGrid, pvEstimate: true };
}
function dayrepSummaryLine(d){
  return "产量 " + fmt(d.finished) + " 瓶 · 利润 " + fmtMoney(d.profit) + " · 换型 " + (d.coI + d.coD) + " 次（立即 " + d.coI + " / 排空 " + d.coD + "）· 波次 " + d.waves + " · 发车 " + d.trips
    + " · 白班 " + fmt(SHIFT.totals.day.finished) + " 瓶 / 夜班 " + fmt(SHIFT.totals.night.finished) + " 瓶"   /* R13：归档行带班次小计（SHIFT.totals 在翻页后才清） */
    + (d.buyQty > 0 ? " · 原料采购 " + fmtMoney(d.buySpent) + "（均价指数 " + marketDayAvgIdx().toFixed(2) + "）" : "")   /* R16 */
    + (d.rawStockouts > 0 ? " · 断料 " + d.rawStockouts + " 次 / " + d.rawStockoutMin.toFixed(1) + " 分" : " · 无断料")   /* R13 */
    + " · 满意度 " + Math.round(SAT.value) + "（" + satDayText().split(" · ")[0] + "）"   /* R18：归档行带满意度当日均值 */
    + (d.expand > 0 ? " · 仓库扩容支出 " + fmtMoney(d.expand) + "（货位现 " + SLOTS.length + " 位）" : "")   /* R20 */
    + ((d.promoYuan || 0) > 0 || (d.promoShip || 0) > 0 ? " · 促销让利 " + fmtMoney(d.promoYuan || 0) + " · 促销出货 " + (d.promoShip || 0) + " 托" : "")   /* R21 */
    + (stressDayRecords().length ? " · 压力测试 " + stressDayRecords().length + " 场（" + stressDayText() + "）" : "")   /* R22：归档摘要带当日演练记录（STRESS.records 按 base 过滤，与抽屉/下载同源） */
    + " · 当日停机 " + downTopText(d.down)   /* R23：归档摘要带当日停机归因（与抽屉/下载同源做差） */
    + ((d.line4 || 0) > 0 ? " · 第 4 条线投资 " + fmtMoney(d.line4) : "")   /* R23：归档摘要带产能扩容支出 */
    + ((d.palUp || 0) > 0 ? " · 码垛改造投资 " + fmtMoney(d.palUp) : "")   /* R24：归档摘要带码垛改造支出 */
    + " · 期末现金 " + fmtMoney(d.cashBal || 0) + "（当日净 " + fmtMoney(d.cashFlow || 0) + ((d.cashIntDay || 0) > 0 ? " · 计提利息 " + fmtMoney(d.cashIntDay) : "") + "）"   /* R29：归档摘要带现金（与资金行/日报同源做差） */
    + " · 当日电费 " + fmtMoney(d.powerFee || 0) + "（分时计价）" + ((d.recall || 0) > 0 ? " · 召回损失 " + fmtMoney(d.recall) : "")   /* R33：归档摘要带分时电费与召回损失（当日做差同源） */
    + " · 告警处置（当日）：" + alertDayText24()   /* R24：归档摘要带当日告警处置（翻页清零前取行，顺序同班次小计口径） */
    + " · 最老在库 " + ageOldestText();   /* R20：归档行带最老批次库龄 */
}
function renderDayHistory(){
  var el = $("dayHistory");
  if(!el) return;
  if(!DAYREP.history.length){ el.innerHTML = '<div class="qempty">暂无归档 · 点「新的一天」把当前生产日存为一行摘要（最多留 30 行）</div>'; return; }
  el.innerHTML = DAYREP.history.map(function(h, i){
    return '<div class="qrow"><span>📅</span><span>第 ' + (DAYREP.history.length - i) + ' 日（归档于 ' + h.at + '）</span><span class="qmeta">' + h.line + '</span></div>';
  }).join("");
}
window.__dayrep = function(){ return { delta: dayrepDelta(), history: DAYREP.history.slice(), coStats: { immediate: CO_STATS.immediate, drained: CO_STATS.drained }, waves: WAVES }; };
