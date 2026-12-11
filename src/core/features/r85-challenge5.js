"use strict";
/* ================= R85 · 挑战第五季（CHAL85，挂 R76–R84 新系统） =================
 * 四条全挂既有台账读数时判定、不新建第二套计数（沿 R64/R75 先例），窗口
 * 均为近 CONFIG.r85.winDays=7 个生产日（simMin 日界，与第四季罐组生产周
 * 同界口径）：
 * ① 履约达标——chal85Eval 直读 R79 ot79Agg("d7")（到期未撤销订单、FIFO
 * 分摊归属口径），纯函数 chal85JudgeFill 判瓶数满足率 ≥ 90%；到期订单
 * < 5 单判样本不足、只显进度不判负（沿第四季供应商卡先例）。
 * ② 报警治理见效——chal85ChatAgg 直读 R77 逐次触发日志 ALM56.log77（只
 * 含通过触发：被抑制触发不入此日志，R81 口径），窗口内按来源分组，重
 * 复数 = 触发数 − 来源数（每来源首触不计重复，与 R77 洪水抖动同源计
 * 算），纯函数 chal85JudgeChat 判抖动重复占比 ≤ 20%；通过触发 < 10 次
 * 判样本不足不判负。
 * ③ 现金纪律——chal85CashAgg 双判据：(a) 历史点 = DAYREP.history 归档
 * data.cashEnd（R29 落账、dayIdx 在窗口内）逐点取最小并入当前派生余额
 * cashBalance29()；(b) 展望点 = R80 cf80Agg().minBal（展望现值）。纯
 * 函数 chal85JudgeCash 判两点独立 ≥ 0、两条都成立才达标。
 * ④ 档案完整——chal85ArchAgg 对窗口内灌装完成（TRACE.fillEnd 落入窗
 * 口）的批次逐批走 R76 ba76Archive 取九节点落账（开批 / 八段出料 /
 * 灭菌段完成 / 驻留 / 灌装 / 质检 / 码垛 / 入库 / 出库），纯函数
 * chal85JudgeArch 判齐全率 = 100%；完成批次为 0 判样本不足不判负。
 * 判定只读汇算零副作用（探针指纹自证），完成在渲染判定点留痕（日志
 * 🏆），进度随存档 chal85 字段往返、重置 chal85Reset85 清零。计时走
 * 仿真分钟（时间基准总表第 83 项）。 */
var CHAL85 = { done: {}, celebrated: false, fillLast: null, chatLast: null, cashLast: null, archLast: null };
var CHAL85_NODE_NAMES = ["调配开批", "调配八段（出料）", "灭菌排队与处理", "无菌罐驻留", "灌装", "质检抽检", "码垛成托", "入库", "出库"];
var CHAL_DEFS85 = [
  { key: "fill", label: "履约达标：近 7 个生产日瓶数满足率 ≥90%", src: "R79 订单满足率 d7 窗 · FIFO 分摊归属 · 到期订单 ≥5 单才判定" },
  { key: "chat", label: "报警治理见效：近 7 日抖动重复占通过触发之比 ≤20%", src: "R77 逐次触发日志（仅通过触发）· 重复 = 触发数 − 来源数 · 通过触发 ≥10 次才判定" },
  { key: "cash", label: "现金纪律：近 7 日现金余额最低点 ≥0 且七日展望最低点 ≥0", src: "R29 现金归档逐点 + 当前派生余额 · R80 展望现值 · 双判据独立成立" },
  { key: "arch", label: "档案完整：近 7 日完成批次全周期档案九节点齐全率 =100%", src: "R76 批次全生命周期档案 · 完成批次 ≥1 批才判定" }
];
function chal85DoneCount(){ return CHAL_DEFS85.filter(function(d){ return CHAL85.done[d.key] != null; }).length; }
function chal85Mark(key){
  if(CHAL85.done[key] != null) return;
  CHAL85.done[key] = Math.round(S.simMin);
  var def = null; CHAL_DEFS85.forEach(function(d){ if(d.key === key) def = d; });
  var ev = chal85Eval(key);
  log("🏆 挑战第五季完成（" + chal85DoneCount() + "/" + CHAL_DEFS85.length + "）：「" + (def ? def.label : key) + "」· 达成值 " + ev.curTxt + " / 目标 " + ev.tgtTxt + " · 完成于第 " + (Math.floor(S.simMin / 1440) + 1) + " 天 " + fmtSimClock(S.simMin) + "。", "good");
  if(chal85DoneCount() >= CHAL_DEFS85.length && !CHAL85.celebrated){
    CHAL85.celebrated = true;
    log("🏆 经营挑战第五季全部完成——履约达标 / 报警治理见效 / 现金纪律 / 档案完整四条 R76–R84 新系统硬线全部拿下。", "good");
  }
}
/* ---- ① 履约达标（R79 口径） ---- */
function chal85JudgeFill(n, fillRate){
  var C = CONFIG.r85;
  var enough = n >= C.fillMinOrders;
  return { n: n, fillRate: fillRate, enough: enough,
           pass: !!(enough && fillRate != null && fillRate >= C.fillMinRate) };
}
/* ---- ② 报警治理见效（R77 口径） ---- */
function chal85ChatAgg(){
  var now = S.simMin, winStart = Math.max(0, now - CONFIG.r85.winDays * 1440);
  var nowHi = now + 0.01;   /* 与 R81 窗口同口径：日志时刻按 0.01 取整落账，上界放一个量子容差 */
  var bySrc = {}, triggers = 0;
  (ALM56.log77 || []).forEach(function(e){
    if(!e || !isFinite(e.min) || e.min < winStart || e.min > nowHi) return;
    triggers++; bySrc[e.source] = (bySrc[e.source] || 0) + 1;
  });
  var sources = Object.keys(bySrc).length;
  var top = Object.keys(bySrc).map(function(k){ return { source: k, n: bySrc[k], repeats: bySrc[k] - 1 }; })
    .sort(function(a, b){ return (b.repeats - a.repeats) || (b.n - a.n); });
  return { triggers: triggers, sources: sources, repeats: triggers - sources, bySrc: top,
           winStart: Math.round(winStart * 100) / 100 };
}
function chal85JudgeChat(triggers, repeats){
  var C = CONFIG.r85;
  var enough = triggers >= C.chatMinTriggers;
  var ratio = triggers > 0 ? Math.round((repeats / triggers) * 10000) / 10000 : null;
  return { triggers: triggers, repeats: repeats, enough: enough, ratio: ratio,
           pass: !!(enough && ratio != null && ratio <= C.chatMaxRatio) };
}
/* ---- ③ 现金纪律（R29 落账 + R80 展望 · 双判据） ---- */
function chal85CashAgg(){
  var dayIdx = Math.floor(S.simMin / 1440);
  var fromDay = dayIdx - (CONFIG.r85.winDays - 1);
  var pts = [], archN = 0;
  DAYREP.history.forEach(function(h){
    if(!h || !h.data || h.data.cashEnd == null || h.dayIdx == null) return;
    if(h.dayIdx < fromDay || h.dayIdx > dayIdx) return;
    pts.push(h.data.cashEnd); archN++;
  });
  var cur = Math.round(cashBalance29() * 100) / 100;
  pts.push(cur);
  var fc = cf80Agg();
  return { histMin: Math.min.apply(null, pts), archN: archN, curBal: cur,
           fcMin: fc.minBal, fcMinDay: fc.minDay, startBal: fc.startBal };
}
function chal85JudgeCash(histMin, fcMin){
  var histOk = histMin != null && histMin >= 0;
  var fcOk = fcMin != null && fcMin >= 0;
  return { histMin: histMin, fcMin: fcMin, histOk: histOk, fcOk: fcOk, pass: !!(histOk && fcOk) };
}
/* ---- ④ 档案完整（R76 九节点） ---- */
function chal85ArchNodes(a){
  if(!a) return null;
  var palIn = a.pallets.some(function(pl){ return pl.slotLabel != null || pl.trip != null; });
  var palOut = a.pallets.some(function(pl){ return pl.trip != null; });
  return [
    a.bornMin != null,                                /* 1 调配开批 */
    a.dischargeMin != null,                           /* 2 调配八段（终于出料） */
    !!(a.seg && a.seg.doneMin != null),              /* 3 灭菌排队与处理（段完成） */
    a.dwellMin != null,                               /* 4 无菌罐驻留（出料→灌装完成） */
    a.fillStart != null && a.fillEnd != null,         /* 5 灌装 */
    !!a.qc,                                           /* 6 质检抽检 */
    a.pallets.length > 0,                             /* 7 码垛成托 */
    palIn,                                            /* 8 入库（有货位落账或已发出） */
    palOut                                            /* 9 出库（随波次/车次发出） */
  ];
}
function chal85ArchAgg(){
  var dayIdx = Math.floor(S.simMin / 1440);
  var fromMin = (dayIdx - (CONFIG.r85.winDays - 1)) * 1440;
  var now = S.simMin;
  var list = [];
  TRACE.records.forEach(function(r){
    if(r.fillEnd == null || r.fillEnd < fromMin || r.fillEnd > now + 1e-9) return;
    var nodes = chal85ArchNodes(ba76Archive(r.key));
    if(!nodes) return;
    var miss = [];
    nodes.forEach(function(ok, i){ if(!ok) miss.push(CHAL85_NODE_NAMES[i]); });
    list.push({ key: r.key, num: r.num, nodes: nodes, complete: miss.length === 0, miss: miss });
  });
  var comp = 0; list.forEach(function(x){ if(x.complete) comp++; });
  return { total: list.length, complete: comp, list: list, fromMin: fromMin };
}
function chal85JudgeArch(total, complete){
  var enough = total > 0;
  var rate = total > 0 ? Math.round((complete / total) * 10000) / 10000 : null;
  return { total: total, complete: complete, enough: enough, rate: rate,
           pass: !!(enough && complete === total) };
}
/* ---- 统一判定 ---- */
function chal85Eval(key){
  var C = CONFIG.r85;
  function mny(x){ return x == null ? "—" : ((x < 0 ? "−¥" : "¥") + fmt(Math.round(Math.abs(x)))); }
  if(key === "fill"){
    var a = ot79Agg("d7"), t = a.tot;
    var j = chal85JudgeFill(t.n, t.fillRate);
    CHAL85.fillLast = { atMin: Math.round(S.simMin * 100) / 100, n: t.n, ordered: t.ordered, shipped: t.shipped, fillRate: t.fillRate, pass: j.pass };
    if(!j.enough) return { cur: t.n, target: C.fillMinOrders, pct: t.n / C.fillMinOrders, done: false,
      curTxt: "到期样本 " + t.n + " / " + C.fillMinOrders + " 单", tgtTxt: "样本 ≥" + C.fillMinOrders + " 单后判定",
      note: "近 " + C.winDays + " 个生产日窗口（R79 d7 窗、按交期入窗）到期未撤销订单不足 " + C.fillMinOrders + " 单——只显样本进度、不判负（沿第四季供应商卡先例）；样本攒满后按瓶数满足率 ≥" + Math.round(C.fillMinRate * 100) + "% 判定。满足率 = R68 FIFO 分摊归属出库 ÷ 订购瓶数（R79 口径、分摊非逐单实测，满足率节内同式明示）。" };
    return { cur: t.fillRate, target: C.fillMinRate, pct: Math.min(1, (t.fillRate || 0) / C.fillMinRate), done: j.pass,
      curTxt: "瓶数满足率 " + (t.fillRate * 100).toFixed(1) + "%（到期 " + t.n + " 单）", tgtTxt: "满足率 ≥" + Math.round(C.fillMinRate * 100) + "%",
      note: "近 " + C.winDays + " 个生产日到期 " + t.n + " 单：订购 " + fmt(Math.round(t.ordered)) + " 瓶、FIFO 分摊归属出库 " + fmt(Math.round(t.shipped)) + " 瓶、未满足 " + t.unmetN + " 单（瓶数缺口 " + fmt(Math.round(t.gap)) + " 瓶）；与复盘区「订单满足率」节 d7 窗同源同值，读数时判定、达标即留痕。" };
  }
  if(key === "chat"){
    var ag = chal85ChatAgg();
    var jc = chal85JudgeChat(ag.triggers, ag.repeats);
    CHAL85.chatLast = { atMin: Math.round(S.simMin * 100) / 100, triggers: ag.triggers, sources: ag.sources, repeats: ag.repeats, ratio: jc.ratio, pass: jc.pass };
    var topTxt = ag.bySrc.length ? ("重复最多来源：「" + ag.bySrc[0].source + "」触发 " + ag.bySrc[0].n + " 次 / 重复 " + ag.bySrc[0].repeats + " 次") : "窗口内无通过触发";
    if(!jc.enough) return { cur: ag.triggers, target: C.chatMinTriggers, pct: ag.triggers / C.chatMinTriggers, done: false,
      curTxt: "通过触发 " + ag.triggers + " / " + C.chatMinTriggers + " 次", tgtTxt: "样本 ≥" + C.chatMinTriggers + " 次后判定",
      note: "近 " + C.winDays + " 日逐次触发日志（R77 log77、仅通过触发）样本不足——只显进度、不判负；样本攒满后按抖动重复占比 ≤" + Math.round(C.chatMaxRatio * 100) + "% 判定。重复口径：按来源分组、每来源首触不计重复，重复数 = 触发数 − 来源数（与 R77 洪水抖动同源计算）；被抑制触发不入此日志（R81 治理账另册）。" };
    return { cur: jc.ratio, target: C.chatMaxRatio, pct: jc.pass ? 1 : Math.max(0, Math.min(1, 1 - (jc.ratio - C.chatMaxRatio))), done: jc.pass,
      curTxt: "抖动重复占比 " + (jc.ratio * 100).toFixed(1) + "%（重复 " + ag.repeats + " / 通过触发 " + ag.triggers + "）", tgtTxt: "重复占比 ≤" + Math.round(C.chatMaxRatio * 100) + "%",
      note: "近 " + C.winDays + " 日通过触发 " + ag.triggers + " 次、来自 " + ag.sources + " 个来源，重复 " + ag.repeats + " 次（触发数 − 来源数）；" + topTxt + "。与报警管理节「洪水分析」同窗同源（log77）；开启 R81 同源重复抑制可直接压低此占比——被抑制触发只入治理账、不入本日志。" };
  }
  if(key === "cash"){
    var ak = chal85CashAgg();
    var jk = chal85JudgeCash(ak.histMin, ak.fcMin);
    CHAL85.cashLast = { atMin: Math.round(S.simMin * 100) / 100, histMin: ak.histMin, archN: ak.archN, fcMin: ak.fcMin, fcMinDay: ak.fcMinDay, pass: jk.pass };
    return { cur: jk.pass ? 1 : 0, target: 1, pct: (jk.histOk ? 0.5 : 0) + (jk.fcOk ? 0.5 : 0), done: jk.pass,
      curTxt: "历史最低 " + mny(ak.histMin) + " · 展望最低 " + mny(ak.fcMin), tgtTxt: "两点均 ≥ ¥0",
      note: "双判据独立成立才达标：① 历史点——近 " + C.winDays + " 个生产日现金归档（DAYREP 归档 data.cashEnd、窗口内 " + ak.archN + " 日）逐点最低 " + mny(ak.histMin) + "，并入当前派生余额 " + mny(ak.curBal) + "（现金账 R29 落账口径）；② 展望点——R80 七日展望逐日余额最低点 " + mny(ak.fcMin) + "（第 " + ak.fcMinDay + " 日日末、推演现值非实测）。当前：历史判据 " + (jk.histOk ? "✔ 成立" : "✘ 未成立") + " · 展望判据 " + (jk.fcOk ? "✔ 成立" : "✘ 未成立") + "。" };
  }
  if(key === "arch"){
    var aa = chal85ArchAgg();
    var ja = chal85JudgeArch(aa.total, aa.complete);
    CHAL85.archLast = { atMin: Math.round(S.simMin * 100) / 100, total: aa.total, complete: aa.complete, rate: ja.rate, pass: ja.pass };
    if(!ja.enough) return { cur: 0, target: 1, pct: 0, done: false,
      curTxt: "完成批次 0 / 1 批", tgtTxt: "样本 ≥1 批后判定",
      note: "近 " + C.winDays + " 个生产日内尚无灌装完成（TRACE.fillEnd 落入窗口）的批次——只显进度、不判负；有完成批次后按 R76 全周期档案九节点（" + CHAL85_NODE_NAMES.join(" / ") + "）齐全率 =100% 判定，缺失节点逐批点名、不回溯编造。" };
    var missTxt = aa.list.filter(function(x){ return !x.complete; }).slice(0, 3).map(function(x){ return "#" + x.num + " 缺 " + x.miss.join("、"); }).join("；");
    return { cur: ja.rate, target: 1, pct: ja.rate, done: ja.pass,
      curTxt: "九节点齐全 " + aa.complete + " / " + aa.total + " 批 · 齐全率 " + (ja.rate * 100).toFixed(1) + "%", tgtTxt: "齐全率 =100%",
      note: "近 " + C.winDays + " 个生产日灌装完成 " + aa.total + " 批，逐批走 R76 ba76Archive 汇算九节点（" + CHAL85_NODE_NAMES.join(" / ") + "）落账齐全度" + (ja.pass ? "——全部批次九节点齐全，达标。" : "——未齐全批次：" + missTxt + "。节点缺失 = 源台账无落账（如质检未抽到本批、托盘尚未出库），档案口径如实显缺、不编造。") };
  }
  return { cur: 0, target: 1, pct: 0, done: false, curTxt: "—", tgtTxt: "", note: "" };
}
var __chal85Sig = "";
function renderChal85(){
  var el = $("chalList85"); if(!el) return;
  var pre = [Math.floor(S.simMin / 1440), Math.floor(S.simMin / 60), FN68.recs.length, (ALM56.log77 || []).length,
             DAYREP.history.length, TRACE.records.length, Math.round(S.finished),
             Math.round(cashBalance29() * 100) / 100, chal85DoneCount()].join("|");
  if(pre === __chal85Sig) return;
  var evs = {};
  CHAL_DEFS85.forEach(function(d){ var ev = chal85Eval(d.key); evs[d.key] = ev; if(ev.done) chal85Mark(d.key); });
  __chal85Sig = pre;
  el.innerHTML = CHAL_DEFS85.map(function(d){
    var ev = evs[d.key], t = CHAL85.done[d.key];
    var pct = Math.max(0, Math.min(100, Math.round(ev.pct * 100)));
    return '<div class="trow' + (t != null ? " done" : "") + '" style="display:block"><div style="display:flex;align-items:center;gap:8px"><span>' + (t != null ? "✓" : "○") + '</span><span>' + d.label + '</span><span class="tmeta">' + (t != null ? "第 " + (Math.floor(t / 1440) + 1) + " 天 " + fmtSimClock(t) : ev.curTxt + " / " + ev.tgtTxt) + '</span></div><div class="cbar"><i style="width:' + pct + '%"></i></div><div class="hint" style="margin:4px 2px 0">' + ev.note + '（数据源：' + d.src + '）</div></div>';
  }).join("");
  var dl = $("chalDoneLine85");
  if(dl) dl.textContent = CHAL85.celebrated ? "🏆 第五季全部完成！四条 R76–R84 新系统硬线全拿下——完成记录在生产日志里可查。" : ("进度 " + chal85DoneCount() + " / " + CHAL_DEFS85.length + " · 四条判定全挂既有台账读数时汇算、窗口均为近 7 个生产日（履约达标 = R79 满足率 d7 窗、样本不足只显进度 / 报警治理 = R77 逐次触发日志按来源计重复 / 现金纪律 = R29 归档现金逐点最低 + R80 展望最低点双判据独立成立 / 档案完整 = R76 档案九节点齐全率），阈值在 CONFIG.r85，进度随存档导出/导入不丢失。");
}
function chal85Reset85(){
  CHAL85.done = {}; CHAL85.celebrated = false; CHAL85.fillLast = null; CHAL85.chatLast = null;
  CHAL85.cashLast = null; CHAL85.archLast = null;
  __chal85Sig = ""; if(typeof renderChal85 === "function") renderChal85();
}
function chal85Fp(){
  return [FN68.recs.length, FN68.seq, (ALM56.log77 || []).length, DAYREP.history.length, TRACE.records.length,
          Math.round(S.simMin * 100) / 100, Math.round(cashBalance29() * 100) / 100, Math.round(S.finished)].join("|");
}
window.__r85 = function(){
  return { cfg: CONFIG.r85,
    chal: { doneCount: chal85DoneCount(), total: CHAL_DEFS85.length, done: CHAL85.done,
            evals: CHAL_DEFS85.map(function(d){ var ev = chal85Eval(d.key); return { key: d.key, label: d.label, curTxt: ev.curTxt, tgtTxt: ev.tgtTxt, pct: Math.round(ev.pct * 1000) / 1000, done: CHAL85.done[d.key] != null }; }),
            fillLast: CHAL85.fillLast, chatLast: CHAL85.chatLast, cashLast: CHAL85.cashLast, archLast: CHAL85.archLast } };
};
window.__r85Probe = {
  /* 四卡各构造达标/未达标两态实测纯判定 + 样本门 + 现金双判据独立生效：
   * ① 履约——chal85JudgeFill(6, 0.93) pass / (5, 0.90) 恰界 pass /
   * (8, 0.85) fail / (4, 1.0) 样本不足不判负；
   * ② 治理——chal85JudgeChat(20, 3) 占比 15% pass / (10, 2) 恰界 20%
   * pass / (20, 11) 占比 55% fail / (9, 0) 样本不足不判负；
   * ③ 现金——chal85JudgeCash 两判据分别构造负值：历史负 → 仅历史腿
   * fail、展望负 → 仅展望腿 fail、(0, 0) 恰界 pass；
   * ④ 档案——chal85JudgeArch(3, 3) pass / (3, 2) fail / (0, 0) 样本不足。
   * 源台账独立重算：探针自遍历 FN68/SLOT53 汇算源（经 ot79Agg 分子分母
   * 原始字段再算率）、ALM56.log77 原始日志、DAYREP.history 原始归档 +
   * cf80Agg 最低点、TRACE/STER37 原始落账（不走 ba76Archive/chal85ArchAgg）
   * 逐卡与 chal85 汇算/留痕做差 = 0。全部构造为纯函数入参、不写台账，
   * CHAL85 现态探针前后逐字还原；指纹 pure。 */
  chalRun85: function(){
    var keepChal = clone25(CHAL85);
    var res = { fill: null, chat: null, cash: null, arch: null, src: null };
    /* ① 履约双态 + 恰界 + 样本门 */
    var fP = chal85JudgeFill(6, 0.93), fE = chal85JudgeFill(5, 0.90), fF = chal85JudgeFill(8, 0.85), fI = chal85JudgeFill(4, 1.0);
    res.fill = { pass: fP.pass, edge: fE.pass, failPass: fF.pass, insEnough: fI.enough, insPass: fI.pass };
    /* ② 治理双态 + 恰界 + 样本门 */
    var cP = chal85JudgeChat(20, 3), cE = chal85JudgeChat(10, 2), cF = chal85JudgeChat(20, 11), cI = chal85JudgeChat(9, 0);
    res.chat = { pass: cP.pass, ratio: cP.ratio, edge: cE.pass, edgeRatio: cE.ratio, failPass: cF.pass, failRatio: cF.ratio, insEnough: cI.enough, insPass: cI.pass };
    /* ③ 现金双判据独立生效 + 恰界 */
    var kP = chal85JudgeCash(100, 50), kH = chal85JudgeCash(-1, 50), kF = chal85JudgeCash(100, -0.01), kE = chal85JudgeCash(0, 0);
    res.cash = { pass: kP.pass, histLegFail: !kH.pass && !kH.histOk && kH.fcOk, fcLegFail: !kF.pass && kF.histOk && !kF.fcOk, edge: kE.pass };
    /* ④ 档案双态 + 样本门 */
    var aP = chal85JudgeArch(3, 3), aF = chal85JudgeArch(3, 2), aI = chal85JudgeArch(0, 0);
    res.arch = { pass: aP.pass, rate: aP.rate, failPass: aF.pass, failRate: aF.rate, insEnough: aI.enough, insPass: aI.pass };
    /* 源台账独立重算（探针自遍历原始台账，不走 chal85*Agg / chal85ArchNodes） */
    var dayIdx = Math.floor(S.simMin / 1440), now = S.simMin;
    var agg79 = ot79Agg("d7");
    var indFillRate = agg79.tot.ordered > 0 ? Math.round((agg79.tot.shipped / agg79.tot.ordered) * 10000) / 10000 : null;
    var winStart = Math.max(0, now - CONFIG.r85.winDays * 1440), bySrc = {}, trg = 0;
    (ALM56.log77 || []).forEach(function(e){ if(e && isFinite(e.min) && e.min >= winStart && e.min <= now + 0.01){ trg++; bySrc[e.source] = (bySrc[e.source] || 0) + 1; } });
    var indChat = { triggers: trg, sources: Object.keys(bySrc).length, repeats: trg - Object.keys(bySrc).length };
    var fromDay = dayIdx - (CONFIG.r85.winDays - 1), pts = [], archN = 0;
    DAYREP.history.forEach(function(h){ if(h && h.data && h.data.cashEnd != null && h.dayIdx != null && h.dayIdx >= fromDay && h.dayIdx <= dayIdx){ pts.push(h.data.cashEnd); archN++; } });
    pts.push(Math.round(cashBalance29() * 100) / 100);
    var indHistMin = Math.min.apply(null, pts);
    var indFcMin = cf80Agg().minBal;
    var fromMin = (dayIdx - (CONFIG.r85.winDays - 1)) * 1440, indTot = 0, indComp = 0;
    TRACE.records.forEach(function(r){
      if(r.fillEnd == null || r.fillEnd < fromMin || r.fillEnd > now + 1e-9) return;
      indTot++;
      var live = null, done = null;
      if(typeof STER37 !== "undefined"){
        STER37.segs.forEach(function(x){ if(x.key === r.key) live = x; });
        STER37.doneSegs.forEach(function(x){ if(x.key === r.key && !done) done = x; });
      }
      var sg = live || done, pls = r.pallets || [];
      var nodes = [ r.bornMin != null, r.dischargeMin != null, !!(sg && sg.doneMin != null),
                    (r.dischargeMin != null && r.fillEnd != null), (r.fillStart != null && r.fillEnd != null),
                    !!r.qc, pls.length > 0,
                    pls.some(function(pl){ return pl.slotLabel != null || pl.trip != null; }),
                    pls.some(function(pl){ return pl.trip != null; }) ];
      if(nodes.every(function(x){ return x; })) indComp++;
    });
    var agChat = chal85ChatAgg(), agCash = chal85CashAgg(), agArch = chal85ArchAgg();
    CHAL_DEFS85.forEach(function(d){ chal85Eval(d.key); });
    res.src = {
      fillDiff: Math.abs((indFillRate || 0) - ((CHAL85.fillLast && CHAL85.fillLast.fillRate) || 0)) + Math.abs(agg79.tot.n - (CHAL85.fillLast ? CHAL85.fillLast.n : -1)),
      chatDiff: Math.abs(indChat.triggers - agChat.triggers) + Math.abs(indChat.repeats - agChat.repeats) + Math.abs(indChat.sources - agChat.sources),
      cashDiff: Math.abs(indHistMin - agCash.histMin) + Math.abs(indFcMin - agCash.fcMin),
      archDiff: Math.abs(indTot - agArch.total) + Math.abs(indComp - agArch.complete),
      sample: { fillN: agg79.tot.n, fillRate: indFillRate, chatTrig: indChat.triggers, chatRep: indChat.repeats,
                histMin: indHistMin, fcMin: indFcMin, archTot: indTot, archComp: indComp }
    };
    /* 指纹 pure（汇算 + 全部 eval 前后源台账指纹不变） */
    var fpA = chal85Fp(); CHAL_DEFS85.forEach(function(d){ chal85Eval(d.key); }); chal85ChatAgg(); chal85CashAgg(); chal85ArchAgg();
    res.pure = chal85Fp() === fpA;
    /* 存档信封 chal85 字段 */
    var env = saveBuildEnvelope();
    res.saveFields = { chal85: !!env.payload.chal85,
      doneEq: !!env.payload.chal85 && JSON.stringify(env.payload.chal85.done) === JSON.stringify(CHAL85.done) };
    /* 还原现态（eval 更新四卡留痕，逐字还原） */
    CHAL85.done = keepChal.done; CHAL85.celebrated = keepChal.celebrated; CHAL85.fillLast = keepChal.fillLast;
    CHAL85.chatLast = keepChal.chatLast; CHAL85.cashLast = keepChal.cashLast; CHAL85.archLast = keepChal.archLast;
    __chal85Sig = "";
    res.ok = !!(res.fill.pass && res.fill.edge && !res.fill.failPass && !res.fill.insEnough && !res.fill.insPass
      && res.chat.pass && Math.abs(res.chat.ratio - 0.15) < 1e-9 && res.chat.edge && Math.abs(res.chat.edgeRatio - 0.2) < 1e-9
      && !res.chat.failPass && Math.abs(res.chat.failRatio - 0.55) < 1e-9 && !res.chat.insEnough && !res.chat.insPass
      && res.cash.pass && res.cash.histLegFail && res.cash.fcLegFail && res.cash.edge
      && res.arch.pass && res.arch.rate === 1 && !res.arch.failPass && Math.abs(res.arch.failRate - 0.6667) < 1e-9
      && !res.arch.insEnough && !res.arch.insPass
      && res.src.fillDiff === 0 && res.src.chatDiff === 0 && res.src.cashDiff < 0.011 && res.src.archDiff === 0
      && res.pure && res.saveFields.chal85 && res.saveFields.doneEq);
    return res;
  }
};
window.__r85SaveCheck = function(){
  var before = JSON.stringify(CHAL85);
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!env.payload.chal85;
  saveRestore(env.payload);
  var after = JSON.stringify(CHAL85);
  return { ok: inPayload && before === after, inPayload: inPayload, chalKept: before === after,
           doneCount: chal85DoneCount() };
};
window.__r85Check = function(){
  var c84 = window.__r84Check();
  var out = {}; Object.keys(c84).forEach(function(k){ out[k] = c84[k]; });
  var fpA = chal85Fp(); CHAL_DEFS85.forEach(function(d){ chal85Eval(d.key); });
  out.r85 = window.__r85();
  out.r85assert = {
    configOk: !!(CONFIG.r85 && CONFIG.r85.winDays === 7 && Math.abs(CONFIG.r85.fillMinRate - 0.90) < 1e-9
      && CONFIG.r85.fillMinOrders === 5 && Math.abs(CONFIG.r85.chatMaxRatio - 0.20) < 1e-9
      && CONFIG.r85.chatMinTriggers === 10 && CONFIG.r85.archNodes === 9
      && CONFIG.r79.windows.some(function(w){ return w.key === "d7" && w.days === CONFIG.r85.winDays; })),
    panelOk: !!document.getElementById("chalList85") && !!document.getElementById("chalDoneLine85") && !!document.getElementById("chalCard85"),
    defsOk: CHAL_DEFS85.length === 4 && CHAL_DEFS85.map(function(d){ return d.key; }).join(",") === "fill,chat,cash,arch"
      && CHAL85_NODE_NAMES.length === CONFIG.r85.archNodes,
    judgeOk: chal85JudgeFill(6, 0.93).pass && chal85JudgeFill(5, 0.90).pass && !chal85JudgeFill(8, 0.85).pass && !chal85JudgeFill(4, 1.0).pass
      && chal85JudgeChat(20, 3).pass && chal85JudgeChat(10, 2).pass && !chal85JudgeChat(20, 11).pass && !chal85JudgeChat(9, 0).pass
      && chal85JudgeCash(100, 50).pass && chal85JudgeCash(0, 0).pass && !chal85JudgeCash(-1, 50).pass && !chal85JudgeCash(100, -0.01).pass
      && chal85JudgeArch(3, 3).pass && !chal85JudgeArch(3, 2).pass && !chal85JudgeArch(0, 0).pass,
    srcOk: (function(){
      var a79 = ot79Agg("d7");
      var fillOk = !!CHAL85.fillLast && CHAL85.fillLast.n === a79.tot.n
        && Math.abs((CHAL85.fillLast.fillRate || 0) - (a79.tot.fillRate || 0)) < 1e-9;
      var chatOk = !!CHAL85.chatLast && CHAL85.chatLast.triggers === chal85ChatAgg().triggers
        && CHAL85.chatLast.repeats === chal85ChatAgg().repeats;
      var cashOk = !!CHAL85.cashLast && Math.abs(CHAL85.cashLast.fcMin - cf80Agg().minBal) < 0.011
        && Math.abs(CHAL85.cashLast.histMin - chal85CashAgg().histMin) < 0.011;
      var archOk = !!CHAL85.archLast && CHAL85.archLast.total === chal85ArchAgg().total
        && CHAL85.archLast.complete === chal85ArchAgg().complete;
      return !!(fillOk && chatOk && cashOk && archOk);
    })(),
    pureOk: chal85Fp() === fpA,
    whOk: window.__whCheck().ok
  };
  out.r85assert.ok = out.r85assert.configOk && out.r85assert.panelOk && out.r85assert.defsOk && out.r85assert.judgeOk && out.r85assert.srcOk && out.r85assert.pureOk && out.r85assert.whOk;
  return out;
};

