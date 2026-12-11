"use strict";
/* ================= R57 · 今日驾驶舱（聚合不造数） + 导览/任务链补新 =================
 * 【A 项 · 今日驾驶舱】cockpit57() 只搬运既有源读数、聚合层零重算：当日产量/
 * 完成单/迟交单/罚金/当日利润 = dayrepDelta()（与生产日报节同源同式）；双线
 * OEE = oee52Agg("day") + oee52Rates（与 R52 节 renderOee52 同路）；现金余额 =
 * cashBalance29()（与资金节同源派生）；未确认紧急数 = almCritUnacked56()
 * （R56 同源）；覆盖天数 = cover54()（R54 同源，单一罐区池口径如实标注）；
 * 下一日预测 = fc55Forecast()（R55 同源，预测值非承诺）；当前班次与下一交接
 * = currentShift() + remain（R49 班次表同源，交接时刻 = 现时 + 本班剩余）。
 * 点格直达 cockpitJump57：按节标题前缀找 h3 → openDrawer → cmdkFlash32 滚动
 * 高亮（与命令面板同路），落点即源节本身、对账不用猜。聚合与直达均零生产
 * 副作用（探针以 maintFp54 指纹自证；直达 OEE 格顺手计新手任务 oee57）。
 * 【B 项 · 导览/任务链补新】TOUR_STOPS 自 13 站扩至 24 站：wp14–24 为 R44–R56
 * 新节专站（图例联动/OEE/水平衡/交接班/保养计划/覆盖天数/需求预测/单瓶成本/
 * 报警管理/事件回放/情景推演），路点追加在经营驾驶舱之后、alignTourStops 按
 * 弧长自动回填 u；CONFIG.r31.tourStops 同步改 24（站数判据单源）。新手任务
 * 新增 5 项（TASK_DEFS30 尾部），判定全挂既有事件点：cockpitJump57(oee) /
 * almAck56 / wi48Render / handoverAck49 / ev56Focus，进度随 tasks30 既有
 * payload 往返（TASKS30.done 按 key 存、新 key 自动随档，不新增存档字段）。
 * 本轮无新增仿真计时：驾驶舱为读数时纯派生（与总表第 31 项同类）、导览停留
 * 为真实秒叙事豁免（第 15 项）、任务完成时刻 = 事件点 S.simMin（第 31 项）。 */
function cockpit57(){
  function r2(x){ return Math.round(x * 100) / 100; }
  var d = dayrepDelta();
  var agg = oee52Agg("day");
  var oeeLines = agg.sums.map(function(c, i){ var r = oee52Rates(c); return { line: lines[i].name, oee: r.oee, avail: r.avail, perf: r.perf, qual: r.qual, good: Math.round(c.good) }; });
  var cov = cover54(), fc = fc55Forecast(), sh = currentShift();
  var nextMin = S.simMin + sh.remain;
  return { finished: d.finished, oee: oeeLines,
           ordSettled: d.ordSettled || 0, ordLate: d.ordLate || 0, fine: r2(d.fine || 0), profit: r2(d.profit),
           cash: r2(cashBalance29()), critUnacked: almCritUnacked56(),
           coverDays: cov.coverageDays, coverStockOutMin: cov.stockOutMin, coverDailyAvg: cov.dailyAvg,
           fcDay: fc.dayIdx, fcOrders: fc.orders, fcBottles: fc.bottles, fcCorr: fc.corr,
           shiftName: sh.name, shiftKey: sh.key, nextHandoverMin: Math.round(nextMin * 10) / 10, nextHandoverDay: Math.floor(nextMin / 1440) + 1,
           handPending: (typeof handPendingAck49 === "function") ? handPendingAck49() : false };
}
var __ck57Sig = "";
function renderCockpit57(){
  var el = document.getElementById("ck57Fin"); if(!el) return;
  var c = cockpit57();
  var sig = [c.finished, c.ordSettled, c.ordLate, c.fine, c.profit, c.cash, c.critUnacked, c.coverDays,
             c.fcOrders, c.fcBottles, c.shiftKey, c.handPending ? 1 : 0,
             c.oee.map(function(o){ return o.oee == null ? "-" : Math.round(o.oee * 1000); }).join(","),
             Math.floor(S.simMin / 30)].join("|");
  if(sig === __ck57Sig) return; __ck57Sig = sig;
  el.textContent = fmt(c.finished) + " 瓶";
  var oeeEl = document.getElementById("ck57Oee");
  if(oeeEl) oeeEl.textContent = c.oee.map(function(o){ return o.line + " " + (o.oee == null ? "—" : (o.oee * 100).toFixed(1) + "%"); }).join(" · ");
  var ordEl = document.getElementById("ck57Ord");
  if(ordEl) ordEl.textContent = "完成 " + c.ordSettled + " 单 · 迟交 " + c.ordLate + " 单 · 罚金 " + fmtMoney(c.fine);
  var cashEl = document.getElementById("ck57Cash");
  if(cashEl) cashEl.textContent = fmtMoney(c.cash) + " · 当日利润 " + fmtMoney(c.profit);
  var almEl = document.getElementById("ck57Alm");
  if(almEl){ almEl.textContent = c.critUnacked + " 条" + (c.critUnacked > 0 ? "（点格去报警管理确认）" : "（无紧急未确认）"); almEl.style.color = c.critUnacked > 0 ? "#f87171" : ""; almEl.style.fontWeight = c.critUnacked > 0 ? "700" : ""; }
  var covEl = document.getElementById("ck57Cov");
  if(covEl) covEl.textContent = c.coverDays == null ? "数据积累中（日均消耗未建立）" : c.coverDays.toFixed(2) + " 天 · 预计断料 " + fmtSimClock(c.coverStockOutMin);
  var fcEl = document.getElementById("ck57Fc");
  if(fcEl) fcEl.textContent = "第 " + (c.fcDay + 1) + " 天约 " + c.fcOrders + " 单 / " + fmt(c.fcBottles) + " 瓶（修正 ×" + c.fcCorr + "）";
  var shEl = document.getElementById("ck57Shift");
  if(shEl) shEl.textContent = c.shiftName + " · 下一交接 " + fmtSimClock(c.nextHandoverMin) + (c.handPending ? " · 有交接待确认" : "");
}
var CK57TARGETS = { fin: "生产日报", oee: "设备综合效率 OEE", ord: "订单队列", cash: "资金与现金流", alm: "报警管理", cov: "原料覆盖天数预测", fc: "需求预测", shift: "交接班" };
function cockpitJump57(key){
  var want = CK57TARGETS[key]; if(!want) return null;
  var hit = null;
  document.querySelectorAll("#drawer .drawer-body > h3").forEach(function(h){ if(!hit && (h.textContent || "").indexOf(want) === 0) hit = h; });
  if(!hit) return null;
  openDrawer();
  if(typeof cmdkFlash32 === "function") setTimeout(function(){ cmdkFlash32(hit); }, 60);
  else if(hit.scrollIntoView) hit.scrollIntoView({ block: "center" });
  if(key === "oee" && typeof taskMark30 === "function") taskMark30("oee57");   /* R57：新手任务「看一次 OEE」挂驾驶舱直达动作同点 */
  return (hit.textContent || "").replace(/\s+/g, " ").trim();
}
document.addEventListener("click", function(e){
  var t = e.target;
  if(!t || !t.closest) return;
  var cell = t.closest("[data-ck57]");
  if(cell) cockpitJump57(cell.getAttribute("data-ck57"));
});
window.__r57 = function(){
  return { cfg: CONFIG.r57, cockpit: cockpit57(), tourStops: TOUR_STOPS.length, tourExpected: CONFIG.r31.tourStops,
           newTasks: TASK_DEFS30.filter(function(d){ return /57$/.test(d.key); }).map(function(d){ return { key: d.key, label: d.label, doneAt: TASKS30.done[d.key] != null ? TASKS30.done[d.key] : null }; }) };
};
window.__r57Probe = {
  /* A 项探针：驾驶舱 6+ 数字与源节/源台账独立读数逐项对账（产量/完成单/
   * 迟交单/罚金/利润对 dayrepDelta、现金对 cashBalance29、报警对
   * almCritUnacked56、覆盖对 cover54、预测对 fc55Forecast、双线 OEE 对
   * oee52Rates(oee52Today()) 独立重算）差全 = 0；聚合+渲染指纹纯度；
   * 八格直达逐格实测落点 = 目标节标题。 */
  dashRun: function(){
    var c = cockpit57();
    var d = dayrepDelta();
    var oeeInd = lines.map(function(l, i){ return oee52Rates(oee52Today()[i]).oee; });
    var cov = cover54(), fc = fc55Forecast();
    var oeeDiff = 0;
    c.oee.forEach(function(o, i){ var a = o.oee, b = oeeInd[i]; if(a == null && b == null) return; oeeDiff = Math.max(oeeDiff, Math.abs((a || 0) - (b || 0))); });
    var diffs = { finished: Math.abs(c.finished - d.finished),
                  ordSettled: Math.abs(c.ordSettled - (d.ordSettled || 0)),
                  ordLate: Math.abs(c.ordLate - (d.ordLate || 0)),
                  fine: Math.abs(c.fine - Math.round((d.fine || 0) * 100) / 100),
                  profit: Math.abs(c.profit - Math.round(d.profit * 100) / 100),
                  cash: Math.abs(c.cash - Math.round(cashBalance29() * 100) / 100),
                  alm: Math.abs(c.critUnacked - almCritUnacked56()),
                  cov: (c.coverDays == null && cov.coverageDays == null) ? 0 : Math.abs((c.coverDays || 0) - (cov.coverageDays || 0)),
                  fcOrders: Math.abs(c.fcOrders - fc.orders), fcBottles: Math.abs(c.fcBottles - fc.bottles),
                  oee: oeeDiff };
    var maxDiff = Math.max.apply(null, Object.keys(diffs).map(function(k){ return diffs[k]; }));
    var fpA = maintFp54(); cockpit57(); renderCockpit57(); var fpB = maintFp54();
    var jumps = {}, jumpOk = true;
    Object.keys(CK57TARGETS).forEach(function(k){ jumps[k] = cockpitJump57(k); if(!jumps[k]) jumpOk = false; });
    return { diffs: diffs, maxDiff: maxDiff, pure: fpA === fpB, jumps: jumps, jumpOk: jumpOk,
             ok: maxDiff === 0 && jumpOk && fpA === fpB };
  },
  /* B 项探针（导览）：复用 __r31Probe.tourRun 全套判据（站数 = CONFIG 口径、
   * wp 1..N 连续、u 严格递增、文案 ≥40 字、过时词零命中）+ 十一新站标题齐全
   * + 站数与 CONFIG.r57.tourStops57 一致。 */
  tourRun57: function(){
    var t = window.__r31Probe.tourRun();
    var need = ["全厂图例与联动", "设备综合效率 OEE", "水平衡台账", "班次交接", "保养计划", "原料覆盖天数", "需求预测", "单瓶成本", "分级报警管理", "事件回放", "情景推演"];
    var missing = need.filter(function(x){ return t.titles.indexOf(x) < 0; });
    return { stops: t.stops, expected: t.expected, wpOk: t.wpOk, uMono: t.uMono, textOk: t.textOk, staleHits: t.staleHits,
             missing: missing, ok: t.ok && missing.length === 0 && t.stops === CONFIG.r57.tourStops57 };
  },
  /* B 项探针（任务链）：5 个新目标各经其真实事件点构造一次完成并验置位——
   * OEE = 驾驶舱直达动作；推演 = 点真实推演钮（wi48Render 同路）；接班 = 真实
   * 生成交接记录后 handoverAck49；回放 = ev56Focus 真实事件；报警确认 = 压低
   * 原料水位构造 R56 告警后 almAck56（与 alarmRun 同法、测后恢复液位）。
   * 末尾存档往返验新进度保留（tasks30 既有 payload、done 逐字比对）。 */
  tasksRun57: function(){
    var res = {};
    cockpitJump57("oee"); res.oee = TASKS30.done.oee57 != null;
    var wb = document.getElementById("wiRunBtn48"); if(wb) wb.click();
    res.whatif = TASKS30.done.whatif57 != null;
    if(!handPendingAck49()){ var sh = currentShift(); handoverMake49(sh.key === "day" ? "night" : "day", sh); }
    handoverAck49(); res.handAck = TASKS30.done.handAck57 != null;
    if(!EV56.stream.some(function(e){ return !!e.linkKey; })) log("🧪 任务链探针构造：调配工位故障停机（探针事件）", "bad");
    var ev = null; EV56.stream.forEach(function(e){ if(e.linkKey) ev = e; });
    if(ev) ev56Focus(ev.seq);
    res.replay = TASKS30.done.replay57 != null;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var savedLevel = RAW.level; RAW.level = 0.05; window.__pumpSim(5);
    var it = null; Object.keys(ALM56.active).forEach(function(k){ var x = ALM56.items[k]; if(x && x.source === "原料供应" && !it) it = x; });
    if(it) almAck56(it.key);
    res.almAck = TASKS30.done.almAck57 != null;
    RAW.level = savedLevel; window.__pumpSim(5);
    var before = JSON.stringify(TASKS30.done);
    var env = saveBuildEnvelope(), err = saveValidate(env), kept = false;
    if(!err){ saveRestore(env.payload); kept = JSON.stringify(TASKS30.done) === before; }
    res.saveKept = kept;
    res.ok = !!(res.oee && res.whatif && res.handAck && res.replay && res.almAck && kept);
    return res;
  }
};
window.__r57Check = function(){
  var c56 = window.__r56Check();
  var out = {}; Object.keys(c56).forEach(function(k){ out[k] = c56[k]; });
  out.r57 = window.__r57();
  out.r57assert = { configOk: !!(CONFIG.r57 && CONFIG.r57.tourStops57 === 24 && CONFIG.r31.tourStops === 24),
                    panelOk: ["ck57Fin", "ck57Oee", "ck57Ord", "ck57Cash", "ck57Alm", "ck57Cov", "ck57Fc", "ck57Shift"].every(function(id){ return !!document.getElementById(id); }),
                    targetsOk: Object.keys(CK57TARGETS).every(function(k){ var want = CK57TARGETS[k], hit = false; document.querySelectorAll("#drawer .drawer-body > h3").forEach(function(h){ if((h.textContent || "").indexOf(want) === 0) hit = true; }); return hit; }),
                    tasksOk: TASK_DEFS30.length === 15 && ["oee57", "almAck57", "whatif57", "handAck57", "replay57"].every(function(k){ return TASK_DEFS30.some(function(d){ return d.key === k; }); }),
                    tourOk: TOUR_STOPS.length === 24 && TOUR_STOPS.every(function(s, i){ return s.wp === i + 1; }),
                    whOk: window.__whCheck().ok };
  out.r57assert.ok = out.r57assert.configOk && out.r57assert.panelOk && out.r57assert.targetsOk && out.r57assert.tasksOk && out.r57assert.tourOk && out.r57assert.whOk;
  return out;
};
/* R59：求值期急切首渲已撤——驾驶舱由 renderKpis 懒构建门在激活后同节奏首建（cockpit57 为读时纯派生搬运，无求值期状态） */

