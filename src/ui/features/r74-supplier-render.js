"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r74-supplier.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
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
