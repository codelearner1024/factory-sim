"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r56-alarm.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderAlm56(){
  var el = document.getElementById("alm56List"); if(!el) return;
  var keys = Object.keys(ALM56.active);
  var sig = keys.map(function(k){ var it = ALM56.items[k]; return k + ":" + it.status + ":" + Math.round(it.raisedMin || 0); }).join(",") + "|" + ALM56.recovered.length + "|" + Math.floor(S.simMin / 30);
  if(sig === __alm56Sig) return; __alm56Sig = sig;
  if(!keys.length) el.innerHTML = "✅ 当前无报警（全部来源均在阈值内）";
  else {
    var stOrd = { unacked: 0, shelved: 1, acked: 2 };
    var rows = keys.map(function(k){ return ALM56.items[k]; }).sort(function(a, b){
      return (ALM56LV[a.level][2] - ALM56LV[b.level][2]) || (stOrd[a.status] - stOrd[b.status]) || ((b.raisedMin || 0) - (a.raisedMin || 0));
    });
    el.innerHTML = rows.map(function(it){
      var lv = ALM56LV[it.level];
      var st = it.status === "unacked" ? "未确认" : (it.status === "acked" ? "已确认 " + fmtSimClock(it.ackMin) : "已搁置（至 " + fmtSimClock(it.shelveUntilMin) + " 回未确认）");
      var btns = "";
      if(it.status === "unacked") btns = ' <button class="btn" data-alm-ack="' + encodeURIComponent(it.key) + '" style="padding:1px 8px;font-size:12px">确认</button> <button class="btn" data-alm-shelve="' + encodeURIComponent(it.key) + '" style="padding:1px 8px;font-size:12px">搁置 ' + CONFIG.r56.shelveMin + ' 分</button>';
      else if(it.status === "shelved") btns = ' <button class="btn" data-alm-ack="' + encodeURIComponent(it.key) + '" style="padding:1px 8px;font-size:12px">确认</button>';
      return '<div style="margin:2px 0"><span style="color:' + lv[1] + ';font-weight:700">● ' + lv[0] + '</span> <span style="opacity:.75">' + fmtSimClock(it.raisedMin) + '</span> [' + it.source + '] ' + it.txt + (it.count > 1 ? ' <b>×' + it.count + '</b>' : '') + ' · ' + st + btns + '</div>';
    }).join("");
  }
  var rec = document.getElementById("alm56Rec");
  if(rec) rec.innerHTML = ALM56.recovered.length ? ALM56.recovered.slice(0, 10).map(function(r){
    var lv = ALM56LV[r.level] || ALM56LV.info;
    return '<div style="margin:2px 0"><span style="color:' + lv[1] + '">● ' + lv[0] + '</span> <span style="opacity:.75">' + fmtSimClock(r.raisedMin) + ' 发生 → ' + fmtSimClock(r.recoveredMin) + ' 已恢复</span> [' + r.source + '] ' + r.txt + (r.wasAcked ? ' · 恢复前已确认' : '') + '</div>';
  }).join("") : "尚无已恢复记录。";
  if(typeof renderFlood77 === "function") renderFlood77();   /* R77：洪水分析小节同节奏刷新（自身签名守卫） */
  if(typeof renderSupp81 === "function") renderSupp81();   /* R81：报警治理小节同节奏刷新（自身签名守卫） */
  if(typeof renderShelve86 === "function") renderShelve86();   /* R86：报警搁置小节同节奏刷新（自身签名守卫） */
}
function renderFlood77(){
  var el = document.getElementById("alm77Flood"); if(!el) return;
  var a = flood77Agg();
  var sg = supp81Agg();
  var sig = [a.n, a.peakHourly, a.floodMin, a.levels.crit.n, a.levels.warn.n, a.levels.info.n, sg.winSuppressed, sg.suppressed, sg.enabled ? 1 : 0, sg.winShelved, sg.shelved, Math.floor(S.simMin / 30)].join("|");
  if(sig === __flood77Sig) return; __flood77Sig = sig;
  if(a.n === 0){
    el.textContent = "窗口内暂无逐次触发记录（触发日志自 R77 起在触发同点落账，此前触发只有在册聚合计数、无逐次时刻，不回溯伪造）。窗口 = 近 " + CONFIG.r77.winDays + " 日（当前覆盖 " + a.days + " 天），随生产运行积累后四项自动成数。\n" + floodSuppLine81() + "\n" + floodShelveLine86();
    return;
  }
  var lines = [];
  lines.push("窗口触发 " + a.n + " 次（日志全量 " + a.logTotal + " 次）· 覆盖 " + a.days + " 天 · 日均 " + a.dailyAvg + " 次/天 · 峰值小时报警率 " + a.peakHourly + " 次/滚动 " + CONFIG.r77.peakWinMin + " 分");
  lines.push("洪水时段 " + a.floodMin + " 分 · 占窗口运行时长 " + a.floodPct + "%（判据：滚动 " + CONFIG.r77.floodWinMin + " 分内触发 ≥ " + CONFIG.r77.floodMinCount + " 次，EEMUA 191 参考的本模拟采用口径）");
  lines.push("分级构成：紧急 " + a.levels.crit.n + " 次（" + a.levels.crit.pct + "%）· 警告 " + a.levels.warn.n + " 次（" + a.levels.warn.pct + "%）· 提示 " + a.levels.info.n + " 次（" + a.levels.info.pct + "%）");
  if(a.chatter.length){
    lines.push("抖动报警 Top " + a.chatter.length + "（同来源间隔 < " + CONFIG.r77.chatterGapMin + " 分计一次重复）：");
    a.chatter.forEach(function(c, i){ lines.push("  " + (i + 1) + ". [" + c.source + "] 触发 " + c.triggers + " 次 · 抖动重复 " + c.repeats + " 次 · 最短重复间隔 " + c.minGapMin + " 分"); });
  } else lines.push("抖动报警：窗口内无同来源短时重复触发（间隔 < " + CONFIG.r77.chatterGapMin + " 分）。");
  lines.push(floodSuppLine81());   /* R81：抑制读数行（逐源抑制数 + 抑制率 + 恒等；开启时附口径注） */
  lines.push(floodShelveLine86());   /* R86：搁置读数行（窗口搁置中 + 逐源 + 三路恒等 + 当前搁置中来源） */
  el.textContent = lines.join("\n");
}
function renderEv56(){
  var el = document.getElementById("ev56List"); if(!el) return;
  var fEl = document.getElementById("ev56Filter");
  var f = fEl ? fEl.value : "all";
  var today = ev56Today();
  var sig = today.length + "|" + (today.length ? today[today.length - 1].seq : 0) + "|" + f + "|" + Math.floor(S.simMin / 1440);
  if(sig === __ev56Sig) return; __ev56Sig = sig;
  var rows = today.filter(function(e){ return f === "all" || e.type === f; }).slice(-CONFIG.r56.evShowMax).reverse();
  el.innerHTML = rows.length ? rows.map(function(e){
    return '<div style="margin:2px 0;cursor:pointer" data-ev56="' + e.seq + '" title="点击回放：飞往关联设备并看快照"><span style="opacity:.75">' + fmtSimClock(e.min) + '</span> <b>[' + e.label + ']</b> ' + e.msg + (e.linkKey ? ' <span style="opacity:.6">⌖ ' + e.linkKey + '</span>' : '') + '</div>';
  }).join("") : "当日暂无该类关键事件（开工生产后，故障/换型/CIP/交接等事件点会在此落账）。";
}
