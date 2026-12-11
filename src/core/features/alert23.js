"use strict";
/* ================= [M1] R23 · 告警中心 / 班次目标 / 停机归因 =================
 * 告警中心 alerts23()：以大屏预警 bigAlerts() 为底（故障/原料/健康度/质检整改/
 * 备件耗尽/交期六路，不另算第二套判定），补六路：库龄临期/滞销（ageSummary）、
 * 备件仅剩 1 件、满意度偏低（SAT.value vs CONFIG.r23.satWarnBelow）、下线暂存
 * 钉满（LOGI.stage）、货架已满（WH.stockCases vs SLOTS）、压力测试进行中。
 * 严重（bad）告警经 alertLogTick23 写生产日志：键 = 文本数字归一，同键在
 * alertLogDedupeMin 内只记一次，防每步刷屏。
 * 班次目标 shiftTargetState23()：目标 = nominalCapPerMin(当前产品) × 班长 ×
 * targetUtilization（随产品/开线/班次系数自动核定）；进度按班次实例起点
 * （simMin − pos）对 S.finished 做差，交接换班自动从新班起点重计。
 * 停机归因 DOWN23：downTick23 在 step 顶部按优先级 停电 > 换型 > 故障 > 保养 >
 * CIP > 待料饥饿 把本步 dtMin 计入一桶（互斥、合计 ≤ runMin），换型/停电分支
 * 步同样经过（钩子在分支之前）。日报按 DAYREP.base 快照做差出当日归因。
 * 计时全部走仿真分钟（时间基准总表第 23 项）。重置 downReset23 全清。 */
var DOWN23 = { fault: 0, cip: 0, changeover: 0, maint: 0, outage: 0, starved: 0, runMin: 0 };
var ALERTSEEN23 = {};
var TGT23 = { instStart: null, fin0: 0 };
function alerts23(){
  var out = bigAlerts().map(function(a){ return { cls: a.cls, txt: a.txt }; });
  var sum = ageSummary();
  if(sum.stale > 0) out.push({ cls: "bad", txt: "🔴 滞销库存：" + sum.stale + " 托已耗保质期 75% 以上" + (sum.oldest && sum.oldest.days != null ? "（最老 " + sum.oldest.days.toFixed(1) + " 天）" : "") + "——建议促销出货或减产" });
  else if(sum.warn > 0) out.push({ cls: "warn", txt: "🟠 临期库存：" + sum.warn + " 托已耗保质期过半（FIFO 会优先出这批）" });
  if(SPARES.stock === 1) out.push({ cls: "warn", txt: "⚠ 关键备件仅剩 1 件：建议在调度台补货（¥350/件），避免无备件维修时长 ×2.2 + 紧急采购费" });
  if(typeof SAT !== "undefined" && SAT.value < CONFIG.r23.satWarnBelow) out.push({ cls: "warn", txt: "⚠ 客户满意度偏低：" + Math.round(SAT.value) + " / 100（低于 " + CONFIG.r23.satWarnBelow + "）——新单到达与规模已被压低，先保交期与抽检合格" });
  if(LOGI.stage.length >= CONFIG.r23.stageFullPallets) out.push({ cls: "warn", txt: "⚠ 下线暂存位已满：" + LOGI.stage.length + " 托待入库 AGV 取走（码垛出托快于入库节拍时会钉满）" });
  if(WH.stockCases >= SLOTS.length) out.push({ cls: "bad", txt: "🔴 货架已满：" + WH.stockCases + " / " + SLOTS.length + " 托——无空位时入库受阻，可扩容或加速出库" });
  if(typeof STRESS !== "undefined" && STRESS.active) out.push({ cls: "warn", txt: "🧪 压力测试进行中：「" + STRESS.active.name + "」已 " + Math.round(S.simMin - STRESS.active.triggerMin) + " 分（恢复后自动记入日报）" });
  if(typeof RECALL !== "undefined" && RECALL.active) out.push({ cls: "bad", txt: "🧫 批次召回进行中：「" + RECALL.active.productName + "」批次 #" + RECALL.active.num + " · 在库隔离 " + RECALL.active.inStockSeqs.length + " 托 · 已流出 " + RECALL.active.shipped.length + " 托 · 损失 " + fmtMoney(RECALL.active.loss) + "——隔离托已冻结出库，详抽屉「批次召回」" });   /* R33 */
  if(typeof RAWREC34 !== "undefined" && RAWREC34.active) out.push({ cls: "bad", txt: "🧫 原料召回进行中：原料批 #" + RAWREC34.active.lot + "（" + lotLabel34(RAWREC34.active.lot) + "）· 成品段 " + RAWREC34.active.finishedKeys.length + " 批隔离中 · 在制冻结 " + RAWREC34.active.frozenKeys.length + " 批待检 · 罐存隔离 " + fmt(Math.round(RAWREC34.active.tankQty)) + " 瓶当量——两段损失 " + fmtMoney(RAWREC34.active.lossFinished + RAWREC34.active.lossUpstream) + "，详抽屉「原料批次召回」" });   /* R34 */
  if(typeof EXP4 !== "undefined" && EXP4.building) out.push({ cls: "warn", txt: "🏗 第 4 条灌装线施工中：剩 " + Math.ceil(EXP4.building.leftMin) + " 仿真分钟（新线位不可用，既有三线已重排让位）" });
  if(typeof EXP4 !== "undefined" && EXP4.built && palUtilization23() > 1) out.push({ cls: "warn", txt: "⚠ 码垛机成峰值瓶颈：四线包装下线峰值 " + Math.round(palPeakCasesPerMin()) + " 箱/分 > 码垛额定 " + CONFIG.r14.rateCasesPerMin + " 箱/分（运力比 " + palUtilization23().toFixed(2) + "）——满负荷时货先攒在码垛进料缓冲，暂存钉满会随之而来" });
  /* R24 两路（既有信号：PALUP 施工状态与 PAL 进料积压，均非新造判定）：改造施工中 + 进料缓冲积压 */
  if(typeof PALUP !== "undefined" && PALUP && PALUP.building) out.push({ cls: "warn", txt: "⚙ 码垛机高速化改造中：停机施工剩 " + Math.ceil(PALUP.building.leftMin) + " 仿真分钟 · 进料段积压 " + (PAL.caseQueue + Math.ceil(PAL.bottleBank / CONFIG.r14.bottlesPerCase)) + " 箱（完工后按 " + CONFIG.r24.palletUpgrade.rateAfter + " 箱/分追赶清空）" });
  var palBacklog = PAL.caseQueue + Math.ceil(PAL.bottleBank / CONFIG.r14.bottlesPerCase);
  if(palBacklog >= CONFIG.r14.caseBufferCap) out.push({ cls: "warn", txt: "⚠ 码垛进料积压已达 " + palBacklog + " 箱（进料缓冲 " + CONFIG.r14.caseBufferCap + " 箱已满、余量在瓶账）：码垛段处理不及下线，查码垛机状态与下线暂存" });
  /* R29 两路（既有状态：现金账余额与贷款逾期状态，均非新造判定）：逾期 bad / 现金为负 bad / 资金紧张 warn */
  if(typeof CASH !== "undefined" && CASH){
    var odLoan = CASH.loans.filter(function(l){ return l.status === "overdue"; })[0];
    if(odLoan) out.push({ cls: "bad", txt: "🔴 贷款逾期：第 " + odLoan.id + " 笔未偿 " + fmtMoney(odLoan.principal + odLoan.accrued) + "（本金+利息）——利率 ×" + CONFIG.r29.overdueRateMult + " 计提中、禁新贷，有可用现金自动优先补还" });
    var bal29 = cashBalance29();
    if(bal29 < 0) out.push({ cls: "bad", txt: "🔴 现金为负：" + fmtMoney(bal29) + "——经营已透支（期初 " + fmtMoney(CONFIG.r29.initialCash) + " + 累计利润 + 净借款 + 应付利息），先保交期回款或在调度台贷款周转" });
    else if(bal29 < CONFIG.r29.cashWarnBelow) out.push({ cls: "warn", txt: "⚠ 资金紧张：现金 " + fmtMoney(bal29) + " 已低于警戒线 " + fmtMoney(CONFIG.r29.cashWarnBelow) + "——大额投资/采购前先看现金，可在调度台「资金与贷款」周转" });
  }
  out.forEach(function(a){ a.key = a.txt.replace(/[0-9]+/g, "#"); a.sev = a.cls === "bad" ? 2 : 1; });   /* R24：稳定键（数字归一，与日志去重同键）+ 严重度，供聚合/排序/确认留痕 */
  return out;
}
function alertLogTick23(){
  var list = alerts23();
  for(var i = 0; i < list.length; i++){
    var a = list[i];
    if(a.cls !== "bad") continue;
    var key = a.txt.replace(/[0-9]+/g, "#");
    var last = ALERTSEEN23[key];
    if(last != null && S.simMin - last < CONFIG.r23.alertLogDedupeMin) continue;
    ALERTSEEN23[key] = S.simMin;
    log("🚨 告警中心：" + a.txt, "bad");
  }
}
function shiftTargetState23(){
  var inf = currentShift();
  var instStart = Math.round((S.simMin - inf.pos) * 100) / 100;
  if(TGT23.instStart === null || Math.abs(TGT23.instStart - instStart) > 0.01){ TGT23.instStart = instStart; TGT23.fin0 = S.finished; }
  var target = Math.max(1, Math.round(nominalCapPerMin(product) * inf.len * CONFIG.r23.targetUtilization));
  var done = Math.max(0, S.finished - TGT23.fin0);
  return { shift: inf.name, key: inf.key, target: target, done: Math.round(done), pct: done / target,
           remainMin: Math.round(inf.remain), elapsedMin: Math.round(inf.pos) };
}
function downTick23(dtMin){
  if(!S.running || !(dtMin > 0)) return;
  DOWN23.runMin += dtMin;
  if(typeof STRESS !== "undefined" && STRESS.powerLeft > 0){ DOWN23.outage += dtMin; return; }
  if(S.changeover){ DOWN23.changeover += dtMin; return; }
  var anyFault = stations.some(function(st){ return st.faultLeft > 0; }) || lines.some(function(l){ return l.on && l.faultLeft > 0; });
  if(anyFault){ DOWN23.fault += dtMin; return; }
  var anyMaint = stations.some(function(st){ return (st.maintLeft || 0) > 0; }) || lines.some(function(l){ return l.on && (l.maintLeft || 0) > 0; });
  if(anyMaint){ DOWN23.maint += dtMin; return; }
  if(stations[2].cipLeft > 0){ DOWN23.cip += dtMin; return; }
  var starved = stationStatus(stations[2]).key === STATUS.STARVED || lines.some(function(l){ return l.on && lineStatus(l).key === STATUS.STARVED; });
  if(starved) DOWN23.starved += dtMin;
}
function downTopText(d){
  var items = [["故障", d.fault || 0], ["CIP 清洗", d.cip || 0], ["换型", d.changeover || 0], ["保养", d.maint || 0], ["停电", d.outage || 0], ["待料饥饿", d.starved || 0]]
    .filter(function(x){ return x[1] > 0.05; }).sort(function(a, b){ return b[1] - a[1]; });
  if(!items.length) return "无停机记录";
  return items.map(function(x){ return x[0] + " " + x[1].toFixed(1) + " 分"; }).join(" · ");
}
function downReset23(){
  DOWN23.fault = 0; DOWN23.cip = 0; DOWN23.changeover = 0; DOWN23.maint = 0; DOWN23.outage = 0; DOWN23.starved = 0; DOWN23.runMin = 0;
  ALERTSEEN23 = {}; TGT23.instStart = null; TGT23.fin0 = 0;
}
