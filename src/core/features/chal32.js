"use strict";
/* ================= R32 打包轮 · A 项：经营挑战第二季（CHAL32） =================
 * 与新手链分开的硬目标组（独立卡、独立隐藏、完成度各自计）。每条判定只读既有
 * 数据源现算当前值/目标值：OEE = 归档 data.oee 与当前 oee() 取高；零逾期/满意度/
 * 零 P0 = 日报归档 data 的连续达标段（fine / satAvg / alertsBad，字段缺失的旧
 * 归档中断连续段并在注记里标覆盖数）；碳排 = 归档 perCarbonG 与当日 ESG 派生
 * 取低；现金 = cashBalance29() 派生余额 + CASH.loans 无逾期；四线满产 = EXP4
 * 建成 + 4 线全开无故障/保养 + 运行中，由渲染节奏按仿真分钟差累计连续时长
 * （任一条件破即清零——与 SAT 采样同为渲染节奏读数，不另立时钟，见总表第 34 项）。
 * 完成在 renderChal32 内判定并留痕：写生产日志 + 进经营复盘归因（reviewBuild
 * 附加行同源读 CHAL32.done）。进度进存档 payload（chal32）；重置清进度保留隐藏。 */
var CHAL32 = { done: {}, hidden: false, celebrated: false, fullMin: 0, lastEvalMin: null };
var CHAL_DEFS32 = [
  { key: "oee",    label: "单日 OEE 冲到 85%",                    src: "归档 data.oee / 当前 oee()" },
  { key: "noLate", label: "连续 7 天零逾期（零延误罚金）",        src: "归档 data.fine" },
  { key: "sat90",  label: "满意度 ≥90 并保持 3 天",                src: "归档 data.satAvg" },
  { key: "carbon", label: "单瓶碳排压到 25 g/瓶以内",              src: "归档 data.perCarbonG / 当日 ESG 派生" },
  { key: "cash",   label: "现金余额达 ¥800,000 且无逾期贷款",      src: "cashBalance29 / CASH.loans" },
  { key: "line4",  label: "双线满产连续跑满一个班次（720 分钟）", src: "双线全开 + 产线状态（R36 改口径，key 沿用 line4 存档兼容）" },
  { key: "noP0",   label: "连续 7 天零 P0 告警",                   src: "归档 data.alertsBad" }
];
function chalArchStreak32(pred){
  var es = DAYREP.history.filter(function(h){ return !!h.data; }), n = 0, cover = 0;
  for(var i = 0; i < es.length; i++){
    var r = pred(es[i].data);
    if(r == null) break;              /* 字段缺失（旧归档）→ 连续段到此为止、cover 记实际可判天数 */
    cover++;
    if(r) n++; else break;
  }
  return { streak: n, cover: cover, total: es.length };
}
function chalEval32(key){
  var C = CONFIG.r32;
  if(key === "oee"){
    var live = oee() || 0, best = live, src = "当前 OEE";
    DAYREP.history.forEach(function(h){ if(h.data && h.data.oee != null && h.data.oee > best){ best = h.data.oee; src = "归档日 OEE"; } });
    return { cur: best, target: C.chalOeeMin, pct: best / C.chalOeeMin, done: best >= C.chalOeeMin, curTxt: Math.round(best * 100) + "%", tgtTxt: "≥" + Math.round(C.chalOeeMin * 100) + "%", note: "取高口径：" + src + "（OEE 随故障累计走低——少故障、满速、良品稳才冲得上）" };
  }
  if(key === "noLate"){
    var s = chalArchStreak32(function(d){ return (d.fine || 0) <= 0; });
    return { cur: s.streak, target: C.chalNoLateDays, pct: s.streak / C.chalNoLateDays, done: s.streak >= C.chalNoLateDays, curTxt: s.streak + " 天", tgtTxt: C.chalNoLateDays + " 天", note: "归档连续零罚金 " + s.streak + " 天 · 今日至今罚金 " + fmtMoney(dayrepDelta().fine || 0) + "（今日干净收尾归档后计入连续段）" };
  }
  if(key === "sat90"){
    var s2 = chalArchStreak32(function(d){ return d.satAvg == null ? null : d.satAvg >= C.chalSatMin; });
    var liveAvg = SAT.accN > 0 ? SAT.accV / SAT.accN : SAT.value;
    return { cur: s2.streak, target: C.chalSatDays, pct: s2.streak / C.chalSatDays, done: s2.streak >= C.chalSatDays, curTxt: s2.streak + " 天", tgtTxt: C.chalSatDays + " 天", note: "归档日均满意度连续 ≥" + C.chalSatMin + " 共 " + s2.streak + " 天 · 今日均值 " + liveAvg.toFixed(1) + " 分（按时交付 + 抽检合格把它养上去）" };
  }
  if(key === "carbon"){
    var e0 = esgFromDelta(dayrepDelta()), bestG = e0.perBottleG, note = "当日派生";
    DAYREP.history.forEach(function(h){ if(h.data && h.data.perCarbonG != null && (bestG == null || h.data.perCarbonG < bestG)){ bestG = h.data.perCarbonG; note = "归档最优日"; } });
    return { cur: bestG == null ? 0 : bestG, target: C.chalCarbonMaxG, pct: bestG == null ? 0 : Math.min(1, C.chalCarbonMaxG / bestG), done: bestG != null && bestG <= C.chalCarbonMaxG, curTxt: bestG == null ? "—（尚无产出）" : bestG.toFixed(1) + " g/瓶", tgtTxt: "≤" + C.chalCarbonMaxG + " g/瓶", note: "取低口径：" + note + " · 同栈实测基线 ECO 关 ≈28.1（达不到）/ ECO 开 ≈24.2 g/瓶（可达）——这条就是逼你开 ECO 并稳住产量" };
  }
  if(key === "cash"){
    var bal = cashBalance29(), od = CASH.loans.some(function(l){ return l.status === "overdue"; });
    return { cur: bal, target: C.chalCashMin, pct: Math.max(0, bal / C.chalCashMin), done: bal >= C.chalCashMin && !od, curTxt: fmtMoney(bal), tgtTxt: "≥" + fmtMoney(C.chalCashMin) + " 且无逾期", note: od ? "当前有逾期贷款——先用可用现金补还结清再谈达标" : "派生余额 = 期初 ¥500,000 + 累计利润 + 净借款 + 应付利息（借钱能冲高余额，但背着逾期不算数）" };
  }
  if(key === "line4"){
    return { cur: CHAL32.fullMin, target: C.chalShiftFullMin, pct: CHAL32.fullMin / C.chalShiftFullMin, done: CHAL32.fullMin >= C.chalShiftFullMin, curTxt: Math.floor(CHAL32.fullMin) + " 分", tgtTxt: C.chalShiftFullMin + " 分连续满产", note: "双线全开、无故障/保养、本线换型、上游换型且运行中才累计；任一条件破即清零重计（R36 双线口径）" };
  }
  if(key === "noP0"){
    var s3 = chalArchStreak32(function(d){ return d.alertsBad == null ? null : d.alertsBad <= 0; });
    return { cur: s3.streak, target: C.chalNoP0Days, pct: s3.streak / C.chalNoP0Days, done: s3.streak >= C.chalNoP0Days, curTxt: s3.streak + " 天", tgtTxt: C.chalNoP0Days + " 天", note: "归档连续零 P0 " + s3.streak + " 天（带 alertsBad 字段的归档覆盖 " + s3.cover + "/" + s3.total + " 天，R32 前旧归档无此字段不计入）· 今日 P0 已触发 " + (ALERTC.day.badTrig || 0) + " 条" };
  }
  return { cur: 0, target: 1, pct: 0, done: false, curTxt: "—", tgtTxt: "", note: "" };
}
function chalTick32(){
  var now = S.simMin;
  if(CHAL32.lastEvalMin == null){ CHAL32.lastEvalMin = now; return; }
  var dt = now - CHAL32.lastEvalMin; CHAL32.lastEvalMin = now;
  if(dt <= 0) return;
  var full = lines.length === 2 && S.running && !S.changeover &&
    lines.every(function(l){ return l.on && l.faultLeft <= 0 && (l.maintLeft || 0) <= 0 && (l.coLeft || 0) <= 0; });   /* R36：满产口径改双线（两条线全开、无故障/保养/换型） */
  if(full) CHAL32.fullMin += dt; else if(CHAL32.fullMin > 0) CHAL32.fullMin = 0;
}
function chalDoneCount32(){ return CHAL_DEFS32.filter(function(d){ return CHAL32.done[d.key] != null; }).length; }
function chalMark32(key, ev){
  if(CHAL32.done[key] != null) return;
  CHAL32.done[key] = Math.round(S.simMin);
  var def = null; CHAL_DEFS32.forEach(function(d){ if(d.key === key) def = d; });
  log("🏆 经营挑战完成（" + chalDoneCount32() + "/" + CHAL_DEFS32.length + "）：「" + (def ? def.label : key) + "」· 达成值 " + ev.curTxt + " / 目标 " + ev.tgtTxt + " · 完成于第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin) + "。", "good");
  if(chalDoneCount32() >= CHAL_DEFS32.length && !CHAL32.celebrated){
    CHAL32.celebrated = true;
    log("🏆 经营挑战第二季全部完成——OEE / 零逾期 / 满意度 / 碳排 / 现金 / 双线满产 / 零 P0 七条硬线全部拿下。", "good");
  }
}
var __chalSig32 = "";
function renderChal32(){
  var card = $("chalCard"); if(!card) return;
  var tb = $("chalToggleBtn");
  if(tb) tb.textContent = CHAL32.hidden ? "🏆 经营挑战：已隐藏（点此显示）" : "🏆 经营挑战：显示中（点此隐藏）";
  chalTick32();   /* R32 复核修正：满产连续计时必须与卡片可见性无关——隐藏期间同样按仿真分钟差累计/清零，否则藏起卡片就能漏检条件中断、回来时凭一段长 dt 冒领连续时长 */
  if(CHAL32.hidden){ if(card.style.display !== "none") card.style.display = "none"; __chalSig32 = "H"; return; }
  if(card.style.display === "none") card.style.display = "";
  var evs = {};
  CHAL_DEFS32.forEach(function(d){ var ev = chalEval32(d.key); evs[d.key] = ev; if(ev.done) chalMark32(d.key, ev); });
  var sig = "C|" + chalDoneCount32() + "|" + CHAL_DEFS32.map(function(d){ var ev = evs[d.key]; return (CHAL32.done[d.key] || 0) + ":" + Math.round(ev.pct * 40) + ":" + ev.curTxt; }).join(",");
  if(sig === __chalSig32) return;
  __chalSig32 = sig;
  var el = $("chalList"); if(!el) return;
  el.innerHTML = CHAL_DEFS32.map(function(d){
    var ev = evs[d.key], t = CHAL32.done[d.key];
    var pct = Math.max(0, Math.min(100, Math.round(ev.pct * 100)));
    return '<div class="trow' + (t != null ? " done" : "") + '" style="display:block"><div style="display:flex;align-items:center;gap:8px"><span>' + (t != null ? "✓" : "○") + '</span><span>' + d.label + '</span><span class="tmeta">' + (t != null ? "第 " + (Math.floor(t / 1440) + 1) + " 天 " + fmtSimClock(t) : ev.curTxt + " / " + ev.tgtTxt) + '</span></div><div class="cbar"><i style="width:' + pct + '%"></i></div><div class="hint" style="margin:4px 2px 0">' + ev.note + '</div></div>';
  }).join("");
  var dl = $("chalDoneLine");
  if(dl) dl.textContent = CHAL32.celebrated ? "🏆 全部完成！七条硬线全拿下——完成记录在生产日志与经营复盘归因里可查。" : ("进度 " + chalDoneCount32() + " / " + CHAL_DEFS32.length + " · 每条判定只读既有数据源（日报归档 / 告警处置 / 现金账 / ESG / 投资与产线状态），进度条 = 当前值 / 目标值；完成时刻记入生产日志并进经营复盘归因，进度随存档导出/导入不丢失。");
}
function chalReset32(){ CHAL32.done = {}; CHAL32.celebrated = false; CHAL32.fullMin = 0; CHAL32.lastEvalMin = null; __chalSig32 = ""; renderChal32(); }
(function bindChal32(){
  var hb = $("chalHideBtn"); if(hb) hb.addEventListener("click", function(){ CHAL32.hidden = true; __chalSig32 = ""; renderChal32(); log("经营挑战已隐藏（进度保留）。想再打开：数据抽屉设置区的「经营挑战」开关。"); });
  var tb = $("chalToggleBtn"); if(tb) tb.addEventListener("click", function(){ CHAL32.hidden = !CHAL32.hidden; __chalSig32 = ""; renderChal32(); });
})();

