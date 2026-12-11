"use strict";
/* ================= R65 · 成品库龄分析（AGE65 只读汇算） =================
 * 数据全取既有状态、不新建第二套账：在库托盘 = SLOTS 逐槽现态（taken /
 * productId / inAtMin，与 R9 逐货位模型、R20 库龄、R53 库位周转同源），每托
 * 瓶数 = CONFIG.whBottlesPerCase（300 瓶/托整托口径，与码垛/仓库折托一致）；
 * 出库周转 = SLOT53.events 出库流水（AGV 叉起事件点落账，R65 起出库事件增记
 * pid —— 叉起当刻该货位在库托的产品，与事件同点同源；R65 之前落账的出库
 * 事件无 pid，窗口内如实单列「未标产品」不回溯编造）。
 * age65Agg 为读数时纯派生：① 库龄分布（档界 CONFIG.r65.ageBucketsMin，库龄
 * = 当前 S.simMin − inAtMin，种子托 inAtMin 为建账时刻，与 R20/R53 同口径）；
 * ② 长尾 Top N（库龄降序，与 R53 slotTurn53 的滞留 Top 同源同值，探针交叉
 * 核对）；③ 分产品周转（在库托数/瓶数/平均库龄 + 近 turnWindowDays 仿真日
 * 窗口内出库托数）；④ 全库平均/最长库龄。库龄单位为仿真分钟换算（60 分 =
 * 1 小时、1440 分 = 1 天，节内明示）。汇算零副作用（探针指纹自证）；按 R59
 * 懒渲染口径接入（lazySections59 登记 age65、renderKpis 懒构建门内同节奏
 * 签名守卫刷新）。无新增状态：不进存档（全部由 SLOTS / SLOT53 既有往返字段
 * 派生）、重置随 initRackSlots / slot53Reset53 既有复位自动归零。计时走仿真
 * 分钟（时间基准总表第 63 项）。 */
function age65Of(slot){
  var t0 = slot.inAtMin != null ? slot.inAtMin : (SLOT53.seedMin != null ? SLOT53.seedMin : S.simMin);
  return Math.max(0, S.simMin - t0);
}
function age65BucketIdx(age){
  var e = CONFIG.r65.ageBucketsMin;
  for(var i = 0; i < e.length; i++){ if(age < e[i]) return i; }
  return e.length;
}
function age65Fmt(min){
  if(min == null) return "—";
  if(min < 60) return Math.round(min) + " 分";
  if(min < 1440) return (Math.round(min / 6) / 10).toFixed(1) + " 小时";
  return (Math.round(min / 14.4) / 100).toFixed(2) + " 天";
}
function age65Agg(){
  var BPP = CONFIG.whBottlesPerCase, C = CONFIG.r65;
  var taken = SLOTS.filter(function(s){ return s.taken; });
  var dist = C.ageBucketLabels.map(function(lab){ return { label: lab, n: 0, bottles: 0, share: null }; });
  var per = {};
  PRODUCTS.forEach(function(p){ per[p.id] = { pid: p.id, name: p.name, n: 0, bottles: 0, ageSum: 0, avgAgeMin: null, outWin: 0 }; });
  var ageSum = 0, maxAge = null;
  var rows = taken.map(function(s){
    var age = age65Of(s);
    var b = age65BucketIdx(age); dist[b].n++; dist[b].bottles += BPP;
    var pr = per[s.productId]; if(pr){ pr.n++; pr.bottles += BPP; pr.ageSum += age; }
    ageSum += age; if(maxAge == null || age > maxAge) maxAge = age;
    return { idx: s.idx, label: slotLabel(s), pid: s.productId, name: pr ? pr.name : (s.productId || "未标产品"),
             bottles: BPP, ageMin: Math.round(age * 10) / 10, inAtMin: s.inAtMin };
  });
  var totB = taken.length * BPP;
  dist.forEach(function(d){ d.share = totB > 0 ? Math.round(d.bottles / totB * 1000) / 1000 : null; });
  PRODUCTS.forEach(function(p){ var pr = per[p.id]; pr.avgAgeMin = pr.n > 0 ? Math.round(pr.ageSum / pr.n * 10) / 10 : null; pr.ageSum = Math.round(pr.ageSum * 10) / 10; });
  var winStart = S.simMin - C.turnWindowDays * 1440, outWinTotal = 0, outUnclass = 0;
  SLOT53.events.forEach(function(e){
    if(e.type !== "out" || e.atMin < winStart) return;
    outWinTotal++;
    if(e.pid && per[e.pid]) per[e.pid].outWin++; else outUnclass++;
  });
  var top = rows.slice().sort(function(a, b){ return (b.ageMin - a.ageMin) || (a.idx - b.idx); }).slice(0, C.topN);
  return { takenN: taken.length, slotsTotal: SLOTS.length, bottles: totB, dist: dist, top: top,
           perProd: PRODUCTS.map(function(p){ return per[p.id]; }),
           avgAgeMin: taken.length ? Math.round(ageSum / taken.length * 10) / 10 : null,
           maxAgeMin: maxAge == null ? null : Math.round(maxAge * 10) / 10,
           winDays: C.turnWindowDays, outWinTotal: outWinTotal, outUnclass: outUnclass };
}
function age65Fp(){
  return shift53Fp() + "|" + SLOT53.events.length + "|" + SLOTS.filter(function(s){ return s.taken; }).length
    + "|" + SLOTS.reduce(function(a, s){ return a + (s.taken ? (s.seq || 0) : 0); }, 0);
}
var __age65Sig = "";
function renderAge65(){
  var elD = document.getElementById("age65Dist"); if(!elD) return;
  var a = age65Agg();
  var sig = [a.takenN, a.bottles, a.outWinTotal, a.outUnclass,
             a.dist.map(function(d){ return d.n; }).join(","),
             a.top.map(function(r){ return r.idx + ":" + Math.round(r.ageMin / 10); }).join(","),
             Math.floor(S.simMin / 60)].join("|");
  if(sig === __age65Sig) return; __age65Sig = sig;
  var elT = document.getElementById("age65Top"), elP = document.getElementById("age65Prod"), elS = document.getElementById("age65Sum");
  if(!a.takenN){
    elD.textContent = "当前无在库托盘——货架全空，暂无库龄分布。";
    if(elT) elT.textContent = "当前无在库托盘——暂无长尾托盘。";
    if(elP) elP.textContent = "当前无在库托盘——分产品在库为零（近 " + a.winDays + " 日窗口出库见全库汇总）。";
    if(elS) elS.textContent = "当前无在库托盘 · 平均 / 最长库龄无样本 · 近 " + a.winDays + " 日窗口出库 " + a.outWinTotal + " 托" + (a.outUnclass ? "（其中 " + a.outUnclass + " 托为 R65 前落账事件、未带产品标记）" : "") + "。";
    return;
  }
  elD.textContent = a.dist.map(function(d){
    return d.label + "：" + d.n + " 托 · " + fmt(d.bottles) + " 瓶（占在库瓶数 " + (d.share == null ? "—" : (d.share * 100).toFixed(1) + "%") + "）";
  }).join("\n") + "\n合计：" + a.takenN + " 托 · " + fmt(a.bottles) + " 瓶（与库位周转节全仓占用同源）。";
  if(elT) elT.textContent = a.top.map(function(r, i){
    return "第 " + (i + 1) + " 长：" + r.label + " · " + r.name + " · " + fmt(r.bottles) + " 瓶 · 已库龄 " + age65Fmt(r.ageMin);
  }).join("\n");
  if(elP) elP.textContent = a.perProd.map(function(pr){
    return pr.name + "：在库 " + pr.n + " 托 · " + fmt(pr.bottles) + " 瓶 · 平均库龄 " + (pr.avgAgeMin == null ? "—（无在库）" : age65Fmt(pr.avgAgeMin)) + " · 近 " + a.winDays + " 日出库 " + pr.outWin + " 托（周转次数）";
  }).join("\n") + (a.outUnclass ? "\n（另有 " + a.outUnclass + " 托窗口内出库为 R65 前落账事件、未带产品标记，不回溯归属。）" : "");
  if(elS) elS.textContent = "在库 " + a.takenN + " 托 / 货位 " + a.slotsTotal + " 位 · 在库瓶数 " + fmt(a.bottles) + " 瓶 · 全库平均库龄 " + age65Fmt(a.avgAgeMin) + " · 最长库龄 " + age65Fmt(a.maxAgeMin) + " · 近 " + a.winDays + " 日窗口出库合计 " + a.outWinTotal + " 托。";
}
window.__r65 = function(){
  return { cfg: CONFIG.r65, age: age65Agg() };
};
window.__r65Probe = {
  /* 探针：① 分布 / Top / 分产品与 SLOTS 现态 + SLOT53.events 独立重算（探针
   * 自遍历原始状态、自带分档，不走 age65Agg）差 = 0；② 分布各档合计 = 当前
   * 占用槽数 = 库位节 slotTurn53().takenTotal = __whCheck().slotsTaken；
   * ③ Top 5 与 R53 停留 Top 5 逐托交叉（同 idx 序、时长差 ≤ 0.15 分）；
   * ④ 分产品在库合计与全库总量一致、窗口出库分产品合计 + 未标 = 窗口出库
   * 总数；⑤ 汇算指纹 pure；⑥ 懒登记 + DOM 同源；⑦ PERF59 打点在册。 */
  ageRun65: function(){
    var taken0 = SLOTS.filter(function(s){ return s.taken; }).length;
    if(taken0 < 5 && typeof window.__pumpSim === "function") window.__pumpSim(90);
    var C = CONFIG.r65, BPP = CONFIG.whBottlesPerCase;
    /* 独立重算 + 与汇算/库位节全量比对（探针自遍历原始状态、自带分档，不走 age65Agg） */
    function cmp(agg){
      var indDist = C.ageBucketLabels.map(function(){ return 0; }), indPer = {}, indTaken = 0, indAgeSum = 0;
      PRODUCTS.forEach(function(p){ indPer[p.id] = { n: 0, ageSum: 0, outWin: 0 }; });
      var indRows = [];
      SLOTS.forEach(function(s){
        if(!s.taken) return;
        indTaken++;
        var t0 = s.inAtMin != null ? s.inAtMin : (SLOT53.seedMin != null ? SLOT53.seedMin : S.simMin);
        var age = Math.max(0, S.simMin - t0);
        var bi = C.ageBucketsMin.length;
        for(var i = 0; i < C.ageBucketsMin.length; i++){ if(age < C.ageBucketsMin[i]){ bi = i; break; } }
        indDist[bi]++;
        if(indPer[s.productId]){ indPer[s.productId].n++; indPer[s.productId].ageSum += age; }
        indAgeSum += age;
        indRows.push({ idx: s.idx, ageMin: Math.round(age * 10) / 10 });
      });
      var winStart = S.simMin - C.turnWindowDays * 1440, indOutTot = 0, indOutUn = 0;
      SLOT53.events.forEach(function(e){
        if(e.type !== "out" || e.atMin < winStart) return;
        indOutTot++;
        if(e.pid && indPer[e.pid]) indPer[e.pid].outWin++; else indOutUn++;
      });
      indRows.sort(function(a, b){ return (b.ageMin - a.ageMin) || (a.idx - b.idx); });
      var indTop = indRows.slice(0, C.topN);
      var distDiff = 0;
      agg.dist.forEach(function(d, i){ distDiff = Math.max(distDiff, Math.abs(d.n - indDist[i]), Math.abs(d.bottles - indDist[i] * BPP)); });
      var st = slotTurn53();
      var topDiff = 0;
      if(agg.top.length !== indTop.length) topDiff = 999;
      agg.top.forEach(function(r, i){ var ir = indTop[i]; if(!ir || ir.idx !== r.idx) topDiff = 999; else topDiff = Math.max(topDiff, Math.abs(ir.ageMin - r.ageMin)); });
      var crossDiff = 0;
      if(agg.top.length !== st.top.length) crossDiff = 999;
      for(var ci = 0; ci < Math.min(agg.top.length, st.top.length); ci++){
        if(agg.top[ci].idx !== st.top[ci].idx) crossDiff = 999;
        else crossDiff = Math.max(crossDiff, Math.abs((st.top[ci].dwellNowMin || 0) - agg.top[ci].ageMin));
      }
      var perDiff = 0, perSumN = 0, perSumB = 0, perOutSum = 0;
      agg.perProd.forEach(function(pr){
        var ip = indPer[pr.pid];
        perDiff = Math.max(perDiff, Math.abs(pr.n - ip.n), Math.abs(pr.outWin - ip.outWin));
        if(ip.n > 0 && pr.avgAgeMin != null) perDiff = Math.max(perDiff, Math.abs(pr.avgAgeMin - Math.round(ip.ageSum / ip.n * 10) / 10));
        perSumN += pr.n; perSumB += pr.bottles; perOutSum += pr.outWin;
      });
      var okC = distDiff === 0 && agg.takenN === indTaken && agg.takenN === st.takenTotal
        && (st.whSlotsTaken == null || agg.takenN === st.whSlotsTaken)
        && topDiff === 0 && crossDiff <= 0.15 + 1e-9
        && perDiff === 0 && perSumN === agg.takenN && perSumB === agg.bottles
        && perOutSum + agg.outUnclass === agg.outWinTotal && agg.outWinTotal === indOutTot && agg.outUnclass === indOutUn
        && (agg.takenN === 0 || Math.abs(agg.avgAgeMin - Math.round(indAgeSum / indTaken * 10) / 10) === 0);
      return { ok: okC, distDiff: distDiff, topDiff: topDiff, crossDiff: crossDiff, perDiff: perDiff,
               perSumN: perSumN, slotTaken: st.takenTotal, whTaken: st.whSlotsTaken, indTaken: indTaken };
    }
    var fpA = age65Fp();
    var agg = age65Agg();
    var pure = age65Fp() === fpA;
    var c1 = cmp(agg);
    var distSum = agg.dist.reduce(function(x, d){ return x + d.n; }, 0);
    /* 分档边界练习（沿 R20 ageRun 定点回拨先例）：把两托在库托的 inAtMin 分别
     * 回拨到 1–3 天档与 >3 天档，复算须逐项仍差 0 且两档各 ≥1、Top 1 为回拨
     * 最老托；验毕逐值还原 inAtMin 并重渲染，状态不留痕。 */
    var bucketEx = { skipped: true, ok: false };
    var tk = SLOTS.filter(function(s){ return s.taken; });
    if(tk.length >= 2){
      var sA = tk[0], sB = tk[tk.length - 1];
      var keepA = sA.inAtMin, keepB = sB.inAtMin;
      sA.inAtMin = Math.round((S.simMin - 5000) * 100) / 100;
      sB.inAtMin = Math.round((S.simMin - 1500) * 100) / 100;
      var agg2 = age65Agg(), c2 = cmp(agg2);
      bucketEx = { skipped: false, dist: agg2.dist.map(function(d){ return d.n; }),
        top1Idx: agg2.top.length ? agg2.top[0].idx : null, top1Age: agg2.top.length ? agg2.top[0].ageMin : null,
        cmpOk: c2.ok, distDiff: c2.distDiff, crossDiff: c2.crossDiff,
        ok: c2.ok && agg2.dist[2].n >= 1 && agg2.dist[3].n >= 1 && agg2.top.length > 0 && agg2.top[0].idx === sA.idx && agg2.top[0].ageMin >= 4999 };
      sA.inAtMin = keepA; sB.inAtMin = keepB;
      __age65Sig = ""; renderAge65();
      bucketEx.restored = (sA.inAtMin === keepA && sB.inAtMin === keepB);
      bucketEx.ok = bucketEx.ok && bucketEx.restored;
    }
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe65");
    __age65Sig = ""; renderAge65();
    var dEl = document.getElementById("age65Dist");
    var domOk = !!dEl && (agg.takenN === 0 ? dEl.textContent.indexOf("当前无在库托盘") >= 0 : dEl.textContent.indexOf("合计：" + agg.takenN + " 托") >= 0);
    var perf = window.__r59().boot;
    var ok = pure && c1.ok && distSum === agg.takenN && (bucketEx.skipped || bucketEx.ok)
      && domOk && LAZY59.active && CONFIG.r59.lazySections59.indexOf("age65") >= 0 && perf.tInteractive !== null;
    return { taken: agg.takenN, dist: agg.dist.map(function(d){ return d.n; }), distDiff: c1.distDiff, distSum: distSum,
             slotTaken: c1.slotTaken, whTaken: c1.whTaken, topDiff: c1.topDiff, crossDiff: c1.crossDiff,
             perDiff: c1.perDiff, perSumN: c1.perSumN, outWinTotal: agg.outWinTotal, outUnclass: agg.outUnclass,
             avgAgeMin: agg.avgAgeMin, maxAgeMin: agg.maxAgeMin, pure: pure, domOk: domOk, bucketEx: bucketEx,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("age65") >= 0 },
             perf59: perf, ok: ok };
  }
};
window.__r65Check = function(){
  var c64 = window.__r64Check();
  var out = {}; Object.keys(c64).forEach(function(k){ out[k] = c64[k]; });
  var a = age65Agg();
  var st = slotTurn53();
  var distSum = a.dist.reduce(function(x, d){ return x + d.n; }, 0);
  var topCrossOk = a.top.length === st.top.length && a.top.every(function(r, i){
    return r.idx === st.top[i].idx && Math.abs(r.ageMin - (st.top[i].dwellNowMin || 0)) <= 0.15 + 1e-9;
  });
  out.r65 = window.__r65();
  out.r65assert = {
    configOk: !!(CONFIG.r65 && CONFIG.r65.topN === 5 && CONFIG.r65.ageBucketsMin.length === 3
      && CONFIG.r65.ageBucketsMin[0] === 360 && CONFIG.r65.ageBucketsMin[1] === 1440 && CONFIG.r65.ageBucketsMin[2] === 4320
      && CONFIG.r65.ageBucketLabels.length === 4 && CONFIG.r65.turnWindowDays === 7),
    panelOk: !!document.getElementById("age65Dist") && !!document.getElementById("age65Top") && !!document.getElementById("age65Prod") && !!document.getElementById("age65Sum"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("age65") >= 0,
    distOk: distSum === a.takenN && a.takenN === st.takenTotal
      && a.perProd.reduce(function(x, p){ return x + p.n; }, 0) === a.takenN
      && a.perProd.reduce(function(x, p){ return x + p.bottles; }, 0) === a.bottles
      && a.perProd.reduce(function(x, p){ return x + p.outWin; }, 0) + a.outUnclass === a.outWinTotal,
    topOk: topCrossOk,
    whOk: window.__whCheck().ok
  };
  out.r65assert.ok = out.r65assert.configOk && out.r65assert.panelOk && out.r65assert.lazyListedOk && out.r65assert.distOk && out.r65assert.topOk && out.r65assert.whOk;
  return out;
};


