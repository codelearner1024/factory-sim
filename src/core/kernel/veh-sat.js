"use strict";
/* ================= [M1] R18 · 高倍速物流补偿（VEH）+ 客户满意度与声誉回路（SAT） =================
 * VEH：R17 诚实边界的收口——AGV/叉车原本按真实秒运行、产量按仿真倍速放大，≥2× 持续
 * 运行时车辆节拍相对产量缩水、暂存必再封顶。本轮补偿：倍速 >1 时车辆更新步长
 * dt × vehComp()，comp = min(S.speed, CONFIG.r18.vehCompCap=2.2)（探针可经
 * VEH.compEnabled=false 关补偿做同轮对照）。码垛机走仿真时钟本已同步，仅额定速率
 * 小幅联动（palCompCap=1.35，stepPalletizer 内）。人员不补偿（行走是真实秒口径的
 * 展示层，且不经手托盘节拍）。补偿不是免费的：车辆忙碌（AGV 有任务 / 叉车位移中）
 * 按 CONFIG.r18.vehPowerKw 平均功率 × 补偿后时长累计电量，经 chargeUtilities 唯一
 * 入口计入当前产品电耗台账（VEH.totalKwh 会话累计，抽屉物流区可见）。
 * 诚实边界（R18 口径，已被 R21 取代）：倍速 ≤2.2 时车辆节拍与产量同速；R18 时 4× 补偿
 * 封顶 2.2、残余失配 ≈1.8×。R21 起改分段曲线（见 CONFIG.r21 与 vehComp）：4× 时 comp=3.2、
 * 残余失配降为 1.25×（仍存在，持续 4× 暂存仍会缓涨）；外加任何倍速下货架总货位有限，
 * 货架满后暂存钉满是仓储容量问题而非节拍问题（先到先出+发货波次会腾位，波次一到即回落）。
 * SAT：满意度（0–100）= 100×(0.62×近 12 单按时率 + 0.38×近 40 次抽检合格率) − 罚金
 * 拖累，全部由既有事件点同源写入滚动窗（结单 settleOrderDue 结果 / stepQC 结果 /
 * 罚金发生时刻），satRecompute 纯函数复算、无第二套账。影响面只走既有订单入口：
 * satTickArrivals 在 step 末尾按满意度调制的间隔生成客户新单，entry 与手动入队
 * 同构（dueOffsetMin 核定交期）、进同一 ORDERQ、由 advanceOrderQueue 接单；满意度
 * 高 → 间隔系数小（来单密）、规模系数大；低则反之。当日统计 SAT.day 在事件点按
 * 复算前后差归因（逾期/抽检/罚金三桶），日报一行同源（satDayText）。 */
var VEH = { compEnabled: true, compMode: "r21", totalKwh: 0, kwhPending: 0, surchargeKwh: 0 };
function vehComp(){
  if(!VEH.compEnabled || S.speed <= 1) return 1;
  if(VEH.compMode === "r18") return Math.min(S.speed, CONFIG.r18.vehCompCap);   /* R21 探针对照：R18 旧上限口径 */
  var C = CONFIG.r21;   /* R21 分段曲线：≤compLinearTo 线性同步（与 R18 逐值一致）；其上线性放大到 compCurveMax */
  if(S.speed <= C.compLinearTo) return S.speed;
  var t = Math.min(1, (S.speed - C.compLinearTo) / (C.compCurveTopSpeed - C.compLinearTo));
  return C.compLinearTo + t * (C.compCurveMax - C.compLinearTo);
}
function vehSurchargeFactor(){   /* R21：高速放大系数 A = 实际补偿 ÷ 同倍速线性同步补偿（倍速 ≤2.2 时恒 1、无附加） */
  if(!VEH.compEnabled || S.speed <= 1) return 1;
  return vehComp() / Math.min(S.speed, CONFIG.r21.compLinearTo);
}
/* R18 时钟重挂（A 项核心）：R17 及以前车辆按真实秒推进、产量按仿真分钟推进——
 * 1 真实秒 = 0.55 仿真分钟 = 33 仿真秒，车辆相对产量慢 33 倍，这才是暂存钉满的
 * 总根源（R18 诊断实测：需求 1.59 托/仿真分钟 vs 车队 0.12 托/仿真分钟）。
 * vehTimeFactor = 车辆步长对真实 dt 的倍率：运行中 = 33 × vehComp()——倍速 1 时
 * 车辆与产量同挂仿真时钟（33 仿真秒/真实秒）；倍速 2 时 ×66 仍同速；倍速 4 时
 * R21 分段曲线 comp=3.2（×105.6），残余失配 4/3.2 = 1.25×（R18 旧上限 2.2/1.8× 已取代，
 * 探针可切 VEH.compMode="r18" 对照）。补偿关闭（探针对照）或暂停时回真实秒口径
 * （= R17 及以前行为）。 */
function vehTimeFactor(){
  if(!S.running || !VEH.compEnabled) return 1;
  return CONFIG.simMinutesPerRealSecond * 60 * vehComp();
}
function palComp(){ return (S.speed > 1) ? Math.min(S.speed, CONFIG.r21.palCompCap) : 1; }   /* R21：码垛联动上限 1.35 → 1.5 */
window.__vehComp = vehComp;
var SAT = {
  value: 85,
  orderOutcomes: CONFIG.r18.sat.priorOnTime.slice(),
  qcOutcomes: CONFIG.r18.sat.priorQc.slice(),
  fine24: [], recall24: [], arrivals: [], nextArrivalMin: null,   /* R33：recall24 = 召回事件窗（{t, pts}），与 fine24 同窗同衰减口径 */
  day: null, dayStartVal: 85, accV: 0, accN: 0
};
function satAvg(a){ return a.length ? a.reduce(function(x, y){ return x + y; }, 0) / a.length : 0; }
function satFineDrag(){
  var C = CONFIG.r18.sat, sum = 0;
  SAT.fine24 = SAT.fine24.filter(function(f){ return S.simMin - f.t <= C.fineWindowMin; });
  SAT.fine24.forEach(function(f){ sum += f.amt; });
  return Math.min(C.fineDragCap, sum * C.fineDragPerYuan);
}
function satRecallDrag(){   /* R33：召回事件拖累——窗内每次召回扣 CONFIG.r33.recallSatPoints 点、封顶 recallSatCap，随窗滑出自动恢复（与罚金拖累并列的第三个拖累项） */
  var C = CONFIG.r33, sum = 0;
  SAT.recall24 = (SAT.recall24 || []).filter(function(f){ return S.simMin - f.t <= C.recallSatWindowMin; });
  SAT.recall24.forEach(function(f){ sum += f.pts; });
  return Math.min(C.recallSatCap, sum);
}
function satRecompute(){
  var C = CONFIG.r18.sat;
  var v = 100 * (C.wOnTime * satAvg(SAT.orderOutcomes) + C.wQc * satAvg(SAT.qcOutcomes)) - satFineDrag() - satRecallDrag();
  SAT.value = Math.max(0, Math.min(100, Math.round(v * 10) / 10));
  return SAT.value;
}
function satDayReset(){
  SAT.day = { lateN: 0, lateDelta: 0, onTimeN: 0, onTimeDelta: 0, qcFailN: 0, qcMargDelta: 0, qcDelta: 0, fineDelta: 0, recallN: 0, recallDelta: 0 };
  SAT.dayStartVal = SAT.value; SAT.accV = 0; SAT.accN = 0;
}
satDayReset(); satRecompute(); SAT.dayStartVal = SAT.value;
function satEvent(kind, mutate){
  var before = SAT.value;
  mutate();
  satRecompute();
  var d = SAT.value - before;
  if(!SAT.day) return;
  if(kind === "late"){ SAT.day.lateN++; SAT.day.lateDelta += d; }
  else if(kind === "onTime"){ SAT.day.onTimeN++; SAT.day.onTimeDelta += d; }
  else if(kind === "qcFail"){ SAT.day.qcFailN++; SAT.day.qcDelta += d; }
  else if(kind === "qcMarginal"){ SAT.day.qcMargDelta += d; }
  else if(kind === "qcPass"){ SAT.day.qcDelta += d; }
  else if(kind === "fine"){ SAT.day.fineDelta += d; }
  else if(kind === "recall"){ SAT.day.recallN = (SAT.day.recallN || 0) + 1; SAT.day.recallDelta = (SAT.day.recallDelta || 0) + d; }   /* R33：召回事件当日归因 */
}
/* R26：产品组合建议状态——MIXSTAT = 分产品订单结算统计（与 SAT 同一事件点
 * satOnOrderSettled 记账：orders / onTime，是建议里「满意度贡献」的真实来源，
 * 不另设第二套满意度）；MIX.defaultPid = 采纳后的一次性默认下单产品（入队消费）。 */
var MIX = { defaultPid: null };
var MIXSTAT = {}; PRODUCTS.forEach(function(p){ MIXSTAT[p.id] = { orders: 0, onTime: 0 }; });
/* R50：月度迟交率的事件源——已结算单 / 迟交单计数，与 SAT/MIXSTAT 在同一结算事件点
 * satOnOrderSettled 记账（不另立第二套订单统计）；随 dayrep 快照/归档汇入月度口径。 */
var ORD50 = { settled: 0, late: 0 };
function satOnOrderSettled(od){
  if(!od) return;
  taskMark30("order1");   /* R30：新手任务「完成第一单」挂订单结算事件（幂等，只记首次） */
  ORD50.settled++; if(od.overdueMin > 0) ORD50.late++;   /* R50：月度迟交率分子分母（与 SAT/MIXSTAT 同一事件点） */
  if(typeof ord63RecordSettled === "function") ord63RecordSettled(od);   /* R63：结算台账在同一事件点落账（产品/单量取结算时点口径，与 MIXSTAT 归属同点同义） */
  if(typeof fn68OnSettle68 === "function") fn68OnSettle68(od);   /* R68：履约漏斗「已完工」段在同一结算事件点落账 */
  var ms26 = MIXSTAT[product.id]; if(ms26){ ms26.orders++; if(!(od.overdueMin > 0)) ms26.onTime++; }   /* R26：分产品按时交付（组合建议满意度分量） */
  if(od.overdueMin > 0){
    satEvent("late", function(){
      SAT.orderOutcomes.push(0);
      while(SAT.orderOutcomes.length > CONFIG.r18.sat.orderWindow) SAT.orderOutcomes.shift();
    });
    if(od.fine > 0) satEvent("fine", function(){ SAT.fine24.push({ t: S.simMin, amt: od.fine }); });
  } else {
    satEvent("onTime", function(){
      SAT.orderOutcomes.push(1);
      while(SAT.orderOutcomes.length > CONFIG.r18.sat.orderWindow) SAT.orderOutcomes.shift();
    });
  }
}
function satOnQc(result){
  var v = result === "pass" ? 1 : (result === "marginal" ? 0.5 : 0);
  satEvent(result === "fail" ? "qcFail" : (result === "marginal" ? "qcMarginal" : "qcPass"), function(){
    SAT.qcOutcomes.push(v);
    while(SAT.qcOutcomes.length > CONFIG.r18.sat.qcWindow) SAT.qcOutcomes.shift();
  });
}
function satIntervalFactor(){ return Math.max(0.45, Math.min(1.5, 1.5 - 0.0105 * SAT.value)); }
function satSizeFactor(){ return Math.max(0.6, Math.min(1.25, 0.62 + 0.0058 * SAT.value)); }
function satArrivalInterval(){
  var fSat = satIntervalFactor(), fP = 1, fS = 1;
  var iv = CONFIG.r18.sat.arrivalBaseMin * fSat * (0.75 + Math.random() * 0.5);
  if(typeof PROMO !== "undefined" && PROMO.active){ iv *= CONFIG.r21.promo.intervalFactor; fP = CONFIG.r21.promo.intervalFactor; }
  if(typeof STRESS !== "undefined" && STRESS.surgeUntil > S.simMin){ iv *= CONFIG.r22.stress.surgeIntervalFactor; fS = CONFIG.r22.stress.surgeIntervalFactor; }
  var fSe = 1 / seasonInfo29(S.simMin).demand;   /* R29：季节需求调制间隔（旺季需求高 → 间隔短、到达密），与满意度/促销/爆单并存相乘 */
  iv *= fSe;
  if(typeof SEASON29 !== "undefined") SEASON29.lastIntervalFactors = { sat: Math.round(fSat * 1000) / 1000, promo: fP, surge: fS, season: Math.round(fSe * 1000) / 1000 };
  return iv;
}   /* R21：促销期客户单到达间隔缩短（到达率提升，满意度因子并存相乘）；R22：爆单演练间隔再缩短（同为并存相乘） */
function satTickArrivals(){
  if(SAT.nextArrivalMin === null){ SAT.nextArrivalMin = S.simMin + satArrivalInterval(); return; }
  if(!S.running || S.simMin < SAT.nextArrivalMin) return;
  SAT.nextArrivalMin = S.simMin + satArrivalInterval();
  if(ORDERQ.length >= CONFIG.r18.sat.queueCap) return;   /* 队列已满：本期客户单不入队（不堆积），下个间隔再来 */
  var C = CONFIG.r18.sat;
  var p = PRODUCTS[Math.floor(Math.random() * PRODUCTS.length)];
  var promoPick21 = (typeof PROMO !== "undefined" && PROMO.active && Math.random() < CONFIG.r21.promo.productShare) ? prodById(PROMO.active.pid) : null;
  if(promoPick21) p = promoPick21;   /* R21：促销期选品向促销产品倾斜 */
  var size = Math.round((C.sizeMin + Math.random() * (C.sizeMax - C.sizeMin)) * satSizeFactor() / 100) * 100;
  if(promoPick21) size = Math.round(size * CONFIG.r21.promo.sizeFactor / 100) * 100;   /* R21：促销产品单规模放大 */
  var surge22 = (typeof STRESS !== "undefined" && STRESS.surgeUntil > S.simMin);
  if(surge22) size = Math.round(size * CONFIG.r22.stress.surgeSizeFactor / 100) * 100;   /* R22：爆单演练单规模翻倍 */
  var se29 = seasonInfo29(S.simMin);
  size = Math.round(size * se29.demand / 100) * 100;   /* R29：季节需求调制规模（旺季单更大、淡季单更小），四路因子叠乘明细记 SEASON29 */
  if(typeof SEASON29 !== "undefined"){
    SEASON29.lastSizeFactors = { sat: Math.round(satSizeFactor() * 1000) / 1000, promo: promoPick21 ? CONFIG.r21.promo.sizeFactor : 1, surge: surge22 ? CONFIG.r22.stress.surgeSizeFactor : 1, season: Math.round(se29.demand * 1000) / 1000 };
    SEASON29.lastArrival = { t: Math.round(S.simMin), pid: p.id, target: size, season: se29.name, demand: Math.round(se29.demand * 1000) / 1000 };
  }
  var ahead = Math.max(0, S.orderTarget - S.orderDone) + ORDERQ.reduce(function(a, q){ return a + q.target; }, 0);
  var entry = { pid: p.id, target: size, dueMin: S.simMin + dueOffsetMin(size, ahead, p), auto: true, promo: !!promoPick21, surge: surge22 };   /* R22：爆单来源标记 */
  if(promoPick21) PROMO.arrivals++;
  entry.fn68seq = (typeof fn68OnArrival68 === "function") ? fn68OnArrival68(entry) : null;   /* R68：履约漏斗「到达」段与到达台账同点落账 */
  ORDERQ.push(entry);
  SAT.arrivals.push({ t: Math.round(S.simMin), pid: p.id, target: size, sat: SAT.value });
  if(typeof fc55Record === "function") fc55Record(p.id, size);   /* R55：到达台账按 simMin 日界落账（与 SAT.arrivals 同点同源，供需求预测与逐日回测） */
  log("📨 客户新单到达：「" + p.full + "」目标 " + fmt(size) + " 瓶，交期 " + fmtSimClock(entry.dueMin) + " 前（满意度 " + Math.round(SAT.value) + " · 到达间隔 ×" + satIntervalFactor().toFixed(2) + " · 规模 ×" + satSizeFactor().toFixed(2) + " · 季节 " + se29.name + "需求 ×" + se29.demand.toFixed(2) + "）。已入订单队列。", "good");
  renderOrderQueue();
  if(S.orderDoneLogged && !S.changeover && !S.reservation) advanceOrderQueue();   /* 当前单已结清且队列曾空：直接接上（与完成分支同一接单入口） */
}
function satDayText(){
  var avg = SAT.accN > 0 ? (SAT.accV / SAT.accN) : SAT.value;
  var d = SAT.day || { lateN: 0, lateDelta: 0, onTimeN: 0, onTimeDelta: 0, qcFailN: 0, qcDelta: 0, fineDelta: 0 };
  var reasons = [];
  if(d.lateN > 0) reasons.push("逾期结单 " + d.lateN + " 单 " + d.lateDelta.toFixed(1));
  if(d.fineDelta !== 0) reasons.push("延误罚金拖累 " + d.fineDelta.toFixed(1));
  if(d.qcFailN > 0) reasons.push("抽检不合格 " + d.qcFailN + " 次 " + d.qcDelta.toFixed(1));
  if((d.recallN || 0) > 0) reasons.push("批次召回 " + d.recallN + " 次 " + (d.recallDelta || 0).toFixed(1));   /* R33 */
  if(d.onTimeN > 0) reasons.push("按时结单 " + d.onTimeN + " 单 " + (d.onTimeDelta >= 0 ? "+" : "") + d.onTimeDelta.toFixed(1));
  return "当日均值 " + avg.toFixed(1) + " · 当前 " + Math.round(SAT.value) + "（日初 " + Math.round(SAT.dayStartVal) + "）" + (reasons.length ? " · 变化归因：" + reasons.join(" · ") : " · 当日暂无结单/抽检事件");
}
window.__sat = function(){
  return { value: SAT.value, onTimeRate: Math.round(satAvg(SAT.orderOutcomes) * 1000) / 1000, qcRate: Math.round(satAvg(SAT.qcOutcomes) * 1000) / 1000,
           fineDrag: Math.round(satFineDrag() * 10) / 10, recallDrag: Math.round(satRecallDrag() * 10) / 10, intervalFactor: Math.round(satIntervalFactor() * 100) / 100, sizeFactor: Math.round(satSizeFactor() * 100) / 100,
           arrivals: SAT.arrivals.length, queueLen: ORDERQ.length, dayText: satDayText() };
};
var SHIP = { active: false, loadCases: 0, targetCases: 0, loadAcc: 0, trips: 0, nextWaveAt: CONFIG.r2.shipWaveOrderStep };
