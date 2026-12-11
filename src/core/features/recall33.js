"use strict";
/* ================= [M1] R33 · 批次召回演练（RECALL） =================
 * 谱系系统的实战应用：发起召回时按 TRACE 谱系 + SLOTS 实存两源定位该批次全部托盘——
 * 在库托（货位 taken 且 batchKey 命中）当刻置 slot.quar = 批次键：货架渲染变红牌、
 * oldestTakenSlot 恒跳过（FIFO 不可选）、AGV 出库永不取；随后 AGV 以 quar 任务逐托
 * 送到仓库北侧隔离垛位（RECALL.quar）封存。已发货托（谱系 trip 非空）生成「已流出」
 * 清单（托号/波次/车次）；在途托（已成托未入位未发货：暂存/交接/车载）列「在途」
 * 清单（不隔离货位——它们不在货位上；其去向在状态区如实列出，波次装车前须人工
 * 在交接位拦截——本演练口径如实标注，不假装系统能隔空扣住在途托）。
 * 成本 = 在库托 × recallLogisticsPerPallet + 已流出托 × 300 瓶 × recallCompPerBottle，
 * 进该产品台账 recall 字段（单列「召回损失」，ledgerCost 并入、利润同源扣减）；
 * 满意度走 satEvent("recall") 召回事件项（窗内拖累、滑出恢复）。同一时刻只许
 * 一批在召回中（active 唯一），解除（误召回）后：在库未转运的直接解隔、已封存的
 * 由 AGV 以 quarBack 任务逐托送回空货位恢复可出库状态。计时全走仿真分钟
 * （时间基准总表第 35 项）。重置 recallReset33 全清（货位 quar 标记随 initRackSlots 清）。 */
var RECALL = { active: null, events: [], quar: [], nextId: 1, selKey: null };
function recallEventOf(key){ for(var i = 0; i < RECALL.events.length; i++) if(RECALL.events[i].key === key) return RECALL.events[i]; return null; }
function recallSlotsOf(key){ return SLOTS.filter(function(s){ return s.taken && s.batchKey === key; }); }
function recallQuarFreeIdx(){
  var used = {};
  RECALL.quar.forEach(function(q){ used[q.qIdx] = (used[q.qIdx] || 0) + 1; });
  if(typeof D !== "undefined" && D.agvs) D.agvs.forEach(function(a){ if(a.task && a.task.type === "quar") used[a.task.qIdx] = (used[a.task.qIdx] || 0) + 1; });
  for(var i = 0; i < CONFIG.r33.quarPos.length; i++) if((used[i] || 0) < CONFIG.r33.quarPerPos) return i;
  return -1;
}
function recallClassify(key){
  var rec = TRACE.byKey[key]; if(!rec) return null;
  var slotSeqs = {};
  recallSlotsOf(key).forEach(function(s){ slotSeqs[s.seq] = s; });
  var inStock = [], shipped = [], transit = [];
  rec.pallets.forEach(function(p){
    if(p.trip != null) shipped.push(p);
    else if(slotSeqs[p.seq]) inStock.push(p);
    else transit.push(p);
  });
  return { rec: rec, inStock: inStock, shipped: shipped, transit: transit };
}
function recallLossFor(inStockN, shippedN){
  var C = CONFIG.r33;
  return inStockN * C.recallLogisticsPerPallet + shippedN * CONFIG.whBottlesPerCase * C.recallCompPerBottle;
}
function recallStart33(key){
  var cl = recallClassify(key);
  if(!cl) return { ok: false, err: "批次不存在或已被归档淘汰" };
  if(RECALL.active) return { ok: false, err: "已有一批召回进行中（批次 #" + RECALL.active.num + "），先解除再发起下一批" };
  if(recallEventOf(key)) return { ok: false, err: "该批次已发起过召回（演练口径：一批只召回一次）" };
  var rec = cl.rec, C = CONFIG.r33;
  cl.inStock.forEach(function(p){
    var s = recallSlotsOf(key).filter(function(x){ return x.seq === p.seq; })[0];
    if(s) s.quar = key;   /* 当刻隔离：FIFO 跳过、AGV 出库不取、货架红牌（rackDirty 下同帧重排） */
  });
  var loss = recallLossFor(cl.inStock.length, cl.shipped.length);
  ledger[rec.productId].recall = (ledger[rec.productId].recall || 0) + loss;
  var ev = { id: RECALL.nextId++, key: key, num: rec.num, productId: rec.productId, productName: rec.productName,
             startMin: S.simMin, releasedMin: null, status: "active",
             inStockSeqs: cl.inStock.map(function(p){ return p.seq; }),
             shipped: cl.shipped.map(function(p){ return { seq: p.seq, wave: p.wave, trip: p.trip }; }),
             transitSeqs: cl.transit.map(function(p){ return p.seq; }),
             loss: loss };
  RECALL.active = ev; RECALL.events.push(ev);
  satEvent("recall", function(){ SAT.recall24.push({ t: S.simMin, pts: C.recallSatPoints }); });
  LOGI.rackDirty = true; syncWhStock();
  log("🧫 批次召回已发起：「" + rec.productName + "」调配批次 #" + rec.num + "——在库 " + cl.inStock.length + " 托当刻隔离（FIFO 跳过、AGV 送隔离区封存中）· 已流出 " + cl.shipped.length + " 托（清单见抽屉「批次召回」）· 在途 " + cl.transit.length + " 托。召回损失 " + fmtMoney(loss) + " 已单列进「" + rec.productName + "」台账（物流 ¥" + C.recallLogisticsPerPallet + "/在库托 + 赔付 ¥" + C.recallCompPerBottle + "/流出瓶），满意度受召回事件拖累 −" + C.recallSatPoints + " 点（24 仿真小时窗）。", "bad");
  renderRecall33();
  if(TRACE.viewKey === key) renderGenealogy(key);
  return { ok: true, ev: ev };
}
function recallRelease33(){
  var ev = RECALL.active;
  if(!ev) return { ok: false, err: "当前没有进行中的召回" };
  var uniso = 0;
  SLOTS.forEach(function(s){ if(s.quar === ev.key){ s.quar = null; uniso++; } });
  var backN = 0;
  RECALL.quar.forEach(function(q){ if(q.pallet.batchKey === ev.key){ q.returning = true; q.rsv = false; backN++; } });
  ev.status = "released"; ev.releasedMin = S.simMin;
  RECALL.active = null;
  LOGI.rackDirty = true; syncWhStock();
  log("↩ 批次召回已解除（误召回）：「" + ev.productName + "」批次 #" + ev.num + "——在库隔离标记已撤 " + uniso + " 托（即刻恢复 FIFO 可出库）、隔离区封存 " + backN + " 托由 AGV 逐托送回货位。召回损失 " + fmtMoney(ev.loss) + " 已实际发生、不回滚（物流与赔付为沉没成本）；满意度拖累随 24 小时窗滑出恢复。", "good");
  renderRecall33();
  if(TRACE.viewKey === ev.key) renderGenealogy(ev.key);
  return { ok: true, uniso: uniso, backN: backN };
}
function recallReset33(){
  RECALL.active = null; RECALL.events = []; RECALL.quar = []; RECALL.nextId = 1; RECALL.selKey = null;
  SLOTS.forEach(function(s){ s.quar = null; });
  syncQuarVisual33();
}
/* 隔离垛可见性与 RECALL.quar 同源（哪号垛位叠了几托，画面就是几层） */
function syncQuarVisual33(){
  if(typeof D === "undefined" || !D.quarStacks) return;
  D.quarStacks.forEach(function(qs, i){
    var n = RECALL.quar.filter(function(q){ return q.qIdx === i; }).length;
    qs.layers.forEach(function(g, li){ g.visible = li < n; });
  });
}
/* 召回面板渲染（签名守卫：状态计数不变则不重建 DOM，保住下拉选择） */
var __recallSig33 = "";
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
function openRecallConfirm33(){
  var sel = $("recallSel33");
  var key = (sel && sel.value) || RECALL.selKey;
  if(!key){ log("批次召回：暂无可召回批次（需先有批次成托下线）。", "bad"); return; }
  RECALL.selKey = key;
  var cl = recallClassify(key); if(!cl) return;
  var loss = recallLossFor(cl.inStock.length, cl.shipped.length);
  $("recallBody").innerHTML = "将对「" + cl.rec.productName + "」调配批次 #" + cl.rec.num + " 发起召回，影响如下（确认后当刻生效）：<br>"
    + "· 在库 <b>" + cl.inStock.length + " 托</b>：立即隔离（FIFO 跳过、不可出库），AGV 逐托送隔离区封存，物流费 ¥" + CONFIG.r33.recallLogisticsPerPallet + "/托<br>"
    + "· 已流出 <b>" + cl.shipped.length + " 托</b>（" + (cl.shipped.length * CONFIG.whBottlesPerCase) + " 瓶）：生成流出清单并按 ¥" + CONFIG.r33.recallCompPerBottle + "/瓶赔付<br>"
    + "· 在途 <b>" + cl.transit.length + " 托</b>：列入待拦截清单（暂存/交接/车载）<br>"
    + "· 召回损失合计 <b>" + fmtMoney(loss) + "</b>，进「" + cl.rec.productName + "」台账单列并扣利润；满意度 −" + CONFIG.r33.recallSatPoints + " 点（24 仿真小时窗内拖累）<br>"
    + "· 全程写入生产日志、告警中心与日报；谱系卡挂「已召回」横幅。判定误召回可在抽屉解除（损失不回滚）。";
  $("recallModal").classList.add("show");
}
$("recallBtn33").addEventListener("click", openRecallConfirm33);
$("recallCancel").addEventListener("click", function(){ $("recallModal").classList.remove("show"); });
$("recallConfirm").addEventListener("click", function(){
  $("recallModal").classList.remove("show");
  var r = recallStart33(RECALL.selKey);
  if(!r.ok) log("批次召回未发起：" + r.err, "bad");
});
$("recallReleaseBtn33").addEventListener("click", function(){
  var r = recallRelease33();
  if(!r.ok) log("解除召回未执行：" + r.err, "bad");
});
$("recallSel33").addEventListener("change", function(){ RECALL.selKey = this.value; });
/* R33 分时电价调度提示（只提示不自动排程）：峰段时把可延后的高耗电事件
 * （CIP / 换产清洗·灭菌预热，电量均取台账事件口径 cipEvent/changeoverEvent）
 * 按「事件电量 × 峰谷价差」估算谷段执行可省金额，与台账同源。 */
function touHint33(){
  var tier = touTierAt(S.simMin), C = CONFIG.r33, U = CONFIG.utilities;
  var valleyPrice = U.power.pricePerKwh * C.touValleyMult;
  if(tier.key !== "peak") return "当前" + tier.name + " ¥" + tier.price.toFixed(3) + "/kWh（基准 ¥" + U.power.pricePerKwh.toFixed(2) + " × " + tier.mult + "）· 峰段 08–11 / 18–22 时（×" + C.touPeakMult + "）、谷段 00–06 时（×" + C.touValleyMult + "）；电费按发生时刻档位入账，碳排按电量算、与电价无关。";
  var dP = tier.price - valleyPrice;
  return "⚠ 当前峰段 ¥" + tier.price.toFixed(3) + "/kWh：下一次 CIP（" + U.cipEvent.powerKwh + " kWh · 台账事件口径）若可延后到谷段执行，约省 ¥" + (U.cipEvent.powerKwh * dP).toFixed(2) + "；换产清洗 / 灭菌预热（" + U.changeoverEvent.powerKwh + " kWh）同理约省 ¥" + (U.changeoverEvent.powerKwh * dP).toFixed(2) + "（事件电量 × 峰谷价差，只提示、不自动排程）。碳排按电量算，与电价无关。";
}
