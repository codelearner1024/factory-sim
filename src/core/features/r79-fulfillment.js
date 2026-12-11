"use strict";
/* ================= R79 · 订单满足率（OTIF / Fill-Rate · 只读汇算 FN68 + FIFO 分摊） =================
 * 人口 = FN68 履约台账中交期 dueMin 落入窗口且已到期（dueMin ≤ 当前 simMin）、
 * 未撤销的订单。归属出库由 ot79Alloc79 按 R68 漏斗同一 FIFO 分摊规则派生
 * （与 fn68Alloc68 同式：出库事件按时序、先完工先分摊、每事件 1 托 =
 * CONFIG.whBottlesPerCase 瓶、只记到队首订单），另逐单记已分摊瓶数与出满
 * 时刻——fn68Alloc68 只回出满时刻、本函数为其瓶数扩展，两者出满时刻逐单
 * 一致由探针交叉把关。汇算 ot79Agg 纯只读；无新增存档字段（FN68 已随档
 * 往返）；计时走仿真分钟（总表第 77 项）。 */
var OT79 = { win: "d7" };
function ot79Alloc79(){
  var bpp = CONFIG.whBottlesPerCase || 300;
  var outs = [];
  if(typeof SLOT53 !== "undefined" && SLOT53.events) SLOT53.events.forEach(function(e){ if(e.type === "out") outs.push(e.atMin); });
  outs.sort(function(a, b){ return a - b; });
  var done = FN68.recs.filter(function(r){ return r.tDone != null && !r.cancelled; }).slice()
    .sort(function(a, b){ return (a.tDone - b.tDone) || (a.seq - b.seq); });
  var alloc = {}, pending = [], remain = {}, di = 0;
  done.forEach(function(r){ alloc[r.seq] = { shipped: 0, tShip: null }; });
  outs.forEach(function(at){
    while(di < done.length && done[di].tDone <= at + 1e-9){ pending.push(done[di]); remain[done[di].seq] = done[di].target; di++; }
    if(pending.length){
      var r = pending[0];
      remain[r.seq] -= bpp;
      alloc[r.seq].shipped = Math.min(r.target, r.target - Math.min(remain[r.seq], r.target));
      if(remain[r.seq] <= 0){ alloc[r.seq].shipped = r.target; alloc[r.seq].tShip = Math.round(at * 100) / 100; pending.shift(); }
    }
  });
  return alloc;
}
function ot79Agg(winKey){
  var wk = winKey || OT79.win;
  var wdef = CONFIG.r79.windows.filter(function(w){ return w.key === wk; })[0] || CONFIG.r79.windows[0];
  var dayIdx = Math.floor(S.simMin / 1440);
  var fromMin = (dayIdx - (wdef.days - 1)) * 1440;
  var now = S.simMin;
  var alloc = ot79Alloc79();
  var pop = FN68.recs.filter(function(r){ return !r.cancelled && r.dueMin != null && r.dueMin >= fromMin && r.dueMin <= now + 1e-9; });
  var tot = { n: 0, ordered: 0, shipped: 0, whole: 0, unmetN: 0, gap: 0,
              byReason: { notDone: { n: 0, gap: 0 }, doneNoShip: { n: 0, gap: 0 }, partial: { n: 0, gap: 0 } },
              lateN: 0, lateUnmetN: 0 };
  var perProd = {};
  PRODUCTS.forEach(function(p){ perProd[p.id] = { pid: p.id, n: 0, ordered: 0, shipped: 0, whole: 0 }; });
  var rows = [];
  pop.forEach(function(r){
    var a = alloc[r.seq] || { shipped: 0, tShip: null };
    var shipped = Math.min(a.shipped, r.target);
    var onTimeFull = (a.tShip != null && a.tShip <= r.dueMin + 1e-9);
    var unmet = shipped < r.target;
    var gap = r.target - shipped;
    tot.n++; tot.ordered += r.target; tot.shipped += shipped;
    if(onTimeFull) tot.whole++;
    if(unmet){
      tot.unmetN++; tot.gap += gap;
      var key = (r.tDone == null) ? "notDone" : (shipped <= 0 ? "doneNoShip" : "partial");
      tot.byReason[key].n++; tot.byReason[key].gap += gap;
    }
    if(r.late){ tot.lateN++; if(unmet) tot.lateUnmetN++; }
    var pp = perProd[r.pid] || (perProd[r.pid] = { pid: r.pid, n: 0, ordered: 0, shipped: 0, whole: 0 });
    pp.n++; pp.ordered += r.target; pp.shipped += shipped; if(onTimeFull) pp.whole++;
    rows.push({ seq: r.seq, pid: r.pid, target: r.target, shipped: shipped, tShip: a.tShip, dueMin: r.dueMin, tDone: r.tDone, late: r.late, onTimeFull: onTimeFull, unmet: unmet, gap: gap });
  });
  function rate(num, den){ return den > 0 ? Math.round((num / den) * 10000) / 10000 : null; }
  tot.fillRate = rate(tot.shipped, tot.ordered);
  tot.wholeRate = rate(tot.whole, tot.n);
  tot.identDiff = (tot.byReason.notDone.n + tot.byReason.doneNoShip.n + tot.byReason.partial.n) - tot.unmetN;
  tot.gapDiff = (tot.byReason.notDone.gap + tot.byReason.doneNoShip.gap + tot.byReason.partial.gap) - tot.gap;
  var allocTotal = 0;
  rows.forEach(function(r){ allocTotal += r.shipped; });
  tot.allocTotal = allocTotal;
  var prodRows = PRODUCTS.map(function(p){ var x = perProd[p.id]; return { pid: x.pid, n: x.n, ordered: x.ordered, shipped: x.shipped, whole: x.whole, fillRate: rate(x.shipped, x.ordered), wholeRate: rate(x.whole, x.n) }; });
  return { win: wdef.key, label: wdef.label, days: wdef.days, fromMin: fromMin, now: Math.round(now * 100) / 100,
           tot: tot, perProd: prodRows, rows: rows, lowSample: tot.n < CONFIG.r79.minSample };
}
function ot79Fp(){
  return [S.finished, Math.round(S.simMin * 100) / 100, FN68.recs.length, FN68.seq,
          (typeof SLOT53 !== "undefined" && SLOT53.events) ? SLOT53.events.length : 0,
          (typeof WH !== "undefined") ? WH.outCases : 0].join("|");
}
var __ot79Sig = "";
function renderOt79(){
  var elF = document.getElementById("ot79Fill"); if(!elF) return;
  document.querySelectorAll("#ot79Seg button").forEach(function(b){ b.classList.toggle("on", b.dataset.o79win === OT79.win); });
  var a = ot79Agg();
  var sig = [a.win, a.tot.n, a.tot.ordered, a.tot.shipped, a.tot.whole, a.tot.unmetN, a.tot.gap, a.tot.lateUnmetN, Math.floor(S.simMin / 60)].join("|");
  if(sig === __ot79Sig) return; __ot79Sig = sig;
  var elW = document.getElementById("ot79Whole"), elU = document.getElementById("ot79Unmet"), elL = document.getElementById("ot79Late");
  function pct(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; }
  function fmtN(x){ return Math.round(x).toLocaleString("en-US"); }
  var low = a.lowSample ? "（样本不足：到期样本 " + a.tot.n + " 单 < " + CONFIG.r79.minSample + "，比率仅供参考）" : "";
  if(a.tot.n === 0){
    elF.textContent = "数据积累中：" + a.label + "窗口内尚无已到期订单（按交期入窗）——订单到期后，满足率四项开始逐单累计。";
    if(elW) elW.textContent = "数据积累中（尚无到期订单样本）。";
    if(elU) elU.textContent = "数据积累中（尚无到期未满足订单）。未满足构成恒等差当前 = " + a.tot.identDiff + "。";
    if(elL) elL.textContent = "数据积累中（尚无迟交样本）。";
    return;
  }
  var lines = ["总体：" + a.label + "已到期 " + a.tot.n + " 单 · 订购 " + fmtN(a.tot.ordered) + " 瓶 · 归属出库 " + fmtN(a.tot.shipped) + " 瓶 · 瓶数满足率 " + pct(a.tot.fillRate) + low,
               "（归属出库 = R68 FIFO 分摊口径：出库事件流按时序分摊给已完工单，非逐单实测）"];
  a.perProd.forEach(function(p){
    lines.push(prodNameOf(p.pid) + "：到期 " + p.n + " 单 · 订购 " + fmtN(p.ordered) + " 瓶 · 归属出库 " + fmtN(p.shipped) + " 瓶 · 满足率 " + (p.n ? pct(p.fillRate) : "—（窗口内无到期单）"));
  });
  elF.textContent = lines.join("\n");
  if(elW) elW.textContent = "整单达成 " + a.tot.whole + " / " + a.tot.n + " 单 · 整单达成率 " + pct(a.tot.wholeRate) + "（足额判定 = FIFO 分摊累计 ≥ 订购量且出满时刻 ≤ 交期）" + low;
  if(elU){
    var br = a.tot.byReason;
    elU.textContent = [
      "到期未足额 " + a.tot.unmetN + " 单 · 瓶数缺口合计 " + fmtN(a.tot.gap) + " 瓶",
      "未完工 " + br.notDone.n + " 单（缺口 " + fmtN(br.notDone.gap) + " 瓶）· 已完工未出库 " + br.doneNoShip.n + " 单（缺口 " + fmtN(br.doneNoShip.gap) + " 瓶）· 部分出库 " + br.partial.n + " 单（缺口 " + fmtN(br.partial.gap) + " 瓶）",
      "构成恒等：分项合计 " + (br.notDone.n + br.doneNoShip.n + br.partial.n) + " 单 = 未满足总数 " + a.tot.unmetN + " 单 · 恒等差 = " + a.tot.identDiff + "（缺口恒等差 = " + a.tot.gapDiff + " 瓶）"
    ].join("\n");
  }
  if(elL) elL.textContent = "窗口内迟交（结算逾期）到期单 " + a.tot.lateN + " 单 · 其中迟交且未满足 " + a.tot.lateUnmetN + " 单（迟交标与罚金台账同点同源：结算逾期 > 0；罚金按 ¥" + CONFIG.r12.penaltyPerMinute + "/逾期分钟另账计，见产品台账「延误罚金」行）";
}
document.querySelectorAll("#ot79Seg button").forEach(function(b){
  b.addEventListener("click", function(){ OT79.win = b.dataset.o79win; __ot79Sig = ""; renderOt79(); });
});
window.__r79 = function(){
  return { cfg: CONFIG.r79, d7: ot79Agg("d7"), d30: ot79Agg("d30"), win: OT79.win };
};
window.__r79Probe = {
  /* A 项探针：真实泵送攒到期样本后，两档窗口各自——
   * ① 分子分母独立重算：探针自遍历 FN68.recs 原始记录 + SLOT53.events 原始
   * 出库流、自带 FIFO 分摊实现（不走 ot79Agg/ot79Alloc79），订购/归属出库/
   * 整单达成逐项做差；② 满足率/达成率 ∈[0,1]；③ 未满足构成恒等差 = 0；
   * ④ 归属出库交叉：全程已完工订单的分摊出库总量 ≤ 出库台账总量
   * （SLOT53 out 事件数 × 每托瓶数，与 WH.outCases 同源口径），且 ot79Alloc79
   * 出满时刻与 R68 fn68Alloc68 逐单一致。⑤ 指纹 pure + DOM 同源 + 懒登记。 */
  fillRun79: function(){
    var wasRunning = S.running, wasSpeed = S.speed;
    S.running = true; S.everRan = true; S.speed = 1;
    var guard = 0;
    function dueN(){ var now = S.simMin; return FN68.recs.filter(function(x){ return !x.cancelled && x.dueMin != null && x.dueMin <= now; }).length; }
    while(dueN() < 2 && guard++ < 80) window.__pumpSim(240);
    function indAgg(days){
      var dayIdx = Math.floor(S.simMin / 1440), fromMin = (dayIdx - (days - 1)) * 1440, now = S.simMin;
      var bpp = CONFIG.whBottlesPerCase || 300;
      var outs = [];
      SLOT53.events.forEach(function(e){ if(e.type === "out") outs.push(e.atMin); });
      outs.sort(function(x, y){ return x - y; });
      var doneList = FN68.recs.filter(function(x){ return x.tDone != null && !x.cancelled; }).slice()
        .sort(function(x, y){ return (x.tDone - y.tDone) || (x.seq - y.seq); });
      var shipped = {}, tShip = {}, pend = [], rem = {}, di = 0;
      doneList.forEach(function(x){ shipped[x.seq] = 0; });
      outs.forEach(function(at){
        while(di < doneList.length && doneList[di].tDone <= at + 1e-9){ pend.push(doneList[di]); rem[doneList[di].seq] = doneList[di].target; di++; }
        if(pend.length){ var rr = pend[0]; rem[rr.seq] -= bpp; shipped[rr.seq] = Math.min(rr.target, rr.target - Math.min(rem[rr.seq], rr.target)); if(rem[rr.seq] <= 0){ shipped[rr.seq] = rr.target; tShip[rr.seq] = Math.round(at * 100) / 100; pend.shift(); } }
      });
      var pop = FN68.recs.filter(function(x){ return !x.cancelled && x.dueMin != null && x.dueMin >= fromMin && x.dueMin <= now + 1e-9; });
      var t = { n: pop.length, ordered: 0, shipped: 0, whole: 0, unmetN: 0, gap: 0, notDone: 0, doneNoShip: 0, partial: 0, lateUnmetN: 0 };
      pop.forEach(function(x){
        var sh = Math.min(shipped[x.seq] || 0, x.target);
        t.ordered += x.target; t.shipped += sh;
        if(tShip[x.seq] != null && tShip[x.seq] <= x.dueMin + 1e-9) t.whole++;
        if(sh < x.target){ t.unmetN++; t.gap += x.target - sh; if(x.tDone == null) t.notDone++; else if(sh <= 0) t.doneNoShip++; else t.partial++; if(x.late) t.lateUnmetN++; }
      });
      return t;
    }
    var res = { pumpedGuards: guard };
    var maxDiff = 0, ratesOk = true;
    [["d7", 7], ["d30", 30]].forEach(function(wd){
      var agg = ot79Agg(wd[0]), ind = indAgg(wd[1]);
      var d = Math.max(Math.abs(ind.n - agg.tot.n), Math.abs(ind.ordered - agg.tot.ordered), Math.abs(ind.shipped - agg.tot.shipped),
                       Math.abs(ind.whole - agg.tot.whole), Math.abs(ind.unmetN - agg.tot.unmetN), Math.abs(ind.gap - agg.tot.gap),
                       Math.abs(ind.notDone - agg.tot.byReason.notDone.n), Math.abs(ind.doneNoShip - agg.tot.byReason.doneNoShip.n),
                       Math.abs(ind.partial - agg.tot.byReason.partial.n), Math.abs(ind.lateUnmetN - agg.tot.lateUnmetN));
      maxDiff = Math.max(maxDiff, d);
      [agg.tot.fillRate, agg.tot.wholeRate].forEach(function(v){ if(v !== null && (v < 0 || v > 1)) ratesOk = false; });
      agg.perProd.forEach(function(p){ [p.fillRate, p.wholeRate].forEach(function(v){ if(v !== null && (v < 0 || v > 1)) ratesOk = false; }); });
      res[wd[0]] = { agg: { n: agg.tot.n, ordered: agg.tot.ordered, shipped: agg.tot.shipped, whole: agg.tot.whole, unmetN: agg.tot.unmetN, gap: agg.tot.gap, fillRate: agg.tot.fillRate, wholeRate: agg.tot.wholeRate, identDiff: agg.tot.identDiff }, ind: ind, diff: d };
    });
    var a7 = ot79Agg("d7");
    var identOk = a7.tot.identDiff === 0 && a7.tot.gapDiff === 0 && ot79Agg("d30").tot.identDiff === 0;
    /* 出库交叉：全程分摊总量 vs 出库台账总量（out 事件 × 每托瓶数） */
    var allocAll = ot79Alloc79(), allocSum = 0;
    Object.keys(allocAll).forEach(function(k){ allocSum += allocAll[k].shipped; });
    var outEvents = SLOT53.events.filter(function(e){ return e.type === "out"; }).length;
    var outLedgerBottles = outEvents * (CONFIG.whBottlesPerCase || 300);
    var crossOk = allocSum <= outLedgerBottles + 1e-9;
    var crossDiff = outLedgerBottles - allocSum;
    /* 与 R68 fn68Alloc68 出满时刻逐单一致 */
    var ship68 = fn68Alloc68(), tShipDiff = 0;
    Object.keys(allocAll).forEach(function(k){
      var x = allocAll[k].tShip, y = (ship68[k] != null ? ship68[k] : null);
      if((x == null) !== (y == null)) tShipDiff = 999;
      else if(x != null && y != null) tShipDiff = Math.max(tShipDiff, Math.abs(x - y));
    });
    Object.keys(ship68).forEach(function(k){ if(!allocAll[k]) tShipDiff = 999; });
    var fpA = ot79Fp(); ot79Agg("d7"); ot79Agg("d30"); var pure = ot79Fp() === fpA;
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe79");
    __ot79Sig = ""; renderOt79();
    var elF = document.getElementById("ot79Fill");
    var domOk = !!elF && (elF.textContent.indexOf("满足率") >= 0 || elF.textContent.indexOf("数据积累中") >= 0);
    S.speed = wasSpeed; if(!wasRunning) S.running = false;
    res.maxDiff = maxDiff; res.ratesOk = ratesOk; res.identOk = identOk;
    res.cross = { allocSum: allocSum, outEvents: outEvents, outLedgerBottles: outLedgerBottles, crossDiff: crossDiff, crossOk: crossOk, tShipDiff: tShipDiff, whOutCases: (typeof WH !== "undefined") ? WH.outCases : null };
    res.pure = pure; res.domOk = domOk;
    res.lazy = { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("ot79") >= 0 };
    res.ok = maxDiff === 0 && ratesOk && identOk && crossOk && tShipDiff === 0 && pure && domOk && LAZY59.active && res.lazy.listed && res.d30.agg.n >= 1;
    return res;
  }
};
window.__r79Check = function(){
  var c78 = window.__r78Check();
  var out = {}; Object.keys(c78).forEach(function(k){ out[k] = c78[k]; });
  var a = ot79Agg("d7");
  out.r79 = window.__r79();
  out.r79assert = {
    configOk: !!(CONFIG.r79 && CONFIG.r79.windows.length === 2 && CONFIG.r79.windows[0].days === 7 && CONFIG.r79.windows[1].days === 30 && CONFIG.r79.minSample === 3),
    panelOk: !!document.getElementById("ot79Fill") && !!document.getElementById("ot79Whole") && !!document.getElementById("ot79Unmet") && !!document.getElementById("ot79Late") && !!document.getElementById("ot79Seg"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("ot79") >= 0,
    ratesOk: [a.tot.fillRate, a.tot.wholeRate].every(function(v){ return v === null || (v >= 0 && v <= 1); }),
    identOk: a.tot.identDiff === 0 && a.tot.gapDiff === 0,
    crossOk: (function(){ var al = ot79Alloc79(), s = 0; Object.keys(al).forEach(function(k){ s += al[k].shipped; }); var oe = SLOT53.events.filter(function(e){ return e.type === "out"; }).length; return s <= oe * (CONFIG.whBottlesPerCase || 300) + 1e-9; })(),
    whOk: window.__whCheck().ok
  };
  out.r79assert.ok = out.r79assert.configOk && out.r79assert.panelOk && out.r79assert.lazyListedOk && out.r79assert.ratesOk && out.r79assert.identOk && out.r79assert.crossOk && out.r79assert.whOk;
  return out;
};

