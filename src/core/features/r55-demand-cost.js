"use strict";
/* ================= R55 · 需求预测（S&OP · 带回测） + 单瓶成本构成 =================
 * 【A 项 · 需求预测】到达台账 FC55.days 在 satTickArrivals 与 SAT.arrivals.push
 * 同点按 simMin 日界落账（逐日逐产品 单数/瓶数）——预测与回测的「实际」只认
 * FC55.days 与 SAT.arrivals 两处同源记录，探针逐日互查差 = 0。
 * 预测 = 到达模型期望 × 季节系数 × 近段实际到达率修正：
 *  · 模型期望与 satArrivalInterval / satTickArrivals 同式取期望（间隔均匀扰动
 *    均值因子 1、规模均匀分布均值）：日单数 = 1440 ÷ (arrivalBaseMin × 满意度
 *    间隔因子) × 季节需求；单均瓶数 = (sizeMin+sizeMax)/2 × 满意度规模因子
 *    × 季节需求（fc55Expect，满意度/季节均可由 opts 覆盖供探针恒等断言）。
 *  · 季节系数 = 目标生产日 seasonInfo29 需求因子（间隔与规模各乘一次，瓶数
 *    口径合计 × 需求²，与模型本式一致）。
 *  · 修正系数 = 滚动窗口（CONFIG.r55.fcWindowMin）内实际到达瓶数 ÷ 同窗模型
 *    期望瓶数（期望逐日按当日季节因子分段积分、满意度取窗口终点值近似），
 *    钳制 [fcCorrLo, fcCorrHi]；窗口可用跨度 < fcMinSpanMin 时修正 = 1 并标
 *    corrOk = false（样本不足，不硬算）。
 *  · 产品结构按目录均匀混合（模型本式；促销期选品倾斜不计入，界面明示）。
 * 回测 fc55Backtest：对 FC55.days 中每个已完整结束的生产日 d，以 d 日 00:00
 * 为原点、只用原点之前到达数据（修正窗口右端 = 原点、满意度取原点前最后一
 * 单记录的 sat 值 fc55SatAt）重演同一预测式，与当日实际到达瓶数比，给出逐日
 * APE、MAPE 与偏差 Σ(预测−实际)/Σ实际（正 = 系统性高估）。样本天数 = 台账
 * 实有完整日数，不足如实标注。预测/回测纯读数、零副作用（探针指纹自证）。
 * 【B 项 · 单瓶成本】科目只取既有台账字段（ledgerCost 的构成分项，不新造）：
 * 原料 = Σ procure（采购实付）、电费 = Σ ledgerPowerCost（峰谷计价）、蒸汽 =
 * Σ steamKg × 蒸汽单价、水费 = Σ waterM3 × 水单价、罚金 = Σ fine、召回损失 =
 * Σ (recall + rawRecall)、其他逐项 = varCost 非原料变动 / fixedCost 固定费用 /
 * coCost 换型费 / spare 备件与应急。分项和 ≡ Σ ledgerCost（构造恒等，探针以
 * uc55CatTotals 与 uc55LedgerTotal 两条独立聚合路径对账）。
 * 当日 = 累计 − UC55.dayBase（archiveDay 翻页点 uc55ArchiveDay 落 hist + 快照，
 * 挂在 oee52ArchiveDay 之前以便取当日良品）；近 7 日 = 当日 + hist 最近 6 天。
 * 分母 = OEE52 良品（当日 oee52Today 双线 good 合计、近 7 日由 UC55.hist.good
 * 与当日合计，hist.good 在翻页点取自 oee52Today、与 OEE52 子账同源）。
 * 计时走仿真分钟/事件点（时间基准总表第 53 项）。 */
var FC55 = { days: {}, firstDay: null, bornMin: null };
function fc55Record(pid, size){
  var d = Math.floor(S.simMin / 1440);
  var D = FC55.days[d];
  if(!D){ D = FC55.days[d] = { n: 0, bottles: 0, byPid: {} }; }
  D.n++; D.bottles += size;
  var P = D.byPid[pid]; if(!P) P = D.byPid[pid] = { n: 0, bottles: 0 };
  P.n++; P.bottles += size;
  if(FC55.firstDay == null || d < FC55.firstDay) FC55.firstDay = d;
  if(FC55.bornMin == null) FC55.bornMin = S.simMin;
}
function fc55Reset55(){ FC55.days = {}; FC55.firstDay = null; FC55.bornMin = null; __fc55Sig = ""; }
function fc55SatAt(originMin){
  if(originMin >= S.simMin) return SAT.value;
  var v = null;
  for(var i = 0; i < SAT.arrivals.length; i++){ var a = SAT.arrivals[i]; if(a.t < originMin) v = a.sat; else break; }
  return v == null ? SAT.value : v;
}
function fc55Expect(satVal, seasonDemand){
  var C = CONFIG.r18.sat;
  var fI = Math.max(0.45, Math.min(1.5, 1.5 - 0.0105 * satVal));
  var fS = Math.max(0.6, Math.min(1.25, 0.62 + 0.0058 * satVal));
  var orders = 1440 / (C.arrivalBaseMin * fI) * seasonDemand;
  var avgSize = (C.sizeMin + C.sizeMax) / 2 * fS * seasonDemand;
  return { ordersPerDay: orders, avgSize: avgSize, bottlesPerDay: orders * avgSize,
           intervalFactor: Math.round(fI * 1000) / 1000, sizeFactor: Math.round(fS * 1000) / 1000 };
}
function fc55ExpectedWindow(fromMin, toMin, satVal){
  var total = 0, t = fromMin;
  while(t < toMin - 1e-9){
    var dayStart = Math.floor(t / 1440) * 1440;
    var segEnd = Math.min(toMin, dayStart + 1440);
    var sd = seasonInfo29(dayStart + 720).demand;
    total += fc55Expect(satVal, sd).bottlesPerDay * (segEnd - t) / 1440;
    t = segEnd;
  }
  return total;
}
function fc55ActualWindow(fromMin, toMin){
  var s = 0;
  for(var i = 0; i < SAT.arrivals.length; i++){ var a = SAT.arrivals[i]; if(a.t >= fromMin && a.t < toMin) s += a.target; }
  return s;
}
function fc55Corr(originMin, satVal){
  var C = CONFIG.r55;
  var firstT = SAT.arrivals.length ? SAT.arrivals[0].t : null;
  var availFrom = firstT == null ? originMin : Math.max(originMin - C.fcWindowMin, firstT);
  var span = originMin - availFrom;
  if(firstT == null || span < C.fcMinSpanMin)
    return { corr: 1, ok: false, spanMin: Math.round(Math.max(0, span)), actual: 0, expected: 0, raw: null };
  var act = fc55ActualWindow(availFrom, originMin);
  var exp = fc55ExpectedWindow(availFrom, originMin, satVal);
  var raw = exp > 0 ? act / exp : 1;
  return { corr: Math.round(Math.max(C.fcCorrLo, Math.min(C.fcCorrHi, raw)) * 1000) / 1000, ok: true,
           spanMin: Math.round(span), actual: Math.round(act), expected: Math.round(exp), raw: Math.round(raw * 1000) / 1000 };
}
function fc55ForecastDay(dayIdx, opts){
  opts = opts || {};
  var origin = dayIdx * 1440;
  var satVal = opts.sat != null ? opts.sat : fc55SatAt(origin);
  var sd = opts.season != null ? opts.season : seasonInfo29(origin + 720).demand;
  var corr = opts.corr != null ? opts.corr : fc55Corr(origin, satVal).corr;
  var base = fc55Expect(satVal, 1), exp = fc55Expect(satVal, sd);
  var orders = exp.ordersPerDay * corr, bottles = exp.bottlesPerDay * corr, n = PRODUCTS.length;
  return { dayIdx: dayIdx, seasonDemand: Math.round(sd * 1000) / 1000, corr: corr, sat: Math.round(satVal * 10) / 10,
           orders: Math.round(orders * 10) / 10, bottles: Math.round(bottles),
           baseOrders: Math.round(base.ordersPerDay * 10) / 10, baseBottles: Math.round(base.bottlesPerDay),
           perProduct: PRODUCTS.map(function(p){ return { pid: p.id, name: p.name, orders: Math.round(orders / n * 10) / 10, bottles: Math.round(bottles / n) }; }) };
}
function fc55Forecast(){
  var curDay = Math.floor(S.simMin / 1440);
  var c = fc55Corr(S.simMin, SAT.value);
  var f = fc55ForecastDay(curDay + 1, { corr: c.corr });
  f.corrInfo = c; f.nowMin = Math.round(S.simMin);
  return f;
}
function fc55Backtest(){
  var curDay = Math.floor(S.simMin / 1440);
  var dayKeys = Object.keys(FC55.days).map(Number).filter(function(d){ return d < curDay; }).sort(function(a, b){ return a - b; });
  var rows = dayKeys.map(function(d){
    var origin = d * 1440, satO = fc55SatAt(origin), corr = fc55Corr(origin, satO);
    var f = fc55ForecastDay(d, { sat: satO, corr: corr.corr });
    var act = FC55.days[d];
    return { day: d, fcBottles: f.bottles, actBottles: act.bottles, actOrders: act.n, corr: corr.corr, corrOk: corr.ok,
             ape: act.bottles > 0 ? Math.round(Math.abs(f.bottles - act.bottles) / act.bottles * 1000) / 1000 : null };
  });
  var valid = rows.filter(function(r){ return r.ape != null; });
  var mape = valid.length ? valid.reduce(function(a, r){ return a + r.ape; }, 0) / valid.length : null;
  var sumF = rows.reduce(function(a, r){ return a + r.fcBottles; }, 0), sumA = rows.reduce(function(a, r){ return a + r.actBottles; }, 0);
  var bias = sumA > 0 ? (sumF - sumA) / sumA : null;
  return { samples: rows.length, rows: rows, mape: mape == null ? null : Math.round(mape * 1000) / 1000,
           bias: bias == null ? null : Math.round(bias * 1000) / 1000,
           biasDir: bias == null ? "—" : (bias > 0.02 ? "系统性高估" : (bias < -0.02 ? "系统性低估" : "无明显系统性偏差")) };
}
var UC55 = { dayBase: null, baseLedger: null, hist: [] };
var UC55CATS = [["raw", "原料（采购实付）"], ["power", "电费（峰谷计价）"], ["steam", "蒸汽"], ["water", "水费"],
                ["fine", "罚金分摊"], ["recall", "召回损失分摊"], ["varc", "非原料变动成本"], ["fixed", "固定费用（含人工）"],
                ["co", "换型费"], ["spare", "备件与应急"]];
function uc55CatTotals(){
  var t = { raw: 0, power: 0, steam: 0, water: 0, fine: 0, recall: 0, varc: 0, fixed: 0, co: 0, spare: 0 };
  PRODUCTS.forEach(function(p){ var L = ledger[p.id];
    t.raw += L.procure || 0;
    t.power += ledgerPowerCost(L);
    t.steam += (L.steamKg || 0) * CONFIG.utilities.steam.pricePerKg;
    t.water += (L.waterM3 || 0) * CONFIG.utilities.water.pricePerM3;
    t.fine += L.fine || 0;
    t.recall += (L.recall || 0) + (L.rawRecall || 0);
    t.varc += L.varCost || 0;
    t.fixed += L.fixedCost || 0;
    t.co += L.coCost || 0;
    t.spare += L.spare || 0; });
  t.total = t.raw + t.power + t.steam + t.water + t.fine + t.recall + t.varc + t.fixed + t.co + t.spare;
  return t;
}
function uc55LedgerTotal(){ return PRODUCTS.reduce(function(a, p){ return a + ledgerCost(ledger[p.id]); }, 0); }
function uc55Ensure(){ if(!UC55.dayBase){ UC55.dayBase = uc55CatTotals(); UC55.baseLedger = uc55LedgerTotal(); } }
function uc55GoodToday(){ return oee52Today().reduce(function(a, c){ return a + c.good; }, 0); }
function uc55ArchiveDay(){
  uc55Ensure();
  var cur = uc55CatTotals(), d = {};
  UC55CATS.forEach(function(c){ d[c[0]] = Math.max(0, cur[c[0]] - (UC55.dayBase[c[0]] || 0)); });
  d.total = Math.max(0, cur.total - (UC55.dayBase.total || 0));
  UC55.hist.unshift({ at: fmtSimClock(S.simMin), cats: d, good: Math.round(uc55GoodToday()) });
  if(UC55.hist.length > 30) UC55.hist.length = 30;
  UC55.dayBase = cur; UC55.baseLedger = uc55LedgerTotal();
  __uc55Sig = "";
}
function uc55Reset55(){ UC55.dayBase = null; UC55.baseLedger = null; UC55.hist = []; __uc55Sig = ""; uc55Ensure(); }
function uc55PerBottle(cats, good){
  var per = {};
  UC55CATS.forEach(function(c){ per[c[0]] = good > 0 ? cats[c[0]] / good : null; });
  per.total = good > 0 ? cats.total / good : null;
  return per;
}
function uc55Agg(win){
  uc55Ensure();
  var cur = uc55CatTotals(), cats = {};
  UC55CATS.forEach(function(c){ cats[c[0]] = Math.max(0, cur[c[0]] - (UC55.dayBase[c[0]] || 0)); });
  cats.total = Math.max(0, cur.total - (UC55.dayBase.total || 0));
  var good = uc55GoodToday(), days = 1;
  var sumDiff = Math.abs(cats.total - (uc55LedgerTotal() - (UC55.baseLedger || 0)));
  if(win === "week"){
    for(var h = 0; h < UC55.hist.length && days < CONFIG.r55.ucWeekDays; h++){
      var H = UC55.hist[h];
      UC55CATS.forEach(function(c){ cats[c[0]] += H.cats[c[0]] || 0; });
      cats.total += H.cats.total || 0; good += H.good || 0; days++;
    }
    sumDiff = null;   /* 近 7 日对账以当日段 + hist 落账为准，恒等由当日段与累计两路对账承接 */
  }
  return { win: win, days: days, cats: cats, good: Math.round(good), per: uc55PerBottle(cats, good),
           sumDiff: sumDiff == null ? null : Math.round(sumDiff * 1000) / 1000 };
}
function fp55(){
  return maintFp54() + "|" + SAT.arrivals.length + "|" + Math.round(uc55LedgerTotal() * 100) / 100 + "|" + Object.keys(FC55.days).length;
}
var __fc55Sig = "";
function renderFc55(){
  var out = document.getElementById("fc55Out"), bt = document.getElementById("fc55Bt");
  if(!out || !bt) return;
  if(typeof renderFca70 === "function") renderFca70();   /* R70：精度台账小节同节同节奏刷新（自带签名守卫） */
  var f = fc55Forecast(), b = fc55Backtest();
  var sig = [f.dayIdx, f.orders, f.bottles, f.corr, b.samples, b.mape, b.bias, SAT.arrivals.length].join("|") + "@" + Math.floor(S.simMin / 60);
  if(sig === __fc55Sig) return; __fc55Sig = sig;
  var ci = f.corrInfo || {};
  var lines = ["下一生产日：第 " + (f.dayIdx + 1) + " 个生产日（simMin 第 " + f.dayIdx + " 天）· 季节需求因子 ×" + f.seasonDemand + " · 满意度 " + f.sat + "（到达模型当前口径）",
    "模型基线（季节中性）：单 " + f.baseOrders + " · " + fmt(f.baseBottles) + " 瓶 → ×季节² ×修正 " + f.corr + " 后：",
    "合计预测：单 " + f.orders + " · " + fmt(f.bottles) + " 瓶（预测值，非承诺）"];
  f.perProduct.forEach(function(r){ lines.push("· " + r.name + "：单 " + r.orders + " · " + fmt(r.bottles) + " 瓶"); });
  lines.push(ci.ok ? "修正系数 " + f.corr + " = 窗口实际到达 " + fmt(ci.actual) + " 瓶 ÷ 模型期望 " + fmt(ci.expected) + " 瓶（窗口跨度 " + fmt(ci.spanMin) + " 分、原始比 " + ci.raw + "、钳制 [0.5, 2.0]）"
                   : "修正系数 1.00（窗口可用跨度 " + fmt(ci.spanMin || 0) + " 分 < " + CONFIG.r55.fcMinSpanMin + " 分，样本不足不硬算）");
  out.textContent = lines.join("\n");
  if(!b.samples){
    bt.textContent = "尚无完整历史生产日可回测（到达台账实有 " + Object.keys(FC55.days).length + " 天、完整日 0 天）——跨过至少一个完整生产日后逐日重演对账。样本不足如实标注，不硬报精度。";
  } else {
    var bl = ["回测样本 " + b.samples + " 个完整生产日（台账实有）· MAPE " + (b.mape == null ? "—" : (b.mape * 100).toFixed(1) + "%") + " · 偏差 " + (b.bias == null ? "—" : (b.bias >= 0 ? "+" : "") + (b.bias * 100).toFixed(1) + "%") + "（" + b.biasDir + "）"];
    b.rows.forEach(function(r){ bl.push("· 第 " + (r.day + 1) + " 个生产日：预测 " + fmt(r.fcBottles) + " 瓶 / 实际 " + fmt(r.actBottles) + " 瓶（" + r.actOrders + " 单）· 误差 " + (r.ape == null ? "—" : (r.ape * 100).toFixed(1) + "%") + " · 当日修正 " + r.corr + (r.corrOk ? "" : "（样本不足取 1）")); });
    bt.textContent = bl.join("\n");
  }
}
var __uc55Sig = "";
function renderUc55(){
  var el = document.getElementById("uc55Out"); if(!el) return;
  var d = uc55Agg("day"), w = uc55Agg("week");
  var sig = [Math.round(d.cats.total), d.good, Math.round(w.cats.total), w.good, w.days].join("|") + "@" + Math.floor(S.simMin / 60);
  if(sig === __uc55Sig) return; __uc55Sig = sig;
  function block(title, a){
    var L = [title + "：总成本 " + fmtMoney(a.cats.total) + " · 良品产量 " + fmt(a.good) + " 瓶（OEE52 良品口径）· 单瓶合计 " + (a.per.total == null ? "—（暂无良品产量）" : "¥" + a.per.total.toFixed(4))];
    UC55CATS.forEach(function(c){ L.push("· " + c[1] + "：" + fmtMoney(a.cats[c[0]]) + (a.per[c[0]] == null ? "" : "（¥" + a.per[c[0]].toFixed(4) + "/瓶）")); });
    return L;
  }
  var lines = block("当日", d);
  lines.push("对账：分项合计 − 成本总账当日增量 差 = ¥" + (d.sumDiff == null ? "—" : d.sumDiff.toFixed(3)) + "（两条独立聚合路径同源对账，取整内）");
  lines = lines.concat(block("近 7 日（覆盖 " + w.days + " 天）", w));
  el.textContent = lines.join("\n");
}
