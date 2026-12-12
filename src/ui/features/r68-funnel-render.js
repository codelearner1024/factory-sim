"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r68-funnel.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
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
