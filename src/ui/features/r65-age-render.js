"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r65-age.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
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
