"use strict";
/* ================= [M1] R50 · 水平衡台账 + 月度经营目标 + 出库链速标准窗 =================
* waterBalanceFrom50(d) 是纯函数：入参 d = {water 总进水, steam 蒸汽量,
* waste 废水（既有口径）, cip CIP 实入账水量, coldMin 制冷运行分钟, elMin 仿真时长}，
* 按 CONFIG.r50.water 分摊：损耗 = 总进水 × lossRate；avail = 总进水 − 损耗；CIP =
* min(实入账, avail)；锅炉 = min(蒸汽 × 补水系数, 余量)；冷却 = min(制冷分钟 × 系数,
* 余量)；生活 = min(时长 × 系数, 余量)；产品配料/工艺 = avail − 四项（≥0）。构造恒等：
* 总进水 ≡ Σ五分项 + 损耗（identDiff 仅浮点尾差）。废水交叉核对：既有废水 ESG.wasteM3
* 应 ≡ CIP 分项 × CONFIG.r26.esg.wasteFactor（两者同出 chargeUtilities 的 CIP/换产
* 事件点，wasteCrossDiff 应为 0）。累计口径 waterBalance50() 读 S/ESG 总量；当日口径
* 由 dayrepDelta 的 cipM3/coldMin/elMin 做差字段喂入（日报格同源）。
* monthAgg50() 纯读数汇算：当月累计 = 日报归档（带 R50 字段者）求和 +
* 当日 dayrepDelta 做差；达成率与月底预计口径见 CONFIG.r50 注释。只显示与建议——
* 本节任何函数都不写生产参数（monthRun 以状态指纹自证零副作用）。
* shipStd 口径见 CONFIG.r50.shipStd：标准窗 = __r19Probe.shipRun(3, 1)
* （3 仿真小时 · 1× · 30 仿真分钟采样 · 链速取相邻采样段出库速率峰值），与 R47/R48
* 交付的 2.03 托/分同口径；R49 的 1.41 是 shipRun(3, 2) 的 2× 窗口峰值，不可直接比。 */
function wbR3(x){ return Math.round(x * 1000) / 1000;}
function waterBalanceFrom50(d){
var C = CONFIG.r50.water;
var total = d.water || 0;
var loss = total * C.lossRate;
var avail = total - loss;
var cip = Math.min(d.cip || 0, avail);
var boiler = Math.min((d.steam || 0) * C.boilerMakeupPerSteamKg, Math.max(0, avail - cip));
var cool = Math.min((d.coldMin || 0) * C.coolMakeupPerColdMin, Math.max(0, avail - cip - boiler));
var domestic = Math.min((d.elMin || 0) / 60 * C.domesticPerHour, Math.max(0, avail - cip - boiler - cool));
var productW = Math.max(0, avail - cip - boiler - cool - domestic);
var sum = productW + cip + boiler + cool + domestic;
var waste = d.waste || 0;
var wasteCross = cip * CONFIG.r26.esg.wasteFactor;
return { total: total, items: { product: productW, cip: cip, boiler: boiler, cool: cool, domestic: domestic},
loss: loss, sumItems: sum, identDiff: total - (sum + loss),
waste: waste, wasteCross: wasteCross, wasteCrossDiff: waste - wasteCross};
}
function waterBalance50(){
return waterBalanceFrom50({ water: S.waterM3, steam: S.steamKg, waste: ESG.wasteM3,
cip: ESG.cipM3 || 0, coldMin: ESG.coldMin || 0, elMin: ESG.elMin || 0});
}
function monthAgg50(){
var C = CONFIG.r50.targets;
var es = DAYREP.history.filter(function(h){ return!!h.data;});
var fin = 0, rev = 0, revArch = 0, ordS = 0, ordL = 0, ordArch = 0, pow = 0, stm = 0, enArch = 0;
es.forEach(function(h){
var d = h.data;
fin += d.finished || 0;
if(d.revenue!= null){ rev += d.revenue; revArch++;}
if(d.ordersSettled!= null){ ordS += d.ordersSettled; ordL += d.ordersLate || 0; ordArch++;}
if(d.powerKwh!= null){ pow += d.powerKwh; stm += d.steamKg || 0; enArch++;}
});
var td = dayrepDelta();
fin += td.finished; rev += td.rev || 0; ordS += td.ordSettled || 0; ordL += td.ordLate || 0; pow += td.power; stm += td.steam;
var frac = DAYREP.base? Math.max(0, Math.min(1, (S.simMin - DAYREP.base.simMin) / 1440)): 0;
var daysElapsed = es.length + frac;
var denom = Math.max(daysElapsed, 0.05);
var lateRate = ordS > 0? ordL / ordS: null;
var unitEnergy = fin > 0? (pow + stm * C.steamKwhEq) / fin * 1000: null;
return { daysArchived: es.length, daysElapsed: Math.round(daysElapsed * 100) / 100, monthDays: C.monthDays,
finished: Math.round(fin), finishedTarget: C.finished,
finishedPct: C.finished > 0? fin / C.finished: null,
projFinished: Math.round(fin / denom * C.monthDays),
projFinishedPct: C.finished > 0? (fin / denom * C.monthDays) / C.finished: null,
revenue: Math.round(rev * 100) / 100, revenueTarget: C.revenue,
revenuePct: C.revenue > 0? rev / C.revenue: null,
projRevenue: Math.round(rev / denom * C.monthDays * 100) / 100,
projRevenuePct: C.revenue > 0? (rev / denom * C.monthDays) / C.revenue: null,
revArchDays: revArch, ordArchDays: ordArch, enArchDays: enArch,
ordSettled: ordS, ordLate: ordL, lateRate: lateRate, lateMax: C.lateRateMax,
lateOk: lateRate === null? null: lateRate <= C.lateRateMax,
powerKwh: Math.round(pow * 100) / 100, steamKg: Math.round(stm * 100) / 100,
unitEnergy: unitEnergy === null? null: Math.round(unitEnergy * 10) / 10,
unitEnergyMax: C.unitEnergyMax,
energyOk: unitEnergy === null? null: unitEnergy <= C.unitEnergyMax};
}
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
window.__r50 = function(){
var wb = waterBalance50(), a = monthAgg50();
return { cfg: CONFIG.r50, water: { total: wbR3(wb.total), items: { product: wbR3(wb.items.product), cip: wbR3(wb.items.cip), boiler: wbR3(wb.items.boiler), cool: wbR3(wb.items.cool), domestic: wbR3(wb.items.domestic)},
loss: wbR3(wb.loss), identDiff: wbR3(wb.identDiff), waste: wbR3(wb.waste), wasteCrossDiff: wbR3(wb.wasteCrossDiff),
events: { cipN: ESG.cipN || 0, coN: ESG.coN || 0, cipM3: wbR3(ESG.cipM3 || 0), coldMin: Math.round(ESG.coldMin || 0), elMin: Math.round(ESG.elMin || 0)}},
month: a};
};
window.__r50Probe = {
/* A 项探针：开 CIP + 生产泵送约 825 仿真分钟——① CIP 分项勾稽：窗口内 ESG.cipM3
* 增量 ≡ cipN 增量 × cipEvent.waterM3 + coN 增量 × changeoverEvent.waterM3（事件
* 源逐项对账）；② 三段对账：累计与当日两口径 identDiff / wasteCrossDiff 均 < 0.01
* （声明取整）；③ 五分项与损耗全 ≥ 0 且 CIP 分项随事件增长。泵送前后恢复开关态。 */
waterRun: function(){
var wasRunning = S.running, wasCip = S.cipOn, wasSpeed = S.speed;
var b0 = { cipM3: ESG.cipM3 || 0, cipN: ESG.cipN || 0, coN: ESG.coN || 0, waste: ESG.wasteM3, water: S.waterM3};
S.cipOn = true; S.running = true; S.speed = 1;
for(var i = 0; i < 300; i++) window.__pumpSim(5);
var dCipN = (ESG.cipN || 0) - b0.cipN, dCoN = (ESG.coN || 0) - b0.coN;
var expect = dCipN * CONFIG.utilities.cipEvent.waterM3 + dCoN * CONFIG.utilities.changeoverEvent.waterM3;
var hookDiff = Math.round((((ESG.cipM3 || 0) - b0.cipM3) - expect) * 1000) / 1000;
var wb = waterBalance50();
var dd = dayrepDelta();
var dw = waterBalanceFrom50({ water: dd.water, steam: dd.steam, waste: dd.waste, cip: dd.cipM3, coldMin: dd.coldMin, elMin: dd.elMin});
var nonNeg = wb.items.product >= 0 && wb.items.cip >= 0 && wb.items.boiler >= 0 && wb.items.cool >= 0 && wb.items.domestic >= 0 && wb.loss >= 0;
S.cipOn = wasCip; S.running = wasRunning; S.speed = wasSpeed;
return { cipEvents: dCipN, coEvents: dCoN, cipM3Delta: Math.round(((ESG.cipM3 || 0) - b0.cipM3) * 1000) / 1000, expectDelta: Math.round(expect * 1000) / 1000, hookDiff: hookDiff,
identDiff: wbR3(wb.identDiff), wasteCrossDiff: wbR3(wb.wasteCrossDiff),
dayIdentDiff: wbR3(dw.identDiff), dayWasteCrossDiff: wbR3(dw.wasteCrossDiff),
total: wbR3(wb.total), cipItem: wbR3(wb.items.cip), nonNeg: nonNeg,
ok: Math.abs(hookDiff) < 0.01 && Math.abs(wb.identDiff) < 0.01 && Math.abs(wb.wasteCrossDiff) < 0.01
&& Math.abs(dw.identDiff) < 0.01 && Math.abs(dw.wasteCrossDiff) < 0.01 && nonNeg && dCipN > 0 && wb.items.cip > 0};
},
/* B 项探针：月度汇算独立重算——探针侧另起一套求和（归档逐条 + 当日做差）与
* monthAgg50 逐项对账差 = 0；达成率分子分母即台账量本身（产量 = 归档 finished +
* 当日 delta.finished、营收/迟交/能耗同理）；零副作用以生产指纹自证。 */
monthRun: function(){
var fp0 = JSON.stringify({ fin: S.finished, profit: Math.round(totalProfit() * 100) / 100, settled: ORD50.settled, late: ORD50.late});
var a = monthAgg50();
var fin = 0, rev = 0, ordS = 0, ordL = 0, pow = 0, stm = 0;
DAYREP.history.forEach(function(h){
if(!h.data) return;
fin += h.data.finished || 0;
if(h.data.revenue!= null) rev += h.data.revenue;
if(h.data.ordersSettled!= null){ ordS += h.data.ordersSettled; ordL += h.data.ordersLate || 0;}
if(h.data.powerKwh!= null){ pow += h.data.powerKwh; stm += h.data.steamKg || 0;}
});
var td = dayrepDelta();
fin += td.finished; rev += td.rev || 0; ordS += td.ordSettled || 0; ordL += td.ordLate || 0; pow += td.power; stm += td.steam;
var unitE = fin > 0? Math.round(((pow + stm * CONFIG.r50.targets.steamKwhEq) / fin * 1000) * 10) / 10: null;
var diffs = { finished: Math.abs(a.finished - Math.round(fin)), revenue: Math.abs(a.revenue - Math.round(rev * 100) / 100),
settled: Math.abs(a.ordSettled - ordS), late: Math.abs(a.ordLate - ordL),
unitEnergy: (a.unitEnergy === null && unitE === null)? 0: Math.abs((a.unitEnergy || 0) - (unitE || 0))};
var pure = fp0 === JSON.stringify({ fin: S.finished, profit: Math.round(totalProfit() * 100) / 100, settled: ORD50.settled, late: ORD50.late});
var maxDiff = Math.max(diffs.finished, diffs.revenue, diffs.settled, diffs.late, diffs.unitEnergy);
return { diffs: diffs, maxDiff: maxDiff, pure: pure,
finished: a.finished, finishedPct: a.finishedPct, lateRate: a.lateRate, unitEnergy: a.unitEnergy,
panel:!!document.getElementById("mtFin50") &&!!document.getElementById("mtAdvice50"),
ok: maxDiff === 0 && pure &&!!document.getElementById("mtFin50")};
},
/* C 项探针：标准窗复测——shipRun(3, 1)（CONFIG.r50.shipStd，与 R47/R48 同口径）。
* ≥ passPerMin 则定案收口为窗口差异并在此注释标准窗；低于线则按尾态分段归因：
* 暂存尾高 → 码垛/入库 AGV 段；货架尾近满 → 出库 AGV/波次段；两者皆低而均速低
* → 月台叉车/卡车周转段。不改探针口径掩盖真降速。 */
shipStdRun: function(){
var C = CONFIG.r50.shipStd;
var r = window.__r19Probe.shipRun(C.simHours, C.speed);
var cap = r.chainCapacityPerMin, pass = cap >= C.passPerMin;
var bottleneck = null;
if(!pass){
if(r.stageTail >= 3) bottleneck = "码垛/入库 AGV 段（尾暂存 " + r.stageTail + " 托积压）";
else if(r.rackTail >= 80) bottleneck = "出库 AGV/波次段（货架尾 " + r.rackTail + " 位近满、出库跟不上入库）";
else bottleneck = "月台叉车/卡车周转段（暂存 " + r.stageTail + " 托、货架 " + r.rackTail + " 位均未堵而出库均速 " + r.outAvgPerMin + " 托/分偏低）";
}
return { stdWindow: "shipRun(" + C.simHours + ", " + C.speed + ") · 3 仿真小时 · 1× · 30 仿真分钟采样 · 链速 = 相邻采样段出库速率峰值（与 R47/R48 交付口径一致；R49 的 1.41 为 shipRun(3,2) 2× 窗口峰值、口径不同不可比）",
capPerMin: cap, passPerMin: C.passPerMin, pass: pass,
verdict: pass? "收口：标准窗链速 ≥ 1.75，R49 差值系窗口/倍速口径差异": "未达线：真降速，按 bottleneck 分段归因（不改口径）",
bottleneck: bottleneck,
seg: { inTail: r.inTail, outTail: r.outTail, outAvgPerMin: r.outAvgPerMin, rackPeak: r.rackPeak, rackTail: r.rackTail, stageTail: r.stageTail},
whOk: r.wh.ok, ok: pass && r.wh.ok};
}
};
window.__r50Check = function(){
var c49 = window.__r49Check();
var out = {}; Object.keys(c49).forEach(function(k){ out[k] = c49[k];});
out.r50 = window.__r50();
var wb = waterBalance50();
out.r50assert = { configOk:!!(CONFIG.r50 && CONFIG.r50.water.lossRate === 0.02 && CONFIG.r50.targets.monthDays === 30 && CONFIG.r50.shipStd.passPerMin === 1.75),
waterIdent: Math.abs(wb.identDiff) < 0.01, waterCross: Math.abs(wb.wasteCrossDiff) < 0.01,
waterEvents: (ESG.cipM3 || 0) >= 0 && (ESG.coldMin || 0) >= 0 && (ESG.elMin || 0) >= 0,
panel:!!document.getElementById("wbTotal50") &&!!document.getElementById("wbCheck50") &&!!document.getElementById("mtFin50") &&!!document.getElementById("mtProj50"),
month: monthAgg50(),
whOk: window.__whCheck().ok};
out.r50assert.ok = out.r50assert.configOk && out.r50assert.waterIdent && out.r50assert.waterCross && out.r50assert.panel && out.r50assert.whOk;
return out;
};
/* R59：求值期急切首渲已撤——水平衡/月度两节由 renderKpis 懒构建门在激活后同节奏首建（数据侧 waterBalance50/month50Agg 为读时纯派生，无求值期基线可丢） */

