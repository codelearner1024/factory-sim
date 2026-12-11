"use strict";
/* ================= R68 · 订单履约漏斗（FN68 台账 + FIFO 分摊出库 + 滞留/迟交归因） =================
 * 台账 FN68 在既有订单事件点同点落账（沿 R63 结算台账 / R64 事件流先例）：
 * 到达 = satTickArrivals 自动单与 enqueueCurrentOrder 手动单的入队点（fn68OnArrival68，
 * 序号挂订单对象 fn68seq）；排产 = advanceOrderQueue 接单点（fn68OnSched68）；
 * 完工 = satOnOrderSettled 结算点（fn68OnSettle68，与 ORD50/MIXSTAT/ORD63 同点）；
 * 撤销 = 队列撤销点打标（fn68OnCancel68，单列不混入漏斗人口）。开局当前单与
 * 存档恢复后未在册的当前单由 fn68EnsureCurrent68 在首次需要时补册（到达/排产
 * 时刻 = 补册时刻，台账启用口径、节内明示）。第四段「已出库」无逐单实测源：
 * 出库波次按 FIFO 从货架取货、不逐单绑单——fn68Alloc68 读数时纯派生：把
 * SLOT53 出库事件流（每事件 1 托 = CONFIG.whBottlesPerCase 瓶）按时序分摊给
 * 「已完工且未出满」的订单（先完工先分摊，事件时刻须 ≥ 该单完工时刻；无单
 * 可分摊的出库事件不归属任何订单），订单累计分摊 ≥ 其目标量时记 tShip。
 * 窗口 = 近 7 日（simMin 日界 floor(t/1440)：当前生产日 + 此前 6 日，与 R55/
 * R63 同界），按 tArr 入窗。汇算 fn68Agg 纯只读；存档 fn68 字段往返；重置
 * fn68Reset68 全清。计时走仿真分钟（总表第 66 项）。 */
var FN68 = { recs: [], seq: 0, curSeq: null };
function fn68Now68(){ return Math.round(S.simMin * 100) / 100; }
function fn68Rec68(seq){
  for(var i = 0; i < FN68.recs.length; i++) if(FN68.recs[i].seq === seq) return FN68.recs[i];
  return null;
}
function fn68OnArrival68(entry){
  var r = { seq: ++FN68.seq, pid: entry.pid, target: entry.target, dueMin: (entry.dueMin != null ? Math.round(entry.dueMin * 100) / 100 : null),
            tArr: fn68Now68(), tSched: null, tDone: null, late: false, cancelled: false };
  FN68.recs.push(r);
  if(FN68.recs.length > CONFIG.r68.recCap) FN68.recs.splice(0, FN68.recs.length - CONFIG.r68.recCap);
  __fn68Sig = "";
  return r.seq;
}
function fn68EnsureCurrent68(){
  if(FN68.curSeq != null){
    var cur = fn68Rec68(FN68.curSeq);
    if(cur && cur.tDone == null && !cur.cancelled) return cur;
  }
  var r = { seq: ++FN68.seq, pid: product.id, target: S.orderTarget, dueMin: (S.orderDueMin != null ? Math.round(S.orderDueMin * 100) / 100 : null),
            tArr: fn68Now68(), tSched: fn68Now68(), tDone: null, late: false, cancelled: false };
  FN68.recs.push(r);
  if(FN68.recs.length > CONFIG.r68.recCap) FN68.recs.splice(0, FN68.recs.length - CONFIG.r68.recCap);
  FN68.curSeq = r.seq;
  __fn68Sig = "";
  return r;
}
function fn68OnSched68(entry){
  var r = (entry && entry.fn68seq != null) ? fn68Rec68(entry.fn68seq) : null;
  if(!r){
    r = { seq: ++FN68.seq, pid: entry ? entry.pid : product.id, target: entry ? entry.target : S.orderTarget,
          dueMin: (entry && entry.dueMin != null ? Math.round(entry.dueMin * 100) / 100 : null),
          tArr: fn68Now68(), tSched: null, tDone: null, late: false, cancelled: false };
    FN68.recs.push(r);
    if(FN68.recs.length > CONFIG.r68.recCap) FN68.recs.splice(0, FN68.recs.length - CONFIG.r68.recCap);
    if(entry) entry.fn68seq = r.seq;
  }
  if(r.tSched == null) r.tSched = fn68Now68();
  FN68.curSeq = r.seq;
  __fn68Sig = "";
}
function fn68OnSettle68(od){
  var r = fn68EnsureCurrent68();
  r.tDone = fn68Now68();
  r.late = !!(od && od.overdueMin > 0);
  r.target = Math.round(S.orderTarget);
  r.pid = product.id;
  FN68.curSeq = null;
  __fn68Sig = "";
}
function fn68OnCancel68(q){
  if(!q || q.fn68seq == null) return;
  var r = fn68Rec68(q.fn68seq);
  if(r) r.cancelled = true;
  __fn68Sig = "";
}
function fn68Reset68(){
  FN68.recs = []; FN68.seq = 0; FN68.curSeq = null;
  __fn68Sig = "";
}
function fn68Alloc68(){
  var bpp = CONFIG.whBottlesPerCase || 300;
  var outs = [];
  if(typeof SLOT53 !== "undefined" && SLOT53.events) SLOT53.events.forEach(function(e){ if(e.type === "out") outs.push(e.atMin); });
  outs.sort(function(a, b){ return a - b; });
  var done = FN68.recs.filter(function(r){ return r.tDone != null && !r.cancelled; }).slice()
    .sort(function(a, b){ return (a.tDone - b.tDone) || (a.seq - b.seq); });
  var ship = {}, pending = [], remain = {}, di = 0;
  outs.forEach(function(at){
    while(di < done.length && done[di].tDone <= at + 1e-9){ pending.push(done[di]); remain[done[di].seq] = done[di].target; di++; }
    if(pending.length){
      var r = pending[0];
      remain[r.seq] -= bpp;
      if(remain[r.seq] <= 0){ ship[r.seq] = Math.round(at * 100) / 100; pending.shift(); }
    }
  });
  return ship;
}
function fn68Quant68(sorted, q){
  if(!sorted.length) return null;
  var idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[idx];
}
function fn68Agg(){
  var dayIdx = Math.floor(S.simMin / 1440);
  var fromMin = (dayIdx - (CONFIG.r68.windowDays - 1)) * 1440;
  var ship = fn68Alloc68();
  var pop = FN68.recs.filter(function(r){ return !r.cancelled && r.tArr >= fromMin; });
  var cancelledN = FN68.recs.filter(function(r){ return r.cancelled && r.tArr >= fromMin; }).length;
  var nArr = pop.length;
  var nSched = 0, nDone = 0, nShip = 0, notSched = 0, inProd = 0, awaitShip = 0;
  var seg = [[], [], []];
  var rows = [];
  pop.forEach(function(r){
    var tShip = (ship[r.seq] != null) ? ship[r.seq] : null;
    var s1 = (r.tSched != null) ? Math.round((r.tSched - r.tArr) * 100) / 100 : null;
    var s2 = (r.tDone != null && r.tSched != null) ? Math.round((r.tDone - r.tSched) * 100) / 100 : null;
    var s3 = (tShip != null && r.tDone != null) ? Math.round((tShip - r.tDone) * 100) / 100 : null;
    if(s1 != null){ nSched++; seg[0].push(s1); }
    if(s2 != null){ nDone++; seg[1].push(s2); }
    if(tShip != null){ nShip++; if(s3 != null) seg[2].push(s3); }
    if(r.tSched == null) notSched++;
    else if(r.tDone == null) inProd++;
    else if(tShip == null) awaitShip++;
    rows.push({ seq: r.seq, pid: r.pid, target: r.target, late: r.late, tArr: r.tArr, tSched: r.tSched, tDone: r.tDone, tShip: tShip, seg1: s1, seg2: s2, seg3: s3 });
  });
  function rate(num, den){ return den > 0 ? Math.round((num / den) * 1000) / 1000 : null; }
  var dwell = seg.map(function(arr){
    var s = arr.slice().sort(function(a, b){ return a - b; });
    return { n: s.length,
             median: s.length ? Math.round(fn68Quant68(s, 0.5) * 10) / 10 : null,
             p90: s.length ? Math.round(fn68Quant68(s, 0.9) * 10) / 10 : null };
  });
  var lateRows = rows.filter(function(r){ return r.late && r.tDone != null; });
  var lateSegCount = [0, 0, 0];
  var worst = null;
  lateRows.forEach(function(r){
    var ds = [r.seg1, r.seg2, r.seg3], best = -1, bestV = -1;
    ds.forEach(function(v, i){ if(v != null && v > bestV){ bestV = v; best = i; } });
    if(best >= 0){
      lateSegCount[best]++;
      var tot = (r.seg1 || 0) + (r.seg2 || 0) + (r.seg3 || 0);
      if(!worst || tot > worst.total) worst = { seq: r.seq, pid: r.pid, segIdx: best, segMin: Math.round(bestV * 10) / 10, total: Math.round(tot * 10) / 10 };
    }
  });
  var lateDom = -1, lateDomN = 0;
  lateSegCount.forEach(function(c, i){ if(c > lateDomN){ lateDomN = c; lateDom = i; } });
  var identDiff = nArr - (nShip + notSched + inProd + awaitShip);
  return { win: "7d", fromMin: fromMin, dayIdx: dayIdx,
           counts: { arrived: nArr, scheduled: nSched, done: nDone, shipped: nShip },
           rates: { sched: rate(nSched, nArr), done: rate(nDone, nSched), ship: rate(nShip, nDone), all: rate(nShip, nArr) },
           inProg: { notSched: notSched, inProd: inProd, awaitShip: awaitShip },
           identDiff: identDiff, cancelledN: cancelledN,
           dwell: dwell,
           late: { n: lateRows.length, segCount: lateSegCount, domSeg: lateDom >= 0 ? lateDom : null, worst: worst },
           rows: rows };
}
function fn68Fp(){
  return [S.finished, Math.round(S.simMin * 100) / 100, FN68.recs.length, FN68.seq,
          (typeof SLOT53 !== "undefined" && SLOT53.events) ? SLOT53.events.length : 0,
          (typeof WH !== "undefined") ? WH.outCases : 0].join("|");
}
var __fn68Sig = "";
function renderFn68(){
  var elS = document.getElementById("fn68Stages"); if(!elS) return;
  var a = fn68Agg();
  var sig = [a.counts.arrived, a.counts.scheduled, a.counts.done, a.counts.shipped,
             a.dwell.map(function(d){ return d.n + ":" + d.median + ":" + d.p90; }).join(","),
             a.late.n, a.cancelledN, Math.floor(S.simMin / 60)].join("|");
  if(sig === __fn68Sig) return; __fn68Sig = sig;
  var elD = document.getElementById("fn68Dwell"), elL = document.getElementById("fn68Late");
  function pct(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; }
  var c = a.counts, r = a.rates;
  if(c.arrived === 0){
    elS.textContent = "数据积累中：近 7 日窗口内尚无到达订单落账——客户单到达或手动入队后，漏斗四段开始逐单累计（窗口外与已撤销订单不计入本人口）。";
    if(elD) elD.textContent = "数据积累中（尚无走完任一段的订单样本）。";
    if(elL) elL.textContent = "数据积累中（尚无迟交结算样本）。漏斗守恒恒等差当前 = " + a.identDiff + "（到达 0 = 已出库 0 + 进行中 0）。";
    return;
  }
  elS.textContent = [
    "到达 " + c.arrived + " 单（近 7 日窗口 · 按到达时刻入窗" + (a.cancelledN ? "；另有已撤销 " + a.cancelledN + " 单单列、不计入人口" : "") + "）",
    "已排产 " + c.scheduled + " 单 · 到达→排产转化 " + pct(r.sched),
    "已完工 " + c.done + " 单 · 排产→完工转化 " + pct(r.done) + "（完工 = 结算事件点，对应成品按单量产出入库）",
    "已出库 " + c.shipped + " 单 · 完工→出库转化 " + pct(r.ship) + " · 全程转化 " + pct(r.all) + "（出库 = FIFO 分摊口径：出库事件流按时序分摊给已完工单，非逐单实测）",
    "进行中单列 " + (c.arrived - c.shipped) + " 单：未排产 " + a.inProg.notSched + " · 生产中 " + a.inProg.inProd + " · 已完工待出库 " + a.inProg.awaitShip + "（不混入已完成段）"
  ].join("\n");
  if(elD) elD.textContent = CONFIG.r68.segNames.map(function(nm, i){
    var d = a.dwell[i];
    return nm + "：" + (d.n ? "中位数 " + d.median + " 分 · P90 " + d.p90 + " 分（样本 " + d.n + " 单已走完该段）" : "样本不足（尚无订单走完该段）");
  }).join("\n");
  if(elL){
    var lines = [];
    if(a.late.n === 0) lines.push("窗口内迟交单 0 单（或迟交样本积累中）——迟交归因待样本形成后按段给出。");
    else {
      lines.push("窗口内迟交单 " + a.late.n + " 单 · 滞留最长段归因分布：等待排产 " + a.late.segCount[0] + " 单 / 生产 " + a.late.segCount[1] + " 单 / 待出库 " + a.late.segCount[2] + " 单");
      if(a.late.domSeg != null) lines.push("最集中段 = 「" + CONFIG.r68.segNames[a.late.domSeg] + "」（" + a.late.segCount[a.late.domSeg] + " 单的滞留主要被这一段吃掉）");
      if(a.worst) lines.push("全程滞留最长的迟交单：第 " + a.worst.seq + " 单（" + prodNameOf(a.worst.pid) + "），最长段 = " + CONFIG.r68.segNames[a.worst.segIdx] + " " + a.worst.segMin + " 分 · 三段合计 " + a.worst.total + " 分");
    }
    lines.push("漏斗守恒：到达 " + c.arrived + " = 已出库 " + c.shipped + " + 进行中 " + (c.arrived - c.shipped) + "（未排产 " + a.inProg.notSched + " + 生产中 " + a.inProg.inProd + " + 已完工待出库 " + a.inProg.awaitShip + "）· 恒等差 = " + a.identDiff);
    elL.textContent = lines.join("\n");
  }
}
window.__r68 = function(){
  return { cfg: CONFIG.r68, funnel: fn68Agg(), recs: FN68.recs.length };
};
window.__r68Probe = {
  /* A 项探针：先真实泵送攒样本（到达/排产/完工逐段形成），然后——
   * ① 四段计数与源台账独立重算：探针自遍历 FN68.recs 原始记录 + SLOT53.events
   * 原始出库流、自带一份 FIFO 分摊实现（不走 fn68Agg/fn68Alloc68），逐段做差；
   * ② 守恒恒等差 = 0；③ 抽 3 单按其谱系时间戳（tArr/tSched/tDone/分摊 tShip）
   * 逐段重算滞留，与节内汇算 rows 逐值比对 + 中位数口径复核；
   * ④ 转化率全 ∈[0,1]；⑤ 汇算指纹 pure；⑥ 懒登记 + DOM 同源。 */
  fnRun68: function(){
    var wasRunning = S.running, wasSpeed = S.speed;
    S.running = true; S.everRan = true; S.speed = 1;
    var guard = 0;
    function doneN(){ return FN68.recs.filter(function(x){ return x.tDone != null; }).length; }
    while((FN68.recs.length < 3 || doneN() < 1) && guard++ < 60) window.__pumpSim(120);
    var agg = fn68Agg();
    /* 独立重算（探针自带实现，不调用 fn68Agg / fn68Alloc68） */
    var dayIdx = Math.floor(S.simMin / 1440), fromMin = (dayIdx - 6) * 1440;
    var bpp = CONFIG.whBottlesPerCase || 300;
    var outs = [];
    SLOT53.events.forEach(function(e){ if(e.type === "out") outs.push(e.atMin); });
    outs.sort(function(x, y){ return x - y; });
    var doneList = FN68.recs.filter(function(x){ return x.tDone != null && !x.cancelled; }).slice()
      .sort(function(x, y){ return (x.tDone - y.tDone) || (x.seq - y.seq); });
    var shipMap = {}, pend = [], rem = {}, di = 0;
    outs.forEach(function(at){
      while(di < doneList.length && doneList[di].tDone <= at + 1e-9){ pend.push(doneList[di]); rem[doneList[di].seq] = doneList[di].target; di++; }
      if(pend.length){ var rr = pend[0]; rem[rr.seq] -= bpp; if(rem[rr.seq] <= 0){ shipMap[rr.seq] = Math.round(at * 100) / 100; pend.shift(); } }
    });
    var pop = FN68.recs.filter(function(x){ return !x.cancelled && x.tArr >= fromMin; });
    var ind = { arrived: pop.length, scheduled: 0, done: 0, shipped: 0 };
    var seg2 = [];
    pop.forEach(function(x){
      if(x.tSched != null) ind.scheduled++;
      if(x.tDone != null){ ind.done++; if(x.tSched != null) seg2.push(Math.round((x.tDone - x.tSched) * 100) / 100); }
      if(shipMap[x.seq] != null) ind.shipped++;
    });
    var stageDiff = Math.max(Math.abs(ind.arrived - agg.counts.arrived), Math.abs(ind.scheduled - agg.counts.scheduled),
                             Math.abs(ind.done - agg.counts.done), Math.abs(ind.shipped - agg.counts.shipped));
    var identDiff = agg.identDiff;
    /* 抽 3 单逐段重算 */
    var rowBySeq = {};
    agg.rows.forEach(function(r){ rowBySeq[r.seq] = r; });
    var settled = pop.filter(function(x){ return x.tDone != null; }).slice(0, 3);
    var spotMax = 0, spotN = 0;
    settled.forEach(function(x){
      var row = rowBySeq[x.seq]; if(!row) { spotMax = 999; return; }
      var e1 = x.tSched != null ? Math.round((x.tSched - x.tArr) * 100) / 100 : null;
      var e2 = x.tSched != null ? Math.round((x.tDone - x.tSched) * 100) / 100 : null;
      var e3 = shipMap[x.seq] != null ? Math.round((shipMap[x.seq] - x.tDone) * 100) / 100 : null;
      [[row.seg1, e1], [row.seg2, e2], [row.seg3, e3]].forEach(function(pr){
        if(pr[0] == null && pr[1] == null) return;
        spotMax = Math.max(spotMax, Math.abs((pr[0] || 0) - (pr[1] || 0)));
      });
      spotN++;
    });
    seg2.sort(function(x, y){ return x - y; });
    var med2 = seg2.length ? Math.round((seg2[Math.min(seg2.length - 1, Math.max(0, Math.ceil(0.5 * seg2.length) - 1))]) * 10) / 10 : null;
    var medDiff = (med2 == null && agg.dwell[1].median == null) ? 0 : Math.abs((med2 || 0) - (agg.dwell[1].median || 0));
    var ratesOk = [agg.rates.sched, agg.rates.done, agg.rates.ship, agg.rates.all].every(function(v){ return v === null || (v >= 0 && v <= 1); });
    var fpA = fn68Fp(); fn68Agg(); var pure = fn68Fp() === fpA;
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe68");
    __fn68Sig = ""; renderFn68();
    var elS = document.getElementById("fn68Stages");
    var domOk = !!elS && elS.textContent.indexOf("到达") >= 0;
    var perf = window.__r59().boot;
    S.speed = wasSpeed; if(!wasRunning) S.running = false;
    var ok = stageDiff === 0 && identDiff === 0 && spotMax <= 0.011 && medDiff <= 0.011 && ratesOk && pure && domOk
             && LAZY59.active && CONFIG.r59.lazySections59.indexOf("fn68") >= 0 && perf.tInteractive !== null
             && ind.arrived >= 1;
    return { pumpedGuards: guard, recs: FN68.recs.length, counts: agg.counts, independent: ind, stageDiff: stageDiff,
             identDiff: identDiff, spotN: spotN, spotMax: Math.round(spotMax * 1000) / 1000, medDiff: Math.round(medDiff * 1000) / 1000,
             dwell: agg.dwell, late: agg.late, rates: agg.rates, ratesOk: ratesOk, pure: pure, domOk: domOk,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("fn68") >= 0 },
             perf59: perf, ok: ok };
  }
};
window.__r68Check = function(){
  var c67 = window.__r67Check();
  var out = {}; Object.keys(c67).forEach(function(k){ out[k] = c67[k]; });
  var a = fn68Agg();
  out.r68 = window.__r68();
  out.r68assert = {
    configOk: !!(CONFIG.r68 && CONFIG.r68.windowDays === 7 && CONFIG.r68.stageNames.length === 4 && CONFIG.r68.segNames.length === 3),
    panelOk: !!document.getElementById("fn68Stages") && !!document.getElementById("fn68Dwell") && !!document.getElementById("fn68Late"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("fn68") >= 0,
    identOk: a.identDiff === 0,
    ratesOk: [a.rates.sched, a.rates.done, a.rates.ship, a.rates.all].every(function(v){ return v === null || (v >= 0 && v <= 1); }),
    countsOk: a.counts.scheduled <= a.counts.arrived && a.counts.done <= a.counts.scheduled && a.counts.shipped <= a.counts.done,
    whOk: window.__whCheck().ok
  };
  out.r68assert.ok = out.r68assert.configOk && out.r68assert.panelOk && out.r68assert.lazyListedOk && out.r68assert.identOk && out.r68assert.ratesOk && out.r68assert.countsOk && out.r68assert.whOk;
  return out;
};

