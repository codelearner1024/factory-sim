"use strict";
/* ================= R30 · 读数口 / 探针 / 回归包 =================
 * __r30()：复盘最近汇算 + 任务链进度。
 * __r30Probe.reviewRun()：泵产 + 连归两天后三区间各生成一次，逐项独立重算
 *   （当日对 dayrepDelta、区间对归档 data 求和）验差 <¥0.011、归因 5 条齐全
 *   且每条带数字、近 30 天在归档不足时带「实际归档」标注。
 * __r30Probe.tasksRun()：真实事件直触三项（enterBigScreen / saveExport /
 *   archiveDay）验打勾 + 时刻 >0；隐藏置 true 后存档往返验进度与 hidden 不丢。
 * __r30Check() = R29 全家桶 + r30 读数。 */
window.__r30 = function(){
  return { review: REVIEW30.lastData ? { range: REVIEW30.lastData.range, days: REVIEW30.lastData.agg.days, finished: REVIEW30.lastData.agg.finished, profit: Math.round(REVIEW30.lastData.agg.profit * 100) / 100, cashFlow: Math.round(REVIEW30.lastData.agg.cashFlow * 100) / 100 } : null,
           tasks: { done: TASKS30.done, doneCount: taskDoneCount30(), total: TASK_DEFS30.length, hidden: TASKS30.hidden, celebrated: TASKS30.celebrated,
                    defs: TASK_DEFS30.map(function(d){ return { key: d.key, src: d.src }; }) },
           cfg: CONFIG.r30 };
};
window.__r30Probe = {
  reviewRun: function(){
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    for(var k = 0; k < 4; k++) window.__pumpSim(120);
    archiveDay();
    for(var k2 = 0; k2 < 4; k2++) window.__pumpSim(120);
    archiveDay();
    var out = { archivedDays: DAYREP.history.filter(function(h){ return !!h.data; }).length };
    ["today", "d7", "d30"].forEach(function(rk){
      REVIEW30.range = rk;
      var r = reviewGenerate(), diffs = {};
      if(rk === "today"){
        var d = dayrepDelta();
        diffs.finished = Math.abs(r.agg.finished - d.finished); diffs.profit = Math.abs(r.agg.profit - d.profit);
        diffs.cashFlow = Math.abs(r.agg.cashFlow - d.cashFlow); diffs.fine = Math.abs(r.agg.fine - d.fine);
        diffs.promoYuan = Math.abs(r.agg.promoYuan - (d.promoYuan || 0)); diffs.downFault = Math.abs((r.agg.down ? r.agg.down.fault : 0) - (d.down ? d.down.fault : 0));
      } else {
        var want = rk === "d7" ? CONFIG.r30.reviewDays7 : CONFIG.r30.reviewDays30;
        var es = DAYREP.history.filter(function(h){ return !!h.data; }).slice(0, want);
        var s = { finished: 0, profit: 0, cashFlow: 0, fine: 0, carbonKg: 0, promoYuan: 0 };
        es.forEach(function(h){ s.finished += h.data.finished || 0; s.profit += h.data.profit || 0; s.cashFlow += h.data.cashFlow || 0; s.fine += h.data.fine || 0; s.carbonKg += h.data.carbonKg || 0; if(h.data.promoYuan != null) s.promoYuan += h.data.promoYuan; });
        diffs.finished = Math.abs(r.agg.finished - s.finished); diffs.profit = Math.abs(r.agg.profit - s.profit);
        diffs.cashFlow = Math.abs(r.agg.cashFlow - s.cashFlow); diffs.fine = Math.abs(r.agg.fine - s.fine);
        diffs.carbonKg = Math.abs(r.agg.carbonKg - s.carbonKg); diffs.promoYuan = Math.abs(r.agg.promoYuan - s.promoYuan);
      }
      var attr = r.text.split("\n").filter(function(x){ return x.indexOf("· ") === 0; });
      out[rk] = { days: r.agg.days, diffs: diffs, attrLines: attr.length,
                  attrAllNumeric: attr.every(function(x){ return /\d/.test(x); }),
                  partialNote: rk === "today" ? null : (r.agg.days < r.agg.want ? r.text.indexOf("实际归档") >= 0 : true) };
    });
    out.ok = ["today", "d7", "d30"].every(function(rk){ var o = out[rk]; return o.attrLines >= 5 && o.attrAllNumeric && o.partialNote !== false && Object.keys(o.diffs).every(function(k2){ return o.diffs[k2] < 0.011; }); });
    return out;
  },
  tasksRun: function(){
    var out = { before: taskDoneCount30() };
    enterBigScreen(); exitBigScreen();
    saveExport();
    archiveDay();
    out.direct = { big: TASKS30.done.big != null, export: TASKS30.done.export != null, archive: TASKS30.done.archive != null,
                   bigAt: TASKS30.done.big, exportAt: TASKS30.done.export, archiveAt: TASKS30.done.archive };
    TASKS30.hidden = true; __tasksSig30 = ""; renderTasks30();
    out.cardHidden = $("taskCard").style.display === "none";
    var env = saveBuildEnvelope(), err = saveValidate(env), rt = null;
    var preCount = taskDoneCount30();
    if(!err) rt = saveRestore(env.payload);
    out.roundTrip = { err: err, whOk: rt ? rt.ok : false, hiddenKept: TASKS30.hidden === true, doneKept: taskDoneCount30() === preCount };
    out.ok = !!(out.direct.big && out.direct.export && out.direct.archive && out.cardHidden && out.roundTrip.whOk && out.roundTrip.hiddenKept && out.roundTrip.doneKept);
    return out;
  }
};
window.__r30Check = function(){
  var c29 = window.__r29Check();
  var out = {}; Object.keys(c29).forEach(function(k){ out[k] = c29[k]; });
  out.r30 = window.__r30();
  return out;
};

