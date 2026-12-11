"use strict";
/* ================= R64 · 换型成本矩阵（CO64 事件流只读汇算） + 挑战第三季（CHAL64） =================
 * 【A 项 · 换型分析】CO64.events 在既有换型事件点同点落账（全厂 startChangeover
 * 与 CO_STATS 计数同点 / 按线 startLineCo36 与本线清线报废同点，R63 订单结算
 * 台账同先例），字段全取事件点当刻既有量（口径见 CONFIG.r64 注）：起止产品 /
 * 线别（L0/L1/UP 上游）/ 模式 / 排空分钟（实测，立即恒 0）/ 损失瓶数（清线报废
 * 当刻量）/ 换型用水（全厂按 changeoverEvent 定额、按线记 0 不新造）。
 * co64Agg 为读数时纯派生：① 产品对矩阵 5×5（次数 / 平均排空 / 平均损失，
 * 无样本格 null 如实留空）；② 按线汇总（次数 / 总损失 / 总用水 / 占当期产量
 * 比例——按线行分母 = 本线累计产出 l.done、上游行 = 全厂累计 S.finished）；
 * ③ 最贵换型对 Top N（平均损失降序、同值次数降序）。汇算零副作用（探针指纹
 * 自证）；按 R59 懒渲染口径接入（lazySections59 登记 co64、renderKpis 懒构建
 * 门内同节奏签名守卫刷新）。事件流随存档 co64 字段往返、重置 co64Reset64 清零。
 * 【B 项 · 挑战第三季】CHAL64 四条全挂既有数据源/结算点、不新建第二套计数：
 * ① 单班 OEE——chal64OnBoundary 在班次交接点（与 handoverMake49 / shift53
 * 同点）对 OEE52.cum 快照做差（SHIFT53 快照链同法），纯函数 chal64JudgeShift
 * 以 oee52Rates 原式判定双线均 ≥ 阈值且双线计划分钟 ≥ 完整班次下限；
 * ② 报警纪律——同点以 R56 报警账判定班次窗内紧急报警的未确认跨度（发生 →
 * 确认 / 恢复 / 班次末，搁置时长不扣除、口径从严），违规班次清零连续计数；
 * ③ 覆盖安全——chal64OnDayArchive 在 archiveDay（生产日结束）同点读 cover54()；
 * ④ 预测达标——读数时读 fc55Backtest()，样本不足只显示进度不判负。
 * 首个交接只起基线不判定（OEE 快照与报警窗同口径，与 SHIFT53 旧档重起算同理）。
 * 完成在判定点/渲染判定留痕（日志 🏆），进度随存档 chal64 字段往返、重置
 * chal64Reset64 清零。计时全走仿真分钟（时间基准总表第 62 项）。 */
var CO64 = { events: [] };
function co64Record64(ev){
  CO64.events.push({ t: Math.round(S.simMin * 100) / 100, line: ev.line, from: ev.from, to: ev.to,
    mode: ev.mode, drainMin: Math.round((ev.drainMin || 0) * 100) / 100,
    loss: Math.round((ev.loss || 0) * 10) / 10, water: Math.round((ev.water || 0) * 100) / 100 });
  if(CO64.events.length > 2000) CO64.events.splice(0, CO64.events.length - 2000);
}
function co64Reset64(){ CO64.events = []; __co64Sig = ""; }
function co64LineLabel(key){
  if(key === "UP") return "上游（全厂换型）";
  var ix = key === "L1" ? 1 : 0;
  return (lines[ix] ? lines[ix].name : (ix + 1) + " 号灌装线");
}
function co64Agg(){
  var sums = {};
  PRODUCTS.forEach(function(a){ PRODUCTS.forEach(function(b){ sums[a.id + ">" + b.id] = { n: 0, drain: 0, loss: 0 }; }); });
  var byLineMap = { L0: { n: 0, loss: 0, water: 0 }, L1: { n: 0, loss: 0, water: 0 }, UP: { n: 0, loss: 0, water: 0 } };
  var lossTotal = 0;
  CO64.events.forEach(function(e){
    var s = sums[e.from + ">" + e.to]; if(s){ s.n++; s.drain += e.drainMin || 0; s.loss += e.loss || 0; }
    var bl = byLineMap[e.line]; if(bl){ bl.n++; bl.loss += e.loss || 0; bl.water += e.water || 0; }
    lossTotal += e.loss || 0;
  });
  var matrix = {};
  PRODUCTS.forEach(function(a){ matrix[a.id] = {}; PRODUCTS.forEach(function(b){
    var s = sums[a.id + ">" + b.id];
    matrix[a.id][b.id] = (a.id === b.id || s.n === 0) ? null
      : { n: s.n, avgDrain: Math.round(s.drain / s.n * 100) / 100, avgLoss: Math.round(s.loss / s.n * 10) / 10 };
  }); });
  var byLine = ["L0", "L1", "UP"].map(function(k){
    var bl = byLineMap[k];
    var prod = k === "UP" ? S.finished : (lines[k === "L1" ? 1 : 0] ? lines[k === "L1" ? 1 : 0].done : 0);
    return { key: k, label: co64LineLabel(k), n: bl.n, loss: Math.round(bl.loss * 10) / 10,
             water: Math.round(bl.water * 100) / 100, prod: Math.round(prod),
             share: prod > 0 ? Math.round(bl.loss / prod * 10000) / 10000 : null };
  });
  var cells = [];
  PRODUCTS.forEach(function(a){ PRODUCTS.forEach(function(b){ var c = matrix[a.id][b.id]; if(c) cells.push({ from: a.id, fromName: a.name, to: b.id, toName: b.name, n: c.n, avgDrain: c.avgDrain, avgLoss: c.avgLoss }); }); });
  cells.sort(function(x, y){ return (y.avgLoss - x.avgLoss) || (y.n - x.n); });
  return { total: CO64.events.length, matrix: matrix, byLine: byLine,
           top: cells.slice(0, CONFIG.r64.topN), lossTotal: Math.round(lossTotal * 10) / 10, finishedTotal: Math.round(S.finished) };
}
var __co64Sig = "";
function renderCo64(){
  var elM = document.getElementById("co64Matrix"); if(!elM) return;
  var a = co64Agg();
  var sig = [a.total, a.lossTotal, Math.floor(S.simMin / 60)].join("|");
  if(sig === __co64Sig) return; __co64Sig = sig;
  var elL = document.getElementById("co64Lines"), elT = document.getElementById("co64Top");
  if(!a.total){
    elM.textContent = "数据积累中——换型事件流自 R64 起在换型事件点逐条落账，目前尚无记录；做一次按线换型或全厂换型后出数（R64 之前的换型只有次数计数、无逐条记录，不回溯编造）。";
    if(elL) elL.textContent = "数据积累中——尚无换型事件。";
    if(elT) elT.textContent = "数据积累中——尚无换型事件。";
    return;
  }
  var th = "padding:4px 6px;border:1px solid rgba(148,163,184,.35);text-align:left;vertical-align:top;font-weight:600";
  var td = "padding:4px 6px;border:1px solid rgba(148,163,184,.25);text-align:left;vertical-align:top;font-weight:500";
  var html = "<table style=\"border-collapse:collapse;width:100%;font-size:11.5px;line-height:1.5\"><tr><th style=\"" + th + "\">从 ＼ 到</th>"
    + PRODUCTS.map(function(p){ return "<th style=\"" + th + "\">" + p.name + "</th>"; }).join("") + "</tr>";
  PRODUCTS.forEach(function(a2){
    html += "<tr><th style=\"" + th + "\">" + a2.name + "</th>" + PRODUCTS.map(function(b){
      if(a2.id === b.id) return "<td style=\"" + td + ";color:#9ca3af\">—（同产品）</td>";
      var c = a.matrix[a2.id][b.id];
      if(!c) return "<td style=\"" + td + ";color:#9ca3af\">无样本</td>";
      return "<td style=\"" + td + "\">" + c.n + " 次<br>排空 " + c.avgDrain.toFixed(1) + " 分<br>损失 " + fmt(Math.round(c.avgLoss)) + " 瓶/次</td>";
    }).join("") + "</tr>";
  });
  html += "</table><div style=\"margin-top:4px\">全程累计换型 " + a.total + " 次 · 总损失 " + fmt(Math.round(a.lossTotal)) + " 瓶（事件流全量，与按线汇总同源）。</div>";
  elM.innerHTML = html;
  if(elL) elL.textContent = a.byLine.map(function(r){
    return r.label + "：换型 " + r.n + " 次 · 总损失 " + fmt(Math.round(r.loss)) + " 瓶 · 换型用水 " + r.water.toFixed(1) + " m³ · 当期产出 " + fmt(r.prod) + " 瓶 · 损失占产出 " + (r.share == null ? "—（尚无产出）" : (r.share * 100).toFixed(2) + "%");
  }).join("\n");
  if(elT) elT.textContent = a.top.length ? a.top.map(function(c, i){
    return "第 " + (i + 1) + " 贵：" + c.fromName + " → " + c.toName + " · 平均损失 " + fmt(Math.round(c.avgLoss)) + " 瓶/次（" + c.n + " 次 · 平均排空 " + c.avgDrain.toFixed(1) + " 分）";
  }).join("\n") : "数据积累中——尚无产品对样本。";
}
function co64Fp(){
  return maintFp54() + "|" + CO64.events.length + "|" + (CO64.events.length ? CO64.events[CO64.events.length - 1].t : 0);
}
var CHAL64 = { done: {}, celebrated: false, oeeSnap: null, oeeSnapAt: null, lastShift: null, almStreak: 0, almWinStart: null, almLast: null, coverLast: null };
var CHAL_DEFS64 = [
  { key: "oeeShift", label: "单班 OEE 双线均 ≥ 70%", src: "R52 OEE 子账 · 班次交接点判定" },
  { key: "almDisc", label: "报警纪律：连续 3 个班次无紧急报警超时未确认", src: "R56 报警账 · 班次交接点判定" },
  { key: "cover", label: "覆盖安全：任一生产日结束时原料覆盖 ≥ 1.0 天", src: "R54 覆盖口径 · 日报归档点判定" },
  { key: "fc", label: "预测达标：回测样本 ≥ 5 日且 MAPE ≤ 40%", src: "R55 回测口径 · 读数判定" }
];
function chal64OeeSnapNow(){
  return lines.map(function(l, i){ var c = oee52Cell(OEE52.cum, i), o = oee52Blank(); Object.keys(o).forEach(function(k){ o[k] = c[k]; }); return o; });
}
function chal64JudgeShift(cells){
  var thr = CONFIG.r64.chalOeeShiftMin, planMin = CONFIG.r64.chalOeeShiftPlanMin;
  var rates = cells.map(function(c){ return oee52Rates(c).oee; });
  var pass = cells.length > 0 && cells.every(function(c){ return c.plan >= planMin; })
    && rates.every(function(x){ return x != null && x >= thr; });
  return { pass: pass, oee: rates };
}
function chal64AlmSpan(it, endMin){
  if(it.raisedMin == null) return 0;
  if(it.ackMin != null) return Math.max(0, it.ackMin - it.raisedMin);
  if(it.recoveredMin != null) return Math.max(0, it.recoveredMin - it.raisedMin);
  return Math.max(0, endMin - it.raisedMin);
}
function chal64AlmViolation(items, endMin){
  var thr = CONFIG.r64.chalAlmTimeoutMin, bad = [];
  items.forEach(function(it){
    if(it.level !== "crit" || it.raisedMin == null) return;
    var sp = chal64AlmSpan(it, endMin);
    if(sp > thr) bad.push({ key: it.key, spanMin: Math.round(sp * 10) / 10 });
  });
  return bad;
}
function chal64AlmItemsNow(){
  var out = [];
  Object.keys(ALM56.items).forEach(function(k){
    var it = ALM56.items[k];
    if(ALM56.active[k]) out.push({ key: k, level: it.level, status: it.status, raisedMin: it.raisedMin, ackMin: it.ackMin, recoveredMin: null });
  });
  ALM56.recovered.forEach(function(r){ out.push({ key: r.key, level: r.level, status: "recovered", raisedMin: r.raisedMin, ackMin: null, recoveredMin: r.recoveredMin }); });
  return out;
}
function chal64AlmJudgeShift(items, endMin){
  var bad = chal64AlmViolation(items, endMin);
  if(bad.length) CHAL64.almStreak = 0; else CHAL64.almStreak++;
  CHAL64.almLast = { atMin: Math.round(endMin * 100) / 100, violations: bad, streak: CHAL64.almStreak };
  if(CHAL64.almStreak >= CONFIG.r64.chalAlmShifts) chal64Mark("almDisc");
  return bad;
}
function chal64OnBoundary(prevKey, nowInfo){
  var cur = chal64OeeSnapNow();
  if(CHAL64.oeeSnap){
    var cells = cur.map(function(c, i){
      var b = CHAL64.oeeSnap[i] || oee52Blank(), o = oee52Blank();
      Object.keys(o).forEach(function(k){ o[k] = Math.max(0, c[k] - (b[k] || 0)); });
      return o;
    });
    var j = chal64JudgeShift(cells);
    CHAL64.lastShift = { startMin: CHAL64.oeeSnapAt, endMin: Math.round(S.simMin * 100) / 100,
      name: prevKey === "day" ? "白班" : "夜班",
      oee: j.oee.map(function(x){ return x == null ? null : Math.round(x * 10000) / 10000; }),
      plan: cells.map(function(c){ return Math.round(c.plan); }), pass: j.pass };
    if(j.pass) chal64Mark("oeeShift");
  }
  CHAL64.oeeSnap = cur; CHAL64.oeeSnapAt = Math.round(S.simMin * 100) / 100;
  if(CHAL64.almWinStart == null){
    CHAL64.almWinStart = Math.round(S.simMin * 100) / 100;
  } else {
    var ws = CHAL64.almWinStart;
    var items = chal64AlmItemsNow().filter(function(it){
      return it.raisedMin != null && it.raisedMin < S.simMin && !(it.recoveredMin != null && it.recoveredMin <= ws);
    });
    chal64AlmJudgeShift(items, S.simMin);
    CHAL64.almWinStart = Math.round(S.simMin * 100) / 100;
  }
  __chal64Sig = ""; if(typeof renderChal64 === "function") renderChal64();
}
function chal64OnDayArchive(){
  var c = cover54();
  if(c.coverageDays == null) return;
  CHAL64.coverLast = { atMin: Math.round(S.simMin * 100) / 100, days: c.coverageDays };
  if(c.coverageDays >= CONFIG.r64.chalCoverDaysMin) chal64Mark("cover");
  __chal64Sig = ""; if(typeof renderChal64 === "function") renderChal64();
}
function chal64DoneCount(){ return CHAL_DEFS64.filter(function(d){ return CHAL64.done[d.key] != null; }).length; }
function chal64Mark(key){
  if(CHAL64.done[key] != null) return;
  CHAL64.done[key] = Math.round(S.simMin);
  var def = null; CHAL_DEFS64.forEach(function(d){ if(d.key === key) def = d; });
  var ev = chal64Eval(key);
  log("🏆 挑战第三季完成（" + chal64DoneCount() + "/" + CHAL_DEFS64.length + "）：「" + (def ? def.label : key) + "」· 达成值 " + ev.curTxt + " / 目标 " + ev.tgtTxt + " · 完成于第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin) + "。", "good");
  if(chal64DoneCount() >= CHAL_DEFS64.length && !CHAL64.celebrated){
    CHAL64.celebrated = true;
    log("🏆 经营挑战第三季全部完成——单班 OEE / 报警纪律 / 覆盖安全 / 预测达标四条新系统硬线全部拿下。", "good");
  }
}
function chal64Eval(key){
  var C = CONFIG.r64;
  if(key === "oeeShift"){
    var ls = CHAL64.lastShift;
    if(!ls) return { cur: 0, target: C.chalOeeShiftMin, pct: 0, done: false, curTxt: "尚无完整班次结算", tgtTxt: "双线均 ≥" + Math.round(C.chalOeeShiftMin * 100) + "%", note: "班次交接点以 R52 子账快照做差判定（与班次绩效同边界）；首个交接只起基线。双线计划分钟各 ≥" + C.chalOeeShiftPlanMin + " 分才算完整班次（防小样本冒领）。" };
    var mn = Math.min.apply(null, ls.oee.map(function(x){ return x == null ? 0 : x; }));
    return { cur: mn, target: C.chalOeeShiftMin, pct: Math.min(1, mn / C.chalOeeShiftMin), done: !!ls.pass,
      curTxt: "最近班（" + ls.name + "）双线 OEE " + ls.oee.map(function(x){ return x == null ? "—" : Math.round(x * 100) + "%"; }).join(" / "),
      tgtTxt: "双线均 ≥" + Math.round(C.chalOeeShiftMin * 100) + "%",
      note: "最近结算班次：" + ls.name + "（" + fmtSimClock(ls.startMin) + "→" + fmtSimClock(ls.endMin) + " · 计划 " + ls.plan.join(" / ") + " 分）" + (ls.pass ? "——已达标" : "——未达标，下一班继续") + "；判定用 R52 三率原式（可用×性能×合格），不另立口径。" };
  }
  if(key === "almDisc"){
    return { cur: CHAL64.almStreak, target: C.chalAlmShifts, pct: CHAL64.almStreak / C.chalAlmShifts, done: CHAL64.almStreak >= C.chalAlmShifts,
      curTxt: "连续 " + CHAL64.almStreak + " 班达标", tgtTxt: "连续 " + C.chalAlmShifts + " 班",
      note: "判定挂 R56 报警账：班次内紧急报警自发生到确认（未确认则到恢复 / 班次末）的跨度 > " + C.chalAlmTimeoutMin + " 分即该班违规、连续计数清零（搁置时长不扣除，口径从严）；" + (CHAL64.almLast ? ("最近结算班次" + (CHAL64.almLast.violations.length ? "有违规：" + CHAL64.almLast.violations.map(function(v){ return v.key + " 未确认跨度 " + v.spanMin + " 分"; }).join("、") : "无违规") + "。") : "尚无完整班次结算（首个交接只起基线）。") };
  }
  if(key === "cover"){
    var cl = CHAL64.coverLast, live = cover54();
    var cur = cl ? cl.days : live.coverageDays;
    return { cur: cur == null ? 0 : cur, target: C.chalCoverDaysMin, pct: cur == null ? 0 : Math.min(1, cur / C.chalCoverDaysMin),
      done: !!(cl && cl.days >= C.chalCoverDaysMin),
      curTxt: cl ? ("最近日终 " + cl.days.toFixed(2) + " 天") : "尚无日终判定",
      tgtTxt: "≥" + C.chalCoverDaysMin.toFixed(1) + " 天",
      note: "只在日报归档（生产日结束）点判定，取归档前 cover54() 现值（R54 同口径：罐存瓶当量 ÷ 滚动日均消耗）；当前实时覆盖 " + (live.coverageDays != null ? live.coverageDays.toFixed(2) + " 天" : "—（日均消耗未建立）") + "，实时值不算数、日终达标才留痕。" };
  }
  if(key === "fc"){
    var bt = fc55Backtest();
    if(bt.samples < C.chalFcMinSamples) return { cur: bt.samples, target: C.chalFcMinSamples, pct: bt.samples / C.chalFcMinSamples, done: false,
      curTxt: "样本 " + bt.samples + " / " + C.chalFcMinSamples + " 日", tgtTxt: "样本 ≥" + C.chalFcMinSamples + " 日且 MAPE ≤" + Math.round(C.chalFcMapeMax * 100) + "%",
      note: "回测样本不足——只显示样本进度、不判负（与 R55 预测节同纪律：样本薄时不拿 MAPE 冒充精度）；台账攒满 " + C.chalFcMinSamples + " 个完整生产日后自动开始判定。当前 MAPE " + (bt.mape == null ? "—" : (bt.mape * 100).toFixed(1) + "%") + "（仅供参考）。" };
    return { cur: bt.mape == null ? 0 : bt.mape, target: C.chalFcMapeMax, pct: bt.mape == null ? 0 : Math.min(1, C.chalFcMapeMax / Math.max(bt.mape, 1e-9)),
      done: bt.mape != null && bt.mape <= C.chalFcMapeMax,
      curTxt: "MAPE " + (bt.mape == null ? "—" : (bt.mape * 100).toFixed(1) + "%") + "（样本 " + bt.samples + " 日）", tgtTxt: "≤" + Math.round(C.chalFcMapeMax * 100) + "%",
      note: "R55 回测原口径（逐日重演预测 vs 实际到达；偏差 " + (bt.bias == null ? "—" : (bt.bias >= 0 ? "+" : "") + (bt.bias * 100).toFixed(1) + "%") + " · " + bt.biasDir + "）；读数时判定、达标即留痕。" };
  }
  return { cur: 0, target: 1, pct: 0, done: false, curTxt: "—", tgtTxt: "", note: "" };
}
var __chal64Sig = "";
function renderChal64(){
  var el = $("chalList64"); if(!el) return;
  var evs = {};
  CHAL_DEFS64.forEach(function(d){ var ev = chal64Eval(d.key); evs[d.key] = ev; if(ev.done) chal64Mark(d.key); });
  var sig = "C64|" + chal64DoneCount() + "|" + CHAL_DEFS64.map(function(d){ var ev = evs[d.key]; return (CHAL64.done[d.key] || 0) + ":" + Math.round(ev.pct * 40) + ":" + ev.curTxt; }).join(",");
  if(sig === __chal64Sig) return;
  __chal64Sig = sig;
  el.innerHTML = CHAL_DEFS64.map(function(d){
    var ev = evs[d.key], t = CHAL64.done[d.key];
    var pct = Math.max(0, Math.min(100, Math.round(ev.pct * 100)));
    return '<div class="trow' + (t != null ? " done" : "") + '" style="display:block"><div style="display:flex;align-items:center;gap:8px"><span>' + (t != null ? "✓" : "○") + '</span><span>' + d.label + '</span><span class="tmeta">' + (t != null ? "第 " + (Math.floor(t / 1440) + 1) + " 天 " + fmtSimClock(t) : ev.curTxt + " / " + ev.tgtTxt) + '</span></div><div class="cbar"><i style="width:' + pct + '%"></i></div><div class="hint" style="margin:4px 2px 0">' + ev.note + '（数据源：' + d.src + '）</div></div>';
  }).join("");
  var dl = $("chalDoneLine64");
  if(dl) dl.textContent = CHAL64.celebrated ? "🏆 第三季全部完成！四条新系统硬线全拿下——完成记录在生产日志里可查。" : ("进度 " + chal64DoneCount() + " / " + CHAL_DEFS64.length + " · 四条判定全挂既有数据源与结算点（单班 OEE = R52 子账在班次交接点做差判定 / 报警纪律 = R56 报警账 / 覆盖安全 = R54 覆盖口径在日报归档点判定 / 预测达标 = R55 回测），阈值在 CONFIG.r64，进度随存档导出/导入不丢失。");
}
function chal64Reset64(){
  CHAL64.done = {}; CHAL64.celebrated = false; CHAL64.oeeSnap = null; CHAL64.oeeSnapAt = null;
  CHAL64.lastShift = null; CHAL64.almStreak = 0; CHAL64.almWinStart = null; CHAL64.almLast = null; CHAL64.coverLast = null;
  __chal64Sig = ""; if(typeof renderChal64 === "function") renderChal64();
}
window.__r64 = function(){
  var a = co64Agg();
  return { cfg: CONFIG.r64,
    co: { total: a.total, lossTotal: a.lossTotal, finishedTotal: a.finishedTotal, matrix: a.matrix, byLine: a.byLine, top: a.top, events: CO64.events.length },
    chal: { doneCount: chal64DoneCount(), total: CHAL_DEFS64.length, done: CHAL64.done,
            evals: CHAL_DEFS64.map(function(d){ var ev = chal64Eval(d.key); return { key: d.key, label: d.label, curTxt: ev.curTxt, tgtTxt: ev.tgtTxt, pct: Math.round(ev.pct * 1000) / 1000, done: CHAL64.done[d.key] != null }; }),
            lastShift: CHAL64.lastShift, almStreak: CHAL64.almStreak, almLast: CHAL64.almLast, coverLast: CHAL64.coverLast } };
};
window.__r64Probe = {
  /* A 项探针：① 样本不足时经既有入口做真实换型攒事件（按线立即 / 按线排空 /
   * 全厂各 ≥1 次，全部走 setLineProduct36 / setLineDrain36 / startChangeover
   * 生产路径、非直接写事件流）；② 矩阵/按线/Top 与 CO64.events 原始流独立
   * 重算（探针自遍历事件流自聚合，不走 co64Agg）差 = 0（均值取整内）；
   * ③ 行列合计 = 事件总数、上游事件数 = CO_STATS 立即+排空（同点落账互证）；
   * ④ Top 排序与重算一致；⑤ 汇算纯只读（指纹自证）；⑥ 懒渲染登记 + DOM
   * 矩阵与汇算同值；⑦ PERF59 打点在册。 */
  coRun64: function(){
    var n0 = CO64.events.length, guard = 0;
    function pump(min){ if(typeof window.__pumpSim === "function") window.__pumpSim(min); }
    if(CO64.events.length < 4){
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var keepSpeed = S.speed; S.speed = 4;
      var other = function(pid){ return pid === "cola" ? "lemon" : "cola"; };
      setLineProduct36(lines[0], prodById(other(lines[0].pid)));
      pump(30);
      setLineDrain36(lines[1], prodById(other(lines[1].pid)));
      while(CO64.events.length < n0 + 2 && guard++ < 40) pump(30);
      startChangeover(prodById(product.id === "soda" ? "lemon" : "soda"));
      pump(30);
      if(lines[0].pid !== "soda") setLineProduct36(lines[0], prodById("soda"));
      pump(30);
      S.speed = keepSpeed;
    }
    var fpA = co64Fp();
    var agg = co64Agg();
    var pure = co64Fp() === fpA;
    var ind = {};
    PRODUCTS.forEach(function(a){ PRODUCTS.forEach(function(b){ ind[a.id + ">" + b.id] = { n: 0, drain: 0, loss: 0 }; }); });
    var indLine = { L0: [0, 0], L1: [0, 0], UP: [0, 0] };
    CO64.events.forEach(function(e){
      var s = ind[e.from + ">" + e.to]; if(s){ s.n++; s.drain += e.drainMin || 0; s.loss += e.loss || 0; }
      if(indLine[e.line]){ indLine[e.line][0]++; indLine[e.line][1] += e.loss || 0; }
    });
    var maxDiff = 0;
    PRODUCTS.forEach(function(a){ PRODUCTS.forEach(function(b){
      var c = agg.matrix[a.id][b.id], s = ind[a.id + ">" + b.id];
      if(a.id === b.id || s.n === 0){ if(c !== null) maxDiff = 999; return; }
      if(!c){ maxDiff = 999; return; }
      maxDiff = Math.max(maxDiff, Math.abs(c.n - s.n), Math.abs(c.avgDrain - Math.round(s.drain / s.n * 100) / 100), Math.abs(c.avgLoss - Math.round(s.loss / s.n * 10) / 10));
    }); });
    agg.byLine.forEach(function(r){ var il = indLine[r.key]; maxDiff = Math.max(maxDiff, Math.abs(r.n - il[0]), Math.abs(r.loss - Math.round(il[1] * 10) / 10)); });
    var rowColSum = agg.byLine.reduce(function(x, r){ return x + r.n; }, 0);
    var upCount = (indLine.UP || [0])[0];
    var coStatsTotal = CO_STATS.immediate + CO_STATS.drained;
    var indCells = [];
    PRODUCTS.forEach(function(a){ PRODUCTS.forEach(function(b){ var s = ind[a.id + ">" + b.id]; if(a.id !== b.id && s.n > 0) indCells.push({ from: a.id, to: b.id, n: s.n, avgLoss: Math.round(s.loss / s.n * 10) / 10 }); }); });
    indCells.sort(function(x, y){ return (y.avgLoss - x.avgLoss) || (y.n - x.n); });
    var topOk = agg.top.length === Math.min(CONFIG.r64.topN, indCells.length)
      && agg.top.every(function(c, i){ return indCells[i] && c.from === indCells[i].from && c.to === indCells[i].to && c.n === indCells[i].n && Math.abs(c.avgLoss - indCells[i].avgLoss) < 1e-9; });
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe64");
    __co64Sig = ""; renderCo64();
    var mEl = document.getElementById("co64Matrix");
    var domOk = !!mEl && (agg.total === 0 ? mEl.textContent.indexOf("数据积累中") >= 0 : mEl.textContent.indexOf("全程累计换型 " + agg.total + " 次") >= 0);
    var perf = window.__r59().boot;
    return { pumped: CO64.events.length - n0, total: agg.total, maxDiff: maxDiff, rowColSum: rowColSum,
             upCount: upCount, coStatsTotal: coStatsTotal, topOk: topOk, top: agg.top, pure: pure, domOk: domOk,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("co64") >= 0 },
             perf59: perf,
             ok: pure && maxDiff === 0 && rowColSum === agg.total && agg.total >= 3 && upCount === coStatsTotal && topOk && domOk
               && LAZY59.active && CONFIG.r59.lazySections59.indexOf("co64") >= 0 && perf.tInteractive !== null };
  },
  /* B 项探针：四条各构造达标与未达标两态实测判定——① 单班 OEE 经真实判定点
   * chal64OnBoundary + 伪造 OEE52.cum 增量（双线 .81/.82 达标态 / 一线 .31
   * 未达标态，判定后全量还原 OEE52.cum 与 CHAL64）；② 报警纪律经纯判定
   * chal64AlmJudgeShift（干净项连续 3 班达标留痕 / 超时项清零）；③ 覆盖安全
   * 经真实判定点 chal64OnDayArchive + 伪造 COVER54 采样与 RAW 液位（高覆盖
   * 达标 / 低覆盖不达标，还原）；④ 预测达标经 fc55Backtest 真实回测（伪造
   * FC55.days 五个完整日：实际 = 预测 → MAPE 0 达标留痕 / 实际 = 预测×3 →
   * MAPE 200% 不达标 / 仅 2 日 → 样本进度态不判负，还原台账）；⑤ 存档信封
   * co64/chal64 两字段在册且与现态一致。全部伪造均在探针内留痕并还原。 */
  chalRun64: function(){
    var keepChal = { done: clone25(CHAL64.done), celebrated: CHAL64.celebrated, oeeSnap: clone25(CHAL64.oeeSnap), oeeSnapAt: CHAL64.oeeSnapAt, lastShift: clone25(CHAL64.lastShift), almStreak: CHAL64.almStreak, almWinStart: CHAL64.almWinStart, almLast: clone25(CHAL64.almLast), coverLast: clone25(CHAL64.coverLast) };
    var keepCum = chal64OeeSnapNow();
    var keepCover = { cum: COVER54.cum, samples: clone25(COVER54.samples), lastSampleMin: COVER54.lastSampleMin, bornMin: COVER54.bornMin };
    var keepRawLevel = RAW.level;
    var keepFcDays = clone25(FC55.days), keepFcFirst = FC55.firstDay;
    var res = {};
    /* ① 单班 OEE 双态（真实判定点） */
    CHAL64.done = {}; CHAL64.oeeSnap = [oee52Blank(), oee52Blank()]; CHAL64.oeeSnapAt = S.simMin; CHAL64.almWinStart = S.simMin;
    OEE52.cum[0] = { plan: 700, fault: 0, maint: 0, co: 0, outage: 0, theo: 100000, act: 82000, good: 81000 };
    OEE52.cum[1] = { plan: 700, fault: 10, maint: 0, co: 0, outage: 0, theo: 90000, act: 76000, good: 75000 };
    chal64OnBoundary("day", shiftInfoAt(S.simMin));
    res.oeePass = { lastShift: CHAL64.lastShift, marked: CHAL64.done.oeeShift != null };
    CHAL64.done = {}; CHAL64.oeeSnap = [oee52Blank(), oee52Blank()]; CHAL64.oeeSnapAt = S.simMin; CHAL64.almWinStart = S.simMin;
    OEE52.cum[0] = { plan: 700, fault: 0, maint: 0, co: 0, outage: 0, theo: 100000, act: 82000, good: 81000 };
    OEE52.cum[1] = { plan: 700, fault: 200, maint: 0, co: 0, outage: 0, theo: 90000, act: 40000, good: 39000 };
    chal64OnBoundary("day", shiftInfoAt(S.simMin));
    res.oeeFail = { lastShift: CHAL64.lastShift, marked: CHAL64.done.oeeShift != null };
    /* ② 报警纪律双态（纯判定 + 连续计数） */
    CHAL64.done = {}; CHAL64.almStreak = 0;
    var clean = [{ key: "probe-clean", level: "crit", status: "acked", raisedMin: 0, ackMin: 30, recoveredMin: null }];
    var dirty = [{ key: "probe-dirty", level: "crit", status: "unacked", raisedMin: 0, ackMin: null, recoveredMin: null }];
    chal64AlmJudgeShift(clean, 720); chal64AlmJudgeShift(clean, 1440); chal64AlmJudgeShift(clean, 2160);
    res.almPass = { streak: CHAL64.almStreak, marked: CHAL64.done.almDisc != null };
    CHAL64.done = {};
    chal64AlmJudgeShift(dirty, 720);
    res.almFail = { streak: CHAL64.almStreak, marked: CHAL64.done.almDisc != null, violations: CHAL64.almLast.violations.length };
    /* ③ 覆盖安全双态（真实判定点） */
    CHAL64.done = {};
    COVER54.samples = [{ atMin: S.simMin - 2880, cum: 0 }]; COVER54.cum = 1000; COVER54.bornMin = S.simMin - 2880; COVER54.lastSampleMin = S.simMin;
    RAW.level = 1.0;
    chal64OnDayArchive();
    res.coverPass = { days: CHAL64.coverLast ? CHAL64.coverLast.days : null, marked: CHAL64.done.cover != null };
    CHAL64.done = {}; CHAL64.coverLast = null;
    COVER54.cum = 2000000; RAW.level = 0.001;
    chal64OnDayArchive();
    res.coverFail = { days: CHAL64.coverLast ? CHAL64.coverLast.days : null, marked: CHAL64.done.cover != null };
    /* ④ 预测达标三态（真实回测） */
    var curDay = Math.floor(S.simMin / 1440);
    function fabDays(mult){
      FC55.days = {}; FC55.firstDay = curDay - 5;
      for(var d = curDay - 5; d < curDay; d++){
        var satO = fc55SatAt(d * 1440), corr = fc55Corr(d * 1440, satO).corr;
        var f = fc55ForecastDay(d, { sat: satO, corr: corr });
        FC55.days[d] = { n: 10, bottles: Math.round(f.bottles * mult), byPid: {} };
      }
    }
    CHAL64.done = {};
    fabDays(1);
    var btPass = fc55Backtest(), evPass = chal64Eval("fc");
    __chal64Sig = ""; renderChal64();
    res.fcPass = { samples: btPass.samples, mape: btPass.mape, evalDone: evPass.done, marked: CHAL64.done.fc != null };
    CHAL64.done = {};
    fabDays(3);
    var btFail = fc55Backtest(), evFail = chal64Eval("fc");
    res.fcFail = { samples: btFail.samples, mape: btFail.mape, evalDone: evFail.done, marked: CHAL64.done.fc != null };
    FC55.days = {}; FC55.firstDay = curDay - 2;
    [curDay - 2, curDay - 1].forEach(function(d){ FC55.days[d] = { n: 5, bottles: 20000, byPid: {} }; });
    var evIns = chal64Eval("fc");
    res.fcInsuff = { samples: fc55Backtest().samples, evalDone: evIns.done, curTxt: evIns.curTxt, marked: CHAL64.done.fc != null };
    /* 还原全部伪造态 */
    OEE52.cum = keepCum;
    COVER54.cum = keepCover.cum; COVER54.samples = keepCover.samples; COVER54.lastSampleMin = keepCover.lastSampleMin; COVER54.bornMin = keepCover.bornMin;
    RAW.level = keepRawLevel;
    FC55.days = keepFcDays; FC55.firstDay = keepFcFirst;
    CHAL64.done = keepChal.done; CHAL64.celebrated = keepChal.celebrated; CHAL64.oeeSnap = keepChal.oeeSnap; CHAL64.oeeSnapAt = keepChal.oeeSnapAt;
    CHAL64.lastShift = keepChal.lastShift; CHAL64.almStreak = keepChal.almStreak; CHAL64.almWinStart = keepChal.almWinStart;
    CHAL64.almLast = keepChal.almLast; CHAL64.coverLast = keepChal.coverLast;
    __chal64Sig = ""; renderChal64();
    var env = saveBuildEnvelope();
    res.saveFields = { co64: !!env.payload.co64, chal64: !!env.payload.chal64,
      coEventsEq: !!env.payload.co64 && env.payload.co64.events.length === CO64.events.length,
      chalDoneEq: !!env.payload.chal64 && JSON.stringify(env.payload.chal64.done) === JSON.stringify(CHAL64.done) };
    res.ok = !!(res.oeePass.marked && res.oeePass.lastShift && res.oeePass.lastShift.pass
      && !res.oeeFail.marked && res.oeeFail.lastShift && !res.oeeFail.lastShift.pass
      && res.almPass.streak === 3 && res.almPass.marked && res.almFail.streak === 0 && !res.almFail.marked && res.almFail.violations === 1
      && res.coverPass.days != null && res.coverPass.days >= CONFIG.r64.chalCoverDaysMin && res.coverPass.marked
      && res.coverFail.days != null && res.coverFail.days < CONFIG.r64.chalCoverDaysMin && !res.coverFail.marked
      && res.fcPass.samples >= CONFIG.r64.chalFcMinSamples && res.fcPass.mape != null && res.fcPass.mape <= CONFIG.r64.chalFcMapeMax && res.fcPass.evalDone && res.fcPass.marked
      && res.fcFail.mape != null && res.fcFail.mape > CONFIG.r64.chalFcMapeMax && !res.fcFail.evalDone && !res.fcFail.marked
      && res.fcInsuff.samples < CONFIG.r64.chalFcMinSamples && !res.fcInsuff.evalDone && !res.fcInsuff.marked
      && res.saveFields.co64 && res.saveFields.chal64 && res.saveFields.coEventsEq && res.saveFields.chalDoneEq);
    return res;
  }
};
window.__r64Check = function(){
  var c63 = window.__r63Check();
  var out = {}; Object.keys(c63).forEach(function(k){ out[k] = c63[k]; });
  var a = co64Agg();
  var matSum = 0;
  PRODUCTS.forEach(function(p){ PRODUCTS.forEach(function(q){ var c = a.matrix[p.id][q.id]; if(c) matSum += c.n; }); });
  var passCells = [{ plan: 700, fault: 0, maint: 0, co: 0, outage: 0, theo: 100000, act: 82000, good: 81000 }, { plan: 700, fault: 10, maint: 0, co: 0, outage: 0, theo: 90000, act: 76000, good: 75000 }];
  var failCells = [passCells[0], { plan: 700, fault: 200, maint: 0, co: 0, outage: 0, theo: 90000, act: 40000, good: 39000 }];
  out.r64 = window.__r64();
  out.r64assert = {
    configOk: !!(CONFIG.r64 && CONFIG.r64.topN === 3 && CONFIG.r64.chalOeeShiftMin === 0.7 && CONFIG.r64.chalAlmShifts === 3 && CONFIG.r64.chalAlmTimeoutMin > 0 && CONFIG.r64.chalCoverDaysMin === 1.0 && CONFIG.r64.chalFcMinSamples === 5 && CONFIG.r64.chalFcMapeMax === 0.4),
    panelOk: !!document.getElementById("co64Matrix") && !!document.getElementById("co64Lines") && !!document.getElementById("co64Top") && !!document.getElementById("chalList64") && !!document.getElementById("chalDoneLine64"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("co64") >= 0,
    matrixOk: matSum + CO64.events.filter(function(e){ return e.from === e.to; }).length === a.total && a.byLine.reduce(function(x, r){ return x + r.n; }, 0) === a.total,
    judgeOk: chal64JudgeShift(passCells).pass === true && chal64JudgeShift(failCells).pass === false
      && chal64AlmViolation([{ key: "x", level: "crit", status: "unacked", raisedMin: 0, ackMin: null, recoveredMin: null }], 720).length === 1
      && chal64AlmViolation([{ key: "x", level: "crit", status: "acked", raisedMin: 0, ackMin: 30, recoveredMin: null }], 720).length === 0,
    whOk: window.__whCheck().ok
  };
  out.r64assert.ok = out.r64assert.configOk && out.r64assert.panelOk && out.r64assert.lazyListedOk && out.r64assert.matrixOk && out.r64assert.judgeOk && out.r64assert.whOk;
  return out;
};

