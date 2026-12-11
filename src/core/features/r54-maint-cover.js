"use strict";
/* ================= R54 · 预测维护计划（TPM） + 原料覆盖天数预测 =================
 * 【A 项 · 保养计划】数据全部挂 R15 既有 HEALTH 条目：runMin 在 stepPM 与健康衰减
 * 同点累计（有负荷运行才计）、lastMaintMin 在 pmOnMaintDone 完成事件点写、
 * lastRepairMin 在 faultCleared 事件点写、plannedMin 只由本节「采纳」写（保养完成
 * 时 pmOnMaintDone 自动清除）。maintPlan54 为读数时纯派生：应保养时点 =
 * min(上次保养/建账 + CONFIG.r54.maintIntervalMin, 现时 + (健康 − 预警线) ÷
 * (decayPerMin × (0.35 + nominalUtil)))——公式与参数在抽屉节内明示、探针按同式
 * 独立重算差 = 0。建议窗口 = 下一个谷电段（CONFIG.r33.touValleyHours）+ 该线无
 * 临期订单（CONFIG.r12.dueWarnMinutes 内无本线产品当前/队列订单；工位按全厂口径）。
 * 采纳（planAdopt54）只写 plannedMin + 一条日志：不停机、不改 maintLeft/faultLeft、
 * 不动健康度与任何台账——与 R38 排产建议同纪律，探针以生产指纹前后相等自证。
 * 【B 项 · 覆盖天数】COVER54.cum 在 stepR2 扣罐同点（与 rawLotDrain34 同事件）
 * 累计领料量，samples 按 coverSampleMin 采样成环（保留窗口外一条基线样本）；
 * 日均消耗 = (cum − 基线样本 cum) ÷ 样本跨度天数（跨度 < coverMinSpanMin 时不可靠、
 * 读数标「数据积累中」）；覆盖天数 = 罐存瓶当量 ÷ 日均；预计断料 = 现时 + 覆盖
 * 天数；最晚下单 = 断料 − supLeadEff35(现行供应商)。低于安全线标红，告警状态
 * 直接读 rawAlertState（与安全库存告警同源，不另建第二套）。cover54 纯读数。
 * 计时走仿真分钟（时间基准总表第 52 项）。 */
var COVER54 = { cum: 0, samples: [], lastSampleMin: null, bornMin: null };
function cover54Ensure(){
  if(COVER54.bornMin != null) return;
  COVER54.bornMin = S.simMin;
  COVER54.samples = [{ atMin: Math.round(S.simMin * 100) / 100, cum: 0 }];
  COVER54.lastSampleMin = S.simMin;
}
function coverTick54(qty){
  cover54Ensure();
  COVER54.cum += qty;
  if(S.simMin - COVER54.lastSampleMin >= CONFIG.r54.coverSampleMin){
    COVER54.samples.push({ atMin: Math.round(S.simMin * 100) / 100, cum: Math.round(COVER54.cum * 100) / 100 });
    COVER54.lastSampleMin = S.simMin;
    var cut = S.simMin - CONFIG.r54.coverWindowMin;
    while(COVER54.samples.length > 2 && COVER54.samples[1].atMin <= cut) COVER54.samples.shift();   /* 只留窗口外一条基线样本 */
  }
}
function cover54Reset54(){ COVER54.cum = 0; COVER54.samples = []; COVER54.lastSampleMin = null; COVER54.bornMin = null; __cover54Sig = ""; cover54Ensure(); }
function cover54(){
  cover54Ensure();
  var now = S.simMin;
  var base = COVER54.samples[0] || { atMin: now, cum: COVER54.cum };
  var spanMin = now - base.atMin;
  var consumed = COVER54.cum - base.cum;
  var dailyAvg = spanMin >= CONFIG.r54.coverMinSpanMin ? consumed / (spanMin / 1440) : null;
  var stock = RAW.level * CONFIG.r2.rawTankBottlesPerFull;
  var days = (dailyAvg != null && dailyAvg > 0) ? stock / dailyAvg : null;
  var outMin = days != null ? now + days * 1440 : null;
  var lead = (typeof supLeadEff35 === "function") ? supLeadEff35(SUP35.sel) : CONFIG.r13.raw.leadMinutes;
  return { nowMin: Math.round(now * 100) / 100, level: Math.round(RAW.level * 10000) / 10000, stockBottles: Math.round(stock),
           spanMin: Math.round(spanMin * 10) / 10, consumedBottles: Math.round(consumed), dailyAvg: dailyAvg == null ? null : Math.round(dailyAvg),
           coverageDays: days == null ? null : Math.round(days * 100) / 100, stockOutMin: outMin == null ? null : Math.round(outMin * 10) / 10,
           supplier: SUP35.sel, leadEffMin: lead, latestOrderMin: outMin == null ? null : Math.round((outMin - lead) * 10) / 10,
           alert: rawAlertState(), belowSafety: RAW.level < CONFIG.r13.raw.safetyFrac, safetyFrac: CONFIG.r13.raw.safetyFrac,
           samples: COVER54.samples.length, cumBottles: Math.round(COVER54.cum) };
}
var __cover54Sig = "";
function renderCover54(){
  var g = document.getElementById("cover54Grid"); if(!g) return;
  var c = cover54();
  var sig = [c.stockBottles, c.dailyAvg, c.coverageDays, c.supplier, c.alert, c.belowSafety].join("|");
  if(sig === __cover54Sig) return; __cover54Sig = sig;
  var stockEl = document.getElementById("covStock54"), dailyEl = document.getElementById("covDaily54"),
      daysEl = document.getElementById("covDays54"), ordEl = document.getElementById("covOrder54");
  if(!stockEl || !dailyEl || !daysEl || !ordEl) return;
  stockEl.textContent = fmt(c.stockBottles) + " 瓶（液位 " + Math.round(c.level * 1000) / 10 + "% · 安全线 " + Math.round(c.safetyFrac * 100) + "%）";
  dailyEl.textContent = c.dailyAvg == null ? "数据积累中（窗口跨度 " + Math.round(c.spanMin) + " 分 < " + CONFIG.r54.coverMinSpanMin + " 分）" : fmt(c.dailyAvg) + " 瓶/天（窗口实耗 " + fmt(c.consumedBottles) + " 瓶 / " + (c.spanMin / 1440).toFixed(2) + " 天）";
  var danger = c.belowSafety || c.alert === "critical" || c.alert === "stockout";
  daysEl.style.color = danger ? "#f87171" : "";
  daysEl.style.fontWeight = danger ? "700" : "";
  daysEl.textContent = c.coverageDays == null ? "—（日均消耗未建立）" : c.coverageDays.toFixed(2) + " 天" + (danger ? " 🔴 低于安全线（告警同源 rawAlertState：" + c.alert + "）" : (c.alert === "warn" ? " · 告警同源：warn（安全线/ETA 窗口）" : ""));
  ordEl.textContent = c.stockOutMin == null ? "—" : "断料 " + fmtSimClock(c.stockOutMin) + " · 最晚下单 " + fmtSimClock(c.latestOrderMin) + "（供应商" + (c.supplier === "b" ? "乙" : "甲") + "风险提前期 " + c.leadEffMin + " 分）" + (c.latestOrderMin <= c.nowMin ? " · ⚠ 最晚下单时刻已到/已过" : "");
}
function maintDecayRate54(){ return CONFIG.r15.decayPerMin * (0.35 + CONFIG.r54.nominalUtil); }
function nextValleyStart54(fromMin){
  var wins = CONFIG.r33.touValleyHours;
  for(var d = 0; d < 3; d++){
    var dayBase = Math.floor(fromMin / 1440) * 1440 + d * 1440;
    for(var i = 0; i < wins.length; i++){
      var ws = dayBase + wins[i][0] * 60, we = dayBase + wins[i][1] * 60;
      if(fromMin < we) return { startMin: Math.max(ws, fromMin), endMin: we, inValley: fromMin >= ws && fromMin < we };
    }
  }
  return { startMin: fromMin, endMin: fromMin + 360, inValley: false };
}
function imminentOrders54(pid){
  var warn = CONFIG.r12.dueWarnMinutes, out = [];
  if(S.orderDueMin && !S.orderDoneLogged && (pid == null || (typeof product !== "undefined" && product.id === pid))){
    if(S.orderDueMin - S.simMin <= warn) out.push({ cur: true, dueMin: S.orderDueMin, leftMin: Math.round(S.orderDueMin - S.simMin) });
  }
  ORDERQ.forEach(function(q){ if(q.dueMin && (pid == null || q.pid === pid) && (q.dueMin - S.simMin) <= warn) out.push({ cur: false, dueMin: q.dueMin, leftMin: Math.round(q.dueMin - S.simMin) }); });
  return out;
}
function maintPlan54(){
  var C = CONFIG.r54, C15 = CONFIG.r15, now = S.simMin, rate = maintDecayRate54();
  var rows = healthEntries().map(function(e){
    var o = e.obj;
    var base = (e.lastMaintMin != null ? e.lastMaintMin : (e.bornMin != null ? e.bornMin : now));
    var intervalDue = base + C.maintIntervalMin;
    var healthDue = now + Math.max(0, e.health - C15.warnThreshold) / rate;
    var due = Math.min(intervalDue, healthDue);
    var dueIn = due - now;
    var urg = dueIn <= 0 ? 50 : Math.max(0, 50 * (1 - dueIn / C.priHorizonMin));
    var score = (100 - e.health) + urg;
    var label = score >= C.priHigh ? "高" : (score >= C.priMid ? "中" : "低");
    var reasons = [];
    if(e.health <= C15.faultThreshold) reasons.push("健康度 " + Math.round(e.health) + " 已抵故障线 " + C15.faultThreshold + "，劣化故障风险迫近");
    else if(e.health <= C15.warnThreshold) reasons.push("健康度 " + Math.round(e.health) + " 低于预警线 " + C15.warnThreshold);
    if(intervalDue <= now) reasons.push("保养间隔已到期（间隔 " + fmt(C.maintIntervalMin) + " 分）");
    else if(intervalDue - now <= C.priHorizonMin) reasons.push("保养间隔将在 " + Math.round(intervalDue - now) + " 分后到期");
    if(due === healthDue && healthDue < intervalDue && e.health > C15.warnThreshold) reasons.push("按名义负荷衰减推算将先于间隔到期触及预警线");
    if(dueIn <= 0 && e.health > C15.warnThreshold && intervalDue > now) reasons.push("应保养时点已到");
    var isLine = lines.indexOf(o) >= 0;
    var imm = imminentOrders54(isLine ? o.pid : null);
    var win = nextValleyStart54(now);
    var lowLoad = imm.length === 0;
    if(lowLoad) reasons.push("建议窗口 " + fmtSimClock(win.startMin) + " 起谷电时段（00–06 时）且" + (isLine ? "该线" : "全厂") + "无临期订单，窗口合适");
    else reasons.push("最近谷电窗口 " + fmtSimClock(win.startMin) + " 起，但" + (isLine ? "该线" : "全厂") + "有临期订单（最近交期剩 " + imm[0].leftMin + " 分），建议避开临期段、顺延至结清后的谷段");
    if(e.plannedMin != null) reasons.push("已采纳为计划保养（" + fmtSimClock(e.plannedMin) + "）");
    return { name: e.name, isLine: isLine, health: Math.round(e.health * 10) / 10, state: healthStateTxt(e.health),
             runMin: Math.round((e.runMin || 0) * 10) / 10, runHours: Math.round((e.runMin || 0) / 60 * 10) / 10,
             lastMaintMin: e.lastMaintMin, lastRepairMin: e.lastRepairMin,
             intervalDueMin: Math.round(intervalDue * 10) / 10, healthDueMin: Math.round(healthDue * 10) / 10,
             dueMin: Math.round(due * 10) / 10, dueInMin: Math.round(dueIn * 10) / 10,
             score: Math.round(score * 10) / 10, priority: label, reasons: reasons,
             windowStartMin: Math.round(win.startMin * 10) / 10, inValley: win.inValley, lowLoad: lowLoad, imminentN: imm.length,
             plannedMin: e.plannedMin, faultLeft: Math.round((o.faultLeft || 0) * 10) / 10, maintLeft: Math.round((o.maintLeft || 0) * 10) / 10 };
  });
  rows.sort(function(a, b){ return b.score - a.score; });
  return rows;
}
function maintFp54(){
  return JSON.stringify({ fin: Math.round(S.finished * 100) / 100, profit: Math.round(totalProfit() * 100) / 100, raw: Math.round(RAW.level * 100000) / 100000,
    simMin: Math.round(S.simMin * 100) / 100, q: ORDERQ.length, done: Math.round(S.orderDone), fixed: Math.round(S.fixedCost * 100) / 100,
    dev: healthEntries().map(function(e){ return [Math.round(e.health * 100) / 100, Math.round((e.obj.faultLeft || 0) * 100) / 100, Math.round((e.obj.maintLeft || 0) * 100) / 100, Math.round((e.obj.queue || 0) * 100) / 100]; }),
    pm: [PM.maintenances, PM.maintCost, PM.warnings, PM.degFaults] });
}
function planAdopt54(name){
  var hit = null;
  healthEntries().forEach(function(e){ if(e.name === name) hit = e; });
  if(!hit) return false;
  if(hit.plannedMin != null){ log("🗓 「" + name + "」已在保养计划中（" + fmtSimClock(hit.plannedMin) + " 采纳），未重复标记、未做任何其他改动。"); return true; }
  hit.plannedMin = S.simMin;
  var row = null; maintPlan54().forEach(function(r){ if(r.name === name) row = r; });
  log("🗓 保养计划采纳：「" + name + "」已标记为计划保养（优先级 " + (row ? row.priority : "—") + " · 应保养时点 " + (row ? fmtSimClock(row.dueMin) : "—") + " · 建议窗口 " + (row ? fmtSimClock(row.windowStartMin) : "—") + " 起谷电低负荷段）。仅标记与记录——不停机、不改状态机、不动健康度；执行时仍走既有保养入口（调度台/点选卡）。", "good");
  __maint54Sig = "";
  if(typeof renderMaint54 === "function") renderMaint54();
  return true;
}
var __maint54Sig = "";
function renderMaint54(){
  var el = document.getElementById("maintPlan54"); if(!el) return;
  var rows = maintPlan54();
  var sig = rows.map(function(r){ return r.name + ":" + r.health + ":" + r.dueInMin + ":" + (r.plannedMin == null ? 0 : 1) + ":" + r.priority; }).join("|") + "@" + Math.floor(S.simMin / 30);
  if(sig === __maint54Sig) return; __maint54Sig = sig;
  el.innerHTML = rows.map(function(r){
    var lastTxt = "上次保养 " + (r.lastMaintMin == null ? "—（未保养）" : fmtSimClock(r.lastMaintMin)) + " · 上次维修 " + (r.lastRepairMin == null ? "—" : fmtSimClock(r.lastRepairMin));
    var btn = r.plannedMin != null ? '<span style="color:#2fbf8f;font-weight:700">✔ 已计划</span>' : '<button class="btn" data-m54adopt="' + r.name + '" style="min-height:36px;padding:4px 12px">采纳</button>';
    return '<div style="display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px solid rgba(127,145,135,.18)">'
      + '<div style="flex:1;min-width:0"><b>' + r.name + '</b> · 健康度 <b>' + Math.round(r.health) + '</b>（' + r.state + '）· 累计运行 ' + r.runHours + ' h · ' + lastTxt
      + '<br>应保养时点 <b>' + fmtSimClock(r.dueMin) + '</b>（' + (r.dueInMin <= 0 ? "已到/已过" : "距今 " + Math.round(r.dueInMin) + " 分") + '）· 建议窗口 ' + fmtSimClock(r.windowStartMin) + ' 起' + (r.inValley ? "（当前正处谷段）" : "")
      + '<br><span style="color:var(--faint)">理由：' + r.reasons.join("；") + '</span></div>'
      + '<div style="text-align:right;flex-shrink:0"><div style="font-weight:700;color:' + (r.priority === "高" ? "#f87171" : (r.priority === "中" ? "#f5a623" : "#8b9a92")) + '">优先级 ' + r.priority + '（' + r.score + '）</div>' + btn + '</div></div>';
  }).join("");
}
document.addEventListener("click", function(ev){
  var t = ev.target;
  if(t && t.getAttribute && t.getAttribute("data-m54adopt")) planAdopt54(t.getAttribute("data-m54adopt"));
});
function maint54Reset54(){
  healthEntries().forEach(function(e){ e.plannedMin = null; });
  __maint54Sig = "";
}
window.__r54 = function(){
  return { cfg: CONFIG.r54, maint: maintPlan54(), cover: cover54(),
           coverState: { cum: Math.round(COVER54.cum * 100) / 100, samples: COVER54.samples.map(function(s){ return { atMin: s.atMin, cum: s.cum }; }) } };
};
window.__r54Probe = {
  /* A 项探针：① 应保养时点与独立按公式重算差 = 0；② 健康度人为压低后优先级分数上升（方向断言，测后还原）；
   * ③ 采纳零副作用：生产指纹（产量/利润/原料/时钟/队列/各设备健康与故障保养余时/PM 计数）采纳前后逐字相等、仅 plannedMin 变化。 */
  maintRun: function(){
    var rows = maintPlan54();
    var C = CONFIG.r54, C15 = CONFIG.r15, rate = C15.decayPerMin * (0.35 + C.nominalUtil);
    var maxDiff = 0, detail = [];
    rows.forEach(function(r){
      var e = null; healthEntries().forEach(function(x){ if(x.name === r.name) e = x; });
      var base = (e.lastMaintMin != null ? e.lastMaintMin : e.bornMin);
      var iDue = base + C.maintIntervalMin;
      var hDue = S.simMin + Math.max(0, e.health - C15.warnThreshold) / rate;
      var due = Math.min(iDue, hDue);
      var dd = Math.abs(Math.round(due * 10) / 10 - r.dueMin);   /* 两边同取 0.1 分显示精度后比对（节内明示精度） */
      maxDiff = Math.max(maxDiff, dd);
      detail.push({ name: r.name, health: r.health, dueMin: r.dueMin, recomputed: Math.round(due * 10) / 10, diff: Math.round(dd * 1000) / 1000, priority: r.priority, score: r.score });
    });
    /* 方向断言：取分数最低的健康设备压健康度到 40，优先级分数必须上升 */
    var sorted = rows.slice().sort(function(a, b){ return a.score - b.score; });
    var tgt = sorted[0], te = null;
    healthEntries().forEach(function(x){ if(x.name === tgt.name) te = x; });
    var h0 = te.health, s0 = tgt.score;
    if(typeof window.__r15Probe !== "undefined" && window.__r15Probe.setHealth) window.__r15Probe.setHealth(te.name, 40); else te.health = 40;
    var after = null; maintPlan54().forEach(function(r){ if(r.name === te.name) after = r; });
    te.health = h0; te.warned = h0 <= C15.warnThreshold;
    var dirOk = !!(after && after.score > s0);
    /* 采纳零副作用 */
    var fp0 = maintFp54();
    var plannedBefore = te.plannedMin;
    planAdopt54(te.name);
    var fp1 = maintFp54();
    var adoptPure = fp0 === fp1 && te.plannedMin != null;
    if(plannedBefore == null && te.plannedMin != null && plannedBefore !== te.plannedMin){ /* 本次采纳新标记，保留供界面核验 */ }
    return { devices: detail.length, maxDueDiff: Math.round(maxDiff * 1000) / 1000, detail: detail,
             dirTarget: te.name, scoreBefore: s0, scoreAt40: after ? after.score : null, priorityBefore: tgt.priority, priorityAt40: after ? after.priority : null, dirOk: dirOk,
             adoptPure: adoptPure, plannedAfter: te.plannedMin,
             ok: maxDiff < 0.001 && dirOk && adoptPure };
  },
  /* B 项探针：① 覆盖天数与独立重算（只读 __r54 暴露的样本环 + RAW 液位按同式重算）差 = 0（取整内）；
   * ② 库存人为减半后覆盖天数按比例减半（方向 + 量级断言，测后还原液位）。
   * 样本不足时先真实开跑泵送攒消耗（__pumpSim 同步泵，与 slotRun 同法）。 */
  coverRun: function(){
    var pumpedMin = 0;
    var c0 = cover54();
    if((c0.dailyAvg == null || c0.coverageDays == null) && typeof window.__pumpSim === "function"){
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var keepSpeed = S.speed; S.speed = 1;
      var m0 = S.simMin, guard = 0;
      while(guard++ < 60){
        window.__pumpSim(30);
        var cc = cover54();
        if(cc.dailyAvg != null && cc.coverageDays != null && cc.spanMin >= CONFIG.r54.coverMinSpanMin + 60) break;
      }
      pumpedMin = Math.round((S.simMin - m0) * 10) / 10;
      S.speed = keepSpeed;
    }
    var c = cover54();
    var st = window.__r54().coverState;
    var base = st.samples[0] || { atMin: c.nowMin, cum: st.cum };
    var span = c.nowMin - base.atMin;
    var daily2 = span >= CONFIG.r54.coverMinSpanMin ? (st.cum - base.cum) / (span / 1440) : null;
    var days2 = (daily2 != null && daily2 > 0) ? (RAW.level * CONFIG.r2.rawTankBottlesPerFull) / daily2 : null;
    var recDiff = (days2 == null || c.coverageDays == null) ? null : Math.abs(days2 - c.coverageDays);
    var lvl = RAW.level;
    RAW.level = lvl / 2;
    var cHalf = cover54();
    RAW.level = lvl;
    var ratio = (c.coverageDays && cHalf.coverageDays != null) ? Math.round((cHalf.coverageDays / c.coverageDays) * 1000) / 1000 : null;
    var halveOk = ratio != null && Math.abs(ratio - 0.5) <= 0.02 && cHalf.coverageDays < c.coverageDays;
    var pure = true;
    var fpA = maintFp54(); var cc2 = cover54(); var fpB = maintFp54(); pure = fpA === fpB;
    return { pumpedMin: pumpedMin, spanMin: c.spanMin, dailyAvg: c.dailyAvg, coverageDays: c.coverageDays,
             recomputedDays: days2 == null ? null : Math.round(days2 * 100) / 100, recDiff: recDiff == null ? null : Math.round(recDiff * 1000) / 1000,
             halfDays: cHalf.coverageDays, halfRatio: ratio, halveOk: halveOk, alert: c.alert, belowSafety: c.belowSafety, pure: pure,
             ok: recDiff != null && recDiff <= 0.02 && halveOk && pure };
  }
};
window.__r54Check = function(){
  var c53 = window.__r53Check();
  var out = {}; Object.keys(c53).forEach(function(k){ out[k] = c53[k]; });
  out.r54 = window.__r54();
  var rows = maintPlan54(), c = cover54();
  out.r54assert = { configOk: !!(CONFIG.r54 && CONFIG.r54.maintIntervalMin === 4320 && CONFIG.r54.coverWindowMin === 2880),
                    maintPanel: !!document.getElementById("maintPlan54"), coverPanel: !!document.getElementById("cover54Grid"),
                    devices: rows.length, expectDevices: healthEntries().length,
                    coverAlertSameSource: c.alert === rawAlertState(), whOk: window.__whCheck().ok };
  out.r54assert.ok = out.r54assert.configOk && out.r54assert.maintPanel && out.r54assert.coverPanel && out.r54assert.devices === out.r54assert.expectDevices && out.r54assert.coverAlertSameSource && out.r54assert.whOk;
  return out;
};
try { cover54Ensure(); } catch(e54){}   /* R59：数据基线 ensure 保持急切（滚动消耗采样口径）；两节首渲改由懒构建门在激活后同节奏完成 */

