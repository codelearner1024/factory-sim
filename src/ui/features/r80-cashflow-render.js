"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r80-cashflow.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderCf80(){
  var elD = document.getElementById("cf80Daily"); if(!elD) return;
  var a = cf80Agg();
  var sig = [a.startBal, a.inflowTotal, a.buyDaily, a.fineDaily, a.loanTotalInWindow, a.minBal, a.minDay,
             a.inflowOrders.length, a.loanRows.length, Math.floor(S.simMin / 60)].join("|");
  if(sig === __cf80Sig) return; __cf80Sig = sig;
  var elT = document.getElementById("cf80Detail"), elW = document.getElementById("cf80Warn");
  function mny(x){ return (x < 0 ? "−¥" : "¥") + fmt(Math.round(Math.abs(x))); }
  function mny2(x){ return (x < 0 ? "−¥" : "¥") + (Math.round(Math.abs(x) * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  var lines = ["起点（当前现金余额 · 现金账既有派生读数）： " + mny2(a.startBal) + " —— 以下为推演值，非实测/非承诺"];
  function mnyOut(x){ return "−¥" + fmt(Math.round(Math.abs(x))); }
  a.days.forEach(function(x){
    lines.push("第 " + x.d + " 日（" + fmtSimClock(x.startMin) + " 起 24 小时）：流入 " + mny(x.inflow) + " · 采购 " + mnyOut(x.buy) + " · 人力 " + mnyOut(x.labor) + " · 贷款 " + mnyOut(x.loan) + " · 罚金 " + mnyOut(x.fine) + " → 日末余额 " + mny2(x.endBal));
  });
  elD.textContent = lines.join("\n");
  if(elT){
    var tl = [];
    tl.push("① 流入·预计结算收入 " + mny2(a.inflowTotal) + "（来源：订单台账——当前单剩余 + 队列单中交期 ≤ 窗口末的 " + a.inflowOrders.length + " 单；口径：沿 R48 推演同式 FIFO × nominalCapPerMin 折算完成比例 × 产品标价，未扣促销让利与迟交罚金）");
    a.inflowOrders.forEach(function(o){
      tl.push("　· " + o.src + "「" + prodNameOf(o.pid) + "」" + fmt(o.qty) + " 瓶 · 交期 " + fmtSimClock(o.dueMin) + " · 预计完成比例 " + (o.ratio * 100).toFixed(1) + "%（" + fmt(o.bottles) + " 瓶）· 收入 " + mny2(o.revenue) + " 计入第 " + o.bucket + " 日");
    });
    if(!a.inflowOrders.length) tl.push("　· 窗口内无到期订单（当前单/队列单交期均在窗口外或暂无订单），流入如实为 0。");
    tl.push("② 流出·采购 " + mny2(a.buyDaily) + "/日（来源：采购台账 buysLog 近 " + a.lookbackDays + " 日成交额合计 " + mny2(a.buyWindowTotal) + " ÷ " + a.lookbackDays + " 日均、逐日平摊；窗口内无采购落账时如实为 0）");
    tl.push("③ 流出·人力 逐日按排班工时账同式（来源：shiftSegments 逐段 minutes × laborPerMin × 排班系数，与 accrueShiftLabor 同式；各日金额见余额线分项）");
    if(a.loanRows.length){
      tl.push("④ 流出·贷款还本付息 窗口内合计 " + mny2(a.loanTotalInWindow) + "（来源：贷款台账逐笔还款计划原值——本金余额 + 读数时已计提应付利息、到期日逐笔同源，不估算到期前新增计提）");
      a.loanRows.forEach(function(l){
        tl.push("　· 第 " + l.id + " 笔（" + (l.status === "overdue" ? "已逾期" : "未到期") + "）：本金 " + mny2(l.principal) + " + 应付利息 " + mny2(l.accrued) + " = " + mny2(l.amount) + " · 到期 " + fmtSimClock(l.dueMin) + (l.inWindow ? " · 计入第 " + l.bucket + " 日" : " · 到期在窗口外、本展望不计"));
      });
    } else {
      tl.push("④ 流出·贷款还本付息 0（无未偿贷款——贷款台账当前无进行中/逾期笔，本行如实为 0）");
    }
    tl.push("⑤ 流出·罚金 " + mny2(a.fineDaily) + "/日（来源：结算罚金台账 ORD63.settled 近 " + a.lookbackDays + " 日罚金合计 " + mny2(a.fineWindowTotal) + " ÷ " + a.lookbackDays + " 日均、逐日平摊；窗口内无罚金落账时如实为 0）");
    tl.push("范围声明：展望仅含以上五分项，未含能耗 / 备件 / 固定费 / 投资等其他收支，余额线为五分项口径的推演走势。");
    elT.textContent = tl.join("\n");
  }
  if(elW){
    elW.textContent = a.breach
      ? "⚠ 预警（推演）：窗口内最低点 = 第 " + a.minDay + " 日日末 " + mny2(a.minBal) + "，且第 " + a.breachDays.join("、") + " 日日末余额跌破现金下限 " + mny2(a.floor) + "（既有授信下限口径）——请提前安排回款/融资/控支。此为推演值，非实测/非承诺。"
      : "窗口内最低点 = 第 " + a.minDay + " 日日末 " + mny2(a.minBal) + "，未跌破现金下限 " + mny2(a.floor) + "（既有授信下限口径）。此为推演值，非实测/非承诺。";
    elW.style.color = a.breach ? "var(--red)" : "";
  }
}
