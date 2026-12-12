"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r67-logistics-util.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderLu67(){
  var elF = document.getElementById("lu67Fleet"); if(!elF) return;
  var a = lu67Agg();
  var sig = [Math.round(a.elapsedMin * 10), Math.round(a.palElapsedMin * 10),
             a.units.map(function(r){ return Math.round(r.busyMin * 10) + "/" + r.tasks; }).join(","),
             Math.round(a.fleets.pal.busyMin * 10), a.fleets.pal.tasks,
             a.cross.evIn, a.cross.evOut, a.cross.evTruck].join("|");
  if(sig === __lu67Sig) return; __lu67Sig = sig;
  var elU = document.getElementById("lu67Units"), elT = document.getElementById("lu67Tasks");
  function pct(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; }
  if(a.elapsedMin <= 0 && a.palElapsedMin <= 0){
    elF.textContent = "数据积累中：当日车辆窗口时长为 0——开工运行后 AGV / 叉车忙时开始在车辆步进点落账、码垛忙时随生产步进同点累计（未开工不编造利用率）。";
    if(elU) elU.textContent = "数据积累中（尚无当日物流样本）。";
  } else {
    var fa = a.fleets.agv, ff = a.fleets.fork, fp = a.fleets.pal;
    elF.textContent = [
      CONFIG.r67.fleetNames.agv + "（" + fa.n + " 台）：利用率 " + pct(fa.util) + " · 忙时合计 " + fa.busyMin + " 分 · 移动 " + fa.moveMin + " 分 · 空驶占比 " + pct(fa.emptyRatio) + " · 任务 " + fa.tasks + " 次",
      CONFIG.r67.fleetNames.fork + "（" + ff.n + " 台）：利用率 " + pct(ff.util) + " · 忙时合计 " + ff.busyMin + " 分 · 移动 " + ff.moveMin + " 分 · 空驶占比 " + pct(ff.emptyRatio) + " · 任务 " + ff.tasks + " 次",
      CONFIG.r67.fleetNames.pal + "：利用率 " + pct(fp.util) + "（忙时 " + fp.busyMin + " 分 ÷ 生产窗口 " + a.palElapsedMin + " 分） · 满托任务 " + fp.tasks + " 托",
      "当日车辆窗口时长 " + a.elapsedMin + " 分（车辆时钟仿真分钟，与瓶颈雷达生产窗口同日翻页）"
    ].join("\n");
    if(elU) elU.textContent = a.units.map(function(r){
      return r.label + "：忙时 " + r.busyMin + " 分 · 利用率 " + pct(r.util) + " · 任务 " + r.tasks + " 次 · 移动 " + r.moveMin + " 分（载荷 " + r.moveLoadedMin + " / 空载 " + r.emptyMin + "）· 空驶占比 " + pct(r.emptyRatio);
    }).join("\n") || "数据积累中（车队尚未建场）。";
  }
  if(elT) elT.textContent = [
    "AGV 入库类任务（入库 + 隔离返架）累计 " + a.cross.evIn + " 次 · 库位流水入库事件 " + a.cross.slotIn + " 次（同链同点，差应为 0）",
    "AGV 出库类任务（出库 + 隔离转运）累计 " + a.cross.evOut + " 次 · 库位流水出库事件 " + a.cross.slotOut + " 次（同链同点，差应为 0）",
    "月台叉车装车任务累计 " + a.cross.evTruck + " 次 · 出库箱数 WH.outCases " + a.cross.outCases + "（装车兑现同点：一托一箱口径下任务数 ≤ 箱数，波次进行中可有在途差）",
    "码垛满托累计 " + a.cross.palTasksCum + " 托（PAL.completed " + a.cross.palCompleted + "，自本账启用起增量对账）· 事件流在册 " + LU67.events.length + " 条（上限 " + CONFIG.r67.evCap + " 滚动）"
  ].join("\n");
}
