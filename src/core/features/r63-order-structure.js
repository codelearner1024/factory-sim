"use strict";
/* ================= R63 · 订单结构分析（到达/结算双台账只读汇算） =================
 * 复盘区经营周报后新增「订单结构」节：四项全部取既有订单台账——① 单量
 * 分布 / ② 产品占比 / ④ 均单与中位取到达台账 SAT.arrivals（客户单到达事
 * 件点逐单落账 {t, pid, target}，与 R55 到达台账 FC55 同点同源）；③ 迟交
 * 集中度取结算台账 ORD63.settled——在订单结算事件点 satOnOrderSettled 与
 * ORD50 / MIXSTAT 同点落账 {t, pid, target, late}（产品 = 结算时在产产品、
 * 单量 = 结算时订单目标、迟交 = od.overdueMin > 0，与 MIXSTAT 的产品归属
 * 同点同义，不另立第二套订单统计）。窗口两档复用复盘既有定义（当日 /
 * 近 7 日，CONFIG.r63.windows），落到订单台账的 simMin 日界（与 FC55 日
 * 界 floor(t/1440) 同界）。分档档界 CONFIG.r63.bucketEdges。汇算为读数
 * 时纯派生、零副作用（探针指纹自证）；按 R59 懒渲染口径接入
 * （lazySections59 登记 ord63，renderKpis 懒构建门内同节奏签名守卫刷新）。
 * 产品占比为到达口径（需求结构），与 R26 产品组合建议的结算口径
 * （MIXSTAT）分工不同、节内明示不混读。结算台账随存档 ord63 字段往返、
 * 重置随 ORD50/MIXSTAT 同点清零。计时：无独立计时（到达/结算均在既有
 * 订单事件点落账、汇算为读数时纯派生，时间基准总表第 61 项）。 */
var ORD63 = { win: "week", settled: [] };
function ord63DayIdx(t){ return Math.floor(t / 1440); }
function ord63WinDef(winKey){
  var w = CONFIG.r63.windows.filter(function(x){ return x.key === winKey; })[0];
  return w || CONFIG.r63.windows[CONFIG.r63.windows.length - 1];
}
function ord63InWin(t, winKey){
  var now = ord63DayIdx(S.simMin), d = ord63DayIdx(t);
  return d <= now && d > now - ord63WinDef(winKey).days;
}
function ord63BucketIdx(size){
  var e = CONFIG.r63.bucketEdges;
  for(var i = 0; i < e.length; i++) if(size < e[i]) return i;
  return e.length;
}
function ord63BucketLabel(i){
  var e = CONFIG.r63.bucketEdges;
  function w(x){ return x >= 10000 ? (x / 10000) + " 万" : String(x); }
  if(i === 0) return "< " + w(e[0]);
  if(i === e.length) return "≥ " + w(e[e.length - 1]);
  return w(e[i - 1]) + "–" + w(e[i]);
}
function ord63RecordSettled(od){
  ORD63.settled.push({ t: Math.round(S.simMin), pid: product.id, target: Math.round(S.orderTarget),
                       late: !!(od && od.overdueMin > 0), overdueMin: od ? od.overdueMin : 0, fine: od ? od.fine : 0 });
}
function ord63Reset63(){ ORD63.settled = []; __ord63Sig = ""; }
function ord63Agg(winKey){
  winKey = winKey || ORD63.win;
  var nb = CONFIG.r63.bucketEdges.length + 1;
  var arr = SAT.arrivals.filter(function(a){ return ord63InWin(a.t, winKey); });
  var st = ORD63.settled.filter(function(r){ return ord63InWin(r.t, winKey); });
  var sizeDist = []; for(var i = 0; i < nb; i++) sizeDist.push(0);
  var byPid = {}; PRODUCTS.forEach(function(p){ byPid[p.id] = { orders: 0, bottles: 0 }; });
  var bottles = 0, sizes = [];
  arr.forEach(function(a){
    sizeDist[ord63BucketIdx(a.target)]++;
    bottles += a.target; sizes.push(a.target);
    if(byPid[a.pid]){ byPid[a.pid].orders++; byPid[a.pid].bottles += a.target; }
  });
  sizes.sort(function(a, b){ return a - b; });
  var n = arr.length;
  var mean = n ? bottles / n : null;
  var median = null;
  if(n) median = (n % 2 === 1) ? sizes[(n - 1) / 2] : (sizes[n / 2 - 1] + sizes[n / 2]) / 2;
  var lateCross = {}; PRODUCTS.forEach(function(p){ var row = []; for(var j = 0; j < nb; j++) row.push(0); lateCross[p.id] = row; });
  var lateTotal = 0;
  st.forEach(function(r){ if(r.late){ lateTotal++; if(lateCross[r.pid]) lateCross[r.pid][ord63BucketIdx(r.target)]++; } });
  var hot = null;
  PRODUCTS.forEach(function(p){ for(var j = 0; j < nb; j++){ var c = lateCross[p.id][j]; if(c > 0 && (!hot || c > hot.count)) hot = { pid: p.id, name: p.name, bucket: j, bucketLabel: ord63BucketLabel(j), count: c }; } });
  return { win: winKey, arrivals: n, bottles: bottles, sizeDist: sizeDist,
           byProd: PRODUCTS.map(function(p){ return { pid: p.id, name: p.name, orders: byPid[p.id].orders, bottles: byPid[p.id].bottles,
             ordShare: n ? byPid[p.id].orders / n : null, botShare: bottles ? byPid[p.id].bottles / bottles : null }; }),
           settled: st.length, lateTotal: lateTotal, lateCross: lateCross, hot: hot, mean: mean, median: median };
}
var __ord63Sig = "";
function renderOrd63(){
  var elSize = document.getElementById("ord63Size"); if(!elSize) return;
  var a = ord63Agg(ORD63.win);
  var sig = [ORD63.win, a.arrivals, a.bottles, a.settled, a.lateTotal, Math.floor(S.simMin / 60)].join("|");
  if(sig === __ord63Sig) return; __ord63Sig = sig;
  document.querySelectorAll("#ord63Seg button").forEach(function(b){ b.classList.toggle("on", b.dataset.o63win === ORD63.win); });
  var elProd = document.getElementById("ord63Prod"), elLate = document.getElementById("ord63Late"), elAvg = document.getElementById("ord63Avg");
  var pc = function(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; };
  var winLabel = ord63WinDef(ORD63.win).label;
  if(!a.arrivals){
    elSize.textContent = "数据积累中——窗口（" + winLabel + "）内尚无到达客户单，跑一段生产等客户单到达后出数。";
  } else {
    elSize.textContent = a.sizeDist.map(function(c, i){ return ord63BucketLabel(i) + " 瓶：" + c + " 单 · " + pc(a.arrivals ? c / a.arrivals : null); }).join("\n")
      + "\n合计 " + a.arrivals + " 单（分档合计 = 窗口到达总数）";
  }
  if(elProd){
    elProd.textContent = !a.arrivals ? "数据积累中——窗口内尚无到达客户单。"
      : a.byProd.map(function(r){ return r.name + "：订单 " + r.orders + " 单（" + pc(r.ordShare) + "）· 瓶数 " + fmt(r.bottles) + "（" + pc(r.botShare) + "）"; }).join("\n");
  }
  if(elLate){
    if(!a.settled) elLate.textContent = "数据积累中——窗口（" + winLabel + "）内尚无结算订单（结算台账自本轮起在结算事件点逐单落账）。";
    else if(!a.lateTotal) elLate.textContent = "窗口内结算 " + a.settled + " 单 · 迟交 0 单——本窗口无迟交集中格。";
    else {
      var rows = [];
      PRODUCTS.forEach(function(p){
        var cells = [];
        a.lateCross[p.id].forEach(function(c, j){ if(c > 0) cells.push(ord63BucketLabel(j) + " 瓶档 " + c + " 单"); });
        if(cells.length) rows.push(p.name + "：" + cells.join(" · "));
      });
      elLate.textContent = rows.join("\n") + "\n迟交最集中：" + a.hot.name + " × " + a.hot.bucketLabel + " 瓶档（" + a.hot.count + " 单，占窗口迟交 " + pc(a.lateTotal ? a.hot.count / a.lateTotal : null) + "；窗口结算 " + a.settled + " 单 · 迟交合计 " + a.lateTotal + " 单）";
    }
  }
  if(elAvg){
    elAvg.textContent = !a.arrivals ? "数据积累中——窗口内尚无到达客户单。"
      : "均单瓶数 " + fmt(Math.round(a.mean)) + " 瓶 · 中位单量 " + fmt(a.median) + " 瓶（窗口到达 " + a.arrivals + " 单 · 合计 " + fmt(a.bottles) + " 瓶）";
  }
}
document.querySelectorAll("#ord63Seg button").forEach(function(b){
  b.addEventListener("click", function(){ ORD63.win = b.dataset.o63win; __ord63Sig = ""; renderOrd63(); });
});
function ord63Fp(){
  return maintFp54() + "|" + SAT.arrivals.length + "|" + ORD63.settled.length + "|" + ORDERS_DONE;
}
window.__r63 = function(){
  return { cfg: CONFIG.r63, win: ORD63.win, day: ord63Agg("day"), week: ord63Agg("week"),
           settledTotal: ORD63.settled.length, arrivalsTotal: SAT.arrivals.length };
};
window.__r63Probe = {
  /* A 项探针：① 样本不足时真实泵送攒单（到达 ≥5 / 结算 ≥3，窗口 = 近 7
   * 日）；② 四项与订单台账独立重算（探针内自带分档函数、自遍历
   * SAT.arrivals 与 ORD63.settled 原始记录，不走 ord63Agg）两档窗口差
   * 全 = 0，分档合计 = 窗口到达总数、双占比合计 = 100%（取整内）；
   * ③ 结算台账全程与既有独立计数对账——逐产品结算数/迟交数对 MIXSTAT
   * （orders / orders − onTime）、总数对 ORDERS_DONE，差全 = 0（同事件
   * 点三路落账互证）；④ 热点格 = 交叉表最大值格；⑤ 窗口切换后计数随
   * 台账窗口一致且 DOM 均单行与汇算同值；⑥ 汇算纯只读（指纹自证）；
   * ⑦ 懒渲染登记 + PERF59 打点在册。 */
  ordRun63: function(){
    function inWinN(list, days){ var now = Math.floor(S.simMin / 1440); return list.filter(function(r){ var d = Math.floor(r.t / 1440); return d <= now && d > now - days; }).length; }
    var arr0 = SAT.arrivals.length, set0 = ORD63.settled.length, guard = 0;
    function need(){ return inWinN(SAT.arrivals, 7) >= 5 && inWinN(ORD63.settled, 7) >= 3; }
    if(!need() && typeof window.__pumpSim === "function"){
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var keepSpeed = S.speed; S.speed = 4;
      while(!need() && guard++ < 300) window.__pumpSim(120);
      S.speed = keepSpeed;
    }
    var fpA = ord63Fp();
    var aggD = ord63Agg("day"), aggW = ord63Agg("week");
    var pure = ord63Fp() === fpA;
    function bIdx(sz){ var e = CONFIG.r63.bucketEdges, i = 0; while(i < e.length && sz >= e[i]) i++; return i; }
    function ind(days){
      var now = Math.floor(S.simMin / 1440);
      var dist = [0, 0, 0, 0, 0, 0], bp = {}, tot = 0, bot = 0, sizes = [];
      PRODUCTS.forEach(function(p){ bp[p.id] = [0, 0]; });
      SAT.arrivals.forEach(function(a){ var d = Math.floor(a.t / 1440); if(d > now || d <= now - days) return; dist[bIdx(a.target)]++; tot++; bot += a.target; sizes.push(a.target); if(bp[a.pid]){ bp[a.pid][0]++; bp[a.pid][1] += a.target; } });
      sizes.sort(function(x, y){ return x - y; });
      var mean = tot ? bot / tot : null, med = null;
      if(tot) med = (tot % 2 === 1) ? sizes[(tot - 1) / 2] : (sizes[tot / 2 - 1] + sizes[tot / 2]) / 2;
      var cross = {}, lt = 0, st = 0;
      PRODUCTS.forEach(function(p){ cross[p.id] = [0, 0, 0, 0, 0, 0]; });
      ORD63.settled.forEach(function(r){ var d = Math.floor(r.t / 1440); if(d > now || d <= now - days) return; st++; if(r.late){ lt++; if(cross[r.pid]) cross[r.pid][bIdx(r.target)]++; } });
      return { dist: dist, bp: bp, tot: tot, bot: bot, mean: mean, med: med, cross: cross, lt: lt, st: st };
    }
    function cmp(agg, ii){
      var dmax = 0;
      dmax = Math.max(dmax, Math.abs(agg.arrivals - ii.tot), Math.abs(agg.bottles - ii.bot), Math.abs(agg.settled - ii.st), Math.abs(agg.lateTotal - ii.lt));
      agg.sizeDist.forEach(function(v, i){ dmax = Math.max(dmax, Math.abs(v - ii.dist[i])); });
      agg.byProd.forEach(function(r){ var b = ii.bp[r.pid] || [0, 0]; dmax = Math.max(dmax, Math.abs(r.orders - b[0]), Math.abs(r.bottles - b[1])); });
      PRODUCTS.forEach(function(p){ for(var j = 0; j < 6; j++) dmax = Math.max(dmax, Math.abs((agg.lateCross[p.id] || [])[j] - ii.cross[p.id][j])); });
      dmax = Math.max(dmax, (agg.mean === null || ii.mean === null) ? ((agg.mean === ii.mean) ? 0 : 999) : Math.abs(agg.mean - ii.mean));
      dmax = Math.max(dmax, (agg.median === null || ii.med === null) ? ((agg.median === ii.med) ? 0 : 999) : Math.abs(agg.median - ii.med));
      return dmax;
    }
    var diffDay = cmp(aggD, ind(1)), diffWeek = cmp(aggW, ind(7));
    var distSum = aggW.sizeDist.reduce(function(a, b){ return a + b; }, 0);
    var shareSum = aggW.byProd.reduce(function(a, r){ return a + (r.ordShare || 0); }, 0);
    var botShareSum = aggW.byProd.reduce(function(a, r){ return a + (r.botShare || 0); }, 0);
    var mixDiff = 0;
    PRODUCTS.forEach(function(p){
      var cAll = ORD63.settled.filter(function(r){ return r.pid === p.id; }).length;
      var lAll = ORD63.settled.filter(function(r){ return r.pid === p.id && r.late; }).length;
      var ms = MIXSTAT[p.id] || { orders: 0, onTime: 0 };
      mixDiff = Math.max(mixDiff, Math.abs(cAll - ms.orders), Math.abs(lAll - (ms.orders - ms.onTime)));
    });
    var doneDiff = Math.abs(ORD63.settled.length - ORDERS_DONE);
    var hotOk;
    if(aggW.lateTotal > 0){ var mx = 0; PRODUCTS.forEach(function(p){ aggW.lateCross[p.id].forEach(function(c){ if(c > mx) mx = c; }); }); hotOk = !!aggW.hot && aggW.hot.count === mx; }
    else hotOk = aggW.hot === null;
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe63");
    var keepWin = ORD63.win;
    ORD63.win = "day"; __ord63Sig = ""; renderOrd63();
    var avgEl = document.getElementById("ord63Avg");
    var domDayOk = !!avgEl && (aggD.arrivals === 0 ? avgEl.textContent.indexOf("数据积累中") >= 0 : avgEl.textContent.indexOf("窗口到达 " + aggD.arrivals + " 单") >= 0);
    ORD63.win = "week"; __ord63Sig = ""; renderOrd63();
    var domWeekOk = !!avgEl && (aggW.arrivals === 0 ? avgEl.textContent.indexOf("数据积累中") >= 0 : avgEl.textContent.indexOf("窗口到达 " + aggW.arrivals + " 单") >= 0);
    var sizeEl = document.getElementById("ord63Size");
    var domSizeOk = !!sizeEl && (aggW.arrivals === 0 ? sizeEl.textContent.indexOf("数据积累中") >= 0 : sizeEl.textContent.indexOf("合计 " + aggW.arrivals + " 单") >= 0);
    ORD63.win = keepWin; __ord63Sig = ""; renderOrd63();
    var perf = window.__r59().boot;
    return { pumped: { arrivals: SAT.arrivals.length - arr0, settled: ORD63.settled.length - set0, guard: guard },
             samples: { arrWeek: aggW.arrivals, setWeek: aggW.settled, lateWeek: aggW.lateTotal, arrDay: aggD.arrivals, setDay: aggD.settled, lateDay: aggD.lateTotal },
             diffDay: diffDay, diffWeek: diffWeek, distSum: distSum,
             shareSum: Math.round(shareSum * 1000) / 1000, botShareSum: Math.round(botShareSum * 1000) / 1000,
             mixDiff: mixDiff, doneDiff: doneDiff, hot: aggW.hot, hotOk: hotOk, pure: pure,
             dom: { dayOk: domDayOk, weekOk: domWeekOk, sizeOk: domSizeOk },
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("ord63") >= 0 },
             perf59: perf, perfOk: perf.tInteractive !== null && perf.sceneMs !== null,
             ok: pure && diffDay === 0 && diffWeek === 0 && distSum === aggW.arrivals &&
                 Math.abs(shareSum - (aggW.arrivals ? 1 : 0)) < 0.001 && Math.abs(botShareSum - (aggW.bottles ? 1 : 0)) < 0.001 &&
                 mixDiff === 0 && doneDiff === 0 && hotOk && domDayOk && domWeekOk && domSizeOk &&
                 LAZY59.active && aggW.arrivals >= 5 && aggW.settled >= 3 && perf.tInteractive !== null };
  }
};
window.__r63Check = function(){
  var c62 = window.__r62Check();
  var out = {}; Object.keys(c62).forEach(function(k){ out[k] = c62[k]; });
  var w = ord63Agg("week");
  out.r63 = window.__r63();
  var edges = CONFIG.r63.bucketEdges;
  var edgesOk = edges.length === 5 && edges.every(function(v, i){ return i === 0 || v > edges[i - 1]; });
  var mixCapOk = PRODUCTS.every(function(p){
    var c = ORD63.settled.filter(function(r){ return r.pid === p.id; }).length;
    return c <= ((MIXSTAT[p.id] || { orders: 0 }).orders);
  });
  out.r63assert = {
    configOk: !!(CONFIG.r63 && CONFIG.r63.windows.length === 2 && CONFIG.r63.windows[0].days === 1 && CONFIG.r63.windows[1].days === 7 && edgesOk),
    panelOk: !!document.getElementById("ord63Size") && !!document.getElementById("ord63Prod") && !!document.getElementById("ord63Late") && !!document.getElementById("ord63Avg") && !!document.getElementById("ord63Seg"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("ord63") >= 0,
    distOk: w.sizeDist.reduce(function(a, b){ return a + b; }, 0) === w.arrivals && w.arrivals === SAT.arrivals.filter(function(a){ return ord63InWin(a.t, "week"); }).length,
    ledgerOk: ORD63.settled.length <= ORDERS_DONE && mixCapOk,
    whOk: window.__whCheck().ok
  };
  out.r63assert.ok = out.r63assert.configOk && out.r63assert.panelOk && out.r63assert.lazyListedOk && out.r63assert.distOk && out.r63assert.ledgerOk && out.r63assert.whOk;
  return out;
};

