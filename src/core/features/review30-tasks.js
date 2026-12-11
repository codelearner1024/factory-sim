"use strict";
/* ================= R30 · 经营复盘（REVIEW30）+ 新手任务链（TASKS30） =================
 * 复盘：区间汇算只读既有数据源——当日 = dayrepDelta() 实时做差；近 7/30 天 =
 * DAYREP.history 中带 data 的归档条目求和（data 由 archiveDayData 落盘，R30 起
 * 新增 promoYuan / down 两字段；旧归档缺字段的条目不计入该项并在文中标注覆盖数）。
 * 归因五项各有既有数据源：停机 = 六桶做差/求和；告警 = ALERTC.day 当日处置
 * 口径（跨日不累计、文中标明口径）；满意度主因 = SAT.day 四路 Δ 取负向最大者；
 * 库龄 = ageSummary().oldest；瓶颈 = 码垛运力比 / 货架占用 / 暂存占用三候选取最大。
 * 任务链：判定全部挂既有事件点（TASK_DEFS30.src 注明出处），taskMark30 只在
 * 事件点被调用、不另设轮询计数；完成时刻 = 事件发生的仿真分钟、写生产日志。
 * 进度与隐藏偏好进存档 payload（tasks30）；重置清进度、保留隐藏偏好。 */
var REVIEW30 = { range: "today", lastText: "", lastData: null };
function reviewAggFromArchives(days, skip){
  var es = DAYREP.history.filter(function(h){ return !!h.data; }).slice(skip || 0, (skip || 0) + days);
  var a = { days: es.length, want: days, finished: 0, profit: 0, cashFlow: 0, fine: 0, carbonKg: 0, wasteM3: 0,
            promoYuan: 0, promoCover: 0, satSum: 0, satAvg: null, satFirst: null, satLast: null, down: null, downCover: 0 };
  es.forEach(function(h){
    var d = h.data;
    a.finished += d.finished || 0; a.profit += d.profit || 0; a.cashFlow += d.cashFlow || 0;
    a.fine += d.fine || 0; a.carbonKg += d.carbonKg || 0; a.wasteM3 += d.wasteM3 || 0; a.satSum += d.satAvg || 0;
    if(d.promoYuan != null){ a.promoYuan += d.promoYuan; a.promoCover++; }
    if(d.down){ if(!a.down) a.down = { fault: 0, cip: 0, changeover: 0, maint: 0, outage: 0, starved: 0, runMin: 0 };
      ["fault", "cip", "changeover", "maint", "outage", "starved", "runMin"].forEach(function(k){ a.down[k] += d.down[k] || 0; }); a.downCover++; }
  });
  if(es.length){ a.satAvg = a.satSum / es.length; a.satFirst = es[es.length - 1].data.satAvg; a.satLast = es[0].data.satAvg; }
  return a;
}
function reviewAggToday(){
  var d = dayrepDelta(), esg = esgFromDelta(d);
  return { days: 1, want: 1, finished: d.finished, profit: d.profit, cashFlow: d.cashFlow, fine: d.fine,
           carbonKg: esg.carbonKg, wasteM3: esg.wasteM3, promoYuan: d.promoYuan || 0, promoCover: 1,
           satAvg: SAT.accN > 0 ? SAT.accV / SAT.accN : SAT.value, satFirst: SAT.dayStartVal, satLast: SAT.value,
           down: d.down, downCover: 1 };
}
var DOWN_NAMES30 = { outage: "停电", changeover: "换型", fault: "故障", maint: "保养", cip: "CIP 清洗", starved: "待料饥饿" };
function reviewAttribution(a){
  var L = [];
  if(a.down){
    var keys = ["outage", "changeover", "fault", "maint", "cip", "starved"], tot = 0, top = null;
    keys.forEach(function(k){ tot += a.down[k] || 0; if(top === null || (a.down[k] || 0) > (a.down[top] || 0)) top = k; });
    if(tot > 0) L.push("停机归因：六桶合计 " + tot.toFixed(1) + " 分钟（运行时长 " + (a.down.runMin || 0).toFixed(1) + " 分），最大项是「" + DOWN_NAMES30[top] + "」" + (a.down[top] || 0).toFixed(1) + " 分钟、占停机 " + Math.round((a.down[top] || 0) / tot * 100) + "%——先治这一项。");
    else L.push("停机归因：六桶合计 0.0 分钟（运行时长 " + (a.down.runMin || 0).toFixed(1) + " 分），区间内没有停机损失。");
  } else L.push("停机归因：所选区间的归档未带停机六桶字段（R30 之前的旧归档共 " + a.days + " 天），无法汇算——当日复盘可看六桶。");
  L.push("告警处置（当日口径）：最长未确认 " + ALERTC.day.maxUnackMin.toFixed(1) + " 仿真分钟 · 当日触发 " + ALERTC.day.trig + " 条 · 已确认 " + ALERTC.day.ack + " 条 · 当前仍未确认 " + alertUnackedCount24() + " 条。");
  var sd = SAT.day, cands = [["逾期订单", sd.lateDelta], ["抽检不合格", sd.qcDelta], ["延误罚金", sd.fineDelta]];
  var worst = cands[0]; cands.forEach(function(c){ if(c[1] < worst[1]) worst = c; });
  var sf = a.satFirst != null ? a.satFirst.toFixed(1) : "—", sl = a.satLast != null ? a.satLast.toFixed(1) : "—";
  var chg = (a.satFirst != null && a.satLast != null) ? (a.satLast - a.satFirst) : 0;
  var chgTxt = "区间满意度 " + sf + " → " + sl + "（Δ " + (chg >= 0 ? "+" : "") + chg.toFixed(1) + "）";
  if(worst[1] < -0.05) L.push("满意度主因：" + chgTxt + "；当日负向主因是「" + worst[0] + "」Δ " + worst[1].toFixed(1) + " 分（四路 Δ：逾期 " + sd.lateDelta.toFixed(1) + " · 抽检 " + sd.qcDelta.toFixed(1) + " · 罚金 " + sd.fineDelta.toFixed(1) + " · 按时 +" + sd.onTimeDelta.toFixed(1) + "）。");
  else L.push("满意度主因：" + chgTxt + "；当日四路 Δ 无显著负向（逾期 " + sd.lateDelta.toFixed(1) + " · 抽检 " + sd.qcDelta.toFixed(1) + " · 罚金 " + sd.fineDelta.toFixed(1) + " · 按时 +" + sd.onTimeDelta.toFixed(1) + "），变化主要来自近窗滚动。");
  var ag = ageSummary(), o = ag.oldest;
  if(o) L.push("库龄最老（当前）：「" + o.name + "」" + o.label + " · 库龄 " + o.days.toFixed(1) + " 天（保质期 " + (CONFIG.r20.age.shelfLifeDays[o.pid] || 180) + " 天 · 已耗 " + Math.round(o.frac * 100) + "%）· 在库 " + ag.taken + " 托 · 临期 " + ag.warn + " 托 · 滞销 " + ag.stale + " 托——出库 FIFO 会先消化它。");
  else L.push("库龄最老（当前）：在库 0 托，无库龄可报。");
  var bc = [["码垛运力比（峰值箱流 ÷ 额定）", palUtilization23()], ["货架占用率", SLOTS.length ? ag.taken / SLOTS.length : 0], ["下线暂存占用率", LOGI.stage.length / 6]];
  var tight = bc[0]; bc.forEach(function(c){ if(c[1] > tight[1]) tight = c; });
  L.push("瓶颈运力（当前）：三候选最紧的是「" + tight[0] + "」" + tight[1].toFixed(2) + "（码垛运力比 " + bc[0][1].toFixed(2) + " · 货架占用 " + bc[1][1].toFixed(2) + " · 暂存占用 " + bc[2][1].toFixed(2) + "）；" + (tight[1] >= 1 ? "已 ≥1、是当前硬约束。" : tight[1] >= 0.85 ? "接近 1、需提前扩容评估。" : "尚有余量。"));
  return L;
}
/* R31：环比百分比——分母取上期绝对值，上期为 0 时返回 null（文中标注不可比） */
function momPct31(cur, prev){
  if(prev == null || Math.abs(prev) < 1e-9) return null;
  return (cur - prev) / Math.abs(prev) * 100;
}
function momSeg31(name, cur, prev, fmtFn){
  var p = momPct31(cur, prev);
  return name + " " + fmtFn(cur) + "（" + (p == null ? "上期为 0、不计增幅" : "环比 " + (p >= 0 ? "+" : "") + p.toFixed(1) + "%") + "）";
}
function reviewBuild(rangeKey){
  var a = rangeKey === "today" ? reviewAggToday() : reviewAggFromArchives(rangeKey === "d7" ? CONFIG.r30.reviewDays7 : CONFIG.r30.reviewDays30);
  var label = rangeKey === "today" ? "当日" : (rangeKey === "d7" ? "近 7 天" : "近 30 天");
  /* R31：上一周期——当日对最近 1 个归档日；近 N 天对紧邻的上一个 N 天归档窗（同源求和） */
  var want31 = rangeKey === "today" ? 1 : (rangeKey === "d7" ? CONFIG.r30.reviewDays7 : CONFIG.r30.reviewDays30);
  var prevRaw = reviewAggFromArchives(want31, rangeKey === "today" ? 0 : want31);
  var prev = prevRaw.days > 0 ? prevRaw : null;
  var lines = [];
  lines.push("经营复盘 · " + label + (rangeKey === "today" ? "（未归档 · 实时做差）" : "（基于日报归档 · 实际归档 " + a.days + " 天" + (a.days < a.want ? "，不足 " + a.want + " 天、按实际天数汇算" : "") + "）") + " · 生成于第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin));
  if(rangeKey !== "today" && !a.days) lines.push("尚无带结构化数据的日报归档——先点「新的一天」归档至少一天，或看「当日」复盘（实时做差）。");
  lines.push("产量 " + fmt(a.finished) + " 瓶 · 利润 " + fmtMoney(a.profit) + " · 现金净流量 " + fmtMoney(a.cashFlow) + " · 满意度均值 " + (a.satAvg == null ? "—（无归档样本）" : a.satAvg.toFixed(1)) + " · 罚金 " + fmtMoney(a.fine) + " · 促销让利 " + fmtMoney(a.promoYuan) + (rangeKey !== "today" && a.days > 0 && a.promoCover < a.days ? "（让利覆盖 " + a.promoCover + "/" + a.days + " 天归档，余为 R30 前旧归档无此字段）" : "") + " · 碳排 " + a.carbonKg.toFixed(1) + " kg · 废水 " + a.wasteM3.toFixed(2) + " m³");
  if(prev){
    lines.push("环比（上一周期 · 实际归档 " + prev.days + " 天，同源归档求和）："
      + momSeg31("产量", a.finished, prev.finished, function(v){ return fmt(v) + " 瓶"; }) + " · "
      + momSeg31("利润", a.profit, prev.profit, fmtMoney) + " · "
      + momSeg31("现金净流量", a.cashFlow, prev.cashFlow, fmtMoney) + " · "
      + momSeg31("罚金", a.fine, prev.fine, fmtMoney) + " · "
      + momSeg31("碳排", a.carbonKg, prev.carbonKg, function(v){ return v.toFixed(1) + " kg"; }));
  } else {
    lines.push("环比：尚无上一周期归档可比——" + (rangeKey === "today" ? "先点「新的一天」归档至少一天日报，下一份当日复盘就会带环比。" : "归档天数不足两个周期（当前窗 " + a.days + " 天、上一个同长周期无归档），继续归档后自动出现。"));
  }
  lines.push("自动归因（每条与源数据同源做差）：");
  reviewAttribution(a).forEach(function(s){ lines.push("· " + s); });
  var chDone32 = CHAL_DEFS32.filter(function(d){ return CHAL32.done[d.key] != null; });
  lines.push("经营挑战（R32 第二季 · 与新手链分开计）：已完成 " + chDone32.length + " / " + CHAL_DEFS32.length + (chDone32.length ? "——" + chDone32.map(function(d){ var t = CHAL32.done[d.key]; return "「" + d.label + "」完成于第 " + (Math.floor(t / 1440) + 1) + " 天 " + fmtSimClock(t); }).join("；") : "——尚无完成记录") + "；未完成项的当前值/目标值见调度台「经营挑战」卡（与判定同源现算）。");
  return { range: rangeKey, label: label, agg: a, prev: prev, text: lines.join("\n") };
}
function reviewGenerate(){
  var r = reviewBuild(REVIEW30.range);
  REVIEW30.lastText = r.text; REVIEW30.lastData = r;
  var out = $("reviewOut"); if(out) out.textContent = r.text;
  var dl = $("reviewDlBtn"); if(dl) dl.disabled = false;
  log("🧾 经营复盘已生成（" + r.label + "）：产量 " + fmt(r.agg.finished) + " 瓶 · 利润 " + fmtMoney(r.agg.profit) + " · 现金净流量 " + fmtMoney(r.agg.cashFlow) + "——全文在数据抽屉「经营复盘」，可下载文本。", "good");
  return r;
}
function reviewDownload(){
  if(!REVIEW30.lastText) reviewGenerate();
  var blob = new Blob([REVIEW30.lastText], { type: "text/plain;charset=utf-8" });
  var a2 = document.createElement("a"); a2.href = URL.createObjectURL(blob);
  a2.download = "经营复盘-" + REVIEW30.range + "-day" + (Math.floor(S.simMin / 1440) + 1) + ".txt";
  document.body.appendChild(a2); a2.click();
  setTimeout(function(){ URL.revokeObjectURL(a2.href); a2.remove(); }, 400);
}
var TASKS30 = { done: {}, hidden: false, celebrated: false };
var TASK_DEFS30 = [
  { key: "order1", label: "完成第一单订单", src: "订单结算 satOnOrderSettled" },
  { key: "shift", label: "跑满一个班次（经历一次交接班）", src: "班次交接 SHIFT.changes" },
  { key: "drain", label: "做一次排空换型", src: "排空换型计数 CO_STATS.drained" },
  { key: "ack", label: "确认一次告警（告警中心点「确认」）", src: "ackAlert24 确认成功" },
  { key: "maint", label: "完成一次设备保养", src: "保养完成 pmOnMaintDone" },
  { key: "wave", label: "发出一次出库波次", src: "波次形成 WAVES" },
  { key: "export", label: "导出一次存档", src: "saveExport" },
  { key: "big", label: "打开一次大屏模式", src: "enterBigScreen" },
  { key: "invest", label: "完成一次投资（仓库扩容 / 码垛改造任一完工）", src: "completeExpansion / completePalUp（R36：第 4 条线投资已撤）" },
  { key: "archive", label: "归档一份生产日报（点「新的一天」）", src: "archiveDay" },
  { key: "oee57", label: "看一次双线 OEE（今日驾驶舱点 OEE 格直达）", src: "R57 驾驶舱直达 cockpitJump57(oee)" },
  { key: "almAck57", label: "确认一条分级报警（报警管理节）", src: "R56 确认 almAck56" },
  { key: "whatif57", label: "做一次情景推演（what-if）", src: "R48 推演执行 wi48Render" },
  { key: "handAck57", label: "确认一次接班（交接班记录）", src: "R49 接班确认 handoverAck49" },
  { key: "replay57", label: "回放一次事件（点事件看当刻快照）", src: "R56 事件聚焦 ev56Focus" }
];
function taskDoneCount30(){ return TASK_DEFS30.filter(function(d){ return TASKS30.done[d.key] != null; }).length; }
function taskMark30(key){
  if(typeof TASKS30 === "undefined" || TASKS30.done[key] != null) return;
  TASKS30.done[key] = Math.round(S.simMin);
  var def = null; TASK_DEFS30.forEach(function(d){ if(d.key === key) def = d; });
  log("🎯 新手任务完成（" + taskDoneCount30() + "/" + TASK_DEFS30.length + "）：「" + (def ? def.label : key) + "」· 完成于第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin) + "。", "good");
  if(taskDoneCount30() >= TASK_DEFS30.length && !TASKS30.celebrated){
    TASKS30.celebrated = true;
    log("🎉 新手任务链全部完成！从第一单到第一次投资，这座工厂的主要玩法已经全走过一遍——接下来是经营深度的事了。任务卡可在数据抽屉设置处隐藏。", "good");
  }
  renderTasks30();
}
var __tasksSig30 = "";
function renderTasks30(){
  var card = $("taskCard"); if(!card) return;
  var tb = $("taskToggleBtn");
  if(tb) tb.textContent = TASKS30.hidden ? "🎯 新手任务链：已隐藏（点此显示）" : "🎯 新手任务链：显示中（点此隐藏）";
  if(TASKS30.hidden){ if(card.style.display !== "none") card.style.display = "none"; __tasksSig30 = "H"; return; }
  if(card.style.display === "none") card.style.display = "";
  var sig = "S|" + taskDoneCount30() + "|" + (TASKS30.celebrated ? "C" : "") + "|" + TASK_DEFS30.map(function(d){ return TASKS30.done[d.key] || 0; }).join(",");
  if(sig === __tasksSig30) return;
  __tasksSig30 = sig;
  var el = $("taskList"); if(!el) return;
  el.innerHTML = TASK_DEFS30.map(function(d){
    var t = TASKS30.done[d.key];
    return t != null
      ? '<div class="trow done"><span>✓</span><span>' + d.label + '</span><span class="tmeta">第 ' + (Math.floor(t / 1440) + 1) + ' 天 ' + fmtSimClock(t) + '</span></div>'
      : '<div class="trow"><span>○</span><span>' + d.label + '</span><span class="tmeta">待完成</span></div>';
  }).join("");
  var dl = $("taskDoneLine");
  if(dl) dl.textContent = TASKS30.celebrated ? "🎉 全部完成！从第一单到第一次投资，主要玩法已经走通一遍。" : ("进度 " + taskDoneCount30() + " / " + TASK_DEFS30.length + " · 完成时刻记在生产日志里，进度随存档导出/导入不丢失；判定全挂既有事件，不另设计数。");
}
function tasksReset30(){ TASKS30.done = {}; TASKS30.celebrated = false; __tasksSig30 = ""; renderTasks30(); }

