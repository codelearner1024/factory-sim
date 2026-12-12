"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/recall33.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderRecall33(){
  var sel = $("recallSel33"), box = $("recallStatus33");
  if(!sel || !box) return;
  var quarInSlots = SLOTS.filter(function(s){ return s.taken && s.quar; }).length;
  var sig = TRACE.records.length + "|" + RECALL.events.length + "|" + (RECALL.active ? RECALL.active.key : "-") + "|" + RECALL.quar.length + "|" + quarInSlots + "|" + (RECALL.active ? RECALL.quar.filter(function(q){ return q.returning; }).length : 0);
  if(sig === __recallSig33) return;
  __recallSig33 = sig;
  var cur = RECALL.selKey;
  sel.innerHTML = TRACE.records.filter(function(r){ return r.pallets.length > 0; }).map(function(r){
    var cl = recallClassify(r.key), ev = recallEventOf(r.key);
    return '<option value="' + r.key + '"' + (r.key === cur ? " selected" : "") + (ev ? " disabled" : "") + '>' + r.productName + ' #' + r.num + ' · 成托 ' + r.pallets.length + ' 托（在库 ' + cl.inStock.length + ' · 已发 ' + cl.shipped.length + '）' + (ev ? (ev.status === "active" ? " · 召回中" : " · 已解除") : "") + '</option>';
  }).join("") || '<option value="">（暂无已成托批次）</option>';
  if(RECALL.active){
    var ev2 = RECALL.active, cl2 = recallClassify(ev2.key);
    var sealed = RECALL.quar.filter(function(q){ return q.pallet.batchKey === ev2.key; }).length;
    var shipRows = ev2.shipped.length ? ev2.shipped.map(function(p){ return "第 " + p.seq + " 托 → 第 " + p.wave + " 波次 · 第 " + p.trip + " 车次（" + CONFIG.whBottlesPerCase + " 瓶）"; }).join("<br>") : "无";
    box.innerHTML = '<div class="gene"><h4>🧫 召回进行中 · ' + ev2.productName + ' 批次 #' + ev2.num + '</h4>'
      + "发起时刻 " + fmtSimClock(ev2.startMin) + " · 在库隔离 " + ev2.inStockSeqs.length + " 托（已封存隔离区 " + sealed + " 托 · 仍在货架待转运 " + Math.max(0, ev2.inStockSeqs.length - sealed) + " 托）· 召回损失 " + fmtMoney(ev2.loss) + "（已进「" + ev2.productName + "」台账「召回损失」）<br>"
      + '<span class="sub">已流出清单（谱系同源）：<br>' + shipRows + "</span>"
      + (ev2.transitSeqs.length ? '<br><span class="sub">在途待拦截：第 ' + ev2.transitSeqs.join("、") + " 托（暂存/交接/车载，波次装车前须人工拦截）</span>" : "")
      + "</div>";
  } else if(RECALL.events.length){
    var last = RECALL.events[RECALL.events.length - 1];
    box.innerHTML = '<div class="qempty">最近一次召回：' + last.productName + ' 批次 #' + last.num + " · " + (last.status === "released" ? "已解除（误召回）" : last.status) + " · 在库隔离 " + last.inStockSeqs.length + " 托 · 已流出 " + last.shipped.length + " 托 · 损失 " + fmtMoney(last.loss) + " · 累计召回损失 " + fmtMoney(totalRecallLoss()) + "（台账同源）</div>";
  } else {
    box.innerHTML = '<div class="qempty">尚无召回事件 · 批次成托下线后可在此发起演练。</div>';
  }
}
