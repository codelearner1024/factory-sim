"use strict";
/* ================= [M1] R26 · 产品组合建议（MIX，只建议不动手） =================
 * 数据全是既有账的读数：单瓶毛利 = 近 N 天日报归档 data.perProd 的分产品当日
 * 利润 ÷ 产量（R26 起归档才有 perProd，旧归档不计入样本）；满意度贡献 =
 * MIXSTAT 分产品按时交付率（与 SAT 同一结算事件点记账）；库龄周转 = ageSummary
 * 的在库平均库龄（越小周转越快）；库存水位 = 当前在库托数。归档 < minDays 天
 * 或无产品产量达 minBottles → 如实「样本不足」。采纳只写 MIX.defaultPid，
 * enqueueCurrentOrder 入队时消费一次——不下单、不换型、无其他副作用。 */
function mixSuggest(){
  var C = CONFIG.r26.mix;
  var days = DAYREP.history.filter(function(h){ return h.data && h.data.perProd; }).slice(0, C.days);
  if(days.length < C.minDays) return { ok: false, days: days.length, rows: [],
    text: "样本不足：带分产品数据的日报归档仅 " + days.length + " 天（需 ≥ " + C.minDays + " 天）。先正常生产并点「新的一天」归档两天，这里就会给出主推建议。" };
  var age = ageSummary(), agePer = {};
  age.per.forEach(function(r){ agePer[r.pid] = r; });
  var rows = PRODUCTS.map(function(p, i){
    var fin = 0, prof = 0;
    days.forEach(function(h){ var pp = h.data.perProd[i]; if(pp){ fin += pp.fin || 0; prof += pp.profit || 0; } });
    var st = MIXSTAT[p.id] || { orders: 0, onTime: 0 }, ag = agePer[p.id];
    return { pid: p.id, name: p.name, fin: fin,
             margin: fin >= C.minBottles ? prof / fin : null,
             avgAgeDays: ag ? Math.round(ag.avgDays * 10) / 10 : null, pallets: ag ? ag.pallets : 0,
             orders: st.orders, onTimeRate: st.orders > 0 ? st.onTime / st.orders : null };
  });
  var cand = rows.filter(function(r){ return r.margin !== null; });
  if(!cand.length) return { ok: false, days: days.length, rows: rows,
    text: "样本不足：近 " + days.length + " 天内没有产品产量达到 " + C.minBottles + " 瓶，单瓶毛利无从比较。" };
  function norm(v, arr, invert){
    var vs = arr.filter(function(x){ return x !== null && x !== undefined; });
    if(v === null || v === undefined || !vs.length) return 0.5;
    var mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs);
    if(mx <= mn) return 0.5;
    var t = (v - mn) / (mx - mn); return invert ? 1 - t : t;
  }
  var margins = cand.map(function(r){ return r.margin; }), ages = cand.map(function(r){ return r.avgAgeDays; }),
      pals = cand.map(function(r){ return r.pallets; }), sats = cand.map(function(r){ return r.onTimeRate; });
  cand.forEach(function(r){
    r.sMargin = norm(r.margin, margins, false);
    r.sTurn = norm(r.avgAgeDays, ages, true);
    r.sStock = norm(r.pallets, pals, true);
    r.sSat = norm(r.onTimeRate, sats, false);
    r.score = C.weights.margin * r.sMargin + C.weights.turn * r.sTurn + C.weights.stock * r.sStock + C.weights.sat * r.sSat;
  });
  var ranked = cand.slice().sort(function(a, b){ return b.score - a.score; });
  var best = ranked[0];
  var facts = ["近 " + days.length + " 天单瓶毛利 ¥" + best.margin.toFixed(2) + (best.sMargin >= 0.999 ? "（候选最高）" : "")];
  if(best.avgAgeDays !== null) facts.push("在库平均库龄 " + best.avgAgeDays.toFixed(1) + " 天");
  facts.push("当前在库 " + best.pallets + " 托");
  if(best.orders > 0) facts.push("按时交付率 " + Math.round(best.onTimeRate * 100) + "%（" + best.orders + " 单）");
  return { ok: true, pid: best.pid, name: best.name, days: days.length, score: Math.round(best.score * 100) / 100, rows: rows,
           text: "建议下一阶段主推「" + best.name + "」：" + facts.join(" · ") + "。点「采纳」只把它设为下一次手动下单的默认产品。" };
}
function renderMix(){
  var t = $("mixText"); if(!t) return;
  var s = mixSuggest();
  if(MIX.defaultPid) t.textContent = "已采纳：下一次手动下单默认「" + prodNameOf(MIX.defaultPid) + "」（入队后自动恢复当前产品）。当前建议：" + s.text;
  else t.textContent = s.text;
  t.className = "supply-alert " + (s.ok ? "ok" : "warn");
  var b = $("mixAdoptBtn");
  if(b){ var already = s.ok && MIX.defaultPid === s.pid; b.disabled = !s.ok || already; b.textContent = already ? "已采纳（下一次手动下单默认）" : "采纳建议（设为下一次手动下单默认）"; }
  var eb = $("enqueueBtn");
  if(eb) eb.textContent = MIX.defaultPid ? "＋ 把『" + prodNameOf(MIX.defaultPid) + "』（组合建议默认）+ 目标加入订单队列" : "＋ 把当前产品 + 目标加入订单队列";
}
$("mixAdoptBtn").addEventListener("click", function(){
  var s = mixSuggest();
  if(!s.ok) return;
  MIX.defaultPid = s.pid;
  log("组合建议已采纳：「" + s.name + "」设为下一次手动下单的默认产品（只改默认选中，不自动下单、不自动换型）。", "good");
  renderMix();
});

