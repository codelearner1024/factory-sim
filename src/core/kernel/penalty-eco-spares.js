"use strict";
/* ================= [M1] R12 · 交期罚金 / ECO 节能 / 备件与故障统计 =================
 * 交期：dueOffsetMin(量, 在前量, 产品) = max(下限, ceil((在前量+量) ÷ 名义瓶颈产能 × 富余系数))。
 * 名义瓶颈产能取当前设定下 min(供应, 调配, 杀菌, 灌装合计)，与 bottleneck() 的实测口径
 * 互补（交期要在开工前给出，只能用设定值）。罚金口径 = 每逾期 1 分钟 penaltyPerMinute 元，
 * 订单完成分支 settleOrderDue 一次性结算进 curL().fine（并入 ledgerCost → 总利润同源扣减）。
 * ECO：开关只改 step 的流量电/汽入账系数与 fillRate 上限，不动任何在制量，切换不破守恒；
 * saved* 按反事实累计（毛耗 − 实耗）供日报「ECO 累计节省」行；on/off 两组单瓶电耗分开累计。
 * 备件：SPARES.stock 是唯一库存数；故障统一经 applyFaultStart 领件/判缺货，修复完成
 * （自然修好或抢修）经 faultCleared 记 MTTR；FAULTLOG.runMin 累计运行时长出 MTBF。 */
var ECO = { on:false, savedKwh:0, savedSteamKg:0, savedYuan:0, onPower:0, onFinished:0, offPower:0, offFinished:0 };
/* R26：ESG 子账——废水累计（m³，仅由 chargeUtilities 的 wasteM3 参数从 CIP/换产清洗
 * 水拆分而来）；碳排不另立累计量，一律由 S.powerKwh / S.steamKg × CONFIG.r26.esg
 * 因子派生（esgFromDelta / __r26），与电/汽台账天然同源、不存在第二套碳账。 */
var ESG = { wasteM3: 0, pvGenKwh: 0, cipM3: 0, cipN: 0, coN: 0, coldMin: 0, elMin: 0 };   /* R50：水平衡事件源子账——cipM3/cipN/coN = CIP 与换产清洗的实入账水量与次数（chargeUtilities 废水分支同点累计）；coldMin = 制冷运行分钟（stepR2 冷库启停同点）；elMin = 仿真时长（pvTick47 同点）；分项分摊口径见 CONFIG.r50 */   /* R47：pvGenKwh = 屋面光伏累计发电量（kWh）——估算子账：pvTick47 按装机×日照曲线×保守系数随仿真分钟积分（非实测），碳排改按净外购电量计，口径见 CONFIG.r47 与 esgFromDelta */
var SPARES = { stock: CONFIG.r12.spareInit, used: 0, restocked: 0, emergency: 0 };
var FAULTLOG = { events: 0, repaired: 0, repairSumMin: 0, runMin: 0 };
function mtbfMin(){ return FAULTLOG.events > 0 ? FAULTLOG.runMin / FAULTLOG.events : null; }
function mttrMin(){ return FAULTLOG.repaired > 0 ? FAULTLOG.repairSumMin / FAULTLOG.repaired : null; }
function nominalCapPerMin(p){
  var cf = shiftCapacityFactor();   /* R13：交期名义产能与实线同口径带班次系数（夜班核定更宽松） */
  var fill = Math.max(1, activeLines().length) * S.filler * p.fillFactor * cf;
  var blend = S.tanks * CONFIG.blendPerTank * p.blendFactor * cf;
  var ster = S.sterilize * sterProcOf(p).flowFactor * cf * ((typeof STER2 !== "undefined" && STER2.built) ? 2 : 1);   /* R37：第二灭菌链建成后灭菌名义产能 ×2（双链各按同式计） */
  return Math.max(60, Math.min(S.supply * cf, blend, ster, fill));
}
function dueOffsetMin(target, ahead, p){
  return Math.max(CONFIG.r12.dueMinMinutes, Math.ceil((ahead + target) / nominalCapPerMin(p) * CONFIG.r12.dueSlack));
}
function setCurrentOrderDue(){
  S.orderDueMin = S.simMin + dueOffsetMin(Math.max(0, S.orderTarget - S.orderDone), 0, product);
}
function settleOrderDue(){
  var od = { dueMin: S.orderDueMin, overdueMin: 0, fine: 0 };
  if(S.orderDueMin && S.simMin > S.orderDueMin){
    od.overdueMin = Math.round((S.simMin - S.orderDueMin) * 10) / 10;
    od.fine = Math.round(od.overdueMin * CONFIG.r12.penaltyPerMinute);
    if(od.fine > 0) curL().fine += od.fine;
  }
  return od;
}
/* 故障统一入口（随机故障与场景故障都走这里）：有备件领用 1 件、标准时长；
 * 无备件时长 ×noSpareTimeFactor 且收紧急采购费，多出的时长记 faultMeta.waitLeft，
 * 即维修工在现场等待备件的时长（R11 维修工据此呈等待姿势，见 updateCrewMember）。 */
function applyFaultStart(obj, baseDur, label){
  obj.faults++; FAULTLOG.events++;
  obj.faultStartMin = S.simMin;
  if(SPARES.stock > 0){
    SPARES.stock--; SPARES.used++;
    obj.faultLeft = baseDur;
    obj.faultMeta = { spare: true, waitLeft: 0 };
    log("「" + label + "」突发故障停机，预计 " + Math.ceil(baseDur) + " 分钟修好。关键备件有货：已领用 1 件（余 " + SPARES.stock + " 件），维修工正赶赴现场。点 3D 场景里的设备可抢修。", "bad");
  } else {
    var dur = baseDur * CONFIG.r12.noSpareTimeFactor;
    obj.faultLeft = dur;
    obj.faultMeta = { spare: false, waitLeft: dur - baseDur };
    SPARES.emergency++;
    curL().spare += CONFIG.r12.emergencyFee;
    log("「" + label + "」突发故障停机，但关键备件缺货！已下紧急采购单（费用 ¥" + fmt(CONFIG.r12.emergencyFee) + " 计入当前产品成本台账），备件送达前维修工只能在现场等待——预计总时长 " + Math.ceil(dur) + " 分钟（无备件 ×" + CONFIG.r12.noSpareTimeFactor + "）。请在调度台及时补备件。", "bad");
  }
}
function faultCleared(obj){
  if(obj.faultStartMin != null && obj.faultStartMin !== undefined){
    FAULTLOG.repaired++;
    FAULTLOG.repairSumMin += Math.max(0, S.simMin - obj.faultStartMin);
    obj.faultStartMin = null;
  }
  obj.faultMeta = null;
  var he15 = healthOf(obj);   /* R15：故障修复只把健康度恢复到 repairHealth（不保养会再次预警，闭环在此收口） */
  if(he15){ he15.health = Math.max(he15.health, CONFIG.r15.repairHealth); he15.warned = he15.health <= CONFIG.r15.warnThreshold; he15.lastRepairMin = S.simMin; }   /* R54：上次维修时刻入档 */
}
function restockSpare(){
  if(SPARES.stock >= CONFIG.r12.spareMax){ log("备件库存已达上限 " + CONFIG.r12.spareMax + " 件，不必再补。"); return; }
  SPARES.stock++; SPARES.restocked++;
  curL().spare += CONFIG.r12.sparePrice;
  log("备件补货：关键备件 +1 件（现库存 " + SPARES.stock + " 件），采购费 ¥" + fmt(CONFIG.r12.sparePrice) + " 已计入当前产品成本台账。", "good");
}
window.__r12 = function(){
  return {
    eco: { on: ECO.on, savedKwh: ECO.savedKwh, savedSteamKg: ECO.savedSteamKg, savedYuan: ECO.savedYuan,
           perBottleOn: ECO.onFinished > 0 ? ECO.onPower / ECO.onFinished : null,
           perBottleOff: ECO.offFinished > 0 ? ECO.offPower / ECO.offFinished : null },
    spares: { stock: SPARES.stock, used: SPARES.used, restocked: SPARES.restocked, emergency: SPARES.emergency },
    faults: { events: FAULTLOG.events, repaired: FAULTLOG.repaired, mtbf: mtbfMin(), mttr: mttrMin() },
    orderDueMin: S.orderDueMin, totalFine: totalFine(), totalSpareCost: totalSpareCost()
  };
};
