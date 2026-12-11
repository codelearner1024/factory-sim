"use strict";
/* ================= R75 · 挑战第四季（CHAL75，挂 R50–R74 新系统） =================
 * 四条全挂既有台账与既有结算点判定、不新建第二套计数（沿 R64 先例）：
 * ① 月度达标——chal75ScanMonths 只对已结束月份（R72 月界：每 30 个生产日
 * 一月）用 monthly72AggFor 同式汇算 + chal75JudgeMonthVals 数四项目标达成
 * （R50 targets 同值：产量/收入达成率 = 实际÷目标；迟交率/单瓶能耗为上限
 * 型、达成率 = 上限÷实际），≥ monthNeed 项 ≥100% 即该月达标；进行中月份
 * 只显进度。判定点 = 读数时扫描 + archiveDay 同点留痕（chal75OnDayArchive）。
 * ② 供应商纪律——读数时直读 sup74Agg("d30")（R74 近 30 日窗口、甲乙合计
 * 口径：n/leadN/onTimeN/shortN 四个原始计数合并后由纯函数 chal75JudgeSup
 * 判定，逐笔口径沿 R74 记分卡）；样本 < supMinSample 只显进度不判负。
 * ③ 罐组卫生——chal75ScanTankWeeks 按生产周（dayIdx 每 7 日一段）直读
 * TK73.tankEv 的 cip 事件逐罐计数（R73 分罐清洗台账同源），纯函数
 * chal75JudgeTankWeek 判定任一周内每台无菌罐 ≥1 次；已达标周的留痕随
 * done 持久（TK73 事件流为滚动保留、判定在渲染节奏持续扫描不漏窗）。
 * ④ 预测进步——纯函数 chal75JudgeFc 对 FCA70.rows 做滚动 fcWinDays 窗口
 * （fca70Stats70 同式 MAPE）：首个 N ≥ fcMinSamples 的窗口为基线窗口，其
 * MAPE 与落账日留存 CHAL75.fcBase（卡面明示、随存档往返、重置才清）；
 * 其后任一窗口 MAPE ≤ 基线 − fcDropPts（20 个百分点）即达标（进步型）。
 * 完成在判定点/渲染留痕（日志 🏆），进度随存档 chal75 字段往返、重置
 * chal75Reset75 清零。计时全走仿真分钟（时间基准总表第 73 项）。 */
var CHAL75 = { done: {}, celebrated: false, monthLast: null, supLast: null, tankLast: null, fcBase: null, fcLast: null };
var CHAL_DEFS75 = [
  { key: "month", label: "月度达标：任一自然月四项目标至少两项达成率 ≥100%", src: "R50 月度目标 · R72 月界结算判定" },
  { key: "sup", label: "供应商纪律：近 30 日准时率 ≥90% 且短装率 ≤10%", src: "R74 记分卡窗口（甲乙合计）· 样本 ≥5 笔才判定" },
  { key: "tank", label: "罐组卫生：任一生产周内每台无菌罐至少完成 1 次 CIP", src: "R73 分罐清洗台账 · 生产周 = 连续 7 个生产日" },
  { key: "fcProg", label: "预测进步：滚动 7 日 MAPE 较首个达标窗口下降 ≥20 个百分点", src: "R70 精度台账 · 基线窗口卡面留存" }
];
function chal75DoneCount(){ return CHAL_DEFS75.filter(function(d){ return CHAL75.done[d.key] != null; }).length; }
function chal75Mark(key){
  if(CHAL75.done[key] != null) return;
  CHAL75.done[key] = Math.round(S.simMin);
  var def = null; CHAL_DEFS75.forEach(function(d){ if(d.key === key) def = d; });
  var ev = chal75Eval(key);
  log("🏆 挑战第四季完成（" + chal75DoneCount() + "/" + CHAL_DEFS75.length + "）：「" + (def ? def.label : key) + "」· 达成值 " + ev.curTxt + " / 目标 " + ev.tgtTxt + " · 完成于第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin) + "。", "good");
  if(chal75DoneCount() >= CHAL_DEFS75.length && !CHAL75.celebrated){
    CHAL75.celebrated = true;
    log("🏆 经营挑战第四季全部完成——月度达标 / 供应商纪律 / 罐组卫生 / 预测进步四条 R50–R74 新系统硬线全部拿下。", "good");
  }
}
/* ---- ① 月度达标 ---- */
function chal75MonthVals(agg){
  var C = CONFIG.r50.targets;
  if(!agg) return { finishedPct: null, revenuePct: null, lateRate: null, unitEnergy: null };
  return {
    finishedPct: C.finished > 0 ? agg.finished / C.finished : null,
    revenuePct: C.revenue > 0 ? agg.revenue / C.revenue : null,
    lateRate: agg.ordSettled > 0 ? agg.ordLate / agg.ordSettled : null,
    unitEnergy: agg.finished > 0 ? (agg.power + agg.steam * C.steamKwhEq) / agg.finished * 1000 : null
  };
}
function chal75JudgeMonthVals(v){
  var C = CONFIG.r50.targets;
  var ach = [
    { name: "产量", ach: v.finishedPct },
    { name: "收入", ach: v.revenuePct },
    { name: "迟交率", ach: v.lateRate == null ? null : (v.lateRate <= 0 ? 99 : C.lateRateMax / v.lateRate) },
    { name: "单瓶能耗", ach: v.unitEnergy == null ? null : (v.unitEnergy <= 0 ? 99 : C.unitEnergyMax / v.unitEnergy) }
  ];
  var n = ach.filter(function(a){ return a.ach != null && a.ach >= 1; }).length;
  return { ach: ach, count: n, need: CONFIG.r75.monthNeed, pass: n >= CONFIG.r75.monthNeed };
}
function chal75ScanMonths(){
  var ctx = monthly72Ctx();
  var curM = monthly72MonthOfDay(ctx.curDay);
  var passMonth = null, lastSettled = null, lastJudge = null;
  for(var m = 0; m < curM; m++){
    var agg = monthly72AggFor(m, ctx);
    if(!agg || agg.days <= 0) continue;
    var j = chal75JudgeMonthVals(chal75MonthVals(agg));
    lastSettled = m; lastJudge = j;
    if(j.pass && !passMonth) passMonth = { month: m, judge: j };
  }
  var curAgg = monthly72AggFor(curM, ctx);
  var curJudge = chal75JudgeMonthVals(chal75MonthVals(curAgg));
  return { curMonth: curM, passMonth: passMonth, lastSettled: lastSettled, lastJudge: lastJudge,
           curJudge: curJudge, curDays: curAgg ? curAgg.days : 0 };
}
/* ---- ② 供应商纪律 ---- */
function chal75JudgeSup(s){
  var C = CONFIG.r75;
  var enough = s.n >= C.supMinSample;
  var onRate = s.leadN > 0 ? s.onTimeN / s.leadN : null;
  var shRate = s.n > 0 ? s.shortN / s.n : null;
  return { n: s.n, leadN: s.leadN, onTimeN: s.onTimeN, shortN: s.shortN, enough: enough,
           onRate: onRate, shortRate: shRate,
           pass: !!(enough && onRate != null && onRate >= C.supOnTimeMin && shRate != null && shRate <= C.supShortMax) };
}
function chal75SupNow(){
  var a = sup74Agg("d30");
  return chal75JudgeSup({ n: a.a.n + a.b.n, leadN: a.a.leadN + a.b.leadN,
                          onTimeN: a.a.onTimeN + a.b.onTimeN, shortN: a.a.shortN + a.b.shortN });
}
/* ---- ③ 罐组卫生 ---- */
function chal75JudgeTankWeek(counts){
  return { counts: counts.slice(), min: counts.length ? Math.min.apply(null, counts) : 0,
           pass: counts.length > 0 && counts.every(function(c){ return c >= 1; }) };
}
function chal75ScanTankWeeks(){
  var nT = ASEPTIC_TANKS36.length;
  if(!nT || typeof TK73 === "undefined" || !TK73.tankEv) return { passWeek: null, lastWeek: null, curWeek: 0 };
  var curDay = Math.floor(S.simMin / 1440);
  var curW = Math.floor(curDay / CONFIG.r75.tankWeekDays);
  var passWeek = null, lastWeek = null;
  for(var w = 0; w <= curW; w++){
    var from = w * CONFIG.r75.tankWeekDays * 1440, to = from + CONFIG.r75.tankWeekDays * 1440;
    var counts = ASEPTIC_TANKS36.map(function(tk, ti){
      var c = 0;
      (TK73.tankEv[ti] || []).forEach(function(e){ if(e.kind === "cip" && e.min >= from && e.min < to) c++; });
      return c;
    });
    var rec = { week: w, counts: counts, pass: chal75JudgeTankWeek(counts).pass, complete: w < curW };
    lastWeek = rec;
    if(rec.pass && !passWeek) passWeek = rec;
  }
  return { passWeek: passWeek, lastWeek: lastWeek, curWeek: curW };
}
/* ---- ④ 预测进步 ---- */
function chal75FcWindows(rows){
  var C = CONFIG.r75, out = [];
  for(var i = 0; i < rows.length; i++){
    var win = rows.slice(Math.max(0, i - (C.fcWinDays - 1)), i + 1);
    if(win.length < C.fcMinSamples) continue;
    var st = fca70Stats70(win);
    if(st.mape == null) continue;
    out.push({ endIdx: i, day: rows[i].day, n: win.length, valid: st.valid, mape: st.mape });
  }
  return out;
}
function chal75JudgeFc(rows, baseIn){
  var wins = chal75FcWindows(rows);
  if(!wins.length) return { base: baseIn || null, cur: null, bestAfter: null, drop: null, pass: false, wins: wins };
  var base = baseIn || { day: wins[0].day, mape: wins[0].mape };
  var start = 0, found = false;
  for(var k = 0; k < wins.length; k++) if(wins[k].day === base.day){ start = k + 1; found = true; break; }
  if(!found) start = 0;   /* 基线窗口已滚出台账（行数上限）时，留存基线仍有效、现存窗口全算其后窗口 */
  var bestAfter = null;
  for(var j = start; j < wins.length; j++) if(!bestAfter || wins[j].mape < bestAfter.mape) bestAfter = wins[j];
  var drop = bestAfter ? Math.round((base.mape - bestAfter.mape) * 1000) / 1000 : null;
  return { base: base, cur: wins[wins.length - 1], bestAfter: bestAfter, drop: drop,
           pass: drop != null && drop >= CONFIG.r75.fcDropPts, wins: wins };
}
/* ---- 统一判定 ---- */
function chal75Eval(key){
  var C = CONFIG.r75;
  if(key === "month"){
    var sc = chal75ScanMonths();
    function achTxt(j){ return j.ach.map(function(a){ return a.name + " " + (a.ach == null ? "—" : Math.round(Math.min(a.ach, 9.99) * 100) + "%"); }).join(" · "); }
    if(sc.passMonth) return { cur: sc.passMonth.judge.count, target: C.monthNeed, pct: 1, done: true,
      curTxt: "第 " + (sc.passMonth.month + 1) + " 月 " + sc.passMonth.judge.count + " 项达标", tgtTxt: "≥" + C.monthNeed + " 项 ≥100%",
      note: "已结束月份结算：第 " + (sc.passMonth.month + 1) + " 月四项达成率（" + achTxt(sc.passMonth.judge) + "），" + sc.passMonth.judge.count + " 项 ≥100%——达标。达成率口径：产量/收入 = 实际÷目标、迟交率/单瓶能耗 = 上限÷实际（R50 同判）；月份 = 每 30 个生产日（R72 月界），只结算已结束月份。" };
    if(sc.lastSettled == null) return { cur: sc.curJudge.count, target: C.monthNeed, pct: Math.min(1, sc.curJudge.count / C.monthNeed), done: false,
      curTxt: "第 1 月进行中 · 已达标 " + sc.curJudge.count + " 项", tgtTxt: "月末 ≥" + C.monthNeed + " 项 ≥100%",
      note: "尚无已结束月份——当前第 1 月进行中（已落账 " + sc.curDays + " 日），四项当前达成率（" + achTxt(sc.curJudge) + "）只显进度、月末结算才判定（与 R72 月度评审同窗同式：monthly72AggFor 汇算 + R50 目标）。" };
    return { cur: sc.lastJudge.count, target: C.monthNeed, pct: Math.min(1, sc.lastJudge.count / C.monthNeed), done: false,
      curTxt: "最近结算月 " + sc.lastJudge.count + " 项达标", tgtTxt: "≥" + C.monthNeed + " 项 ≥100%",
      note: "最近已结束月份（第 " + (sc.lastSettled + 1) + " 月）四项达成率（" + achTxt(sc.lastJudge) + "），达标项不足 " + C.monthNeed + " 项；当前月（第 " + (sc.curMonth + 1) + " 月）已达标 " + sc.curJudge.count + " 项进行中、月末才结算。判定与 R50 目标节 / R72 月度评审同源同式，不另立口径。" };
  }
  if(key === "sup"){
    var j = chal75SupNow();
    CHAL75.supLast = { atMin: Math.round(S.simMin * 100) / 100, n: j.n, onRate: j.onRate, shortRate: j.shortRate, pass: j.pass };
    if(!j.enough) return { cur: j.n, target: C.supMinSample, pct: j.n / C.supMinSample, done: false,
      curTxt: "样本 " + j.n + " / " + C.supMinSample + " 笔", tgtTxt: "样本 ≥" + C.supMinSample + " 笔后判定",
      note: "近 " + C.supWinDays + " 日窗口（R74 记分卡 d30 窗、甲乙合计）交付样本不足——只显示样本进度、不判负（沿 R74 样本纪律）；样本攒满后按准时率 ≥" + Math.round(C.supOnTimeMin * 100) + "% 且短装率 ≤" + Math.round(C.supShortMax * 100) + "% 判定。" };
    return { cur: j.pass ? 1 : 0, target: 1, pct: j.pass ? 1 : Math.min(1, ((j.onRate || 0) / C.supOnTimeMin + (1 - (j.shortRate || 0)) ) / 2), done: j.pass,
      curTxt: "准时率 " + (j.onRate == null ? "—" : (j.onRate * 100).toFixed(1) + "%") + " · 短装率 " + (j.shortRate == null ? "—" : (j.shortRate * 100).toFixed(1) + "%") + "（" + j.n + " 笔）",
      tgtTxt: "准时 ≥" + Math.round(C.supOnTimeMin * 100) + "% · 短装 ≤" + Math.round(C.supShortMax * 100) + "%",
      note: "近 " + C.supWinDays + " 日窗口甲乙合计：交付 " + j.n + " 笔（可判交期 " + j.leadN + " 笔、准时 " + j.onTimeN + " 笔、短装 " + j.shortN + " 笔）；逐笔判定沿 R74 记分卡（准时 = 实际交期 ≤ 承诺 + " + CONFIG.r35.onTimeTolMin + " 分、短装 = 到货 < 订购 ×(1 − " + CONFIG.r74.shortEps + ")），读数时判定、达标即留痕。" };
  }
  if(key === "tank"){
    var tw = chal75ScanTankWeeks();
    var rec = tw.passWeek || tw.lastWeek;
    if(rec) CHAL75.tankLast = { atMin: Math.round(S.simMin * 100) / 100, week: rec.week, counts: rec.counts.slice(), pass: rec.pass };
    var nT = ASEPTIC_TANKS36.length;
    if(tw.passWeek) return { cur: nT, target: nT, pct: 1, done: true,
      curTxt: "第 " + (tw.passWeek.week + 1) + " 周全罐已洗", tgtTxt: "每罐 ≥1 次/周",
      note: "生产周第 " + (tw.passWeek.week + 1) + " 周（第 " + (tw.passWeek.week * C.tankWeekDays + 1) + "–" + ((tw.passWeek.week + 1) * C.tankWeekDays) + " 个生产日）逐罐 CIP 次数（" + tw.passWeek.counts.join(" / ") + "），每台无菌罐均 ≥1 次——达标。直读 R73 分罐清洗台账 TK73.tankEv 的 cip 事件（异产品认领净罐、同点同源），不另立计数。" };
    if(!rec) return { cur: 0, target: nT, pct: 0, done: false, curTxt: "台账积累中", tgtTxt: "每罐 ≥1 次/周",
      note: "罐级 CIP 台账（R73）尚无可用事件——随生产与换产认领自动积累，不回溯编造。" };
    var washed = rec.counts.filter(function(c){ return c >= 1; }).length;
    return { cur: washed, target: nT, pct: nT ? washed / nT : 0, done: false,
      curTxt: "本周已洗 " + washed + " / " + nT + " 罐", tgtTxt: "每罐 ≥1 次/周",
      note: "当前生产周（第 " + (rec.week + 1) + " 周）逐罐 CIP 次数（" + rec.counts.join(" / ") + "）——未洗的罐在本周内被异产品认领排空时自动完成罐级 CIP（R73 同点落账）；已结束周同式回看、任一周全罐达标即留痕。" };
  }
  if(key === "fcProg"){
    var jf = chal75JudgeFc(FCA70.rows, CHAL75.fcBase);
    if(jf.base && !CHAL75.fcBase) CHAL75.fcBase = { day: jf.base.day, mape: jf.base.mape };   /* 基线窗口首次确立即留存（卡面明示、随存档往返） */
    CHAL75.fcLast = { n: FCA70.rows.length, curMape: jf.cur ? jf.cur.mape : null, drop: jf.drop, pass: jf.pass };
    if(!jf.base) return { cur: FCA70.rows.length, target: C.fcMinSamples, pct: Math.min(1, FCA70.rows.length / C.fcMinSamples), done: false,
      curTxt: "已落账 " + FCA70.rows.length + " 日 · 基线未立", tgtTxt: "基线后降 ≥" + Math.round(C.fcDropPts * 100) + " 个百分点",
      note: "精度台账（R70）尚无 N ≥ " + C.fcMinSamples + " 的滚动 " + C.fcWinDays + " 日窗口——基线窗口未确立，只显样本进度（已落账 " + FCA70.rows.length + " 日）；预测须在生成时点留存、禁事后重算冒充（R70 铁律），样本随生产日积累。" };
    var baseTxt = "基线窗口 MAPE " + (jf.base.mape * 100).toFixed(1) + "%（第 " + (jf.base.day + 1) + " 个生产日结窗 · 已留存）";
    if(jf.pass) return { cur: jf.drop, target: C.fcDropPts, pct: 1, done: true,
      curTxt: "最佳其后窗口 MAPE " + (jf.bestAfter.mape * 100).toFixed(1) + "% · 已降 " + (jf.drop * 100).toFixed(1) + " 个百分点", tgtTxt: "较基线降 ≥" + Math.round(C.fcDropPts * 100) + " 个百分点",
      note: baseTxt + "；其后窗口（第 " + (jf.bestAfter.day + 1) + " 个生产日结窗）MAPE " + (jf.bestAfter.mape * 100).toFixed(1) + "%，下降 " + (jf.drop * 100).toFixed(1) + " 个百分点 ≥ " + Math.round(C.fcDropPts * 100) + "——达标（进步型判定）。窗口 = FCA70.rows 滚动近 " + C.fcWinDays + " 个已落账日、MAPE 沿 fca70Stats70 同式。" };
    return { cur: jf.drop || 0, target: C.fcDropPts, pct: jf.drop == null ? 0 : Math.max(0, Math.min(1, jf.drop / C.fcDropPts)), done: false,
      curTxt: jf.cur ? ("当前窗口 MAPE " + (jf.cur.mape * 100).toFixed(1) + "%") : "—", tgtTxt: "较基线降 ≥" + Math.round(C.fcDropPts * 100) + " 个百分点",
      note: baseTxt + "；" + (jf.bestAfter ? ("其后最佳窗口 MAPE " + (jf.bestAfter.mape * 100).toFixed(1) + "%（第 " + (jf.bestAfter.day + 1) + " 个生产日结窗）、已降 " + ((jf.drop || 0) * 100).toFixed(1) + " 个百分点，还差 " + Math.max(0, (C.fcDropPts - (jf.drop || 0)) * 100).toFixed(1) + " 个百分点") : "基线之后尚无新窗口——随新落账日产生新窗口后自动比较") + "。基线一经确立不随新数据改写（防移动目标），重置或新档才重立。" };
  }
  return { cur: 0, target: 1, pct: 0, done: false, curTxt: "—", tgtTxt: "", note: "" };
}
function chal75OnDayArchive(){
  var sc = chal75ScanMonths();
  if(sc.passMonth){ CHAL75.monthLast = { atMin: Math.round(S.simMin * 100) / 100, month: sc.passMonth.month, count: sc.passMonth.judge.count, pass: true }; chal75Mark("month"); }
  else if(sc.lastSettled != null) CHAL75.monthLast = { atMin: Math.round(S.simMin * 100) / 100, month: sc.lastSettled, count: sc.lastJudge.count, pass: false };
  var tw = chal75ScanTankWeeks();
  if(tw.passWeek) chal75Mark("tank");
  var sj = chal75SupNow();
  if(sj.pass) chal75Mark("sup");
  var jf = chal75JudgeFc(FCA70.rows, CHAL75.fcBase);
  if(jf.base && !CHAL75.fcBase) CHAL75.fcBase = { day: jf.base.day, mape: jf.base.mape };
  if(jf.pass) chal75Mark("fcProg");
  __chal75Sig = ""; if(typeof renderChal75 === "function") renderChal75();
}
var __chal75Sig = "";
function renderChal75(){
  var el = $("chalList75"); if(!el) return;
  var pre = [Math.floor(S.simMin / 1440), DAYREP.history.length, MARKET.buysLog.length, FCA70.rows.length,
             (typeof TK73 !== "undefined" && TK73.tankEv) ? TK73.tankEv.map(function(e){ return e.length; }).join(",") : "",
             chal75DoneCount(), CHAL75.fcBase ? CHAL75.fcBase.mape : ""].join("|");
  if(pre === __chal75Sig) return;
  var evs = {};
  CHAL_DEFS75.forEach(function(d){ var ev = chal75Eval(d.key); evs[d.key] = ev; if(ev.done) chal75Mark(d.key); });
  __chal75Sig = pre;
  el.innerHTML = CHAL_DEFS75.map(function(d){
    var ev = evs[d.key], t = CHAL75.done[d.key];
    var pct = Math.max(0, Math.min(100, Math.round(ev.pct * 100)));
    return '<div class="trow' + (t != null ? " done" : "") + '" style="display:block"><div style="display:flex;align-items:center;gap:8px"><span>' + (t != null ? "✓" : "○") + '</span><span>' + d.label + '</span><span class="tmeta">' + (t != null ? "第 " + (Math.floor(t / 1440) + 1) + " 天 " + fmtSimClock(t) : ev.curTxt + " / " + ev.tgtTxt) + '</span></div><div class="cbar"><i style="width:' + pct + '%"></i></div><div class="hint" style="margin:4px 2px 0">' + ev.note + '（数据源：' + d.src + '）</div></div>';
  }).join("");
  var dl = $("chalDoneLine75");
  if(dl) dl.textContent = CHAL75.celebrated ? "🏆 第四季全部完成！四条 R50–R74 新系统硬线全拿下——完成记录在生产日志里可查。" : ("进度 " + chal75DoneCount() + " / " + CHAL_DEFS75.length + " · 四条判定全挂既有台账与结算点（月度达标 = R50 目标按 R72 月界在已结束月份结算 / 供应商纪律 = R74 近 30 日记分卡窗口甲乙合计、样本不足只显进度 / 罐组卫生 = R73 分罐 CIP 台账按生产周逐罐判定 / 预测进步 = R70 精度台账滚动窗口对留存基线判定），阈值在 CONFIG.r75，进度与基线随存档导出/导入不丢失。");
}
function chal75Reset75(){
  CHAL75.done = {}; CHAL75.celebrated = false; CHAL75.monthLast = null; CHAL75.supLast = null;
  CHAL75.tankLast = null; CHAL75.fcBase = null; CHAL75.fcLast = null;
  __chal75Sig = ""; if(typeof renderChal75 === "function") renderChal75();
}
function chal75Fp(){
  return [MARKET.buysLog.length, FCA70.rows.length, DAYREP.history.length,
          (typeof TK73 !== "undefined" && TK73.tankEv) ? TK73.tankEv.map(function(e){ return e.length; }).join(",") : "",
          Math.round(S.simMin * 100) / 100].join("|");
}
window.__r75 = function(){
  return { cfg: CONFIG.r75,
    chal: { doneCount: chal75DoneCount(), total: CHAL_DEFS75.length, done: CHAL75.done,
            evals: CHAL_DEFS75.map(function(d){ var ev = chal75Eval(d.key); return { key: d.key, label: d.label, curTxt: ev.curTxt, tgtTxt: ev.tgtTxt, pct: Math.round(ev.pct * 1000) / 1000, done: CHAL75.done[d.key] != null }; }),
            monthLast: CHAL75.monthLast, supLast: CHAL75.supLast, tankLast: CHAL75.tankLast, fcBase: CHAL75.fcBase, fcLast: CHAL75.fcLast } };
};
window.__r75Probe = {
  /* 四条各构造达标/未达标两态实测纯判定 + 基线留存 + 存档往返：
   * ① 月度——构造达成值对象喂 chal75JudgeMonthVals（2 项达标 pass /
   * 1 项与 0 项 fail，迟交与能耗上限型达成率同式复核）；
   * ② 供应商——构造计数喂 chal75JudgeSup（90%/10% 恰界 pass、准时或
   * 短装任一越界 fail、样本 4 笔 insufficient 不判负）；
   * ③ 罐组——构造逐罐 CIP 计数喂 chal75JudgeTankWeek（全 ≥1 pass、任一
   * 罐 0 fail）；④ 预测进步——构造精度行喂 chal75JudgeFc（基线窗口
   * MAPE 60%、其后窗口 30% → 降 30 个百分点 pass；其后 50% → 降 10
   * 个百分点 fail）、基线以 baseIn 传入时逐值沿用不改写；
   * ⑤ 存档信封 chal75 字段在册且 done/fcBase 与现态一致。全部构造均
   * 为纯函数入参、不写任何台账，CHAL75 现态探针前后逐字还原。 */
  chalRun75: function(){
    var keepChal = clone25(CHAL75);
    var res = { pureMonth: null, pureSup: null, pureTank: null, pureFc: null };
    /* ① 月度双态 */
    var jPass = chal75JudgeMonthVals({ finishedPct: 1.10, revenuePct: 1.05, lateRate: 0.20, unitEnergy: 80 });
    var jOne = chal75JudgeMonthVals({ finishedPct: 1.20, revenuePct: 0.60, lateRate: 0.30, unitEnergy: 100 });
    var jZero = chal75JudgeMonthVals({ finishedPct: 0.50, revenuePct: 0.60, lateRate: 0.30, unitEnergy: 100 });
    res.month = { passCount: jPass.count, pass: jPass.pass, oneCount: jOne.count, onePass: jOne.pass,
                  zeroCount: jZero.count, zeroPass: jZero.pass,
                  lateAch: Math.round(jPass.ach[2].ach * 1000) / 1000, enAch: Math.round(jPass.ach[3].ach * 1000) / 1000 };
    /* ② 供应商三态 */
    var sPass = chal75JudgeSup({ n: 10, leadN: 10, onTimeN: 9, shortN: 1 });
    var sLate = chal75JudgeSup({ n: 10, leadN: 10, onTimeN: 8, shortN: 1 });
    var sShort = chal75JudgeSup({ n: 10, leadN: 10, onTimeN: 10, shortN: 2 });
    var sIns = chal75JudgeSup({ n: 4, leadN: 4, onTimeN: 4, shortN: 0 });
    res.sup = { pass: sPass.pass, onRate: sPass.onRate, shortRate: sPass.shortRate,
                latePass: sLate.pass, shortPass: sShort.pass, insEnough: sIns.enough, insPass: sIns.pass };
    /* ③ 罐组双态 */
    var nT = Math.max(ASEPTIC_TANKS36.length, 1);
    var allOne = []; for(var i = 0; i < nT; i++) allOne.push(1);
    var oneZero = allOne.slice(); oneZero[oneZero.length - 1] = 0;
    var tPass = chal75JudgeTankWeek(allOne), tFail = chal75JudgeTankWeek(oneZero);
    res.tank = { tanks: nT, pass: tPass.pass, failPass: tFail.pass, failMin: tFail.min };
    /* ④ 预测进步双态 + 基线留存 */
    function mkRows(apes){ return apes.map(function(a, i){ return { day: i, predBottles: 1000, actBottles: 1000, ape: a, per: [] }; }); }
    var rowsPass = mkRows([0.6, 0.6, 0.6, 0.6, 0.6, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3]);
    var rowsFail = mkRows([0.6, 0.6, 0.6, 0.6, 0.6, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
    var fPass = chal75JudgeFc(rowsPass, null);
    var fFail = chal75JudgeFc(rowsFail, null);
    var fBaseKept = chal75JudgeFc(rowsPass, { day: 999, mape: 0.6 });
    res.fc = { baseMape: fPass.base ? fPass.base.mape : null, baseDay: fPass.base ? fPass.base.day : null,
               passDrop: fPass.drop, pass: fPass.pass, failDrop: fFail.drop, failPass: fFail.pass,
               keptBaseMape: fBaseKept.base ? fBaseKept.base.mape : null, keptPass: fBaseKept.pass };
    /* ⑤ 存档字段 */
    var env = saveBuildEnvelope();
    res.saveFields = { chal75: !!env.payload.chal75,
      doneEq: !!env.payload.chal75 && JSON.stringify(env.payload.chal75.done) === JSON.stringify(CHAL75.done),
      fcBaseEq: !!env.payload.chal75 && JSON.stringify(env.payload.chal75.fcBase || null) === JSON.stringify(CHAL75.fcBase || null) };
    /* 还原现态（eval 可能留存 fcBase / 更新 lasts，逐字还原） */
    CHAL75.done = keepChal.done; CHAL75.celebrated = keepChal.celebrated; CHAL75.monthLast = keepChal.monthLast;
    CHAL75.supLast = keepChal.supLast; CHAL75.tankLast = keepChal.tankLast; CHAL75.fcBase = keepChal.fcBase; CHAL75.fcLast = keepChal.fcLast;
    __chal75Sig = "";
    res.ok = !!(res.month.pass && res.month.passCount >= CONFIG.r75.monthNeed && !res.month.onePass && res.month.oneCount === 1 && !res.month.zeroPass
      && Math.abs(res.month.lateAch - 0.75) < 1e-9 && Math.abs(res.month.enAch - 0.85) < 1e-9
      && res.sup.pass && Math.abs(res.sup.onRate - 0.9) < 1e-9 && Math.abs(res.sup.shortRate - 0.1) < 1e-9
      && !res.sup.latePass && !res.sup.shortPass && !res.sup.insEnough && !res.sup.insPass
      && res.tank.pass && !res.tank.failPass && res.tank.failMin === 0
      && res.fc.baseMape != null && Math.abs(res.fc.baseMape - 0.6) < 1e-9 && res.fc.pass && Math.abs(res.fc.passDrop - 0.3) < 1e-9
      && !res.fc.failPass && Math.abs(res.fc.failDrop - 0.1) < 1e-9
      && Math.abs((res.fc.keptBaseMape || 0) - 0.6) < 1e-9 && res.fc.keptPass
      && res.saveFields.chal75 && res.saveFields.doneEq && res.saveFields.fcBaseEq);
    return res;
  }
};
window.__r75SaveCheck = function(){
  var before = JSON.stringify(CHAL75);
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!env.payload.chal75;
  saveRestore(env.payload);
  var after = JSON.stringify(CHAL75);
  return { ok: inPayload && before === after, inPayload: inPayload, chalKept: before === after,
           doneCount: chal75DoneCount(), fcBase: CHAL75.fcBase };
};
window.__r75Check = function(){
  var c74 = window.__r74Check();
  var out = {}; Object.keys(c74).forEach(function(k){ out[k] = c74[k]; });
  var fpA = chal75Fp(); CHAL_DEFS75.forEach(function(d){ chal75Eval(d.key); });
  out.r75 = window.__r75();
  out.r75assert = {
    configOk: !!(CONFIG.r75 && CONFIG.r75.monthNeed === 2 && CONFIG.r75.supWinDays === CONFIG.r74.windowDays
      && CONFIG.r75.supMinSample === CONFIG.r74.minSample && Math.abs(CONFIG.r75.supOnTimeMin - 0.90) < 1e-9
      && Math.abs(CONFIG.r75.supShortMax - 0.10) < 1e-9 && CONFIG.r75.tankWeekDays === CONFIG.r73.windowDays
      && CONFIG.r75.fcWinDays === CONFIG.r70.rollDays && CONFIG.r75.fcMinSamples === CONFIG.r70.minSamples
      && Math.abs(CONFIG.r75.fcDropPts - 0.20) < 1e-9),
    panelOk: !!document.getElementById("chalList75") && !!document.getElementById("chalDoneLine75") && !!document.getElementById("chalCard75"),
    defsOk: CHAL_DEFS75.length === 4 && CHAL_DEFS75.map(function(d){ return d.key; }).join(",") === "month,sup,tank,fcProg",
    judgeOk: chal75JudgeMonthVals({ finishedPct: 1.1, revenuePct: 1.05, lateRate: 0.2, unitEnergy: 80 }).pass
      && !chal75JudgeMonthVals({ finishedPct: 0.5, revenuePct: 0.6, lateRate: 0.3, unitEnergy: 100 }).pass
      && chal75JudgeSup({ n: 10, leadN: 10, onTimeN: 9, shortN: 1 }).pass
      && !chal75JudgeSup({ n: 4, leadN: 4, onTimeN: 4, shortN: 0 }).pass
      && chal75JudgeTankWeek([1, 2, 1]).pass && !chal75JudgeTankWeek([1, 0, 1]).pass,
    fcOk: (function(){ var rows = [0.6, 0.6, 0.6, 0.6, 0.6, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3].map(function(a, i){ return { day: i, predBottles: 1000, actBottles: 1000, ape: a, per: [] }; });
      var j = chal75JudgeFc(rows, null); return j.pass && j.base && Math.abs(j.base.mape - 0.6) < 1e-9; })(),
    pureOk: chal75Fp() === fpA,
    whOk: window.__whCheck().ok
  };
  out.r75assert.ok = out.r75assert.configOk && out.r75assert.panelOk && out.r75assert.defsOk && out.r75assert.judgeOk && out.r75assert.fcOk && out.r75assert.pureOk && out.r75assert.whOk;
  return out;
};
