"use strict";
/* R96 · state 清单化（Phase 2，只加注释不改代码）：本模块归属 core/state，
 * 状态变量：ledger；
 * 同居函数（随状态节走、未拆）：curL / touTierAt / touPriceAt / ledgerPowerCost / totalPowerCostYuan / totalRecallLoss / utilCost / ledgerCost / totalFine / totalSpareCost / chargeUtilities / ledgerProfit / totalProfit / totalRevenue50。
 * 初始化顺序与变量名逐字未动；存档捕获登记见 platform/save.js 的 SAVE_CAPTURE_REGISTRY96。 */
/* ================= [M1] 仿真内核 · 分产品账本 ledger =================
 * 为什么分开记：换产后新产品价格不得追溯重算旧产量，故每个产品独立累计
 * finished/revenue/varCost/水电蒸汽三项用量（waterM3/powerKwh/steamKg）/fixedCost/coCost，
 * 总利润 = 各产品利润之和。三项用量各自按 CONFIG.utilities 的单价计价（见 ledgerCost）。 */
var ledger = {};
PRODUCTS.forEach(function(p){ ledger[p.id] = { finished:0, rejected:0, revenue:0, varCost:0, waterM3:0, powerKwh:0, steamKg:0, fixedCost:0, coCost:0, fine:0, spare:0, procure:0, promo:0, recall:0, rawRecall:0, powerCost:0, powerKwhPriced:0 }; });   /* R34：rawRecall = 上游原料召回损失段（与 R33 成品段 recall 分别列账） */
function curL(){ return ledger[product.id]; }
/* R33 峰谷分时电价：档位按仿真钟点判定（峰/平/谷），价格 = 基准价 × 档位倍率。
 * 台账电费 = 已按发生时刻档位价累计的 powerCost + 未定价部分（旧存档电量，
 * powerKwhPriced 之前）× 基准平价——历史归档与旧存档不回溯重计价。 */
function touTierAt(simMin){
  var h = Math.floor(simMin / 60) % 24, C = CONFIG.r33;
  function inWin(list){ for(var i = 0; i < list.length; i++){ if(h >= list[i][0] && h < list[i][1]) return true; } return false; }
  if(inWin(C.touPeakHours)) return { key: "peak", name: "峰段", mult: C.touPeakMult, price: CONFIG.utilities.power.pricePerKwh * C.touPeakMult };
  if(inWin(C.touValleyHours)) return { key: "valley", name: "谷段", mult: C.touValleyMult, price: CONFIG.utilities.power.pricePerKwh * C.touValleyMult };
  return { key: "flat", name: "平段", mult: 1, price: CONFIG.utilities.power.pricePerKwh };
}
function touPriceAt(simMin){ return touTierAt(simMin).price; }
function ledgerPowerCost(L){ return (L.powerCost || 0) + Math.max(0, L.powerKwh - (L.powerKwhPriced || 0)) * CONFIG.utilities.power.pricePerKwh; }
function totalPowerCostYuan(){ return PRODUCTS.reduce(function(a, p){ return a + ledgerPowerCost(ledger[p.id]); }, 0); }
function totalRecallLoss(){ return PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].recall || 0); }, 0); }   /* R33：召回损失三方口径（台账 Σ recall） */
function utilCost(L){ var u = CONFIG.utilities; return L.waterM3*u.water.pricePerM3 + ledgerPowerCost(L) + L.steamKg*u.steam.pricePerKg; }   /* R33：电费改分时累计口径（原 powerKwh × 平价仅作未定价部分兜底） */
/* R12：fine = 订单延误罚金、spare = 备件补货 + 紧急采购费，均并入成本——总利润
 * totalProfit() 仍为各产品台账利润之和，罚金/备件费从同一本账扣，不另立第二套账。 */
function ledgerCost(L){ return L.varCost + utilCost(L) + L.fixedCost + L.coCost + (L.fine||0) + (L.spare||0) + (L.procure||0) + (L.recall||0) + (L.rawRecall||0); }   /* R34：rawRecall 上游召回段并入成本（与 R33 recall 成品段分别列账、合计扣利润） */   /* R16：procure = 原料采购计价（按到货量×当期价格指数），与 fine/spare 同口径并入成本；R33：recall = 批次召回损失（物流+流出赔付），同口径并入 */
function totalFine(){ return PRODUCTS.reduce(function(a,p){ return a + (ledger[p.id].fine||0); }, 0); }
function totalSpareCost(){ return PRODUCTS.reduce(function(a,p){ return a + (ledger[p.id].spare||0); }, 0); }
/* 公用工程入账：同时累加全厂总量 S 与指定产品账本 L（L 可为 null=只记全厂）。
 * 流量消耗、CIP 事件、换产事件都走这里入账，禁止在别处直接改这六个字段。 */
function chargeUtilities(L, wM3, pKwh, sKg, wasteM3){
  S.waterM3 += wM3; S.powerKwh += pKwh; S.steamKg += sKg;
  if(wasteM3){ ESG.wasteM3 += wasteM3; ESG.cipM3 = (ESG.cipM3 || 0) + wM3; }   /* R26：废水子账；R50：同点累计 CIP/换产清洗实入账水量（水平衡 CIP 分项的精确事件源，与废水同源、交叉核对差应为 0）——仅 CIP/换产清洗调用点传入（清洗水 × 排放系数），与用水同源拆分 */
  if(L){
    L.waterM3 += wM3; L.powerKwh += pKwh; L.steamKg += sKg;
    if(pKwh){ L.powerCost = (L.powerCost || 0) + pKwh * touPriceAt(S.simMin); L.powerKwhPriced = (L.powerKwhPriced || 0) + pKwh; }   /* R33：电费按发生时刻（当前 S.simMin）档位价逐次累计——同一入口、同一时刻源，日报做差即逐时计价累计 */
  }
}
function ledgerProfit(L){ return L.revenue - ledgerCost(L); }
function totalProfit(){ return PRODUCTS.reduce(function(a,p){ return a + ledgerProfit(ledger[p.id]); }, 0); }
function totalRevenue50(){ return PRODUCTS.reduce(function(a,p){ return a + (ledger[p.id].revenue || 0); }, 0); }   /* R50：全台账营收合计（月度营收目标的分子源，与分产品记账同源） */

