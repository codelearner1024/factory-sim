"use strict";
/* ================= R17 · 大屏总览模式（BIG） =================
 * 入口 = 控制台 #bigBtn。enterBigScreen：停巡游（大屏环视与导览共用曲线但互斥）、
 * 清飞行目标与拖动惯性、body 加 .big-mode（CSS 隐藏全部面板，见样式节）——面板自身
 * 的显隐状态（R6 独立隐藏 / UIPREFS / 抽屉 .show）一律不写，退出去掉类即原样恢复。
 * 环视：BIG.t 在 updateCamera 里经 bigOrbitStep 按 orbitSecondsPerLoop 匀速推进，
 * 沿 tourCurvePos/Tgt 取机位，无解说停留、无站点吸附；曲线未建时先 buildTour()。
 * 退出：点任意处（document 捕获级 click，开启那一次点击在捕获阶段 BIG.on 尚 false、
 * 不会自退）或 Esc。生产不暂停：loop 的 step 与大屏无关，照常推进。
 * KPI 带 renderBigBand 与 renderKpis 同节奏被调用，六格全部直读主台账同一批状态量
 * （product / S.finished / oee() / totalProfit() / WH.stockCases / S.orderTarget ·
 * orderDone · orderDueMin / ORDERQ），不另算第二套数；预警行 bigAlerts() 同源汇总
 * 故障（stationStatus/lineStatus 的 faultLeft）/ 换型 / 原料（rawAlertState）/ 健康度
 * （pmLowest vs CONFIG.r15 阈值）/ 质检整改（QC.penaltyLeft）/ 备件耗尽 / 交期
 * （当前单与队列单，阈值 CONFIG.r17.bigScreen.warnDueMinutes 与 CONFIG.r12）。 */
var BIG = { on: false, t: 0, alerts: [] };
function bigOrbitStep(dt){
  BIG.t = (BIG.t + dt / CONFIG.r17.bigScreen.orbitSecondsPerLoop) % 1;
  tourCurvePos.getPointAt(BIG.t, desiredPos);
  tourCurveTgt.getPointAt(BIG.t, desiredTgt);
}
function bigAlerts(){
  var out = [];
  stations.forEach(function(st){ if(st.faultLeft > 0) out.push({ cls: "bad", txt: "🔴 故障停机：" + st.name + " · 约 " + Math.ceil(st.faultLeft) + " 分" }); });
  lines.forEach(function(l){ if(l.on && l.faultLeft > 0) out.push({ cls: "bad", txt: "🔴 故障停机：" + l.name + " 灌装机 · 约 " + Math.ceil(l.faultLeft) + " 分" }); });
  if(S.changeover) out.push({ cls: "warn", txt: "🔧 换型中：" + S.changeover.fromName + " → " + S.changeover.to.name + " · 剩余 " + Math.ceil(S.changeover.left) + " 分" });
  var ra = rawAlertState();
  if(ra === "stockout") out.push({ cls: "bad", txt: "⛔ 原料断料：罐区已见底，进料停线" + (RAW.tanker === "ordered" ? "（罐车约 " + Math.ceil(RAW.tankerLeft) + " 分到场）" : "") });
  else if(ra === "critical") out.push({ cls: "bad", txt: "🔴 原料告急：液位 " + Math.round(RAW.level * 100) + "% 已跌破红线 " + Math.round(CONFIG.r13.raw.criticalFrac * 100) + "%" });
  else if(ra === "warn") out.push({ cls: "warn", txt: "⚠ 原料预警：液位 " + Math.round(RAW.level * 100) + "% · 预计耗尽 " + rawEtaText() });
  var low = (typeof pmLowest === "function") ? pmLowest() : null;
  if(low && low.health <= CONFIG.r15.warnThreshold) out.push({ cls: low.health <= CONFIG.r15.faultThreshold + 4 ? "bad" : "warn", txt: "⚠ 健康度预警：「" + low.name + "」" + Math.round(low.health) + " 分" + (low.health <= CONFIG.r15.faultThreshold ? "（已达劣化线，将故障停机）" : "（预警线 " + CONFIG.r15.warnThreshold + "，建议保养）") });
  if(QC.penaltyLeft > 0) out.push({ cls: "warn", txt: "⚠ 质检整改期：最近抽检「" + QC.lastResult + "」· 有效良品率 " + (effQuality() * 100).toFixed(1) + "%（剩 " + Math.ceil(QC.penaltyLeft) + " 分）" });
  if(SPARES.stock === 0) out.push({ cls: "warn", txt: "⚠ 关键备件已耗尽：下次故障将走紧急采购（时长 ×" + CONFIG.r12.noSpareTimeFactor + " + ¥" + fmt(CONFIG.r12.emergencyFee) + "）" });
  if(S.orderDueMin && !S.orderDoneLogged){
    var left = S.orderDueMin - S.simMin;
    if(left < 0) out.push({ cls: "bad", txt: "🔴 当前订单已逾期 " + Math.ceil(-left) + " 分 · 罚金按 ¥" + CONFIG.r12.penaltyPerMinute + "/分累积中" });
    else if(left < CONFIG.r17.bigScreen.warnDueMinutes) out.push({ cls: "warn", txt: "⚠ 当前订单交期临近：剩 " + Math.ceil(left) + " 分（" + fmtSimClock(S.orderDueMin) + " 前）" });
  }
  ORDERQ.forEach(function(q, i){
    var l2 = q.dueMin - S.simMin;
    if(l2 < 0) out.push({ cls: "bad", txt: "🔴 队列第 " + (i + 1) + " 单（" + prodById(q.pid).name + "）已逾期 " + Math.ceil(-l2) + " 分" });
  });
  return out;
}
function renderBigBand(){
  if(!BIG.on) return;
  $("bbProduct").textContent = product.name;
  $("bbTotal").textContent = fmt(S.finished);
  var o = oee();
  $("bbOee").textContent = o === null ? "—" : Math.round(o * 100) + "%";
  var pf = totalProfit();
  var pfEl = $("bbProfit");
  pfEl.textContent = fmtMoney(pf);
  pfEl.className = "v mono" + (pf < 0 ? " bad" : "");
  $("bbStock").textContent = fmt(WH.stockCases);
  var ord = fmt(S.orderDone) + " / " + fmt(S.orderTarget) + " 瓶";
  if(S.orderDueMin) ord += " · 交期 " + fmtSimClock(S.orderDueMin) + (S.simMin > S.orderDueMin && !S.orderDoneLogged ? " · 已逾期" : " · 剩 " + Math.max(0, Math.round(S.orderDueMin - S.simMin)) + " 分");
  if(ORDERQ.length) ord += " · 队列 " + ORDERQ.length + " 单";
  $("bbOrder").textContent = ord;
  var satEl18 = $("bbSat");   /* R18：满意度进大屏带（与调度台/日报同源 SAT.value） */
  if(satEl18){ satEl18.textContent = Math.round(SAT.value) + " / 100"; satEl18.className = "v mono" + (SAT.value < 55 ? " bad" : ""); }
  /* R58：大屏第二行三卡——与 R57 驾驶舱同纪律，只读源台账同一函数、只搬运不重算（big58 与驾驶舱/源节同路） */
  if(typeof big58 === "function"){
    var b58 = big58();
    var o58 = $("bbOee58"); if(o58) o58.textContent = b58.oee.map(function(x){ return x.line + " " + (x.oee == null ? "—" : (x.oee * 100).toFixed(1) + "%"); }).join(" · ");
    var a58 = $("bbAlm58"); if(a58){ a58.textContent = b58.critUnacked + " 条"; a58.className = "v mid mono" + (b58.critUnacked > 0 ? " bad" : ""); }
    var f58 = $("bbFc58"); if(f58) f58.textContent = "第 " + (b58.fcDay + 1) + " 天约 " + b58.fcOrders + " 单 / " + fmt(b58.fcBottles) + " 瓶";
  }
  BIG.alerts = bigAlerts();
  var box = $("bbAlert");
  if(BIG.alerts.length){
    var hasBad = false;
    BIG.alerts.forEach(function(a){ if(a.cls === "bad") hasBad = true; });
    box.className = "bb-alert show " + (hasBad ? "bad" : "warn");
    box.textContent = BIG.alerts.map(function(a){ return a.txt; }).join("　·　");
  } else {
    box.className = "bb-alert";
    box.textContent = "";
  }
}
function enterBigScreen(){
  if(BIG.on) return;
  taskMark30("big");   /* R30：新手任务「打开一次大屏」挂大屏进入事件 */
  if(touring) stopTour();
  camGoal = null; camVelTh = 0; camVelPh = 0; moveDir = 0;
  if(!tourCurvePos) buildTour();
  BIG.on = true; BIG.t = tourT || 0;
  document.body.classList.add("big-mode");
  var b = $("bigBtn");
  if(b){ b.classList.add("on"); b.setAttribute("aria-pressed", "true"); b.textContent = "🖥 大屏模式：开"; }
  renderBigBand();
  log("大屏总览模式开启：全部操作面板已隐藏，顶部 KPI 带（当前产品 / 产量 / OEE / 利润 / 库存 / 在制订单与交期）与主台账同源，故障与预警会在带内醒目提示；镜头沿巡游轨迹低速环视。点任意处或按 Esc 退出，生产不暂停。", "good");
}
function exitBigScreen(){
  if(!BIG.on) return;
  BIG.on = false;
  document.body.classList.remove("big-mode");
  var b = $("bigBtn");
  if(b){ b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); b.textContent = "🖥 大屏模式"; }
}
$("bigBtn").addEventListener("click", function(){ if(BIG.on) exitBigScreen(); else enterBigScreen(); });
document.addEventListener("click", function(){ if(BIG.on) exitBigScreen(); }, true);
addEventListener("keydown", function(e){ if(e.key === "Escape" && BIG.on) exitBigScreen(); });
window.__bigScreen = function(){ return { on: BIG.on, orbitT: Math.round(BIG.t * 10000) / 10000, alerts: BIG.alerts,
  kpi: BIG.on ? { product: $("bbProduct").textContent, total: $("bbTotal").textContent, oee: $("bbOee").textContent,
                  profit: $("bbProfit").textContent, stock: $("bbStock").textContent, order: $("bbOrder").textContent,
                  oee58: ($("bbOee58") || {}).textContent, alm58: ($("bbAlm58") || {}).textContent, fc58: ($("bbFc58") || {}).textContent } : null }; };
window.__setBigScreen = function(on){ if(on) enterBigScreen(); else exitBigScreen(); return window.__bigScreen(); };
