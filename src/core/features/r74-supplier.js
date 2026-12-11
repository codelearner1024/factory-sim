"use strict";
/* ================= [M1] R74 · 供应商绩效记分卡（SUP74） =================
 * 数据全取既有采购事件流 MARKET.buysLog（R35 起卸料完成计价点逐笔落账：
 * supplier / planQty / qty / leadPromised / leadActual / spent / base·
 * idx·pm / t），读数时纯派生、不新建第二套账（口径见 CONFIG.r74 注）。
 * 下单时刻 ordMin 自本轮起在下单事件点 orderRawNow 同点增记（RAW.ordMin
 * → 完成点落 buysLog 同笔），旧笔无此字段为 null、明细尾如实标「未记」。
 * 窗口两档（近 30 日 / 全部已落账）按交付落账时刻 t 以 simMin 日界入窗。
 * 准时 = leadActual ≤ leadPromised + CONFIG.r35.onTimeTolMin（与 R35 台
 * 账同判）；短装 = qty < planQty ×(1 − CONFIG.r74.shortEps)（与 R35 少
 * 送事件同阈）；均价对照与 marketAudit 同口径（市场对照价不含 pm）。
 * 样本 < minSample 的比率类指标标「样本不足」只报计数。汇算 sup74Agg
 * 纯只读零副作用；存档零新增字段（buysLog 随 MARKET 整体往返、ordMin
 * 随笔保留，__r74SaveCheck 把关）。计时走仿真分钟（总表第 72 项）。 */
var SUP74 = { win: "all" };
var __sup74Sig = "";
function sup74FromMin74(winKey){
  if(winKey !== "d30") return null;
  var dayIdx = Math.floor(S.simMin / 1440);
  return (dayIdx - (CONFIG.r74.windowDays - 1)) * 1440;
}
function sup74Judge74(b){
  var plan = (b.planQty != null ? b.planQty : b.qty);
  var hasLead = b.leadPromised != null && b.leadActual != null;
  return { plan: plan,
           onTime: hasLead ? (b.leadActual <= b.leadPromised + CONFIG.r35.onTimeTolMin) : null,
           dev: hasLead ? Math.round((b.leadActual - b.leadPromised) * 10) / 10 : null,
           short: plan > 0 ? (b.qty < plan * (1 - CONFIG.r74.shortEps)) : false,
           shortFrac: plan > 0 ? Math.max(0, (plan - b.qty) / plan) : 0 };
}
function sup74Card74(id, winKey){
  var fromMin = sup74FromMin74(winKey);
  var rows = MARKET.buysLog.filter(function(b){ return (b.supplier || "a") === id && (fromMin === null || b.t >= fromMin); });
  var c = { id: id, name: supCfg35(id).name, shortName: supCfg35(id).short, n: rows.length,
            orderedQty: 0, gotQty: 0, spent: 0, mktVal: 0,
            leadN: 0, leadSum: 0, devSum: 0, devMax: null,
            onTimeN: 0, shortN: 0, shortFracSum: 0,
            ordersAll: (typeof SUP35 !== "undefined" && SUP35.stats[id]) ? SUP35.stats[id].orders : 0 };
  rows.forEach(function(b){
    var j = sup74Judge74(b);
    c.orderedQty += j.plan; c.gotQty += b.qty; c.spent += b.spent;
    c.mktVal += b.qty * b.base * b.idx;
    if(j.onTime !== null){
      c.leadN++; c.leadSum += b.leadActual; c.devSum += (b.leadActual - b.leadPromised);
      if(c.devMax === null || (b.leadActual - b.leadPromised) > c.devMax) c.devMax = b.leadActual - b.leadPromised;
      if(j.onTime) c.onTimeN++;
    }
    if(j.short){ c.shortN++; c.shortFracSum += j.shortFrac; }
  });
  var enough = c.n >= CONFIG.r74.minSample;
  c.orderedQty = Math.round(c.orderedQty); c.gotQty = Math.round(c.gotQty);
  c.spent = Math.round(c.spent * 100) / 100;
  c.onTimeRate = (enough && c.leadN > 0) ? Math.round(c.onTimeN / c.leadN * 1000) / 10 : null;
  c.shortRate = enough ? Math.round(c.shortN / c.n * 1000) / 10 : null;
  c.avgShortFrac = c.shortN > 0 ? Math.round(c.shortFracSum / c.shortN * 1000) / 10 : null;
  c.leadMean = c.leadN > 0 ? Math.round(c.leadSum / c.leadN * 10) / 10 : null;
  c.devMean = c.leadN > 0 ? Math.round(c.devSum / c.leadN * 10) / 10 : null;
  c.devMax = c.devMax !== null ? Math.round(c.devMax * 10) / 10 : null;
  c.avgPrice = c.gotQty > 0 ? Math.round(c.spent / c.gotQty * 10000) / 10000 : null;
  c.mktPrice = c.gotQty > 0 ? Math.round(c.mktVal / c.gotQty * 10000) / 10000 : null;
  c.priceDeltaPct = (c.avgPrice !== null && c.mktPrice) ? Math.round((c.avgPrice / c.mktPrice - 1) * 1000) / 10 : null;
  c.enough = enough;
  return c;
}
function sup74Agg(winKey){
  var wk = winKey || SUP74.win;
  var a = sup74Card74("a", wk), b = sup74Card74("b", wk);
  var tail = MARKET.buysLog.slice(-CONFIG.r74.tailN).slice().reverse().map(function(x){
    var j = sup74Judge74(x);
    return { t: Math.round(x.t * 100) / 100, ordMin: (x.ordMin != null ? x.ordMin : null),
             supplier: x.supplier || "a", supShort: supCfg35(x.supplier || "a").short,
             plan: Math.round(j.plan), qty: Math.round(x.qty),
             dev: j.dev, onTime: j.onTime, short: j.short,
             shortFrac: Math.round(j.shortFrac * 1000) / 10 };
  });
  return { win: wk, fromMin: sup74FromMin74(wk), a: a, b: b, tail: tail,
           totals: { n: a.n + b.n, orderedQty: a.orderedQty + b.orderedQty, gotQty: a.gotQty + b.gotQty,
                     spent: Math.round((a.spent + b.spent) * 100) / 100 } };
}
function sup74Fp(){
  return [MARKET.buysLog.length, Math.round(MARKET.buySpent * 100) / 100, S.finished, Math.round(S.simMin * 100) / 100,
          SUP35.stats.a.orders, SUP35.stats.b.orders].join("|");
}
function renderSup74(){
  var elA = document.getElementById("sup74CardA"); if(!elA) return;
  var agg = sup74Agg();
  var sig = [agg.win, agg.a.n, agg.b.n, agg.a.spent, agg.b.spent, agg.tail.length ? agg.tail[0].t : 0, Math.floor(S.simMin / 60)].join("|");
  if(sig === __sup74Sig) return; __sup74Sig = sig;
  var elB = document.getElementById("sup74CardB"), elC = document.getElementById("sup74Cmp"), elT = document.getElementById("sup74Tail");
  document.querySelectorAll("#sup74Seg button").forEach(function(x){ x.classList.toggle("on", x.dataset.s74win === SUP74.win); });
  function pctR(x){ return x === null ? "样本不足" : x + "%"; }
  function sgn(x){ return x === null ? "—" : (x > 0 ? "+" : "") + x; }
  function cardLines(c){
    if(c.n === 0) return [c.name + "：窗口内尚无交付落账——记分卡数据积累中（全程下单 " + c.ordersAll + " 车；交付完成逐笔落账 buysLog 后才计入本节，不回溯编造）。"];
    var L = [];
    L.push(c.name + " · 价 ×" + supCfg35(c.id).priceMult.toFixed(2) + " · 名义提前期 " + supCfg35(c.id).leadMin + " 分 · 窗口：" + (agg.win === "d30" ? "近 30 日" : "全部已落账"));
    L.push("交付 " + c.n + " 笔（全程下单 " + c.ordersAll + " 车）· 订购总量 " + fmt(c.orderedQty) + " 瓶当量 · 到货总量 " + fmt(c.gotQty) + " 瓶当量");
    L.push("准时 " + c.onTimeN + " / 可判 " + c.leadN + " 笔 · 准时率 " + pctR(c.onTimeRate) + "（判定：实际交期 ≤ 承诺 + " + CONFIG.r35.onTimeTolMin + " 分）");
    L.push("短装 " + c.shortN + " 笔 · 短装率 " + pctR(c.shortRate) + " · 平均短装幅度 " + (c.avgShortFrac === null ? "—（无短装笔）" : c.avgShortFrac + "%"));
    L.push("实际交期均值 " + (c.leadMean === null ? "—" : c.leadMean + " 分") + " · 平均偏差 " + sgn(c.devMean) + " 分 · 最大偏差 " + sgn(c.devMax) + " 分");
    L.push("累计采购金额 " + fmtMoney(c.spent) + " · 成交均价 " + (c.avgPrice === null ? "—" : "¥" + c.avgPrice.toFixed(4) + "/瓶当量") + " · 市场同口径对照价 " + (c.mktPrice === null ? "—" : "¥" + c.mktPrice.toFixed(4)) + " · 价差 " + (c.priceDeltaPct === null ? "—" : sgn(c.priceDeltaPct) + "%"));
    if(!c.enough) L.push("注：窗口交付样本 " + c.n + " 笔 < " + CONFIG.r74.minSample + "，比率类指标标「样本不足」、只报计数（与 R35 统计最小样本同纪律）。");
    return L;
  }
  elA.textContent = cardLines(agg.a).join("\n");
  if(elB) elB.textContent = cardLines(agg.b).join("\n");
  if(elC){
    var A = agg.a, B = agg.b;
    function row(label, fa, fb){ return label + "：甲 " + fa + " ｜ 乙 " + fb; }
    function v(x, suf){ return x === null || x === undefined ? "—" : x + (suf || ""); }
    var cl = ["指标（同窗口同口径并排）：甲 = " + A.name + " ｜ 乙 = " + B.name,
      row("交付笔数", A.n + " 笔", B.n + " 笔"),
      row("订购 / 到货（瓶当量）", fmt(A.orderedQty) + " / " + fmt(A.gotQty), fmt(B.orderedQty) + " / " + fmt(B.gotQty)),
      row("准时率", pctR(A.onTimeRate), pctR(B.onTimeRate)),
      row("短装率 / 平均短装幅度", pctR(A.shortRate) + " / " + v(A.avgShortFrac, "%"), pctR(B.shortRate) + " / " + v(B.avgShortFrac, "%")),
      row("实际交期均值 / 最大偏差（分）", v(A.leadMean) + " / " + v(A.devMax), v(B.leadMean) + " / " + v(B.devMax)),
      row("累计采购金额", fmtMoney(A.spent), fmtMoney(B.spent)),
      row("成交均价 / 对市场价差", (A.avgPrice === null ? "—" : "¥" + A.avgPrice.toFixed(4)) + " / " + v(A.priceDeltaPct, "%"), (B.avgPrice === null ? "—" : "¥" + B.avgPrice.toFixed(4)) + " / " + v(B.priceDeltaPct, "%")),
      "两家合计（本窗口）：交付 " + agg.totals.n + " 笔 · 订购 " + fmt(agg.totals.orderedQty) + " · 到货 " + fmt(agg.totals.gotQty) + " 瓶当量 · 金额 " + fmtMoney(agg.totals.spent) + "（全部窗口下与 marketAudit 采购三方口径同源对账，探针 scoreRun74 把关）"];
    elC.textContent = cl.join("\n");
  }
  if(elT){
    if(!agg.tail.length) elT.textContent = "尚无交付落账——下单交付后这里出现最近 " + CONFIG.r74.tailN + " 笔履约明细。";
    else elT.textContent = agg.tail.map(function(r){
      return "第 " + (Math.floor(r.t / 1440) + 1) + " 天 " + fmtSimClock(r.t) + " 交付 · 供应商「" + r.supShort + "」· 订购 " + fmt(r.plan) + " / 到货 " + fmt(r.qty) + " 瓶当量 · 交期偏差 " + (r.dev === null ? "未记" : sgn(r.dev) + " 分") + "（" + (r.onTime === null ? "无交期字段" : r.onTime ? "准时" : "迟到") + "）· " + (r.short ? "短装 " + r.shortFrac + "%" : "足量") + (r.ordMin === null ? " · 下单时刻未记（R74 前落账）" : " · 下单于第 " + (Math.floor(r.ordMin / 1440) + 1) + " 天 " + fmtSimClock(r.ordMin));
    }).join("\n");
  }
}
document.querySelectorAll("#sup74Seg button").forEach(function(x){
  x.addEventListener("click", function(){ SUP74.win = x.dataset.s74win; __sup74Sig = ""; renderSup74(); });
});
window.__r74 = function(){
  return { cfg: CONFIG.r74, win: SUP74.win, agg: sup74Agg("all"), agg30: sup74Agg("d30") };
};
window.__r74Probe = {
  /* A 项探针：样本不足时先走 R35 supRun 的真实下单链（甲/乙各 3 单、补满
   * 模式、真实 orderRawNow → stepR2 到场/卸料/计价）攒交付笔数；随后
   * ① 分供应商 × 两窗口各指标与采购事件流逐笔独立重算（探针自带汇算、
   * 不走 sup74Card74）差 = 0；② 抽最近 3 笔交付，准时/短装判定与原始字
   * 段（leadPromised/leadActual/planQty/qty）逐笔复核一致；③ 两供应商
   * 全部窗口合计（到货量/金额）与 marketAudit 采购三方口径交叉差 ≈ 0；
   * ④ 窗口计数一致性（近 30 日 ≤ 全部、且与探针独立窗口过滤同值，已含
   * 于 ①）；⑤ 汇算指纹 pure；⑥ 懒登记 + DOM 同源；⑦ 本轮新落账笔的
   * ordMin 字段在册（下单事件点同点增记实证）。 */
  scoreRun74: function(){
    var generated = null;
    if(MARKET.buysLog.length < 6 && window.__r35Probe && window.__r35Probe.supRun) generated = window.__r35Probe.supRun(3, 3);
    function ind(id, wk){
      var dayIdx = Math.floor(S.simMin / 1440);
      var from = wk === "d30" ? (dayIdx - (CONFIG.r74.windowDays - 1)) * 1440 : null;
      var n = 0, ord = 0, got = 0, spent = 0, mkt = 0, leadN = 0, leadSum = 0, devSum = 0, devMax = null, onN = 0, shN = 0, shSum = 0;
      MARKET.buysLog.forEach(function(b){
        if((b.supplier || "a") !== id) return;
        if(from !== null && b.t < from) return;
        n++;
        var plan = b.planQty != null ? b.planQty : b.qty;
        ord += plan; got += b.qty; spent += b.spent; mkt += b.qty * b.base * b.idx;
        if(b.leadPromised != null && b.leadActual != null){
          leadN++; leadSum += b.leadActual; var dv = b.leadActual - b.leadPromised; devSum += dv;
          if(devMax === null || dv > devMax) devMax = dv;
          if(b.leadActual <= b.leadPromised + CONFIG.r35.onTimeTolMin) onN++;
        }
        if(plan > 0 && b.qty < plan * (1 - CONFIG.r74.shortEps)){ shN++; shSum += (plan - b.qty) / plan; }
      });
      var enough = n >= CONFIG.r74.minSample;
      return { n: n, orderedQty: Math.round(ord), gotQty: Math.round(got), spent: Math.round(spent * 100) / 100,
               onTimeRate: (enough && leadN > 0) ? Math.round(onN / leadN * 1000) / 10 : null,
               shortRate: enough ? Math.round(shN / n * 1000) / 10 : null,
               avgShortFrac: shN > 0 ? Math.round(shSum / shN * 1000) / 10 : null,
               leadMean: leadN > 0 ? Math.round(leadSum / leadN * 10) / 10 : null,
               devMean: leadN > 0 ? Math.round(devSum / leadN * 10) / 10 : null,
               devMax: devMax !== null ? Math.round(devMax * 10) / 10 : null,
               avgPrice: got > 0 ? Math.round(spent / got * 10000) / 10000 : null,
               mktPrice: got > 0 ? Math.round(mkt / got * 10000) / 10000 : null };
    }
    var maxDiff = 0;
    ["all", "d30"].forEach(function(wk){
      ["a", "b"].forEach(function(id){
        var g = sup74Agg(wk)[id], e = ind(id, wk);
        ["n", "orderedQty", "gotQty", "leadMean", "devMean", "devMax"].forEach(function(k){
          var d = Math.abs((g[k] || 0) - (e[k] || 0)); if(d > maxDiff) maxDiff = d;
        });
        maxDiff = Math.max(maxDiff, Math.abs(g.spent - e.spent));
        ["onTimeRate", "shortRate", "avgShortFrac", "avgPrice", "mktPrice"].forEach(function(k){
          if((g[k] === null) !== (e[k] === null)) maxDiff = 999;
          else if(g[k] !== null) maxDiff = Math.max(maxDiff, Math.abs(g[k] - e[k]));
        });
        var gPd = g.priceDeltaPct, ePd = (e.avgPrice !== null && e.mktPrice) ? Math.round((e.avgPrice / e.mktPrice - 1) * 1000) / 10 : null;
        if((gPd === null) !== (ePd === null)) maxDiff = 999;
        else if(gPd !== null) maxDiff = Math.max(maxDiff, Math.abs(gPd - ePd));
      });
    });
    var aggAll = sup74Agg("all"), agg30 = sup74Agg("d30");
    var judgeN = 0, judgeOk = true;
    for(var j = 0; j < Math.min(3, MARKET.buysLog.length); j++){
      var b = MARKET.buysLog[MARKET.buysLog.length - 1 - j];
      var row = aggAll.tail[j];
      if(!row){ judgeOk = false; break; }
      var plan = b.planQty != null ? b.planQty : b.qty;
      var expOn = (b.leadPromised != null && b.leadActual != null) ? (b.leadActual <= b.leadPromised + CONFIG.r35.onTimeTolMin) : null;
      var expDev = (b.leadPromised != null && b.leadActual != null) ? Math.round((b.leadActual - b.leadPromised) * 10) / 10 : null;
      var expShort = plan > 0 ? (b.qty < plan * (1 - CONFIG.r74.shortEps)) : false;
      if(row.onTime !== expOn || row.dev !== expDev || row.short !== expShort || row.plan !== Math.round(plan) || row.qty !== Math.round(b.qty)) judgeOk = false;
      judgeN++;
    }
    var ma = marketAudit();
    var crossSpent = Math.abs(aggAll.totals.spent - ma.procureRecomputed);
    var crossQty = Math.abs(aggAll.totals.gotQty - ma.qtyBottles);
    var winOk = agg30.a.n <= aggAll.a.n && agg30.b.n <= aggAll.b.n && agg30.totals.n <= aggAll.totals.n;
    var fpA = sup74Fp(); sup74Agg("all"); sup74Agg("d30"); var pure = sup74Fp() === fpA;
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe74");
    __sup74Sig = ""; renderSup74();
    var elA = document.getElementById("sup74CardA"), elC = document.getElementById("sup74Cmp"), elT = document.getElementById("sup74Tail");
    var domOk = !!elA && (elA.textContent.indexOf("准时率") >= 0 || elA.textContent.indexOf("数据积累中") >= 0)
                && !!elC && elC.textContent.indexOf("两家合计") >= 0
                && !!elT && (aggAll.tail.length === 0 || elT.textContent.split("\n").length === aggAll.tail.length);
    var lastB = MARKET.buysLog[MARKET.buysLog.length - 1];
    var ordMinOk = generated === null ? true : (!!lastB && typeof lastB.ordMin === "number");
    var perf = window.__r59().boot;
    var ok = maxDiff <= 0.011 && judgeOk && judgeN === Math.min(3, MARKET.buysLog.length)
             && crossSpent < 0.05 && crossQty <= 1 && winOk && pure && domOk && ordMinOk
             && LAZY59.active && CONFIG.r59.lazySections59.indexOf("sup74") >= 0 && perf.tInteractive !== null;
    return { generated: generated ? { madeA: generated.madeA, madeB: generated.madeB } : null,
             buys: MARKET.buysLog.length, maxDiff: Math.round(maxDiff * 1000) / 1000,
             judge: { n: judgeN, ok: judgeOk },
             cross: { spentDiff: Math.round(crossSpent * 100) / 100, qtyDiff: crossQty, maRecomputed: ma.procureRecomputed, maQty: ma.qtyBottles },
             win: { d30: agg30.totals.n, all: aggAll.totals.n, ok: winOk },
             totals: aggAll.totals, a: { n: aggAll.a.n, onTimeRate: aggAll.a.onTimeRate, shortRate: aggAll.a.shortRate },
             b: { n: aggAll.b.n, onTimeRate: aggAll.b.onTimeRate, shortRate: aggAll.b.shortRate },
             pure: pure, domOk: domOk, ordMinOk: ordMinOk,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("sup74") >= 0 },
             perf59: perf, ok: ok };
  }
};
window.__r74SaveCheck = function(){
  var bB = JSON.stringify(MARKET.buysLog);
  var aggB = JSON.stringify(sup74Agg("all").totals);
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!(env.payload.market && env.payload.market.buysLog);
  saveRestore(env.payload);
  var bA = JSON.stringify(MARKET.buysLog);
  var aggA = JSON.stringify(sup74Agg("all").totals);
  return { ok: inPayload && bA === bB && aggA === aggB, inPayload: inPayload, buysKept: bA === bB,
           aggKept: aggA === aggB, buys: MARKET.buysLog.length };
};
window.__r74Check = function(){
  var c73 = window.__r73Check();
  var out = {}; Object.keys(c73).forEach(function(k){ out[k] = c73[k]; });
  var a = sup74Agg("all");
  var fpA = sup74Fp(); sup74Agg("all"); sup74Agg("d30");
  out.r74 = window.__r74();
  out.r74assert = {
    configOk: !!(CONFIG.r74 && CONFIG.r74.windowDays === 30 && CONFIG.r74.tailN === 10 && CONFIG.r74.minSample === CONFIG.r35.statsMinSample && Math.abs(CONFIG.r74.shortEps - 0.005) < 1e-9),
    panelOk: !!document.getElementById("sup74CardA") && !!document.getElementById("sup74CardB") && !!document.getElementById("sup74Cmp") && !!document.getElementById("sup74Tail") && !!document.getElementById("sup74Seg"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("sup74") >= 0,
    srcOk: Array.isArray(MARKET.buysLog) && typeof sup74Judge74 === "function",
    aggOk: a.totals.n === MARKET.buysLog.length && a.a.n + a.b.n === a.totals.n,
    rateOk: ["a", "b"].every(function(id){ var c = a[id]; return (c.onTimeRate === null || (c.onTimeRate >= 0 && c.onTimeRate <= 100)) && (c.shortRate === null || (c.shortRate >= 0 && c.shortRate <= 100)) && (c.devMax === null || isFinite(c.devMax)); }),
    tailOk: a.tail.length === Math.min(CONFIG.r74.tailN, MARKET.buysLog.length),
    pureOk: sup74Fp() === fpA,
    whOk: window.__whCheck().ok
  };
  out.r74assert.ok = out.r74assert.configOk && out.r74assert.panelOk && out.r74assert.lazyListedOk && out.r74assert.srcOk && out.r74assert.aggOk && out.r74assert.rateOk && out.r74assert.tailOk && out.r74assert.pureOk && out.r74assert.whOk;
  return out;
};

