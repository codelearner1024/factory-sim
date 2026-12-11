"use strict";
/* ================= [M1] R10 · 质检抽检 QC + 订单队列 ORDERQ =================
 * QC：实验室每 CONFIG.r10.qcIntervalMinutes 仿真分钟抽检一次当前在制批次。
 * 有效良品率 effQuality() = 产品标称 quality − 整改期扣减（下限 0.90）；
 * step 的良品结算与 oee 都读 effQuality()，产品标称值本身永不被改写。
 * 不合格额外动作：从无菌库存隔离报废 min(qcHoldMax, stock) 瓶（物理扣 stock、
 * 计 rejected 与成本），与整改期扣减叠加。ORDERQ：待执行订单队列
 * { pid, target, dueMin }，当前单完成（renderKpis 完成分支）时自动接单。 */
var QC = { elapsed:0, samples:0, fails:0, marginals:0, penalty:0, penaltyLeft:0, lastResult:"尚未抽检", lastAt:0 };
function effQuality(p){
  var pp = p || product;   /* R36：可按线产品取良品率（抽检整改扣减仍为全厂统一口径） */
  return Math.max(0.90, pp.quality - (QC.penaltyLeft > 0 ? QC.penalty : 0));
}
function stepQC(dtMin){
  if(!S.running || S.changeover) return;
  QC.elapsed += dtMin * staffQcFactor();   /* R22：抽检频率随当前班排班档位（精简班变稀、加强班变密） */
  if(QC.penaltyLeft > 0){
    QC.penaltyLeft = Math.max(0, QC.penaltyLeft - dtMin);
    if(QC.penaltyLeft === 0 && QC.penalty > 0){ QC.penalty = 0; log("质检整改期结束：有效良品率恢复到「"+product.name+"」标称值 "+(product.quality*100).toFixed(1)+"% 。","good"); }
  }
  if(QC.elapsed < CONFIG.r10.qcIntervalMinutes) return;
  QC.elapsed = 0; QC.samples++; QC.lastAt = S.simMin;
  var roll = Math.random();
  if(roll < CONFIG.r10.qcFailProb){
    QC.fails++;
    satOnQc("fail");   /* R18：抽检结果进客户满意度滚动窗（与 QC 计数同一事件点） */
    var held = Math.min(CONFIG.r10.qcHoldMax, Math.floor(ASEPTIC.stock));
    if(held > 0){
      asepticAdd36(product.id, -held);   /* R36：质检隔离从当前上游产品的无菌分区扣（总量由 asepticSync36 同步） */
      S.rejected += held; curL().rejected += held; curL().varCost += held * product.cost;
      AUDIT17.qcHeldBottles += held; AUDIT17.qcHeldYuan += held * rawCostPerBottle(product); AUDIT17.qcHeldFullYuan += held * product.cost;   /* R17：质检隔离报废同样按全成本入 varCost，原料部分留痕；R18：补全额留痕供核对模型 */
    }
    QC.penalty = CONFIG.r10.qcFailPenalty; QC.penaltyLeft = CONFIG.r10.qcFailRectifyMin;
    QC.lastResult = "不合格（第 "+QC.samples+" 次抽检）";
    log("质检抽检不合格！实验室判定当前批次微生物指标超限：无菌库存隔离报废 "+fmt(held)+" 瓶，整改 "+CONFIG.r10.qcFailRectifyMin+" 分钟内有效良品率降至 "+(effQuality()*100).toFixed(1)+"% 。","bad");
  } else if(roll < CONFIG.r10.qcFailProb + CONFIG.r10.qcMarginalProb){
    QC.marginals++;
    satOnQc("marginal");   /* R18：临界记 0.5 进满意度抽检窗 */
    QC.penalty = CONFIG.r10.qcMarginalPenalty; QC.penaltyLeft = CONFIG.r10.qcMarginalRectifyMin;
    QC.lastResult = "临界（第 "+QC.samples+" 次抽检）";
    log("质检抽检临界：指标贴近上限，实验室要求加强在线监测——整改 "+CONFIG.r10.qcMarginalRectifyMin+" 分钟内有效良品率 "+(effQuality()*100).toFixed(1)+"% 。");
  } else {
    satOnQc("pass");   /* R18：合格进满意度抽检窗 */
    QC.lastResult = "合格（第 "+QC.samples+" 次抽检）";
    if(QC.samples === 1 || QC.samples % 4 === 0) log("质检抽检合格（第 "+QC.samples+" 次）：当前批次指标正常放行。");
  }
}
var ORDERQ = [];
var ORDERS_DONE = 0;
