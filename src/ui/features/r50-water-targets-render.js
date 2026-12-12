"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r50-water-targets.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderWater50(){
var el = function(id){ return document.getElementById(id);};
if(!el("wbTotal50")) return;
var wb = waterBalance50();
function m3(x){ return x.toFixed(2) + " m³";}
el("wbTotal50").textContent = m3(wb.total);
el("wbProduct50").textContent = m3(wb.items.product);
el("wbCip50").textContent = m3(wb.items.cip) + "（CIP " + (ESG.cipN || 0) + " 次 · 换产清洗 " + (ESG.coN || 0) + " 次）";
el("wbBoiler50").textContent = m3(wb.items.boiler) + "（蒸汽 " + fmt(Math.round(S.steamKg)) + " kg）";
el("wbCool50").textContent = m3(wb.items.cool) + "（制冷运行 " + fmt(Math.round(ESG.coldMin || 0)) + " 分）";
el("wbDom50").textContent = m3(wb.items.domestic);
el("wbLoss50").textContent = m3(wb.loss) + "（" + Math.round(CONFIG.r50.water.lossRate * 100) + "%）";
el("wbWaste50").textContent = m3(wb.waste) + "（= CIP+换产清洗水 × " + CONFIG.r26.esg.wasteFactor + "）";
el("wbCheck50").textContent = "恒等差 " + wb.identDiff.toFixed(3) + " m³ · 废水交叉差 " + wb.wasteCrossDiff.toFixed(3) + " m³（CIP 分项 × 0.95 = " + wb.wasteCross.toFixed(2) + " m³）";
var dd = dayrepDelta();
var dw = waterBalanceFrom50({ water: dd.water, steam: dd.steam, waste: dd.waste, cip: dd.cipM3, coldMin: dd.coldMin, elMin: dd.elMin});
el("wbDay50").textContent = "进水 " + dw.total.toFixed(2) + " m³ = 配料/工艺 " + dw.items.product.toFixed(2)
+ " + CIP " + dw.items.cip.toFixed(2) + " + 锅炉 " + dw.items.boiler.toFixed(2)
+ " + 冷却 " + dw.items.cool.toFixed(2) + " + 生活 " + dw.items.domestic.toFixed(2)
+ " + 损耗 " + dw.loss.toFixed(2) + " · 废水 " + dw.waste.toFixed(2) + " m³（恒等差 " + dw.identDiff.toFixed(3) + " / 交叉差 " + dw.wasteCrossDiff.toFixed(3) + "）";
}
function renderMonth50(){
var el = function(id){ return document.getElementById(id);};
if(!el("mtFin50")) return;
var a = monthAgg50();
function pct(x){ return x === null? "—": Math.round(x * 100) + "%";}
el("mtFin50").textContent = fmt(a.finished) + " / " + fmt(a.finishedTarget) + " 瓶 · 达成 " + pct(a.finishedPct)
+ "（已过 " + a.daysElapsed + " / " + a.monthDays + " 天）";
el("mtRev50").textContent = fmtMoney(a.revenue) + " / " + fmtMoney(a.revenueTarget) + " · 达成 " + pct(a.revenuePct)
+ (a.revArchDays < a.daysArchived? "（归档营收覆盖 " + a.revArchDays + " / " + a.daysArchived + " 天 + 当日，旧归档无营收字段）": "");
el("mtLate50").textContent = a.lateRate === null? "尚无已结算单 · 上限 " + Math.round(a.lateMax * 100) + "%"
: (Math.round(a.lateRate * 1000) / 10) + "%（" + a.ordLate + " / " + a.ordSettled + " 单）· 上限 " + Math.round(a.lateMax * 100) + "% · " + (a.lateOk? "达标": "超标");
el("mtEnergy50").textContent = a.unitEnergy === null? "尚无产量 · 上限 " + a.unitEnergyMax + " kWh/千瓶"
: a.unitEnergy.toFixed(1) + " kWh/千瓶 · 上限 " + a.unitEnergyMax + " · " + (a.energyOk? "达标": "超标")
+ "（电 " + fmt(Math.round(a.powerKwh)) + " kWh + 汽 " + fmt(Math.round(a.steamKg)) + " kg × " + CONFIG.r50.targets.steamKwhEq + "）";
el("mtProj50").textContent = "产量预计 " + fmt(a.projFinished) + " 瓶（达成 " + pct(a.projFinishedPct) + "）· 营收预计 " + fmtMoney(a.projRevenue)
+ "（达成 " + pct(a.projRevenuePct) + "）· 迟交率预计 " + (a.lateRate === null? "—": Math.round(a.lateRate * 1000) / 10 + "%") + "（持平外推）· 单位能耗预计 "
+ (a.unitEnergy === null? "—": a.unitEnergy.toFixed(1) + " kWh/千瓶") + "（持平外推）";
var adv = [];
if(a.projFinishedPct!== null && a.projFinishedPct < 1) adv.push("产量按当前日均预计月底差 " + fmt(a.finishedTarget - a.projFinished) + " 瓶——可考虑在排产建议（R38）里给临期产品加权或评估 ECO 关闭时段，改不改由你决定。");
if(a.lateOk === false) adv.push("迟交率已超上限——先看订单队列临期单与灭菌队列（R37/R38 两节），优先保临期产品分区水位。");
if(a.energyOk === false) adv.push("单位能耗已超上限——ECO 模式可降流量电/汽耗（代价灌装上限 −6%），或把 CIP/换产清洗排到谷段（见分时电价提示）。");
if(!adv.length) adv.push("四项按当前节奏均可达标/在上限内——保持现行参数即可，本节不自动调整任何参数。");
el("mtAdvice50").textContent = adv.join(" ");
}
