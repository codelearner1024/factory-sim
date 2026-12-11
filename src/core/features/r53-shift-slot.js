"use strict";
/* ================= [M1] R53 · 经营分析深化（SHIFT53 班次绩效 + SLOT53 库位周转） =================
 * 【A 项 · 班次绩效】以 R49 班次边界（白班 08:00 / 夜班 20:00，shiftInfoAt 同源）切分
 * 既有台账：SHIFT53.snaps 存累计量快照链（首快照 = 建账时刻，之后每交接 +1），
 * hist 记录 = 相邻快照做差，当前班 = 实时累计 − 末快照——望远镜恒等保证跨班合计
 * 与累计台账对齐差 = 0（探针 shiftRun 独立重算自证）。累计量全部读既有单一事实源：
 * 完成产量按线 = OEE52.cum[].good（与分产品台账 finished 同源）；完成/迟交单 =
 * ORD50.settled/late、罚金 = totalFine()；故障次数 = FAULTLOG.events、停机分钟 =
 * OEE52 故障桶 Σ（与 R52 同源）；CIP 次数 = ESG.cipN + ESG.coN；能耗 = S.powerKwh /
 * S.steamKg。切分点在 step 交接判定内与 handoverMake49 同点调用 shift53OnBoundary
 * （此时本步流量尚未结算，快照落在交接步的步首口径，探针同口径重算）。
 * 只读汇算：shift53Rows/renderShift53 不写任何生产状态（指纹自证）；存档 shift53
 * 字段往返保留 snaps+hist（旧档无字段时以当前累计为基线重新起算并在读数注明）。
 * 【B 项 · 库位周转】SLOT53 只在两个物理事件点追加流水：putXfer 落位完成
 * （slot53OnPut）与 toPick 叉起开始（slot53OnPick，在 inAtMin 清零前读滞留）；
 * per[idx] 聚合入/出次数与已完成滞留（dwellSum/dwellN），events 留原始流水供探针
 * 独立重放对账。不新建库存账：当前占用/滞留直接读 SLOTS.taken/inAtMin，全仓占用
 * 合计与 __whCheck().slotsTaken 对账。种子托在 initRackSlots 时记 seedMin，其滞留
 * 自 seedMin 起算（与库龄种子口径一致），种子占用不产生 in/out 计数——周转计数
 * 只计真实 AGV 事件，界面明示。重置随 initRackSlots 清零（slot53Reset53）。
 * 计时走仿真分钟（时间基准总表第 51 项）。 */
function shift53Snap(){
  var faultMin = 0;
  if(typeof OEE52 !== "undefined") OEE52.cum.forEach(function(c){ faultMin += (c.fault || 0); });
  return { atMin: Math.round(S.simMin * 100) / 100, key: shiftInfoAt(S.simMin).key,
           cash: (typeof CASH !== "undefined" && CASH && typeof cashBalance29 === "function") ? Math.round(cashBalance29() * 100) / 100 : null, capMin: Math.round(S.simMin * 100) / 100,   /* R82：现金基线同点增记（交接班报告⑥资金节班初基线；capMin = 实际采集时刻，班中首次建基线时 > atMin、报告如实标注；旧存档快照无此二字段按 null 处理；CASH 守卫沿 dayrepSnap 先例防建场早期调用） */
           linesGood: lines.map(function(l, i){ var c = (typeof OEE52 !== "undefined") ? oee52Cell(OEE52.cum, i) : null; return c ? Math.round(c.good * 100) / 100 : 0; }),
           settled: (typeof ORD50 !== "undefined" ? ORD50.settled : 0), late: (typeof ORD50 !== "undefined" ? ORD50.late : 0),
           fine: Math.round(totalFine() * 100) / 100, faultN: FAULTLOG.events, faultMin: Math.round(faultMin * 100) / 100,
           cipN: (ESG.cipN || 0) + (ESG.coN || 0), powerKwh: Math.round(S.powerKwh * 1000) / 1000, steamKg: Math.round(S.steamKg * 100) / 1000,
           finished: Math.round(S.finished * 100) / 100 };
}
function shift53Delta(a, b){
  return { linesGood: a.linesGood.map(function(v, i){ return Math.round((v - (b.linesGood[i] || 0)) * 100) / 100; }),
           settled: a.settled - b.settled, late: a.late - b.late, fine: Math.round((a.fine - b.fine) * 100) / 100,
           faultN: a.faultN - b.faultN, faultMin: Math.round((a.faultMin - b.faultMin) * 100) / 100,
           cipN: a.cipN - b.cipN, powerKwh: Math.round((a.powerKwh - b.powerKwh) * 1000) / 1000, steamKg: Math.round((a.steamKg - b.steamKg) * 1000) / 1000,
           finished: Math.round((a.finished - b.finished) * 100) / 100 };
}
var SHIFT53 = { snaps: [], hist: [], rebased: false };
function shift53Ensure(){
  if(SHIFT53.snaps.length) return;
  var s0 = shift53Snap();
  var inf = shiftInfoAt(S.simMin);
  s0.atMin = Math.round((S.simMin - inf.pos) * 100) / 100; s0.key = inf.key;
  SHIFT53.snaps = [s0];
}
function shift53OnBoundary(prevKey, nowInfo){
  shift53Ensure();
  var snap = shift53Snap(); /* 交接步步首口径：S.simMin 已跨界，累计量为跨界前已结算量 */
  var prev = SHIFT53.snaps[SHIFT53.snaps.length - 1];
  var d = shift53Delta(snap, prev);
  SHIFT53.hist.push({ startMin: prev.atMin, endMin: snap.atMin, key: prevKey, name: prevKey === "day" ? "白班" : "夜班", delta: d });
  while(SHIFT53.hist.length > CONFIG.r53.shiftKeep) SHIFT53.hist.shift();
  SHIFT53.snaps.push(snap);
  while(SHIFT53.snaps.length > CONFIG.r53.shiftKeep + 1) SHIFT53.snaps.shift();
}
function shift53Current(){
  shift53Ensure();
  var prev = SHIFT53.snaps[SHIFT53.snaps.length - 1];
  var inf = shiftInfoAt(S.simMin);
  return { startMin: prev.atMin, endMin: Math.round(S.simMin * 100) / 100, key: inf.key, name: inf.name, live: true, delta: shift53Delta(shift53Snap(), prev) };
}
function shift53Rows(){
  shift53Ensure();
  var rows = SHIFT53.hist.slice();
  rows.push(shift53Current());
  return rows.slice(-CONFIG.r53.shiftShow);
}
function shift53Fp(){
  return JSON.stringify({ fin: Math.round(S.finished * 100) / 100, profit: Math.round(totalProfit() * 100) / 100, wh: WH.stockCases, raw: Math.round(RAW.level * 10000) / 10000, settled: ORD50.settled, fine: Math.round(totalFine() * 100) / 100, power: Math.round(S.powerKwh * 1000) / 1000 });
}
var __shift53Sig = "";
function renderShift53(){
  var el = document.getElementById("shiftPerf53"); if(!el) return;
  var rows = shift53Rows();
  var sig = JSON.stringify(rows.map(function(r){ return [r.startMin, Math.round(r.delta.finished), r.delta.settled, r.delta.faultN]; })) + "|" + SHIFT53.hist.length;
  if(sig === __shift53Sig) return; __shift53Sig = sig;
  if(!rows.length){ el.textContent = "尚无班次数据。"; return; }
  var lines53 = rows.map(function(r){
    var d = r.delta;
    return (r.live ? "▶ " : "") + r.name + " " + fmtSimClock(r.startMin) + "→" + (r.live ? "进行中" : fmtSimClock(r.endMin))
      + " · 产量 " + fmt(Math.round(d.finished)) + " 瓶（1 号 " + fmt(Math.round(d.linesGood[0] || 0)) + " / 2 号 " + fmt(Math.round(d.linesGood[1] || 0)) + "）"
      + " · 订单 " + d.settled + " 单（迟交 " + d.late + " · 罚金 " + fmtMoney(d.fine) + "）"
      + " · 故障 " + d.faultN + " 次 / 停机 " + d.faultMin.toFixed(1) + " 分 · CIP " + d.cipN + " 次"
      + " · 能耗 电 " + fmt(Math.round(d.powerKwh)) + " kWh + 汽 " + fmt(Math.round(d.steamKg)) + " kg";
  });
  el.textContent = lines53.join("\n") + (SHIFT53.rebased ? "\n（注：本会话班次基线由旧存档导入时以当时累计量重新起算，导入前班次不回溯。）" : "");
}
var SLOT53 = { per: {}, events: [], seedMin: null };
function slot53Cell(idx){ if(!SLOT53.per[idx]) SLOT53.per[idx] = { inN: 0, outN: 0, dwellSum: 0, dwellN: 0, lastMin: null }; return SLOT53.per[idx]; }
function slot53OnPut(slot){
  if(!slot) return;
  var c = slot53Cell(slot.idx); c.inN++; c.lastMin = S.simMin;
  SLOT53.events.push({ idx: slot.idx, type: "in", atMin: Math.round(S.simMin * 100) / 100 });
  if(SLOT53.events.length > 4000) SLOT53.events.splice(0, SLOT53.events.length - 4000);
}
function slot53OnPick(slot){
  if(!slot) return;
  var dwell = (slot.inAtMin != null) ? Math.max(0, S.simMin - slot.inAtMin) : null;
  var c = slot53Cell(slot.idx); c.outN++; c.lastMin = S.simMin;
  if(dwell != null){ c.dwellSum += dwell; c.dwellN++; }
  SLOT53.events.push({ idx: slot.idx, type: "out", atMin: Math.round(S.simMin * 100) / 100, dwellMin: dwell == null ? null : Math.round(dwell * 100) / 100, pid: slot.productId || null });   /* R65：出库事件增记产品（叉起当刻该货位在库托的产品、同点同源，供库龄分析分产品周转计数；R65 前落账事件无此字段、读数侧如实单列未标） */
  if(SLOT53.events.length > 4000) SLOT53.events.splice(0, SLOT53.events.length - 4000);
}
function slot53Reset53(){
  SLOT53.per = {}; SLOT53.events = []; SLOT53.seedMin = (typeof S !== "undefined" ? S.simMin : 480);
}
function slotTurn53(){
  var taken = SLOTS.filter(function(s){ return s.taken; });
  var rows = SLOTS.map(function(s){
    var c = SLOT53.per[s.idx] || { inN: 0, outN: 0, dwellSum: 0, dwellN: 0, lastMin: null };
    var dwellNow = s.taken ? Math.max(0, S.simMin - (s.inAtMin != null ? s.inAtMin : (SLOT53.seedMin != null ? SLOT53.seedMin : S.simMin))) : null;
    var avgDwell = c.dwellN > 0 ? c.dwellSum / c.dwellN : null;
    var idleSince = c.lastMin != null ? c.lastMin : (SLOT53.seedMin != null ? SLOT53.seedMin : S.simMin);
    return { idx: s.idx, label: slotLabel(s), rack: s.rack, taken: !!s.taken, productId: s.productId,
             inN: c.inN, outN: c.outN, turns: c.inN + c.outN, avgDwellMin: avgDwell == null ? null : Math.round(avgDwell * 10) / 10,
             dwellNowMin: dwellNow == null ? null : Math.round(dwellNow * 10) / 10, idleMin: Math.round((S.simMin - idleSince) * 10) / 10 };
  });
  var top = rows.filter(function(r){ return r.taken; }).sort(function(a, b){ return (b.dwellNowMin || 0) - (a.dwellNowMin || 0); }).slice(0, CONFIG.r53.slotTopN);
  var zero = rows.filter(function(r){ return !r.taken && r.turns === 0 && r.idleMin >= CONFIG.r53.slotZeroMin; });
  var wh = (typeof window.__whCheck === "function") ? window.__whCheck() : null;
  return { rows: rows, top: top, zero: zero, takenTotal: taken.length, slotsTotal: SLOTS.length,
           whSlotsTaken: wh ? wh.slotsTaken : null, occDiff: wh ? taken.length - wh.slotsTaken : null,
           totalIn: rows.reduce(function(a, r){ return a + r.inN; }, 0), totalOut: rows.reduce(function(a, r){ return a + r.outN; }, 0) };
}
var __slot53Sig = "";
function renderSlot53(){
  var sumEl = document.getElementById("slotTurn53Sum"), topEl = document.getElementById("slotTurn53Top"), zeroEl = document.getElementById("slotTurn53Zero");
  if(!sumEl || !topEl || !zeroEl) return;
  var t = slotTurn53();
  var sig = t.takenTotal + "|" + t.totalIn + "|" + t.totalOut + "|" + t.top.map(function(r){ return r.idx + ":" + Math.round((r.dwellNowMin || 0) / 10); }).join(",") + "|" + t.zero.length;
  if(sig === __slot53Sig) return; __slot53Sig = sig;
  sumEl.textContent = "占用 " + t.takenTotal + " / " + t.slotsTotal + " 位（与仓库总账货位实存对账差 " + (t.occDiff == null ? "—" : t.occDiff) + "）· 累计入库事件 " + t.totalIn + " 次 / 出库事件 " + t.totalOut + " 次（仅计真实 AGV 落位/叉起，期初种子托不计）";
  topEl.textContent = t.top.length ? t.top.map(function(r){ return r.label + " · " + (prodNameOf(r.productId) || "—") + " · 已滞留 " + (r.dwellNowMin >= 1440 ? (r.dwellNowMin / 1440).toFixed(1) + " 天" : Math.round(r.dwellNowMin) + " 分") + " · 该位入 " + r.inN + " / 出 " + r.outN + " 次" + (r.avgDwellMin != null ? " · 历史平均滞留 " + Math.round(r.avgDwellMin) + " 分" : ""); }).join("\n") : "当前无占用货位。";
  zeroEl.textContent = t.zero.length ? t.zero.slice(0, 12).map(function(r){ return r.label; }).join("、") + (t.zero.length > 12 ? " 等共 " + t.zero.length + " 位" : "（共 " + t.zero.length + " 位）") : "无：全部空置货位均在阈值内有过周转或尚未超时。";
}
function shift53Reset53(){
  SHIFT53.snaps = []; SHIFT53.hist = []; SHIFT53.rebased = false; __shift53Sig = "";
  shift53Ensure();
}
window.__r53 = function(){
  shift53Ensure();
  var t = slotTurn53();
  return { cfg: CONFIG.r53, shift: { hist: SHIFT53.hist.length, rebased: SHIFT53.rebased,
           rows: shift53Rows().map(function(r){ return { name: r.name, startMin: r.startMin, endMin: r.endMin, live: !!r.live, delta: r.delta }; }) },
           slots: { takenTotal: t.takenTotal, slotsTotal: t.slotsTotal, occDiff: t.occDiff, totalIn: t.totalIn, totalOut: t.totalOut,
                    top: t.top, zeroCount: t.zero.length, events: SLOT53.events.length } };
};
window.__r53Probe = {
  /* A 项探针：任抽一个已完成班次，五项与源台账按班次边界独立重算差 = 0；跨班合计与台账对齐差 = 0；只读零副作用指纹。 */
  shiftRun: function(){
    shift53Ensure();
    var fp0 = shift53Fp();
    /* 若尚无完成班次，泵送跨过一次换班边界（真实 step，不旁路） */
    var guard = 0;
    while(!SHIFT53.hist.length && guard++ < 4000){ step(0.55); if(guard % 200 === 199 && typeof renderKpis === "function") renderKpis(); }
    if(typeof renderKpis === "function") renderKpis();
    var snaps = SHIFT53.snaps, hist = SHIFT53.hist;
    var pickIdx = hist.length - 1;
    var rec = hist[pickIdx], re = shift53Delta(snaps[pickIdx + 1], snaps[pickIdx]);
    function d5(a, b){ return Math.max(Math.abs(a.finished - b.finished), Math.abs((a.linesGood[0] || 0) - (b.linesGood[0] || 0)), Math.abs((a.linesGood[1] || 0) - (b.linesGood[1] || 0)), Math.abs(a.settled - b.settled), Math.abs(a.late - b.late), Math.abs(a.fine - b.fine), Math.abs(a.faultN - b.faultN), Math.abs(a.faultMin - b.faultMin), Math.abs(a.cipN - b.cipN), Math.abs(a.powerKwh - b.powerKwh), Math.abs(a.steamKg - b.steamKg)); }
    var pickDiff = rec ? d5(rec.delta, re) : null;
    /* 跨班对齐：Σ hist + 当前班 vs 实时累计 − 首快照 */
    var sum = { linesGood: [0, 0], settled: 0, late: 0, fine: 0, faultN: 0, faultMin: 0, cipN: 0, powerKwh: 0, steamKg: 0, finished: 0 };
    hist.forEach(function(h){ var d = h.delta; sum.linesGood[0] += d.linesGood[0] || 0; sum.linesGood[1] += d.linesGood[1] || 0; sum.settled += d.settled; sum.late += d.late; sum.fine += d.fine; sum.faultN += d.faultN; sum.faultMin += d.faultMin; sum.cipN += d.cipN; sum.powerKwh += d.powerKwh; sum.steamKg += d.steamKg; sum.finished += d.finished; });
    var cur = shift53Current().delta; sum.linesGood[0] += cur.linesGood[0] || 0; sum.linesGood[1] += cur.linesGood[1] || 0; sum.settled += cur.settled; sum.late += cur.late; sum.fine += cur.fine; sum.faultN += cur.faultN; sum.faultMin += cur.faultMin; sum.cipN += cur.cipN; sum.powerKwh += cur.powerKwh; sum.steamKg += cur.steamKg; sum.finished += cur.finished;
    var tele = shift53Delta(shift53Snap(), snaps[0]);
    var crossDiff = d5(sum, tele);
    var fp1 = shift53Fp();
    /* 指纹：汇算本身（rows/render）零副作用——fp 在泵送后取，render 后再取应相等 */
    renderShift53();
    var pure = fp1 === shift53Fp();
    return { histShifts: hist.length, pickIdx: pickIdx, pickDiff: pickDiff, crossDiff: Math.round(crossDiff * 1000) / 1000,
             sumFinished: Math.round(sum.finished), teleFinished: Math.round(tele.finished), pure: pure,
             ok: !!rec && pickDiff !== null && pickDiff < 0.01 && crossDiff < 0.01 && pure };
  },
  /* B 项探针：抽 3 个货位与 FIFO 台账逐项对账（流水重放 vs per 聚合 vs SLOTS 现态）；全仓占用合计与总账一致。 */
  slotRun: function(){
    /* 证据强度：新鲜页流水为空时先真实开跑攒事件（与 shipRun 同法：S.running=true + __pumpSim 泵送，车辆与内核同泵），
       直到流水 ≥6 条或推进约 900 仿真分钟——抽到的货位须带真实出入库再对账 */
    var pumpedMin = 0;
    if(SLOT53.events.length < 6 && typeof window.__pumpSim === "function"){
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var keepSpeed = S.speed; S.speed = 1;
      var m0 = S.simMin;
      while(SLOT53.events.length < 6 && (S.simMin - m0) < 900){ window.__pumpSim(30); }
      pumpedMin = Math.round((S.simMin - m0) * 10) / 10;
      S.speed = keepSpeed;
    }
    var fp0 = shift53Fp();
    /* 流水独立重放：只读 SLOT53.events 重算每位 in/out/dwell */
    var replay = {};
    SLOT53.events.forEach(function(ev){
      if(!replay[ev.idx]) replay[ev.idx] = { inN: 0, outN: 0, dwellSum: 0, dwellN: 0 };
      var r = replay[ev.idx];
      if(ev.type === "in") r.inN++; else { r.outN++; if(ev.dwellMin != null){ r.dwellSum += ev.dwellMin; r.dwellN++; } }
    });
    var withEv = SLOTS.filter(function(s){ return SLOT53.per[s.idx] && (SLOT53.per[s.idx].inN + SLOT53.per[s.idx].outN) > 0; });
    var sample = withEv.slice(0, 3);
    while(sample.length < 3 && sample.length < SLOTS.length){ var cand = SLOTS[sample.length * 7 % SLOTS.length]; if(sample.indexOf(cand) < 0) sample.push(cand); else break; }
    var maxDiff = 0, detail = [];
    sample.forEach(function(s){
      var p = SLOT53.per[s.idx] || { inN: 0, outN: 0, dwellSum: 0, dwellN: 0 };
      var r = replay[s.idx] || { inN: 0, outN: 0, dwellSum: 0, dwellN: 0 };
      var dd = Math.max(Math.abs(p.inN - r.inN), Math.abs(p.outN - r.outN), Math.abs(p.dwellN - r.dwellN), Math.abs(p.dwellSum - r.dwellSum));
      maxDiff = Math.max(maxDiff, dd);
      detail.push({ idx: s.idx, label: slotLabel(s), inN: p.inN, outN: p.outN, dwellN: p.dwellN, taken: !!s.taken, diff: Math.round(dd * 1000) / 1000 });
    });
    var t = slotTurn53();
    renderSlot53();
    var pure = fp0 === shift53Fp();
    return { sampled: detail, maxDiff: Math.round(maxDiff * 1000) / 1000, eventsTotal: SLOT53.events.length, pumpedMin: pumpedMin, takenTotal: t.takenTotal, whSlotsTaken: t.whSlotsTaken, occDiff: t.occDiff, pure: pure,
             ok: maxDiff < 0.01 && t.occDiff === 0 && pure };
  }
};
window.__r53Check = function(){
  var c52 = window.__r52Check();
  var out = {}; Object.keys(c52).forEach(function(k){ out[k] = c52[k]; });
  out.r53 = window.__r53();
  var t = slotTurn53();
  out.r53assert = { configOk: !!(CONFIG.r53 && CONFIG.r53.shiftShow === 6 && CONFIG.r53.slotTopN === 5),
                    shiftPanel: !!document.getElementById("shiftPerf53"), slotPanel: !!document.getElementById("slotTurn53Sum"),
                    occDiff: t.occDiff, snaps: SHIFT53.snaps.length, whOk: window.__whCheck().ok };
  out.r53assert.ok = out.r53assert.configOk && out.r53assert.shiftPanel && out.r53assert.slotPanel && out.r53assert.occDiff === 0 && out.r53assert.whOk;
  return out;
};
try { shift53Ensure(); } catch(e53){}   /* R59：数据基线 ensure 保持急切（台账口径）；两节首渲改由懒构建门在激活后同节奏完成 */

