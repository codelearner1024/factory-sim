"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/raw-lots34.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderRawRecall34(){
  var sel = $("rawRecallSel34"), box = $("rawRecallStatus34");
  if(!sel || !box) return;
  rawLotInit34();
  var sig = RAWLOTS34.lots.length + "|" + RAWREC34.events.length + "|" + (RAWREC34.active ? RAWREC34.active.lot : "-") + "|" + Object.keys(RAWREC34.frozen).length + "|" + TRACE.records.length;
  if(sig === __rawRecallSig34) return;
  __rawRecallSig34 = sig;
  var cur = RAWREC34.selLot;
  sel.innerHTML = RAWLOTS34.lots.map(function(L){
    var aff = rawAffected34(L.lot);
    var used = aff.finished.length + aff.inproc.length;
    if(L.qty <= 0 && !used && !L.quar) return "";
    return '<option value="' + L.lot + '"' + (L.lot === cur ? " selected" : "") + (RAWREC34.active && RAWREC34.active.lot === L.lot ? " disabled" : "") + '>原料批 #' + L.lot + "（" + lotLabel34(L.lot) + "）· 罐存余 " + fmt(Math.round(L.qty)) + " 瓶当量 · 涉及批次 " + used + "（成品 " + aff.finished.length + " / 在制 " + aff.inproc.length + "）" + (L.supplier ? " · 供应商" + (L.supplier === "b" ? "乙" : "甲") : " · 未分供应商") + (L.quar ? " · 隔离中" : "") + "</option>";   /* R35：批账供应商标注 */
  }).join("") || '<option value="">（暂无原料批次）</option>';
  if(RAWREC34.active){
    var ev2 = RAWREC34.active;
    box.innerHTML = '<div class="gene"><h4>🧫 原料召回进行中 · 原料批 #' + ev2.lot + "（" + lotLabel34(ev2.lot) + "）</h4>"
      + "发起时刻 " + fmtSimClock(ev2.startMin) + " · 成品段 " + ev2.finishedKeys.length + " 批（损失 " + fmtMoney(ev2.lossFinished) + " · 台账「召回损失」）· 在制冻结 " + ev2.frozenKeys.length + " 批 · 罐存隔离 " + fmt(Math.round(ev2.tankQty)) + " 瓶当量 · 上游段损失 " + fmtMoney(ev2.lossUpstream) + "（台账「上游召回损失」）<br>"
      + '<span class="sub">成品段批次：' + (ev2.finishedDetail.map(function(d){ var r = TRACE.byKey[d.key]; return (r ? r.productName : d.key) + " #" + d.num + "（在库隔离 " + d.inStock + " · 已流出 " + d.shipped + "）"; }).join("；") || "无") + "<br>冻结在制批次：" + (ev2.frozenKeys.map(function(k){ var r = TRACE.byKey[k]; return r ? r.productName + " #" + r.num : k; }).join("；") || "无") + "</span></div>";
  } else if(RAWREC34.events.length){
    var last = RAWREC34.events[RAWREC34.events.length - 1];
    box.innerHTML = '<div class="qempty">最近一次原料召回：原料批 #' + last.lot + " · " + (last.status === "released" ? "已解除" : last.status) + " · 成品段 " + last.finishedKeys.length + " 批（" + fmtMoney(last.lossFinished) + "）· 冻结 " + last.frozenKeys.length + " 批 · 罐存隔离 " + fmt(Math.round(last.tankQty)) + " 瓶当量 · 上游段 " + fmtMoney(last.lossUpstream) + " · 累计上游段损失 " + fmtMoney(totalRawRecallLoss34()) + "（台账同源）</div>";
  } else {
    box.innerHTML = '<div class="qempty">尚无原料召回事件 · 罐车到场建批、批次出料归属后可在此发起上游召回。</div>';
  }
}
