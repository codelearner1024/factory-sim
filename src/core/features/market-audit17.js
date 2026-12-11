"use strict";
/* ================= [M1] R17 · 市场账目核对留痕（AUDIT17 / marketAudit） =================
 * R16 的计价口径把原料账拆成两条腿：① 正常产量——生产结算 varCost 只记非原料部分
 * （product.cost − rawCostPerBottle），原料改由罐车交付在 procure 按实到量 × 基准价 ×
 * 完成时指数计价；② 例外全额项——质检隔离报废（stepQC）与换型清线报废
 * （startChangeover）按 product.cost 全额计入 varCost，其中内嵌的原料部分若不留痕，
 * 「varCost 与 procure 是否双计/漏计」就无从对账。本节留痕三件：AUDIT17.produced
 * （逐产品 produced 瓶次，与 step 结算同一事件点累加）、qcHeld / coScrap 的瓶数与
 * 原料内嵌额（rawCostPerBottle × 瓶数）；交付逐笔在 MARKET.buysLog。
 * marketAudit() 由此给出可复算的核对结论（容差 CONFIG.r17.marketAudit.tolYuan）：
 *  (1) procure 三方：buysLog 逐笔重算 Σ(qty×base×idx) ≟ Σ ledger.procure ≟ MARKET.buySpent；
 *  (2) varCost 构成：Σ produced×(cost−raw) + 原料内嵌（质检 + 换型） ≟ Σ ledger.varCost，
 *      残差 ≈ 0 即证明正常产量部分没有把原料双计进 varCost、例外项也一分不漏；
 *  (3) 日报口径：dayrepDelta().buySpent 与 MARKET.buySpent 自同一累计量做差（恒等），
 *      与台账 procure 的全量关系由 (1) 传递成立；探针 marketAuditRun 另在一段实跑内
 *      校验「本段日报增量 = 本段交付重算额 = 本段台账 procure 增量」三方 0 差。
 * 原料实物口径（非金额）：Σ produced 的原料当量由罐存增减 + 交付量平衡——交付量 −
 * 罐存净增 = 已耗原料当量，其金额随逐笔指数不同不可与单一指数相乘比对，故金额核对
 * 只走 (1)(2) 两条恒等式，不编造第三条。 */
var AUDIT17 = { produced: {}, qcHeldBottles: 0, qcHeldYuan: 0, qcHeldFullYuan: 0, coScrapBottles: 0, coScrapYuan: 0, coScrapFullYuan: 0,
                stressScrapBottles: 0, stressScrapYuan: 0, stressScrapFullYuan: 0 };   /* R22：停电报废同为全额例外项，独立留痕进核对模型 */
/* R18 模型修正：QC 隔离与换型清线两类例外项按 product.cost 全额入 varCost，R17 模型只记其
 * 原料部分（×Yuan 字段），非原料部分无处对账——窗口内无换型报废时残差恰为 0 而未暴露；
 * R18 自动订单频繁触发换型后残差达 ¥178,645.68（= 154,756 瓶 × 非原料均价 ≈¥1.15，逐项吻合）。
 * 补 FullYuan 全额留痕，期望式 = 非原料构成 + 两项全额（见 marketAudit）。台账口径本身未动。 */
function auditRound2(v){ return Math.round(v * 100) / 100; }
function marketAudit(){
  var tol = CONFIG.r17.marketAudit.tolYuan;
  var recomputed = 0, qtySum = 0;
  MARKET.buysLog.forEach(function(b){ recomputed += b.qty * b.base * b.idx * (b.pm || 1); qtySum += b.qty; });   /* R35：重算乘供应商价格倍率 pm（旧笔无 pm 按 1） */
  var ledgerProcure = PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].procure || 0); }, 0);
  var varCostTotal = PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].varCost || 0); }, 0);
  var nonRaw = 0, producedTotal = 0;
  PRODUCTS.forEach(function(p){
    var pr = AUDIT17.produced[p.id] || 0;
    producedTotal += pr;
    nonRaw += pr * Math.max(0, p.cost - rawCostPerBottle(p));
  });
  var embedded = AUDIT17.qcHeldYuan + AUDIT17.coScrapYuan + (AUDIT17.stressScrapYuan || 0);
  var day = dayrepDelta();
  var checks = {
    procureVsLedger: auditRound2(ledgerProcure - recomputed),
    procureVsMarket: auditRound2(MARKET.buySpent - recomputed),
    qtyVsMarket: Math.round((qtySum - MARKET.buyQty) * 10) / 10,
    deliveriesLogged: MARKET.buysLog.length, buyCount: MARKET.buyCount,
    varCostResidual: auditRound2(varCostTotal - nonRaw - (AUDIT17.qcHeldFullYuan || 0) - (AUDIT17.coScrapFullYuan || 0) - (AUDIT17.stressScrapFullYuan || 0)),   /* R18 修正口径：期望 = 非原料构成 + 例外项全额（旧式只扣原料部分，残差 = 例外项非原料部分）；R22：停电报废为第三类例外项 */
    dayrepBuySpent: auditRound2(day.buySpent)
  };
  return {
    tolYuan: tol,
    deliveries: MARKET.buysLog.length,
    qtyBottles: Math.round(qtySum),
    procureRecomputed: auditRound2(recomputed),
    procureLedger: auditRound2(ledgerProcure),
    procureMarketTotal: auditRound2(MARKET.buySpent),
    varCost: { total: auditRound2(varCostTotal), nonRawComponent: auditRound2(nonRaw), producedBottles: Math.round(producedTotal),
               rawEmbedded: auditRound2(embedded),
               rawEmbeddedItems: [
                 { item: "质检隔离报废（按 product.cost 全额入 varCost）", bottles: Math.round(AUDIT17.qcHeldBottles), rawYuan: auditRound2(AUDIT17.qcHeldYuan), fullYuan: auditRound2(AUDIT17.qcHeldFullYuan || 0) },
                 { item: "换型清线报废（按 product.cost 全额入 varCost）", bottles: Math.round(AUDIT17.coScrapBottles), rawYuan: auditRound2(AUDIT17.coScrapYuan), fullYuan: auditRound2(AUDIT17.coScrapFullYuan || 0) },
                 { item: "停电报废（R22 压力测试 · 按 product.cost 全额入 varCost）", bottles: Math.round(AUDIT17.stressScrapBottles || 0), rawYuan: auditRound2(AUDIT17.stressScrapYuan || 0), fullYuan: auditRound2(AUDIT17.stressScrapFullYuan || 0) }
               ],
               residual: checks.varCostResidual },
    dayrepBuySpent: checks.dayrepBuySpent,
    checks: checks,
    ok: Math.abs(checks.procureVsLedger) <= tol && Math.abs(checks.procureVsMarket) <= tol
        && Math.abs(checks.qtyVsMarket) <= 1 && checks.deliveriesLogged === checks.buyCount
        && Math.abs(checks.varCostResidual) <= tol
  };
}
window.__marketAudit = marketAudit;

