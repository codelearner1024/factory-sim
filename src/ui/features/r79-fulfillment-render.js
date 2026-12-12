"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r79-fulfillment.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderOt79(){
  var elF = document.getElementById("ot79Fill"); if(!elF) return;
  document.querySelectorAll("#ot79Seg button").forEach(function(b){ b.classList.toggle("on", b.dataset.o79win === OT79.win); });
  var a = ot79Agg();
  var sig = [a.win, a.tot.n, a.tot.ordered, a.tot.shipped, a.tot.whole, a.tot.unmetN, a.tot.gap, a.tot.lateUnmetN, Math.floor(S.simMin / 60)].join("|");
  if(sig === __ot79Sig) return; __ot79Sig = sig;
  var elW = document.getElementById("ot79Whole"), elU = document.getElementById("ot79Unmet"), elL = document.getElementById("ot79Late");
  function pct(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; }
  function fmtN(x){ return Math.round(x).toLocaleString("en-US"); }
  var low = a.lowSample ? "（样本不足：到期样本 " + a.tot.n + " 单 < " + CONFIG.r79.minSample + "，比率仅供参考）" : "";
  if(a.tot.n === 0){
    elF.textContent = "数据积累中：" + a.label + "窗口内尚无已到期订单（按交期入窗）——订单到期后，满足率四项开始逐单累计。";
    if(elW) elW.textContent = "数据积累中（尚无到期订单样本）。";
    if(elU) elU.textContent = "数据积累中（尚无到期未满足订单）。未满足构成恒等差当前 = " + a.tot.identDiff + "。";
    if(elL) elL.textContent = "数据积累中（尚无迟交样本）。";
    return;
  }
  var lines = ["总体：" + a.label + "已到期 " + a.tot.n + " 单 · 订购 " + fmtN(a.tot.ordered) + " 瓶 · 归属出库 " + fmtN(a.tot.shipped) + " 瓶 · 瓶数满足率 " + pct(a.tot.fillRate) + low,
               "（归属出库 = R68 FIFO 分摊口径：出库事件流按时序分摊给已完工单，非逐单实测）"];
  a.perProd.forEach(function(p){
    lines.push(prodNameOf(p.pid) + "：到期 " + p.n + " 单 · 订购 " + fmtN(p.ordered) + " 瓶 · 归属出库 " + fmtN(p.shipped) + " 瓶 · 满足率 " + (p.n ? pct(p.fillRate) : "—（窗口内无到期单）"));
  });
  elF.textContent = lines.join("\n");
  if(elW) elW.textContent = "整单达成 " + a.tot.whole + " / " + a.tot.n + " 单 · 整单达成率 " + pct(a.tot.wholeRate) + "（足额判定 = FIFO 分摊累计 ≥ 订购量且出满时刻 ≤ 交期）" + low;
  if(elU){
    var br = a.tot.byReason;
    elU.textContent = [
      "到期未足额 " + a.tot.unmetN + " 单 · 瓶数缺口合计 " + fmtN(a.tot.gap) + " 瓶",
      "未完工 " + br.notDone.n + " 单（缺口 " + fmtN(br.notDone.gap) + " 瓶）· 已完工未出库 " + br.doneNoShip.n + " 单（缺口 " + fmtN(br.doneNoShip.gap) + " 瓶）· 部分出库 " + br.partial.n + " 单（缺口 " + fmtN(br.partial.gap) + " 瓶）",
      "构成恒等：分项合计 " + (br.notDone.n + br.doneNoShip.n + br.partial.n) + " 单 = 未满足总数 " + a.tot.unmetN + " 单 · 恒等差 = " + a.tot.identDiff + "（缺口恒等差 = " + a.tot.gapDiff + " 瓶）"
    ].join("\n");
  }
  if(elL) elL.textContent = "窗口内迟交（结算逾期）到期单 " + a.tot.lateN + " 单 · 其中迟交且未满足 " + a.tot.lateUnmetN + " 单（迟交标与罚金台账同点同源：结算逾期 > 0；罚金按 ¥" + CONFIG.r12.penaltyPerMinute + "/逾期分钟另账计，见产品台账「延误罚金」行）";
}
