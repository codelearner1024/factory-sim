"use strict";
/* ================= [M1] R16 · 原料市场与采购（MARKET） =================
 * 价格指数 idx（基准 1.00）：每 tickMinutes 仿真分钟跳一期——均值回归把价格拉回
 * 基准、随机冲击制造波动（糖/浓缩液等大宗原料的典型走势），钳在 [idxFloor, idxCeil]。
 * hist 保留最近 historyCap 期 {t:仿真分钟, idx}，调度台小折线与「当日均价」同读它。
 * 采购计价：罐车卸料完成点（stepR2）按实际到货增量（瓶当量）× 当前产品原料基准价
 * × 完成时指数计价，进当前产品台账 procure（ledgerCost 同源扣利润），同时累计
 * MARKET.buyQty/buySpent/buyCount 供日报与读数口；生产侧 varCost 已扣除原料部分
 * （见 step 结算），两边合起来才是完整原料账，不重复计价。
 * 采购量模式只决定「补多少」：full 补到 fillFullFrac、half 在到货液位上加
 * fillHalfFrac（封顶 full 线）、emergency 只补到 fillEmergencyFrac 应急线。
 * 建议 rawAdvice() 只读状态给文案：低价+低库存「建议补满」、高价+库存够「可等价」、
 * 断料/告急时应急优先——永不自动下单，买不买由人点按钮（或等 R13 自动单）。 */
var MARKET = { idx: CONFIG.r16.market.idxInit, hist: [], tickAcc: 0,
               buyQty: 0, buySpent: 0, buyCount: 0, lastBuy: null,
               /* R17：逐笔交付留痕 buysLog[{t, qty 精确瓶当量, base 被计价产品原料基准价,
                * idx 完成时指数, spent, productId, mode}]——市场账目核对（marketAudit）
                * 按此逐笔重算 Σ(qty × base × idx) 与台账 procure 对账，不靠 lastBuy 的
                * 显示舍入值。重置随 MARKET 其余字段一并清零。 */
               buysLog: [] };
function rawCostPerBottle(p){ var m = CONFIG.r16.market.rawCostPerBottle; return (p && m[p.id] != null) ? m[p.id] : 0.30; }
function marketUnitPrice(p){ return rawCostPerBottle(p || product) * MARKET.idx; }
function stepMarket(dtMin){
  var C = CONFIG.r16.market;
  if(!MARKET.hist.length) MARKET.hist.push({ t: S.simMin, idx: Math.round(MARKET.idx * 1000) / 1000 });   /* 走势首点（开局/重置后） */
  MARKET.tickAcc += dtMin;
  while(MARKET.tickAcc >= C.tickMinutes){
    MARKET.tickAcc -= C.tickMinutes;
    var shock = (Math.random() * 2 - 1) * C.vol;
    MARKET.idx = Math.max(C.idxFloor, Math.min(C.idxCeil, MARKET.idx + C.reversion * (seasonPriceTarget29() - MARKET.idx) + shock * MARKET.idx));   /* R29：均值回归目标由 1 改为季节价格因子（夏高冬低），钳制区间不变 */
    MARKET.hist.push({ t: S.simMin, idx: Math.round(MARKET.idx * 1000) / 1000 });
    if(MARKET.hist.length > C.historyCap) MARKET.hist.splice(0, MARKET.hist.length - C.historyCap);
  }
}
function marketDayAvgIdx(){
  /* 当日均价指数 = 当前生产日（DAYREP.base 取时之后）hist 点的均值；无点回退现价 */
  if(!MARKET.hist.length) return MARKET.idx;
  var b = (typeof DAYREP !== "undefined" && DAYREP.base) ? (DAYREP.base.simMin || 0) : 0;
  var pts = MARKET.hist.filter(function(h){ return h.t >= b; });
  if(!pts.length) pts = MARKET.hist;
  return pts.reduce(function(a, h){ return a + h.idx; }, 0) / pts.length;
}
var FILL_MODE_NAMES = { full: "补满", half: "补一半", emergency: "仅应急" };
function fillTargetFor(mode, levelAtArrival){
  var C = CONFIG.r16.market;
  if(mode === "half") return Math.min(C.fillFullFrac, levelAtArrival + C.fillHalfFrac);
  if(mode === "emergency") return Math.max(levelAtArrival + 0.04, C.fillEmergencyFrac);
  return C.fillFullFrac;
}
function rawAdvice(){
  var C = CONFIG.r16.market, st = rawAlertState();
  var lowStock = RAW.level <= CONFIG.r13.raw.safetyFrac;
  if(st === "stockout") return { cls: "stockout", txt: "⛔ 已断料：价格再高也得先应急补料（切「仅应急」立即下单），先保产线不断。现价指数 " + MARKET.idx.toFixed(2) + "。" };
  if(lowStock && MARKET.idx <= C.lowPriceIdx) return { cls: "warn", txt: "💡 建议补满：库存已低于安全线，现价指数 " + MARKET.idx.toFixed(2) + " 处于低位（≤ " + C.lowPriceIdx + "），按「补满」下单一车最划算。" };
  if(lowStock && MARKET.idx >= C.highPriceIdx) return { cls: "warn", txt: "⚠ 库存低于安全线但现价偏高（指数 " + MARKET.idx.toFixed(2) + " ≥ " + C.highPriceIdx + "）：可先「仅应急」保供、等价格回落再补满；罐车提前期 " + CONFIG.r13.raw.leadMinutes + " 分钟，别等见底。" };
  if(!lowStock && MARKET.idx <= C.lowPriceIdx) return { cls: "ok", txt: "💡 价格低位（指数 " + MARKET.idx.toFixed(2) + "）：库存尚可，不必急；若想低价多补，可手动按「补满」提前下单锁价。" };
  if(!lowStock && MARKET.idx >= C.highPriceIdx) return { cls: "ok", txt: "可等价：现价指数 " + MARKET.idx.toFixed(2) + " 偏高且库存充足（" + Math.round(RAW.level * 100) + "%），暂不补料，等价格向基准回归再买。" };
  return { cls: "ok", txt: "价格指数 " + MARKET.idx.toFixed(2) + " 接近基准、库存 " + Math.round(RAW.level * 100) + "%：按既定安全库存策略自动补料即可。" };
}
function orderRawNow(src){
  if(typeof STRESS !== "undefined" && STRESS.rawCutUntil > S.simMin){ log("🧪 原料断供演练中：罐车停运，补料下单被演练规则冻结（余 " + Math.ceil(STRESS.rawCutUntil - S.simMin) + " 仿真分钟）。"); return false; }   /* R22：断供冻结与供应商可靠性叠加不冲突——冻结期不发单，供应商参数只作用于真实订单（R35 口径） */
  if(RAW.tanker !== "idle"){ log("原料补料已在流程中（" + (RAW.tanker === "ordered" ? "罐车在途" : RAW.tanker === "unloading" ? "正在卸料" : "罐车离场中") + "），不能重复下单。"); return false; }
  /* R35：下单即按所选供应商抽定本单命运——承诺提前期 = 名义 + 抖动抽样；延迟以
   * delayProb 发生（实际 = 承诺 + 延迟增量），少送在到场时抽定（见 stepR2）。
   * 甲的全部概率为 0、提前期 18 定版，与旧口径逐值一致。结果记 RAW 本单字段，
   * 完成点落 buysLog 与供应商台账，事件真实发生进日志，绝不静默。 */
  var sup = supCfg35(SUP35.sel);
  var promised = sup.leadMin + (sup.leadJitterMin > 0 ? Math.random() * sup.leadJitterMin : 0);
  var delayed = Math.random() < sup.delayProb;
  var actual = promised + (delayed ? sup.delayExtraMin * (0.5 + Math.random()) : 0);
  RAW.tanker = "ordered"; RAW.tankerLeft = actual; RAW.orders++; RAW.critLogged = false;
  RAW.curSupplier = sup.id; RAW.leadPromised = promised; RAW.leadActual = actual; RAW.leadDelayed = delayed;
  RAW.ordMin = S.simMin;   /* R74：下单时刻在下单事件点同点增记（供供应商绩效记分卡明细尾与交期复核；随 RAW 本单字段进档、卸料完成点落 buysLog 同笔） */
  RAW.shortFrac = 0; RAW.planQty = null;
  SUP35.stats[sup.id].orders++;
  log("原料采购下单（" + (src === "manual" ? "手动" : "安全库存自动触发") + " · 供应商「" + sup.name + "」· 模式「" + FILL_MODE_NAMES[RAW.orderMode] + "」）：按现价指数 " + MARKET.idx.toFixed(2) + "（" + product.name + "原料 ¥" + (marketUnitPrice(product) * sup.priceMult).toFixed(3) + "/瓶当量 · 供应商价 ×" + sup.priceMult.toFixed(2) + "）订一车，承诺约 " + Math.round(promised) + " 分钟后到场" + (sup.id === "b" ? "（乙提前期长且有波动，延迟/少送可能发生、发生即记台账）" : "") + "，卸料量按到货时液位与模式定版、完成时按实到量计价。", "good");
  return true;
}
window.__market = function(){
  return { idx: Math.round(MARKET.idx * 1000) / 1000, unitPrice: Math.round(marketUnitPrice(product) * 10000) / 10000,
           hist: MARKET.hist.slice(), dayAvgIdx: Math.round(marketDayAvgIdx() * 1000) / 1000,
           orderMode: RAW.orderMode, advice: rawAdvice(),
           buys: { qty: Math.round(MARKET.buyQty), spent: Math.round(MARKET.buySpent * 100) / 100, count: MARKET.buyCount, last: MARKET.lastBuy } };
};
