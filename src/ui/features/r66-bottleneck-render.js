"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r66-bottleneck.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderBn66(){
  var elC = document.getElementById("bn66Constraint"); if(!elC) return;
  var a = bn66Agg();
  var sig = [Math.round(a.elapsedMin * 10), a.constraint ? a.constraint.key : "-",
             a.rows.map(function(r){ return r.util === null ? "-" : Math.round(r.util * 1000); }).join(","),
             a.queue.sterQueueBottles, a.queue.sterSegs, a.queue.asepticStock, Math.round(a.queue.asepticLowMin * 10),
             a.queue.stageLen, a.queue.shipActive ? 1 : 0].join("|");
  if(sig === __bn66Sig) return; __bn66Sig = sig;
  var elB = document.getElementById("bn66Bars"), elQ = document.getElementById("bn66Queue");
  if(!a.constraint){
    elC.textContent = "当日窗口时长 " + a.elapsedMin + " 分 · 暂无忙时记录——开工生产后各环节忙时开始落账、约束环节随之出数（未开工不编造利用率）。";
    if(elB) elB.textContent = "暂无数据（当日尚无生产忙时）。";
  } else {
    elC.textContent = "当前约束环节：「" + a.constraint.label + "」 · 利用率 " + (a.constraint.util * 100).toFixed(1) + "%（当日忙时 " + a.constraint.busyMin + " 分 / 窗口 " + a.elapsedMin + " 分）。判定口径：八环节当日利用率最高者（同值取工艺顺序在前者）——按约束理论，先保这一环连续运行，其余环节的闲置不等于浪费。";
    if(elB) elB.innerHTML = a.rows.map(function(r){
      var pct = r.util === null ? 0 : r.util * 100;
      var isC = a.constraint && r.key === a.constraint.key;
      return "<div style=\"display:flex;align-items:center;gap:8px;margin:3px 0\">"
        + "<span style=\"flex:0 0 96px\">" + r.label + (isC ? " ◀ 约束" : "") + "</span>"
        + "<span style=\"flex:1;min-width:60px;height:10px;background:rgba(127,127,127,.20);border-radius:3px;overflow:hidden\"><span style=\"display:block;height:100%;width:" + pct.toFixed(1) + "%;background:" + (isC ? "#dc2626" : "#0e7a5f") + "\"></span></span>"
        + "<span class=\"mono\" style=\"flex:0 0 128px;text-align:right\">" + (r.util === null ? "—" : pct.toFixed(1) + "%") + " · 忙 " + r.busyMin + " 分</span></div>";
    }).join("");
  }
  if(elQ) elQ.textContent = [
    "灭菌队列：待灭菌 " + fmt(a.queue.sterQueueBottles) + " 瓶 · 队列段 " + a.queue.sterSegs + " 段" + (a.queue.sterCipLeft > 0 ? " · 链 1 CIP 中（剩 " + a.queue.sterCipLeft + " 分）" : ""),
    "无菌缓冲：罐存 " + fmt(a.queue.asepticStock) + " 瓶 · 当日低液位（≤总容 " + Math.round(CONFIG.r66.asepticLowFrac * 100) + "%）累计 " + a.queue.asepticLowMin + " 分",
    "包装/出库：下线暂存 " + a.queue.stageLen + " 托 · 发货波次" + (a.queue.shipActive ? "进行中（已装 " + a.queue.shipLoad + " / " + a.queue.shipTarget + " 箱）" : "未激活")
  ].join("\n");
}
