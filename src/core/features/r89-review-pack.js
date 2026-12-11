"use strict";
/* ================= [M1] R89 · 经营复盘包（汇编 / 渲染 / 读数口 / 探针 / 断言） =================
 * 本体口径见 CONFIG.r89 头注：pack89Build 在生成时刻对六个既有节做现行
 * 读数快照汇编——月度评审 monthly72Build、KPI 趋势 trend60Series（临时
 * 切 d30 窗读毕即恢复）、三位顾问 DOM 现行输出逐字摘录、交接班 ho82Build
 * 第七节行文、数据体检 HC84.last（未运行如实标注、绝不代跑）、挑战四季
 * done 计数直读。不新算任何口径、不新建任何状态、存档零新增字段。 */
var PACK89 = { last: null };
var PACK89_ADVISORS = [
  { id: "mixText",     name: "产品组合顾问", from: "调度台「产品组合建议」（R26 · 结算口径 MIXSTAT）" },
  { id: "schedCard38", name: "排产顾问",     from: "调度台「排产建议」（R38 · 订单临期 / 无菌水位 / 灭菌队列）" },
  { id: "fcal71Out",   name: "预测校准顾问", from: "需求预测节「预测校准建议」（R71 · 精度台账滚动偏差）" }
];
function pack89R2(x){ return Math.round((+x || 0) * 100) / 100; }
function pack89Esc(s){ return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function pack89DomText(id){
  var el = document.getElementById(id);
  if(!el) return null;
  var t = (el.textContent || "").replace(/^\s+|\s+$/g, "");
  return t ? t : null;
}
function pack89PctTxt(v){ return v == null || !isFinite(v) ? null : ((v >= 0 ? "+" : "") + v.toFixed(1) + "%"); }
function pack89Trend89(){
  var keep = TREND60.win;
  TREND60.win = CONFIG.r89.trendWinKey;
  var all = trend60All();
  TREND60.win = keep;   /* 读毕即恢复面板窗：不留任何状态（指纹把关） */
  var series = {};
  CONFIG.r60.series.forEach(function(k){
    var s = all[k], pts = s.points;
    var f = pts.length ? pts[0] : null, l = pts.length ? pts[pts.length - 1] : null;
    series[k] = { label: TREND60_DEFS[k].label, days: s.days, archivedDays: s.archivedDays, missing: s.missing,
                  n: pts.length, firstV: f ? f.value : null, firstSeq: f ? f.seq : null,
                  lastV: l ? l.value : null, lastSeq: l ? l.seq : null,
                  change: (f && l && pts.length > 1) ? pack89R2(l.value - f.value) : null };
  });
  return { winKey: CONFIG.r89.trendWinKey, days: CONFIG.r89.trendDays, series: series };
}
function pack89Build(){
  var genMin = pack89R2(S.simMin);
  var m = monthly72Build();
  var monthly = { monthNo: m.monthNo, days: m.cur.days, daysElapsed: m.cur.daysElapsed,
    finished: m.cur.finished, revenue: m.cur.revenue, cost: m.cur.ucCats.total, profit: m.cur.profit, fine: m.cur.fine,
    mom: m.mom, sectionsN: m.sections.length,
    targets: { finished: m.targets.finished, finishedTarget: m.targets.finishedTarget, finishedPct: m.targets.finishedPct,
               revenue: m.targets.revenue, revenueTarget: m.targets.revenueTarget, revenuePct: m.targets.revenuePct,
               lateOk: m.targets.lateOk, lateRate: m.targets.lateRate, energyOk: m.targets.energyOk,
               unitEnergy: m.targets.unitEnergy, unitEnergyMax: m.targets.unitEnergyMax,
               projFinished: m.targets.projFinished, projRevenue: m.targets.projRevenue } };
  var trend = pack89Trend89();
  var advisors = PACK89_ADVISORS.map(function(a){
    return { id: a.id, name: a.name, from: a.from, text: pack89DomText(a.id) };
  });
  var h = ho82Build();
  var todos = { total: h.todos.total, recalls: h.todos.recalls.length, overdue: h.todos.overdue.length,
                tanks: h.todos.tanks.length, lines: h.sections[6].lines.slice() };
  var health = HC84.last ? { ran: true, atMin: HC84.last.atMin, passN: HC84.last.passN, allOk: HC84.last.allOk,
                             items: HC84.last.items.map(function(it){ return { name: it.name, pass: !!it.pass, text: it.text }; }) }
                          : { ran: false };
  var seasons = [
    { name: "第二季", round: "R32", done: chalDoneCount32(), total: CHAL_DEFS32.length },
    { name: "第三季", round: "R64", done: chal64DoneCount(), total: CHAL_DEFS64.length },
    { name: "第四季", round: "R75", done: chal75DoneCount(), total: CHAL_DEFS75.length },
    { name: "第五季", round: "R85", done: chal85DoneCount(), total: CHAL_DEFS85.length }
  ];
  var challenges = { seasons: seasons,
    done: seasons.reduce(function(a, s){ return a + s.done; }, 0),
    total: seasons.reduce(function(a, s){ return a + s.total; }, 0) };
  var genClock = fmtSimClock(genMin), genDay = Math.floor(genMin / 1440) + 1;
  var sources = [
    { sec: "一、月度评审摘要", from: "月度评审（R72）", caliber: "monthly72Build 本月汇编头条读数（产量 / 收入 / 成本 = UC55 科目合计 / 利润 / 环比 momPct31 / 目标达成 monthAgg50）", genMin: genMin },
    { sec: "二、KPI 趋势近 30 日要点", from: "KPI 趋势（R60）", caliber: "trend60Series 近 30 日窗五序列首尾值与变化（已落账生产日 · 日粒度台账）", genMin: genMin },
    { sec: "三、顾问结论原文", from: "产品组合建议（R26）/ 排产建议（R38）/ 预测校准建议（R71）", caliber: "三节当前 DOM 输出逐字摘录 · 建议性 · 非指令", genMin: genMin },
    { sec: "四、交接班待办", from: "交接班报告（R82）", caliber: "ho82Build 第七节待办交接当前未结项行文（生成时点现态）", genMin: genMin },
    { sec: "五、数据体检结论", from: "数据体检（R84）", caliber: "HC84 最近一次运行的七项结论（未运行如实标注 · 不代跑）", genMin: genMin },
    { sec: "六、挑战进度", from: "经营挑战第二至五季（R32 / R64 / R75 / R85）", caliber: "各季 done 计数与 DEFS 总数直读（本厂无独立第一季系统 · 沿 R76 在册注记）", genMin: genMin }
  ];
  var d = { genMin: genMin, genClock: genClock, genDay: genDay,
            monthly: monthly, trend: trend, advisors: advisors, todos: todos,
            health: health, challenges: challenges, sources: sources };
  d.sections = pack89Sections(d);
  return d;
}
function pack89Sections(d){
  var out = [];
  var mo = d.monthly, tg = mo.targets;
  var l1 = [];
  l1.push("第 " + mo.monthNo + " 月（已落账 " + mo.days + " 日 · 本月已过 " + mo.daysElapsed + " 日）：产量 " + fmt(Math.round(mo.finished)) + " 瓶 · 收入 " + fmtMoney(mo.revenue) + " · 成本 " + fmtMoney(mo.cost) + "（UC55 科目合计）· 利润 " + fmtMoney(mo.profit) + " · 迟交罚金 " + fmtMoney(mo.fine) + "。（来源：月度评审 R72 本月汇编）");
  l1.push("目标达成：产量 " + fmt(Math.round(tg.finished)) + " / 目标 " + fmt(Math.round(tg.finishedTarget)) + " 瓶（" + (tg.finishedPct == null ? "—" : tg.finishedPct.toFixed(1) + "%") + "）· 收入 " + fmtMoney(tg.revenue) + " / 目标 " + fmtMoney(tg.revenueTarget) + "（" + (tg.revenuePct == null ? "—" : tg.revenuePct.toFixed(1) + "%") + "）· 迟交纪律 " + (tg.lateOk ? "✔ 达标" : "✘ 未达标") + " · 单位能耗 " + (tg.energyOk ? "✔ 达标" : "✘ 未达标") + "。（来源：月度目标汇算 monthAgg50 · R50 口径）");
  if(mo.mom){
    var mp = function(v){ return pack89PctTxt(v) || "—"; };
    l1.push("环比（vs 上一自然月，同式汇算）：产量 " + mp(mo.mom.finished) + " · 收入 " + mp(mo.mom.revenue) + " · 利润 " + mp(mo.mom.profit) + " · 罚金 " + mp(mo.mom.fine) + " · 净碳排 " + mp(mo.mom.carbon) + "。（来源：月度评审 R72 第十一节环比口径）");
  } else l1.push("环比：首月无环比（上一自然月无已落账数据，不编造）。（来源：月度评审 R72 第十一节环比口径）");
  if(tg.projFinished != null) l1.push("月末投影（月累计 ÷ 本月已过天数 × 30 天 · 投影口径、非实测）：产量 " + fmt(Math.round(tg.projFinished)) + " 瓶 · 收入 " + fmtMoney(tg.projRevenue) + "。（来源：月度评审 R72 投影口径）");
  out.push({ title: "一、月度评审摘要", src: "月度评审（R72）monthly72Build 本月汇编 · 十一节头条读数", lines: l1 });
  var l2 = [];
  CONFIG.r60.series.forEach(function(k){
    var s = d.trend.series[k], def = TREND60_DEFS[k];
    if(!s.n){ l2.push(s.label + "：尚无已落账日样本（窗口 " + s.days + " 天 · 有效点 0）。"); return; }
    var chg = s.change == null ? "单点、无变化可计" : ("变化 " + (s.change >= 0 ? "+" : "−") + def.fmt(Math.abs(s.change)).replace(/^¥/, "¥"));
    l2.push(s.label + "：窗首 " + def.fmt(s.firstV) + "（第 " + s.firstSeq + " 个落账日）→ 窗尾 " + def.fmt(s.lastV) + "（第 " + s.lastSeq + " 个落账日）· " + chg + "（窗口 " + s.days + " 天 · 有效点 " + s.n + (s.missing ? " · 缺数 " + s.missing + " 天" : "") + "）。");
  });
  l2.push("窗口 = 近 " + d.trend.days + " 个已落账生产日（不含当日未归档段）。（来源：KPI 趋势 R60 五序列 · trend60Series）");
  out.push({ title: "二、KPI 趋势近 30 日要点", src: "KPI 趋势（R60）trend60Series · 近 30 日窗五序列", lines: l2 });
  var l3 = [];
  d.advisors.forEach(function(a){
    l3.push("【" + a.name + " · " + a.from + " · " + CONFIG.r89.advisorNote + "】");
    l3.push(a.text == null ? "暂无（该节当前界面无输出）。" : a.text);
  });
  out.push({ title: "三、顾问结论原文（逐字摘录）", src: "产品组合建议（R26）/ 排产建议（R38）/ 预测校准建议（R71）三节当前 DOM 输出", lines: l3 });
  var l4 = ["未结项合计 " + d.todos.total + " 项（进行中召回 " + d.todos.recalls + " · 已到期未结订单 " + d.todos.overdue + " 单 · 周期中段的罐 " + d.todos.tanks + " 罐 · 调配在制批次 1）。（来源：交接班报告 R82 第七节）"];
  d.todos.lines.forEach(function(x){ l4.push(x); });
  out.push({ title: "四、交接班待办（当前未结项）", src: "交接班报告（R82）ho82Build 第七节 · 生成时点现态", lines: l4 });
  var l5 = [];
  if(d.health.ran){
    l5.push("最近一次运行于 " + fmtSimClock(d.health.atMin) + "（sim 时刻）： " + d.health.passN + " / 7 项通过" + (d.health.allOk ? " · 全部通过 ✅" : " · 异常项：" + d.health.items.filter(function(i){ return !i.pass; }).map(function(i){ return i.name; }).join("、")) + "。（来源：数据体检 R84 最近一次运行结论）");
    d.health.items.forEach(function(it){ l5.push((it.pass ? "✅ " : "✘ ") + it.name + "：" + it.text); });
  } else {
    l5.push("未运行——数据体检（R84）自本会话起从未运行过，本简报如实标注、不代跑冒充；点抽屉「数据体检 · 运行数据体检」后重新生成简报即可纳入其七项结论。（来源：数据体检 R84 · HC84 运行留存）");
  }
  out.push({ title: "五、数据体检结论", src: "数据体检（R84）HC84.last 最近一次运行（简报不代跑）", lines: l5 });
  var l6 = d.challenges.seasons.map(function(s){ return s.name + "（" + s.round + "）：" + s.done + " / " + s.total + " 完成"; });
  l6.push("合计：" + d.challenges.done + " / " + d.challenges.total + " 完成（本厂无独立「第一季」系统，R30 新手任务链非挑战季、不在此列——沿 R76 在册注记，不编造）。（来源：经营挑战各季 done 计数直读）");
  out.push({ title: "六、挑战进度", src: "经营挑战第二至五季（R32 / R64 / R75 / R85）done 计数", lines: l6 });
  var l7 = d.sources.map(function(s, i){ return (i + 1) + ". " + s.sec + " —— 来源节：" + s.from + " · 口径：" + s.caliber + " · 生成 sim 时刻：" + fmtSimClock(s.genMin) + "（第 " + (Math.floor(s.genMin / 1440) + 1) + " 天）"; });
  out.push({ title: "附、来源清单", src: "本简报全部读数的来源节与口径 · 生成时刻冻结快照", lines: l7 });
  return out;
}
var __pack89Sig = "";
function renderPack89(){
  var out = document.getElementById("pack89Out"); if(!out) return;
  var hc = HC84.last;
  var sig = [Math.floor(S.simMin), DAYREP.history.length, Math.round(S.finished),
             hc ? hc.atMin + "_" + hc.passN : "none",
             chalDoneCount32(), chal64DoneCount(), chal75DoneCount(), chal85DoneCount(),
             pack89DomText("mixText") ? pack89DomText("mixText").length : 0,
             pack89DomText("fcal71Out") ? pack89DomText("fcal71Out").length : 0].join("|");
  if(sig === __pack89Sig && PACK89.last) return; __pack89Sig = sig;
  var d = pack89Build(); PACK89.last = d;
  out.innerHTML = d.sections.map(function(s){
    return '<div style="margin:0 0 10px"><div style="font-weight:700;font-size:13px">' + pack89Esc(s.title) + '</div>'
      + '<div style="opacity:.65;font-size:11.5px;margin:1px 0 3px">数据来源：' + pack89Esc(s.src) + '</div>'
      + s.lines.map(function(x){ return '<div style="font-size:12.5px;line-height:1.7;white-space:pre-wrap">' + pack89Esc(x) + '</div>'; }).join("") + '</div>';
  }).join("");
  var dl = document.getElementById("pack89DlBtn"); if(dl) dl.disabled = false;
}
function pack89Generate(){
  __pack89Sig = ""; renderPack89();
  var d = PACK89.last;
  if(d) log("🗂 经营复盘包已生成（第 " + d.genDay + " 天 " + d.genClock + " 快照）：本月产量 " + fmt(Math.round(d.monthly.finished)) + " 瓶 · 利润 " + fmtMoney(d.monthly.profit) + " · 体检 " + (d.health.ran ? (d.health.passN + "/7 项通过") : "未运行（如实标注）") + " · 挑战合计 " + d.challenges.done + "/" + d.challenges.total + "——六节全部为各源节现行读数快照、简报尾附来源清单。", "good");
  return d;
}
function pack89Html(d){
  d = d || PACK89.last || pack89Build();
  var body = d.sections.map(function(s){
    return "<h2>" + pack89Esc(s.title) + "</h2><p class=\"src\">数据来源：" + pack89Esc(s.src) + "</p>" + s.lines.map(function(x){ return "<p>" + pack89Esc(x) + "</p>"; }).join("\n");
  }).join("\n");
  return "<!DOCTYPE html>\n<html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>经营复盘包 · 第 " + d.genDay + " 天</title>"
    + "<style>body{font-family:system-ui,'PingFang SC','Microsoft YaHei',sans-serif;max-width:860px;margin:24px auto;padding:0 16px;line-height:1.75;color:#1c2733}h1{font-size:21px}h2{font-size:16px;margin-top:22px}.src{color:#667;font-size:12px}p{margin:5px 0;white-space:pre-wrap}</style></head><body>"
    + "<h1>经营复盘包（第 " + d.genDay + " 天 · " + pack89Esc(d.genClock) + " 生成快照）</h1><p class=\"src\">本简报全部读数 = 生成时刻各既有节的现行读数快照汇编（不新算口径、不编造数字）；顾问结论为建议性 · 非指令；数据体检未运行如实标注、不代跑。</p>"
    + body + "</body></html>";
}
function pack89Download(){
  var d = PACK89.last || pack89Generate();
  if(!d) return;
  var blob = new Blob([pack89Html(d)], { type: "text/html;charset=utf-8" });
  var a2 = document.createElement("a"); a2.href = URL.createObjectURL(blob);
  a2.download = "经营复盘包-day" + d.genDay + ".html";
  document.body.appendChild(a2); a2.click();
  setTimeout(function(){ URL.revokeObjectURL(a2.href); a2.remove(); }, 400);
}
document.addEventListener("click", function(ev){
  if(ev.target && ev.target.id === "pack89GenBtn") pack89Generate();
  if(ev.target && ev.target.id === "pack89DlBtn") pack89Download();
});
function pack89Fp(){
  var hc = HC84.last;
  return ho82Fp() + "|" + DAYREP.history.length + "|" + (hc ? hc.atMin + "_" + hc.passN + "_" + (hc.allOk ? 1 : 0) : "hcNone")
    + "|" + chalDoneCount32() + "," + chal64DoneCount() + "," + chal75DoneCount() + "," + chal85DoneCount()
    + "|" + (pack89DomText("mixText") || "").length + "," + (pack89DomText("schedCard38") || "").length + "," + (pack89DomText("fcal71Out") || "").length
    + "|" + TREND60.win;
}
window.__r89 = function(){
  var d = PACK89.last || pack89Build();
  return { cfg: CONFIG.r89, genMin: d.genMin, monthly: d.monthly, trend: d.trend,
           advisors: d.advisors, todos: { total: d.todos.total, recalls: d.todos.recalls, overdue: d.todos.overdue, tanks: d.todos.tanks },
           health: d.health.ran ? { ran: true, atMin: d.health.atMin, passN: d.health.passN, allOk: d.health.allOk } : { ran: false },
           challenges: d.challenges, sources: d.sources, sections: d.sections.length };
};
window.__r89Probe = {
  /* A 项探针：同状态冻结比对——① 月度四头条 + 目标达成与 monthly72Build
   * 现行汇编逐项差 = 0；② 趋势五序列与 trend60Series（d30 窗、探针自切
   * 窗自恢复）首尾值逐项一致；③ 顾问摘录与源节 DOM textContent 逐字
   * 一致；④ 待办行文与 ho82Build 第七节逐字一致；⑤ 体检未运行工况：
   * 暂存并清 HC84.last 后汇编——简报如实标注未运行、HC84.last 保持
   * null（未代跑）、指纹不变，验毕逐字还原；⑥ 挑战合计与四季计数直
   * 读一致；⑦ 来源清单六项齐备且生成时刻同源；⑧ HTML 与页内版关键
   * 数字双含；⑨ 全程指纹 pure。 */
  packRun89: function(){
    var res = { ok: false };
    var fpA = pack89Fp();
    var d = pack89Build();
    res.pure = pack89Fp() === fpA;
    var m2 = monthly72Build();
    res.mDiff = Math.max(Math.abs(d.monthly.finished - m2.cur.finished), Math.abs(d.monthly.revenue - m2.cur.revenue),
                         Math.abs(d.monthly.cost - m2.cur.ucCats.total), Math.abs(d.monthly.profit - m2.cur.profit),
                         Math.abs((d.monthly.targets.finishedPct || 0) - (m2.targets.finishedPct || 0)),
                         Math.abs((d.monthly.targets.revenuePct || 0) - (m2.targets.revenuePct || 0)));
    var keepW = TREND60.win; TREND60.win = CONFIG.r89.trendWinKey; var all = trend60All(); TREND60.win = keepW;
    res.tOk = true; res.tDiff = 0;
    CONFIG.r60.series.forEach(function(k){
      var s = all[k], b = d.trend.series[k];
      var f = s.points.length ? s.points[0].value : null, l = s.points.length ? s.points[s.points.length - 1].value : null;
      if((f == null) !== (b.firstV == null) || (l == null) !== (b.lastV == null)) res.tOk = false;
      if(f != null && b.firstV != null) res.tDiff = Math.max(res.tDiff, Math.abs(f - b.firstV));
      if(l != null && b.lastV != null) res.tDiff = Math.max(res.tDiff, Math.abs(l - b.lastV));
      if(s.points.length !== b.n) res.tOk = false;
    });
    res.advOk = d.advisors.every(function(a){ return a.text === pack89DomText(a.id); });
    var h2 = ho82Build();
    res.todoOk = JSON.stringify(d.todos.lines) === JSON.stringify(h2.sections[6].lines) && d.todos.total === h2.todos.total;
    var keepH = HC84.last;
    HC84.last = null;
    var fpB = pack89Fp();
    var d2 = pack89Build();
    res.notRunOk = d2.health.ran === false && HC84.last === null && pack89Fp() === fpB
                && d2.sections[4].lines.join("").indexOf("未运行") >= 0;
    HC84.last = keepH;
    res.healthOk = keepH ? (d.health.ran === true && d.health.passN === keepH.passN && d.health.items.length === 7
                            && d.health.items.every(function(it, ix){ return it.pass === !!keepH.items[ix].pass; }))
                         : (d.health.ran === false);
    res.chalOk = d.challenges.done === chalDoneCount32() + chal64DoneCount() + chal75DoneCount() + chal85DoneCount()
              && d.challenges.total === CHAL_DEFS32.length + CHAL_DEFS64.length + CHAL_DEFS75.length + CHAL_DEFS85.length;
    res.srcOk = d.sources.length === 6 && d.sections.length === 7 && d.sections[6].lines.length === 6
             && d.sources.every(function(s){ return s.genMin === d.genMin; });
    var html = pack89Html(d);
    res.htmlOk = html.indexOf("经营复盘包") >= 0 && html.indexOf("来源清单") >= 0
              && html.indexOf(fmt(Math.round(d.monthly.finished))) >= 0
              && html.indexOf(pack89Esc(d.todos.lines[0] || "")) >= 0;
    __pack89Sig = ""; renderPack89();
    var outEl = document.getElementById("pack89Out");
    res.panelOk = !!outEl && outEl.textContent.indexOf("月度评审摘要") >= 0 && outEl.textContent.indexOf("来源清单") >= 0;
    res.lazyOk = CONFIG.r59.lazySections59.indexOf("pack89") >= 0;
    res.ok = res.pure && res.mDiff === 0 && res.tOk && res.tDiff === 0 && res.advOk && res.todoOk && res.notRunOk
          && res.healthOk && res.chalOk && res.srcOk && res.htmlOk && res.panelOk && res.lazyOk;
    return res;
  }
};
window.__r89Check = function(){
  var c88 = window.__r88Check();
  var out = {}; Object.keys(c88).forEach(function(k){ out[k] = c88[k]; });
  out.r89 = window.__r89();
  var d = pack89Build();
  var fpA = pack89Fp(); pack89Build(); var pureOk = pack89Fp() === fpA;
  var env = saveBuildEnvelope();
  out.r89assert = {
    configOk: !!(CONFIG.r89 && CONFIG.r89.trendDays === 30 && CONFIG.r89.trendWinKey === "d30" && CONFIG.r89.advisorIds.length === 3 && CONFIG.r89.dlFormat === "html"),
    panelOk: !!document.getElementById("pack89Out") && !!document.getElementById("pack89GenBtn") && !!document.getElementById("pack89DlBtn"),
    lazyOk: CONFIG.r59.lazySections59.indexOf("pack89") >= 0,
    srcOk: d.sources.length === 6 && d.sections.length === 7 && d.sections[6].lines.length === 6,
    monthlyOk: Math.abs(d.monthly.finished - monthly72Build().cur.finished) < 1e-9 && Math.abs(d.monthly.profit - monthly72Build().cur.profit) < 1e-9,
    advOk: d.advisors.every(function(a){ return a.text === pack89DomText(a.id); }),
    healthOk: HC84.last ? (d.health.ran === true && d.health.passN === HC84.last.passN) : (d.health.ran === false),
    chalOk: d.challenges.done === chalDoneCount32() + chal64DoneCount() + chal75DoneCount() + chal85DoneCount(),
    pureOk: pureOk,
    saveOk: !("pack89" in env.payload),
    whOk: window.__whCheck().ok
  };
  out.r89assert.ok = out.r89assert.configOk && out.r89assert.panelOk && out.r89assert.lazyOk && out.r89assert.srcOk
                  && out.r89assert.monthlyOk && out.r89assert.advOk && out.r89assert.healthOk && out.r89assert.chalOk
                  && out.r89assert.pureOk && out.r89assert.saveOk && out.r89assert.whOk;
  return out;
};

