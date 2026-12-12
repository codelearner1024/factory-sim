"use strict";
/* ================================================================
   [M5] UI 层 · 点选拾取 + 设备信息卡（信息卡是 UI 对内核的唯一写入口之一：
   停用产线改 Line.on、抢修走 repairStation/repairLine 并计费到账本）
   ================================================================ */
var raycaster = null, infoHover = false;
/* ================= [M5] R15 · 谱系卡渲染（抽屉「批次追溯」+ 托盘点选共用） =================
 * 节点全部读 TRACE 记录的事件字段，缺哪环如实写「尚未…」，不补造。 */
function geneNode(t, title, body){ return '<div class="gnode"><div class="gt">' + t + '</div><div class="gb"><b>' + title + '</b><br>' + body + '</div></div>'; }
function traceDestTxt(rec){
  var shipped = rec.pallets.filter(function(p){ return p.trip != null; });
  var inSlot = rec.pallets.filter(function(p){ return p.slotLabel && p.trip == null; });
  if(shipped.length) return "已发货 " + shipped.length + " 托（第 " + shipped[0].wave + " 波次 · 第 " + shipped[0].trip + " 车次）" + (inSlot.length ? "；另有 " + inSlot.length + " 托在库" : "");
  if(inSlot.length) return "在库 · " + inSlot.map(function(p){ return p.slotLabel; }).join("、");
  if(rec.pallets.length) return "已成托 " + rec.pallets.length + " 托 · 在下线暂存/交接途中";
  return rec.bottles > 0 ? "灌装中 · 尚未成托" : "调配/杀菌在制 · 尚未灌装";
}
function renderGenealogy(key){
  var box = $("traceResult"); if(!box) return;
  var rec = TRACE.byKey[key];
  if(!rec){ box.innerHTML = '<div class="qempty">未找到该批次的谱系（可能已超出归档保留 ' + CONFIG.r15.traceArchiveCap + ' 批，或批次号不存在）。</div>'; return; }
  TRACE.viewKey = key;
  var clk = function(m){ return fmtSimClock(m); };
  var ing = rec.ingredients.map(function(g){ return g.name + " " + fmt(g.amount) + " " + g.unit + "（" + g.from + "）"; }).join(" · ");
  var ster = rec.ster ? ("UHT 实测 " + rec.ster.tempC + "℃ / 保持 " + rec.ster.holdSec + "s（目标 " + rec.ster.targetTempC + "℃） · 预热 " + rec.ster.preheatC + "℃ → 冷却出口 " + rec.ster.coolOutC + "℃ · 均质 " + rec.ster.homogP1 + "/" + rec.ster.homogP2 + " bar")
                      : "尚未出料 · 灭菌参数待实测（目标 UHT " + sterProcOf({ id: rec.productId }).uhtTempC + "℃）";
  var fill = rec.fillStart !== null ? ((rec.lines.length ? rec.lines.join("、") : "灌装线") + " · " + clk(rec.fillStart) + " → " + clk(rec.fillEnd) + " · 本批良品 " + fmt(rec.bottles) + " 瓶") : "尚未灌装";
  var qc = rec.qc ? (rec.qc.result + " · " + clk(rec.qc.atMin) + "（本批累计被抽检 " + rec.qcCount + " 次）") : "尚未抽检到本批";
  var pal = rec.pallets.length ? rec.pallets.map(function(p){
      return "第 " + p.seq + " 托" + (p.trip != null ? " → 已随第 " + p.wave + " 波次 / 第 " + p.trip + " 车次发出" : p.slotLabel ? " → " + p.slotLabel : " → 暂存/在途");
    }).join("<br>") : "尚未码垛成托";
  var rcEv33 = (typeof RECALL !== "undefined") ? recallEventOf(key) : null;   /* R33：召回状态横幅（与 RECALL.events 同源） */
  var rcBanner33 = "";
  if(rcEv33){
    var rcQuarN33 = RECALL.quar.filter(function(q){ return q.pallet.batchKey === key; }).length;
    rcBanner33 = rcEv33.status === "active"
      ? '<div style="background:#d92c2c;color:#fff;border-radius:8px;padding:8px 12px;margin-bottom:10px;font-weight:700">🧫 本批次已召回（' + clk(rcEv33.startMin) + ' 发起）· 在库隔离 ' + rcEv33.inStockSeqs.length + ' 托（已封存隔离区 ' + rcQuarN33 + ' 托）· 已流出 ' + rcEv33.shipped.length + ' 托 · 召回损失 ' + fmtMoney(rcEv33.loss) + ' —— 隔离托不可出库，详抽屉「批次召回」</div>'
      : '<div style="background:#5b6470;color:#fff;border-radius:8px;padding:8px 12px;margin-bottom:10px;font-weight:700">↩ 本批次召回已解除（误召回 · ' + clk(rcEv33.releasedMin) + '）· 隔离托已恢复正常可出库 · 召回损失 ' + fmtMoney(rcEv33.loss) + ' 为沉没成本不回滚</div>';
  }
  var fzBanner34 = (typeof RAWREC34 !== "undefined" && rawFrozen34(key))
    ? '<div style="background:#b45309;color:#fff;border-radius:8px;padding:8px 12px;margin-bottom:10px;font-weight:700">🧊 本批次因原料批 #' + RAWREC34.frozen[key] + ' 召回冻结待检中（批次时钟挂起 · 无菌料不进灌装）——解除原料召回后按原状态续跑，详抽屉「原料批次召回」</div>' : "";   /* R34：冻结状态横幅（与 RAWREC34.frozen 同源） */
  box.innerHTML = rcBanner33 + fzBanner34 + '<div class="gene"><h4>' + rec.productName + ' · 调配批次 #' + rec.num + ' 谱系卡</h4>'
    + geneNode(clk(rec.bornMin), "调配开批 · " + rec.recipeName, "批量 " + fmt(rec.batchL) + " L/批 · 原料批次：" + rec.rawLot + '<br><span class="sub">原料批归属（R34 结构化 · 上游反查源）：' + ((rec.rawLotIds && rec.rawLotIds.length) ? rec.rawLotIds.map(function(l){ return "原料批 #" + l + "（" + lotLabel34(l) + "）"; }).join("、") : "—（出料定版后写入）") + '</span><br><span class="sub">' + ing + '</span>')
    + geneNode(rec.dischargeMin !== null ? clk(rec.dischargeMin) : "—", "灭菌（UHT）", ster)
    + geneNode(rec.fillStart !== null ? clk(rec.fillStart) : "—", "灌装", fill)
    + geneNode(rec.qc ? clk(rec.qc.atMin) : "—", "质检抽检", qc)
    + geneNode("—", "码垛成托 → 货位 → 去向", pal + '<br><span class="sub">当前去向：' + traceDestTxt(rec) + '</span>')
    + '</div>';
}
function openTrace(key){
  if(!key) return;
  openDrawer();
  renderGenealogy(key);
  var tr = $("traceResult"); if(tr && tr.scrollIntoView) tr.scrollIntoView({ block: "nearest" });
}
function renderTraceChips(){
  var el = $("traceChips"); if(!el) return;
  if(!TRACE.records.length){ el.innerHTML = ""; return; }
  el.innerHTML = TRACE.records.slice(-8).reverse().map(function(r){
    return '<button class="trace-chip" data-tkey="' + r.key + '">' + r.productName + ' #' + r.num + ' · ' + fmt(r.bottles) + ' 瓶</button>';
  }).join("");
}

/* ================= [M5] R76 · 批次全生命周期档案（BA76） =================
 * 落点 = 数据抽屉「批次追溯」区、谱系卡之后（追溯区）。ba76Archive 对单个
 * 批次只读汇算其全生命周期：字段全部直读源台账既有落账——TRACE 谱系
 * （开批/出料/灌装/抽检/托盘）、STER37 段账（入队/上链/完成/在链链号）、
 * SLOTS 实存（在库托 inAtMin → R65 口径当前库龄）；驻留/等待为两落账时
 * 刻之差（与 R73 dwell 同式）。源数据缺失的字段值为 null、渲染显「无落
 * 账」不编造：调配中间各段起止时刻、已完成灭菌段的链号、无菌罐罐号、
 * 逐托出库时刻、批次级归属订单（只有订单级 R68 FIFO 分摊、非逐批实测）。
 * 只读展示零副作用（探针指纹自证）；存档零新增字段。 */
var BA76 = { viewKey: null };
function ba76SegFor(key){
  var live = null, done = null;
  if(typeof STER37 !== "undefined"){
    STER37.segs.forEach(function(x){ if(x.key === key) live = x; });
    STER37.doneSegs.forEach(function(x){ if(x.key === key && !done) done = x; });
  }
  return { live: live, done: done, seg: live || done };
}
function ba76Archive(key){
  var rec = (typeof TRACE !== "undefined") ? TRACE.byKey[key] : null;
  if(!rec) return null;
  var p = prodById(rec.productId);
  var stages = p ? activeStages(p) : CONFIG.blendProcess.stages;
  var sg = ba76SegFor(key), seg = sg.seg;
  var dwell = (rec.dischargeMin != null && rec.fillEnd != null) ? Math.round((rec.fillEnd - rec.dischargeMin) * 10) / 10 : null;
  var wait = (seg && seg.bornMin != null && seg.startedMin != null) ? Math.round((seg.startedMin - seg.bornMin) * 10) / 10 : null;
  var pallets = rec.pallets.map(function(pl){
    var slot = null;
    SLOTS.forEach(function(sl){ if(sl.taken && sl.batchKey === key && sl.seq === pl.seq) slot = sl; });
    return { seq: pl.seq, slotLabel: pl.slotLabel, wave: pl.wave, trip: pl.trip,
             inAtMin: slot ? slot.inAtMin : null,
             ageMin: (slot && slot.inAtMin != null) ? Math.round((S.simMin - slot.inAtMin) * 10) / 10 : null };
  });
  var chain = [rec.bornMin, rec.dischargeMin, rec.fillStart, rec.fillEnd].filter(function(x){ return x != null; });
  var mono = true;
  for(var i = 1; i < chain.length; i++) if(chain[i] < chain[i - 1] - 1e-9) mono = false;
  if(seg){
    var sc = [seg.bornMin, seg.startedMin, seg.doneMin].filter(function(x){ return x != null; });
    for(var j = 1; j < sc.length; j++) if(sc[j] < sc[j - 1] - 1e-9) mono = false;
  }
  return { key: key, num: rec.num, productId: rec.productId, productName: rec.productName,
    recipeName: rec.recipeName, batchL: rec.batchL, bottles: Math.round(rec.bottles),
    rawLot: rec.rawLot, rawLotIds: (rec.rawLotIds || []).slice(),
    ingredients: rec.ingredients.map(function(g){ return { name: g.name, amount: g.amount, unit: g.unit, from: g.from }; }),
    bornMin: rec.bornMin, dischargeMin: rec.dischargeMin,
    stages: stages.map(function(st){ return { id: st.id, name: st.name, dur: stageDuration(st, p || product) }; }),
    ster: rec.ster ? { tempC: rec.ster.tempC, preheatC: rec.ster.preheatC, coolOutC: rec.ster.coolOutC, homogP1: rec.ster.homogP1, homogP2: rec.ster.homogP2, holdSec: rec.ster.holdSec, targetTempC: rec.ster.targetTempC } : null,
    seg: seg ? { bornMin: seg.bornMin, startedMin: seg.startedMin, doneMin: seg.doneMin,
                 chain: sg.live ? (seg.chain >= 0 ? seg.chain + 1 : null) : null, live: !!sg.live, waitMin: wait } : null,
    dwellMin: dwell, tankNo: null,
    fillStart: rec.fillStart, fillEnd: rec.fillEnd, lines: rec.lines.slice(),
    qc: rec.qc ? { result: rec.qc.result, atMin: rec.qc.atMin, sampleNo: rec.qc.sampleNo } : null, qcCount: rec.qcCount,
    pallets: pallets, monoOk: mono,
    fillBeforeDischarge: (rec.fillStart != null && rec.dischargeMin != null && rec.fillStart < rec.dischargeMin - 1e-9) };   /* R76 定案：开局无菌罐预存量在首批出料前已被灌装、产量按 STER_FEED 初始指针归属首批（R15/R36 既有归属口径），首批 fillStart 可早于 dischargeMin——归属与出料分属两条既有落账、非档案错误，渲染与探针按此口径双记 */
}
function ba76FindByNum(n){
  for(var i = TRACE.records.length - 1; i >= 0; i--) if(TRACE.records[i].num === n) return TRACE.records[i];
  return null;
}
function renderBa76(key){
  var box = $("ba76Result"); if(!box) return null;
  var a = ba76Archive(key);
  if(!a){ box.innerHTML = '<div class="qempty">未找到该批次的档案（可能已超出归档保留 ' + CONFIG.r15.traceArchiveCap + ' 批，或批次号不存在）。</div>'; BA76.viewKey = null; return null; }
  BA76.viewKey = key;
  var clk = function(m){ return m == null ? "无落账" : fmtSimClock(m); };
  var NA = '<span class="sub">无落账</span>';
  var stageRows = a.stages.map(function(st, i){
    var when = i === 0 ? ("起于开批 " + clk(a.bornMin)) : (i === a.stages.length - 1 ? ("终于出料 " + clk(a.dischargeMin)) : "起止时刻无落账");
    return (i + 1) + ". " + st.name + "（标称 " + st.dur + " 分 · " + when + "）";
  }).join("<br>");
  var segBody = a.seg
    ? ("入队 " + clk(a.seg.bornMin) + " → 上链 " + clk(a.seg.startedMin) + " → 完成 " + clk(a.seg.doneMin)
       + "<br>排队等待：" + (a.seg.waitMin == null ? "无落账（尚未上链）" : a.seg.waitMin + " 分（上链 − 入队，两落账之差）")
       + " · 灭菌链：" + (a.seg.chain != null ? ("链 " + a.seg.chain + (a.seg.live ? "（在链处理中）" : "")) : "无落账（已完成段的链号在段账收口时未留存）"))
    : "无落账（灭菌段账中无本批记录——尚未出料入队，或段账已滚动）";
  var sterBody = a.ster ? ("UHT 实测 " + a.ster.tempC + "℃ / 保持 " + a.ster.holdSec + "s（目标 " + a.ster.targetTempC + "℃） · 预热 " + a.ster.preheatC + "℃ → 冷却出口 " + a.ster.coolOutC + "℃ · 均质 " + a.ster.homogP1 + "/" + a.ster.homogP2 + " bar") : "无落账（尚未出料 · 灭菌参数待实测）";
  var dwellBody = "入罐（出料完成）" + clk(a.dischargeMin) + " → 出罐完成（灌装完成）" + clk(a.fillEnd)
    + "<br>驻留时长：" + (a.dwellMin == null ? "无落账（灌装尚未完成）" : a.dwellMin + " 分（R73 口径：fillEnd − dischargeMin）")
    + " · 罐号：" + NA + "（无菌罐按产品分区记账、未逐批落账；本批产品分区见罐组运营节）";
  var fillBody = a.fillStart != null
    ? ((a.lines.length ? a.lines.join("、") : "灌装线（线别无落账）") + " · " + clk(a.fillStart) + " → " + clk(a.fillEnd) + " · 本批良品 " + fmt(a.bottles) + " 瓶")
    : "无落账（尚未灌装）";
  var qcBody = a.qc ? (a.qc.result + " · " + clk(a.qc.atMin) + " · 抽检号 " + a.qc.sampleNo + "（本批累计被抽检 " + a.qcCount + " 次 · 实验室抽检/留样口径，谱系 12 字段之一）") : "无落账（尚未抽检到本批）";
  var palBody = a.pallets.length ? a.pallets.map(function(pl){
      var base = "第 " + pl.seq + " 托";
      if(pl.trip != null) return base + " → 已随第 " + pl.wave + " 波次 / 第 " + pl.trip + " 车次发出 · 出库时刻：" + NA + "（谱系只记波次/车次）";
      if(pl.slotLabel) return base + " → " + pl.slotLabel + (pl.inAtMin != null ? (" · 入库 " + clk(pl.inAtMin) + " · 当前库龄 " + pl.ageMin + " 分（R65 口径）") : " · 入库时刻无落账");
      return base + " → 暂存/在途（尚未入位）";
    }).join("<br>") : "无落账（尚未码垛成托）";
  box.innerHTML = '<div class="gene"><h4>' + a.productName + ' · 批次 #' + a.num + ' 全生命周期档案（R76）</h4>'
    + geneNode(clk(a.bornMin), "调配开批 · " + a.recipeName, "批量 " + fmt(a.batchL) + " L/批 · 原料批次：" + a.rawLot
        + '<br><span class="sub">原料批归属（R34 结构化）：' + (a.rawLotIds.length ? a.rawLotIds.map(function(l){ return "原料批 #" + l + "（" + lotLabel34(l) + "）"; }).join("、") : "—（出料定版后写入）") + '</span>')
    + geneNode("八段", "调配八段（工艺标称时长 · 谱系只在开批/出料落账）", stageRows)
    + geneNode(a.seg ? clk(a.seg.bornMin) : "—", "灭菌排队与处理（R37 段账）", segBody + '<br><span class="sub">灭菌参数实测：' + sterBody + '</span>')
    + geneNode(clk(a.dischargeMin), "无菌罐驻留（R73 口径）", dwellBody)
    + geneNode(a.fillStart != null ? clk(a.fillStart) : "—", "灌装", fillBody)
    + geneNode(a.qc ? clk(a.qc.atMin) : "—", "质检抽检", qcBody)
    + geneNode("—", "码垛成托 → 入库 → 出库", palBody
        + '<br><span class="sub">归属订单：无落账——订单归属只有订单级 R68 漏斗 FIFO 分摊口径（非逐单实测、更非逐批实测），不编造到批次。当前去向：' + traceDestTxt(TRACE.byKey[key]) + '</span>')
    + geneNode("✔", "时间线校验", "主链（开批 → 出料 → 灌装起 → 灌装止）与灭菌段链（入队 → 上链 → 完成）时刻单调非减：" + (a.monoOk ? "✔ 通过" : (a.fillBeforeDischarge ? "✘ 仅灌装起早于出料——开局无菌罐预存量在本批出料前已被灌装、产量按 STER_FEED 初始指针归属本批（开局认领口径 · R36），归属落账与出料落账分属两条既有记录、非档案汇算错误（探针 monoInfo 双记）" : "✘ 存在逆序（见各段时刻）")))
    + '</div>';
  return a;
}
function ba76OpenByNum(n){
  var rec = ba76FindByNum(n);
  if(rec) return renderBa76(rec.key);
  var box = $("ba76Result");
  if(box) box.innerHTML = '<div class="qempty">未找到批次 ' + n + ' 的档案（尚无此批次，或已超出归档保留 ' + CONFIG.r15.traceArchiveCap + ' 批）。</div>';
  BA76.viewKey = null;
  return null;
}
function renderBa76Chips(){
  var el = $("ba76Chips"); if(!el) return;
  if(!TRACE.records.length){ el.innerHTML = ""; return; }
  el.innerHTML = TRACE.records.slice(-8).reverse().map(function(r){
    return '<button class="trace-chip" data-bkey76="' + r.key + '">' + r.productName + ' #' + r.num + ' · 档案</button>';
  }).join("");
}

var palRay = null;
function pickAt(cx, cy){
  if(!raycaster){ raycaster = new THREE.Raycaster(); raycaster.layers.set(1); }   /* R7：只测 1 号图层的点选盒（与 hitbox 的 layers.set(1) 配对） */
  var mouse = new THREE.Vector2((cx/innerWidth)*2-1, -(cy/innerHeight)*2+1);
  /* R15：货架托盘（InstancedMesh）优先拾取——实例序经 D.whRenderSlots 反查货位，点中即出该托谱系摘要 */
  if(typeof D !== "undefined" && D.whCases && D.whRenderSlots && D.whRenderSlots.length){
    if(!palRay) palRay = new THREE.Raycaster();
    palRay.setFromCamera(mouse, camera);
    var ph15 = palRay.intersectObject(D.whCases, false);
    if(ph15.length && ph15[0].instanceId != null && D.whRenderSlots[ph15[0].instanceId]){
      S.selected = { kind: "slot", slot: D.whRenderSlots[ph15[0].instanceId] };
      renderInfo();
      return true;   /* R96 面板关闭修复：pickAt 返回是否命中，供点外关闭判定（命中=切换面板不关） */
    }
  }
  if(typeof doorPick45 === "function" && doorPick45(mouse)) return true;   /* R96 面板关闭修复：同上 */   /* R45：可开合门扇优先拾取（命中即开合） */
  raycaster.setFromCamera(mouse, camera);
  var hits = raycaster.intersectObjects(clickables, false);
  if(hits.length){
    var btHit = null;
    for(var hi=0; hi<hits.length; hi++){ if(hits[hi].object.userData.sel && hits[hi].object.userData.sel.kind === "blendTank"){ btHit = hits[hi]; break; } }
    S.selected = (btHit || hits[0]).object.userData.sel;
    renderInfo();
    return true;   /* R96 面板关闭修复：同上 */
  }
  return false;
}
function repairStation(st){
  if(st.faultLeft>0){ st.faultLeft=0; faultCleared(st); S.fixedCost+=CONFIG.repairFee; curL().fixedCost+=CONFIG.repairFee; log("维修队抢修完成：「"+st.name+"」恢复运行（维修费 ¥"+CONFIG.repairFee+" 已计入当前产品成本）。","good"); }   /* R12：抢修同样记 MTTR */
  else if(st.id==="sterilize" && st.cipLeft>0){ st.cipLeft=0; log("杀菌机清洗提前结束并完成验证，恢复生产。"); }
  renderAll();
}
function repairLine(l){
  if(l.faultLeft>0){ l.faultLeft=0; faultCleared(l); S.fixedCost+=CONFIG.repairFee; curL().fixedCost+=CONFIG.repairFee; log("维修队抢修完成：「"+l.name+"」灌装机恢复运行（维修费 ¥"+CONFIG.repairFee+" 已计入当前产品成本）。","good"); }   /* R12：抢修同样记 MTTR */
  renderAll();
}
function rowHtml(l, v){ return '<div class="row"><span>'+l+'</span><b>'+v+'</b></div>'; }
function renderInfo(){
  if(typeof linkSyncFromSel44 === "function") linkSyncFromSel44();   /* R44：2D↔3D 反向联动——联动目录对应行滚动定位高亮 */
  var card = $("infoCard");
  var sel = S.selected;
  if(!sel){ card.classList.remove("show"); return; }
  var btns = "";
  if(sel.kind === "blendTank"){
    /* 调配批次卡：点中主调配罐/任一来源罐时出现。数字只在这里与数据抽屉出现，主界面不堆表。 */
    var roleNames = { water:"水处理缓冲罐", conc:"浓缩液罐", syrup:"糖浆暂存罐", main:"主调配罐", sugar:"溶糖罐（"+CONFIG.blendProcess.sugarTempC+"℃热水溶糖）", buffer:"待杀菌缓冲罐" };
    var bst = curBlendStage(), bl2 = curStageList(), rc = recipeOf(product);
    $("infoTitle").textContent = (roleNames[sel.role] || "调配罐") + " · 调配批次卡";
    $("infoStatus").textContent = "● 批次 #"+BP.batch+" · 第 "+(Math.min(BP.idx, bl2.length-1)+1)+"/"+bl2.length+" 步 · "+bst.name + (S.running ? "" : "（已暂停，开工后推进）");
    $("infoStatus").style.color = STATUS_COLORS.run;
    var rows2 = rowHtml("当前产品配方", rc.name) + rowHtml("批量", fmt(rc.batchL)+" L/批");
    rc.ingredients.forEach(function(ing){
      rows2 += rowHtml(ing.name+"（"+ing.from+"）", fmt(ing.amount)+" "+ing.unit+" · "+ingredientStatus(ing));
    });
    rows2 += rowHtml("批次口径", "工艺时钟 · 与产量解耦（无料推进时批次也会走，批次号前进不代表有成品下线）");
    rows2 += rowHtml("搅拌剩余", bst.id === "mix" ? Math.ceil(BP.left)+" 分（共 "+rc.mixMinutes+" 分）" : rc.mixMinutes+" 分（搅拌阶段）");
    rows2 += rowHtml("当前开启阀门", bst.source ? BLEND_VALVES[bst.source]+"（"+bst.name+"）" : "无 · 搅拌/取样中");
    var sbi2 = sterBatchInfo();
    rows2 += rowHtml("杀菌链在制批次", "#"+sbi2.num+" · "+sbi2.productName+" · 无菌库存 "+fmt(ASEPTIC.stock)+" 瓶");
    rows2 += rowHtml("管路图例", "蓝=水 · 琥珀=糖浆 · 橙=浓缩液 · 紫=小料 · 成品色=出料");
    $("infoRows").innerHTML = rows2;
    $("infoBtns").innerHTML = "";
    card.classList.add("show");
    return;
  }
  if(sel.kind === "aseptic"){
    var ast = stations[2];
    var astt = stationStatus(ast);
    var aproc = sterProcOf(product);
    var abatch = sterBatchInfo();
    $("infoTitle").textContent = "无菌罐区 · 杀菌 UHT";
    $("infoStatus").textContent = "● " + astt.txt;
    $("infoStatus").style.color = STATUS_COLORS[astt.key];
    $("infoRows").innerHTML =
      rowHtml("正在处理批次", "#"+abatch.num+" · "+abatch.productName+"（"+abatch.phase+"）") +
      rowHtml("工艺链", "调配→预热→均质→杀菌→冷却→无菌罐→灌装") +
      rowHtml("UHT 杀菌参数", Math.round(STER_DYN.tempC)+"℃ / 保持 "+aproc.holdSec+"s（目标 "+aproc.uhtTempC+"℃ · "+product.name+"）") +
      rowHtml("预热 / 冷却出口", Math.round(STER_DYN.preheatC)+"℃ → "+Math.round(STER_DYN.coolOutC)+"℃（目标 "+aproc.preheatC+"℃ → "+aproc.coolOutC+"℃）") +
      rowHtml("均质压力（一/二级）", Math.round(STER_DYN.homogP1)+" / "+Math.round(STER_DYN.homogP2)+" bar（目标 "+aproc.homogP1+" / "+aproc.homogP2+" bar）") +
      rowHtml("无菌罐库存", fmt(ASEPTIC.stock)+" / "+fmt(CONFIG.asepticStockCap)+" 瓶（"+Math.round(asepticFrac()*100)+"% · "+CONFIG.asepticCount+" 台 × "+CONFIG.asepticCapacityM3+" m³）") +
    rowHtml("按产品分区（R36）", PRODUCTS.map(function(p){ return p.name+" "+fmt(asepticOf36(p.id))+" 瓶"; }).join(" · ")+"（杀菌产出只进当前上游产品分区；每条线只抽自己产品的分区）") +
      rowHtml("无菌供料", ASEPTIC.stock<=0.5 ? "已空 · 灌装待料中" : (ASEPTIC.lastFeed>0.05 ? "供料中 · "+fmt(ASEPTIC.lastFeed/Math.max(0.01, ASEPTIC.lastDt))+" 瓶/分" : "待命 · 有库存")) +
      rowHtml("杀菌队列", fmt(ast.queue)+" 瓶") +
      rowHtml("杀菌产能", fmt(ast.rateFn() * aproc.flowFactor)+" 瓶/分（额定 × 流量系数 "+aproc.flowFactor+"）") +
      rowHtml("CIP 状态", ast.cipLeft>0 ? "清洗中 · 约 "+Math.ceil(ast.cipLeft)+" 分" : "待命") +
      rowHtml("累计出料（灭菌→无菌罐）", fmt(ast.done)+" 瓶") +
      rowHtml("健康度（预测维护）", (function(){ var he = healthOf(ast); return he ? Math.round(he.health) + " · " + healthStateTxt(he.health) + (he.health <= CONFIG.r15.warnThreshold ? "（已预警，建议保养）" : "") : "—"; })());   /* R15 */
    btns = (ast.faultLeft>0 || ast.cipLeft>0) ? '<button class="btn" id="infoRepairSt">⚡ 抢修 / 结束清洗（¥'+CONFIG.repairFee+'）</button>' : "";
    $("infoBtns").innerHTML = btns;
    var arb = $("infoRepairSt");
    if(arb) arb.addEventListener("click", function(){ repairStation(ast); });
    card.classList.add("show");
    return;
  }
  if(sel.kind === "line"){
    var l = lines[sel.idx];
    var st = lineStatus(l);
    $("infoTitle").textContent = l.name + "（整线）";
    $("infoStatus").textContent = "● " + st.txt;
    $("infoStatus").style.color = STATUS_COLORS[st.key];
    $("infoRows").innerHTML =
      rowHtml("灌装机规格", "旋转一体机 · "+CONFIG.fillerHeads+" 头 · 转盘 Ø"+(CONFIG.fillerRadius*2).toFixed(1)+" m") +
      rowHtml("前/后道", "冲瓶转盘 → 灌装 → 封盖转塔 → 贴标 → 检重剔除") +
      rowHtml("本线产品（R36）", lineProd36(l).name + ((l.coLeft||0) > 0 ? "（换型中 → " + (lineProd36({pid:l.coTo}).name || "") + "）" : "") + " · 只抽本产品无菌分区") +
      rowHtml("无菌供料", asepticOf36(l.pid)<=0.5 ? "「"+lineProd36(l).name+"」分区已空 · 等料" : lineStatus(l).key===STATUS.RUNNING ? "供料阀开 · 泵运行 · 本产品分区 "+fmt(asepticOf36(l.pid))+" 瓶" : "供料阀关 · 本产品分区 "+fmt(asepticOf36(l.pid))+" 瓶") +
      rowHtml("灌装速度", fmt(l.fillRate())+" 瓶/分") +
      rowHtml("灌装队列", fmt(l.queue)+" 瓶") +
      rowHtml("封盖贴标队列", fmt(l.capQ)+" 瓶") +
      rowHtml("本线累计产出", fmt(l.done)+" 瓶") +
      rowHtml("故障次数", l.faults+" 次") +
      rowHtml("健康度（预测维护）", (function(){ var he = healthOf(l); return he ? Math.round(he.health) + " · " + healthStateTxt(he.health) + (he.health <= CONFIG.r15.warnThreshold ? "（已预警，建议保养）" : "") : "—"; })());   /* R15 */
    btns = '<button class="btn" id="infoLineToggle">' + (l.on ? "⏸ 停用此线" : "▶ 启用此线") + '</button>';
    PRODUCTS.forEach(function(p){ if(p.id !== l.pid && p.id !== l.coTo) btns += '<button class="btn" data-lineprod36="' + p.id + '">🔀 本线改产「' + p.name + '」</button>'; });   /* R36：信息卡内直接给本线换产品（只停本线） */
    if(l.faultLeft>0) btns += '<button class="btn" id="infoRepair" style="border-color:var(--red);color:var(--red)">🔧 立即抢修 ¥'+fmt(CONFIG.repairFee)+'</button>';
    else if((l.maintLeft||0)<=0) btns += '<button class="btn" id="infoMaintLine">🛠 预防保养（停机 '+CONFIG.r15.maintMinutes+' 分 · ¥'+fmt(CONFIG.r15.maintCost)+'）</button>';   /* R15 */
    $("infoBtns").innerHTML = btns;
    var tg = $("infoLineToggle");
    if(tg) tg.addEventListener("click", function(){ l.on = !l.on; log(l.on ? "「"+l.name+"」已启用。" : "「"+l.name+"」已停用，在线产线减少。"); refreshLineUI(); renderAll(); });
    document.querySelectorAll("[data-lineprod36]").forEach(function(b36){ b36.addEventListener("click", function(){ var np36 = prodById(b36.getAttribute("data-lineprod36")); if(np36 && setLineProduct36(l, np36)) renderInfo(); }); });   /* R36 */
    var rp = $("infoRepair");
    if(rp) rp.addEventListener("click", function(){ repairLine(l); });
    var ml15 = $("infoMaintLine");
    if(ml15) ml15.addEventListener("click", function(){ startMaintenance(l); });   /* R15 */
  } else if(sel.kind === "st"){
    var s2 = stations.find(function(x){ return x.id===sel.id; });
    var stt = stationStatus(s2);
    $("infoTitle").textContent = s2.name + " · " + s2.en;
    $("infoStatus").textContent = "● " + stt.txt;
    $("infoStatus").style.color = STATUS_COLORS[stt.key];
    var rows = rowHtml("额定速度", fmt(s2.rateFn())+" 瓶/分") +
      rowHtml("队列等待", s2.id==="supply" ? "原料充足" : fmt(s2.queue)+" 瓶") +
      rowHtml(s2.id==="blend" ? "累计出料（调配→灭菌）" : s2.id==="sterilize" ? "累计出料（灭菌→无菌罐）" : "累计处理", fmt(s2.done)+" 瓶") +
      rowHtml("停机次数", s2.faults+" 次") +
      rowHtml("健康度（预测维护）", (function(){ var he = healthOf(s2); return he ? Math.round(he.health) + " · " + healthStateTxt(he.health) + (he.health <= CONFIG.r15.warnThreshold ? "（已预警，建议保养）" : "") : "—"; })());   /* R15 */
    if(s2.id==="sterilize"){
      var sproc = sterProcOf(product); var sbatch = sterBatchInfo();
      rows += rowHtml("正在处理批次", "#"+sbatch.num+" · "+sbatch.productName);
      rows += rowHtml("UHT 参数", Math.round(STER_DYN.tempC)+"℃ / "+sproc.holdSec+"s（目标 "+sproc.uhtTempC+"℃）");
      rows += rowHtml("均质压力", Math.round(STER_DYN.homogP1)+" / "+Math.round(STER_DYN.homogP2)+" bar");
      rows += rowHtml("无菌罐库存", fmt(ASEPTIC.stock)+" 瓶（"+Math.round(asepticFrac()*100)+"%）");
      rows += rowHtml("CIP 清洗", S.cipOn ? "已开启（每 "+CONFIG.cipIntervalMinutes+" 分钟清洗 "+CONFIG.cipDurationMinutes+" 分钟）" : "未开启");
      rows += rowHtml("灭菌链（R37）", sterChainTxt37());
      rows += rowHtml("灭菌队列（R37）", sterQueueTxt37());
      rows += rowHtml("双线断供预测（R37）", lines.map(function(l){ var e37 = lineEta37(l); return l.name + "「" + lineProd36(l).name + "」分区 " + fmt(asepticOf36(l.pid)) + " 瓶 · " + (asepticOf36(l.pid) <= 1 ? "已断供" : e37 === Infinity ? "未在消耗" : "约 " + (Math.round(e37 * 10) / 10) + " 分后断供"); }).join("；"));
    }
    if(s2.id==="blend"){ rows += rowHtml("调配罐", S.tanks+" 台启用"); rows += rowHtml("当前批次", "#"+BP.batch+" · "+curBlendStage().name+"（工艺时钟 · 与产量解耦：无料推进时批次也会走，不代表有成品下线 · 点任一调配罐看批次卡）"); }
    if(s2.id==="supply"){
      rows += rowHtml("原料罐区液位", Math.round(RAW.level*100)+"%（低位阈值 "+Math.round(CONFIG.r2.rawRefillThreshold*100)+"%）");
      rows += rowHtml("罐车补料", RAW.tanker==="unloading" ? "卸料中 · 余 "+Math.ceil(RAW.tankerLeft)+" 分（泵台灯亮）" : RAW.tanker==="departed" ? "罐车离场中" : "待命 · 累计到场 "+RAW.arrivals+" 次");
      rows += rowHtml("水处理联动", UTIL.roRunning ? "RO 产水中 · 软水 "+Math.round(UTIL.softWaterLevel*100)+"%" : "RO 待机 · 软水 "+Math.round(UTIL.softWaterLevel*100)+"%");
    }
    $("infoRows").innerHTML = rows;
    if(s2.faultLeft>0 || (s2.id==="sterilize" && s2.cipLeft>0)){
      $("infoBtns").innerHTML = '<button class="btn" id="infoRepair" style="border-color:var(--red);color:var(--red)">🔧 立即维修 / 疏通</button>';
      $("infoRepair").addEventListener("click", function(){ repairStation(s2); });
    } else if((s2.maintLeft||0)<=0){
      $("infoBtns").innerHTML = '<button class="btn" id="infoMaintSt">🛠 预防保养（停机 '+CONFIG.r15.maintMinutes+' 分 · ¥'+fmt(CONFIG.r15.maintCost)+'）</button>';   /* R15 */
      $("infoMaintSt").addEventListener("click", function(){ startMaintenance(s2); });
    } else $("infoBtns").innerHTML = "";
  } else if(sel.kind === "palletizer"){
    var pst = palletizerState();
    $("infoTitle").textContent = "自动码垛机 · 龙门整层码垛";
    $("infoStatus").textContent = "● " + palletizerText();
    $("infoStatus").style.color = pst === "working" ? STATUS_COLORS.run : pst === "idle" ? STATUS_COLORS.idle : STATUS_COLORS.starved;
    $("infoRows").innerHTML =
      rowHtml("额定速率", CONFIG.r14.rateCasesPerMin + " 箱/分（= " + fmt(CONFIG.r14.rateCasesPerMin * CONFIG.r14.bottlesPerCase) + " 瓶/分）") +
      rowHtml("运力对齐", CONFIG.lineCount + " 线包装下线峰值 " + Math.round(CONFIG.lineCount * CONFIG.packRate / CONFIG.r14.bottlesPerCase) + " 箱/分 · 运力比 " + (CONFIG.r14.rateCasesPerMin / (CONFIG.lineCount * CONFIG.packRate / CONFIG.r14.bottlesPerCase)).toFixed(2)) +
      rowHtml("高速化改造（R24）", PALUP.done ? "已改造（额定 " + CONFIG.r14.rateCasesPerMin + " 箱/分）" : PALUP.building ? "施工中 · 剩 " + Math.ceil(PALUP.building.leftMin) + " 仿真分钟（停机中）" : "未改造 · 调度台可投资（¥" + fmt(CONFIG.r24.palletUpgrade.costYuan) + " → " + CONFIG.r24.palletUpgrade.rateAfter + " 箱/分）") +
      rowHtml("托盘规格", CONFIG.r14.casesPerLayer + " 箱/层 × " + CONFIG.r14.layersPerPallet + " 层 = " + palletCasesPerPallet() + " 箱/托 · " + CONFIG.r14.bottlesPerCase + " 瓶/箱 = " + fmt(palletCasesPerPallet() * CONFIG.r14.bottlesPerCase) + " 瓶/托（与仓库折托口径一致）") +
      rowHtml("当前托盘", "第 " + Math.min(Math.floor(PAL.curCases / CONFIG.r14.casesPerLayer) + 1, CONFIG.r14.layersPerPallet) + " 层 · " + PAL.curCases + " / " + palletCasesPerPallet() + " 箱") +
      rowHtml("待码队列", PAL.caseQueue + " 箱（进料缓冲上限 " + CONFIG.r14.caseBufferCap + " 箱 · 实际速率 " + Math.round(PAL.rateNow) + " 箱/分 · 画面绘制 " + PAL.segVis.queueDrawn + " 箱）") +
      rowHtml("瓶账（未成箱）", Math.floor(PAL.bottleBank) + " 瓶 ≈ " + PAL.segVis.bankCases + " 箱（缓冲架蓝灰箱绘制 " + PAL.segVis.bankDrawn + " · 峰值 " + Math.floor(PAL.bankPeak) + " 瓶）") +
      rowHtml("满托等待", "累计 " + PAL.fullCount + " 次 · 共 " + Math.round(PAL.fullWaitMin) + " 仿真分钟（暂存钉满时出库车解除限流增援入库）") +
      rowHtml("累计完成", PAL.completed + " 托（满托滑到下线暂存位 → 入库 AGV 叉走上架）");
    $("infoBtns").innerHTML = "";
  } else if(sel.kind === "slot"){
    /* R15：点中货架任意一托 → 该托谱系摘要（完整谱系在抽屉「批次追溯」） */
    var sl15 = sel.slot;
    var rec15 = sl15.batchKey ? TRACE.byKey[sl15.batchKey] : null;
    $("infoTitle").textContent = slotLabel(sl15) + " · 第 " + sl15.seq + " 托";
    $("infoStatus").textContent = "● " + prodNameOf(sl15.productId) + " · 已上架在库";
    $("infoStatus").style.color = STATUS_COLORS.run;
    var srows = rowHtml("产品", prodNameOf(sl15.productId)) + rowHtml("入库序号（FIFO）", "第 " + sl15.seq + " 托（越小越早，出库先取）");
    var ageD20 = slotAgeDays(sl15);   /* R20：本托库龄（与抽屉库龄区同源） */
    if(ageD20 !== null){
      var life20 = CONFIG.r20.age.shelfLifeDays[sl15.productId] || 180, f20b = ageD20 / life20;
      srows += rowHtml("库龄（R20）", ageD20.toFixed(1) + " 天 / 保质期 " + life20 + " 天（已耗 " + Math.round(f20b * 100) + "%）" + (f20b >= CONFIG.r20.age.staleFrac ? " · 🔴 滞销预警" : f20b >= CONFIG.r20.age.warnFrac ? " · 🟠 临期预警" : ""));
    }
    if(rec15){
      srows += rowHtml("所属批次", rec15.productName + " · 调配批次 #" + rec15.num)
        + rowHtml("本批良品产量", fmt(rec15.bottles) + " 瓶")
        + rowHtml("抽检", rec15.qc ? rec15.qc.result : "尚未抽检到本批")
        + rowHtml("当前去向", traceDestTxt(rec15));
    } else {
      srows += rowHtml("所属批次", "期初库存（建账前入库，无谱系记录）");
    }
    $("infoRows").innerHTML = srows;
    $("infoBtns").innerHTML = rec15 ? '<button class="btn" id="infoTraceSlot">🔍 查看本批完整谱系</button>' : "";
    var its15 = $("infoTraceSlot");
    if(its15) its15.addEventListener("click", function(){ openTrace(rec15.key); });
  } else if(sel.kind === "zone" && sel.id === "warehouse"){
    $("infoTitle").textContent = "成品立体仓库";
    $("infoStatus").textContent = "● 高位货架存储区";
    $("infoStatus").style.color = STATUS_COLORS.run;
    $("infoRows").innerHTML =
      rowHtml("货架", (3 + EXP.done) + " 排 × 3 层 · 共 " + SLOTS.length + " 个货位" + (EXP.building ? "（+" + CONFIG.r20.slotsPerRack + " 位施工中）" : "") + " · 扩容 " + EXP.done + " / " + CONFIG.r20.expand.maxExpansions + " 次（调度台「仓库扩容投资」）") +
      rowHtml("最老在库库龄（R20）", ageOldestText()) +
      rowHtml("分拣复核", "复核工位 + 扫码拱门（货架西侧）") +
      rowHtml("缠绕", "托盘缠绕膜机（出库前缠膜）") +
      rowHtml("已存托盘", fmt(WH.stockCases)+" 托（逐货位实存 · 色深 = 批次老）") +
      rowHtml("累计入库 / 出库", fmt(WH.inCases)+" 托 / "+fmt(WH.outCases)+" 托") +
      rowHtml("码垛机", palletizerText()) +
      rowHtml("下线暂存", LOGI.stage.length+" 托待 AGV 取走（暂存位 "+CONFIG.r9.stagePos.length+" 个，满了满托停在码垛位等待）") +
      rowHtml("已发车次", SHIP.trips+" 车"+(SHIP.active ? " · 正在装车 "+Math.floor(SHIP.loadCases)+"/"+SHIP.targetCases+" 箱" : "")) +
      rowHtml("全厂累计成品", fmt(S.finished)+" 瓶") +
      rowHtml("搬运", "室内只走无人托盘车（"+CONFIG.r8.agvCount+" 台任务制：下线暂存位取托 → 逐货位上架；出库按 FIFO 取最早批次 → 交接位），叉车不进仓库") +
      rowHtml("批次追溯", "点任意一托看谱系，或用下方按钮查最早/最新一批");
    (function(){
      var taken15 = SLOTS.filter(function(s){ return s.taken && s.batchKey; }).sort(function(a, b){ return a.seq - b.seq; });
      var stage15 = LOGI.stage.filter(function(p){ return p.batchKey; });
      var b = "";
      if(taken15.length) b += '<button class="btn" id="infoTraceOld">🔍 最早批次谱系（第 ' + taken15[0].seq + ' 托）</button>';
      if(stage15.length) b += '<button class="btn" id="infoTraceNew">🔍 最新成托谱系（第 ' + stage15[stage15.length-1].seq + ' 托）</button>';
      $("infoBtns").innerHTML = b;
      var bo = $("infoTraceOld"); if(bo) bo.addEventListener("click", function(){ openTrace(taken15[0].batchKey); });
      var bn2 = $("infoTraceNew"); if(bn2) bn2.addEventListener("click", function(){ openTrace(stage15[stage15.length-1].batchKey); });
    })();
  } else if(sel.kind === "zone" && sel.id === "dock"){
    var tstat = dockStatusText();
    $("infoTitle").textContent = "装卸月台";
    $("infoStatus").textContent = "● " + tstat;
    $("infoStatus").style.color = STATUS_COLORS.run;
    $("infoRows").innerHTML =
      rowHtml("月台位", "3 个（2 台常驻装货 + 1 台波次循环 · 车距 30 · 68 号位带伸缩装车带）") +
      rowHtml("当前状态", tstat) +
      rowHtml("交接位", CONFIG.r8.handoverSlots.length+" 个垛位（月台内侧）· AGV 从北侧放货、叉车从台面侧取货，两车不进对方区域") +
      rowHtml("叉车分工", "只在月台台面 + 东侧外场装车/待命，不进生产车间与仓库（室内托盘运输全归无人托盘车）") +
      rowHtml("发货波次", "订单每推进 "+fmt(CONFIG.r2.shipWaveOrderStep)+" 瓶形成一波 · 每车 "+CONFIG.r2.shipTruckCases+" 箱") +
      rowHtml("累计发运", SHIP.trips+" 车 · "+fmt(WH.outCases)+" 箱（库存 "+fmt(WH.stockCases)+" 箱）") +
      rowHtml("全厂累计成品", fmt(S.finished)+" 瓶");
    $("infoBtns").innerHTML = "";
  } else if(sel.kind === "zone" && sel.id === "cip"){
    /* CIP 站状态完全派生自内核：杀菌工位 cipLeft / 换型状态机 / CIP 开关，本卡不持有状态 */
    var ster2 = stations[2];
    var cipActive = ster2.cipLeft>0 || !!S.changeover;
    $("infoTitle").textContent = "CIP 清洗站 · 就地清洗";
    $("infoStatus").textContent = "● " + (ster2.cipLeft>0 ? "清洗进行中 · 剩余 "+Math.ceil(ster2.cipLeft)+" 分" : S.changeover ? "换型清洗中（全线清线 CIP）" : S.cipOn ? "待命 · 定时清洗已开启" : "待命 · 定时清洗未开启");
    $("infoStatus").style.color = STATUS_COLORS[cipActive ? STATUS.RUNNING : STATUS.IDLE];
    $("infoRows").innerHTML =
      rowHtml("罐组", "酸罐 / 碱罐 / 热水罐 ×1") +
      rowHtml("泵组", "3 台卫生泵 · "+(cipActive ? "运行中" : "待机")) +
      rowHtml("供液去向", "调配罐群 / UHT 杀菌机") +
      rowHtml("清洗周期", S.cipOn ? "每 "+CONFIG.cipIntervalMinutes+" 分钟 · "+CONFIG.cipDurationMinutes+" 分钟/次" : "未开启（调度台可开）");
    $("infoBtns").innerHTML = "";
  } else if(sel.kind === "zone" && sel.id === "water"){
    $("infoTitle").textContent = "水处理区 · 公用工程";
    $("infoStatus").textContent = "● 工艺用水制备中";
    $("infoStatus").style.color = STATUS_COLORS.run;
    $("infoRows").innerHTML =
      rowHtml("流程", "原水罐 → 砂/碳过滤 → RO 反渗透 → 软水罐") +
      rowHtml("RO 状态", UTIL.roRunning ? "产水中（软水位不满或调配进水）" : "待机（软水位充足）") +
      rowHtml("原水罐液位", Math.round(UTIL.rawWaterLevel*100)+"%（RO 产水消耗）") +
      rowHtml("软水罐液位", Math.round(UTIL.softWaterLevel*100)+"%（调配进水/定容消耗）") +
      rowHtml("产水去向", "调配用水 / CIP 热水 / 锅炉补水");
    $("infoBtns").innerHTML = "";
  } else if(sel.kind === "zone" && sel.id === "air"){
    $("infoTitle").textContent = "空压站 · 公用工程";
    $("infoStatus").textContent = "● " + (UTIL.airRunning > 0 ? "运行 "+UTIL.airRunning+" 台 · 储气 "+UTIL.airPressure.toFixed(2)+" MPa" : "待机 · 储气 "+UTIL.airPressure.toFixed(2)+" MPa");
    $("infoStatus").style.color = STATUS_COLORS.run;
    $("infoRows").innerHTML =
      rowHtml("机组", "螺杆空压机 ×"+CONFIG.r2.airCompCount+" + 冷干机（台数随开线数）") +
      rowHtml("运行台数", UTIL.airRunning+" 台"+(UTIL.airRunning >= 2 ? "（并联供气）" : UTIL.airRunning === 1 ? "（单台供气）" : "（停机）")) +
      rowHtml("储气压力", UTIL.airPressure.toFixed(2)+" MPa（带 "+CONFIG.r2.airPressureMPa[0]+"–"+CONFIG.r2.airPressureMPa[1]+"）") +
      rowHtml("用气点", "吹瓶 / 气动阀 / 贴标机气缸");
    $("infoBtns").innerHTML = "";
  } else if(sel.kind === "zone" && sel.id === "boiler"){
    $("infoTitle").textContent = "锅炉 · 蒸汽站";
    $("infoStatus").textContent = "● " + (UTIL.steamLoad > 0.25 ? "蒸汽供应中（UHT 加热）" : "待机保压 · 小火保温");
    $("infoStatus").style.color = STATUS_COLORS.run;
    $("infoRows").innerHTML =
      rowHtml("设备", "卧式锅炉 ×1 + 汽包 + 23 米烟囱") +
      rowHtml("蒸汽负荷", Math.round(UTIL.steamLoad*100)+"%（随杀菌实际用汽）") +
      rowHtml("总管压力", UTIL.steamPressure.toFixed(2)+" MPa（分汽缸表同源）") +
      rowHtml("烟气", UTIL.steamLoad > 0.6 ? "浓（满负荷燃烧）" : UTIL.steamLoad > 0.15 ? "中等" : "淡（小火/待机）") +
      rowHtml("蒸汽总管", "沿北墙上方 → 南下至 UHT 杀菌区") +
      rowHtml("安全", "房前黄黑警戒围栏 + 消防点位");
    $("infoBtns").innerHTML = "";
  } else if(sel.kind === "zone" && sel.id === "qc"){
    $("infoTitle").textContent = "质检实验室 · QC Lab";
    $("infoStatus").textContent = "● 理化 / 微生物检测";
    $("infoStatus").style.color = STATUS_COLORS.run;
    $("infoRows").innerHTML =
      rowHtml("当前产品", product.name) +
      rowHtml("出厂良品率", (product.quality*100).toFixed(1)+"%") +
      rowHtml("设施", "实验台 ×3 · 显微镜 · 检测仪 · 培养箱") +
      rowHtml("留样", "留样柜 + 样品架（按批次留存）");
    $("infoBtns").innerHTML = "";
  } else if(sel.kind === "zone" && sel.id === "coldstore"){
    $("infoTitle").textContent = "冷库 · 低温周转";
    $("infoStatus").textContent = "● 库内 "+UTIL.coldTemp.toFixed(1)+"℃ · " + (UTIL.coldRunning ? "制冷运行 "+UTIL.coldUnitsRunning+" 台" : "停机保温中");
    $("infoStatus").style.color = STATUS_COLORS.run;
    $("infoRows").innerHTML =
      rowHtml("库房", "保温库板房 · 双保温门（随制冷/出入库开合）") +
      rowHtml("制冷机组", "×3（北侧）· 当前运行 "+UTIL.coldUnitsRunning+" 台 · 启停循环 "+CONFIG.r2.coldOnMin+" 开 / "+CONFIG.r2.coldOffMin+" 停") +
      rowHtml("库温", UTIL.coldTemp.toFixed(1)+"℃（运行降温 / 停机回温）") +
      rowHtml("联动", "成品库存 "+WH.stockCases+" 箱 · 入库活跃时停机段缩短") +
      rowHtml("用途", "包材与成品低温周转");
    $("infoBtns").innerHTML = "";
  } else if(sel.kind === "door45"){
    /* R45：可开合件信息卡（状态读 DOORS45 实时开度，按钮经文档委托触发 triggerDoor45） */
    var d45 = (typeof DOORS45 !== "undefined") ? (sel.id === "airlock" ? null : DOORS45.byId[sel.id]) : null;
    var isAir45 = sel.id === "airlock";
    $("infoTitle").textContent = isAir45 ? "风淋室 · 双门互锁" : (d45 ? d45.label : "可开合门扇");
    var stTxt45 = isAir45 ? (DOORS45.airlock.active ? "演示进行中 · " + (DOORS45.airlock.phaseName || "") : "待机（南门闭 / 北门开）")
                          : (d45 ? (d45.anim ? "开合中…" : (d45.frac >= 0.98 ? "已开启" : d45.frac <= 0.02 ? "已关闭" : "半开 " + Math.round(d45.frac * 100) + "%")) : "—");
    $("infoStatus").textContent = "● " + stTxt45;
    $("infoStatus").style.color = STATUS_COLORS.run;
    $("infoRows").innerHTML =
      rowHtml("类型", isAir45 ? "双门互锁风淋（滑动门）" : (sel.id === "passbox" ? "包材传递窗 · 铰链门 + 紫外灯" : "洁净间玻璃 Bloc 罩 · 铰链对开门")) +
      rowHtml("互锁口径", isAir45 ? "相位串行：任一时刻两扇开度之和 ≤ 1，吹淋段双门锁闭" : "点选门面或联动目录均可开合；洁净间门默认开启位（巡检通行）") +
      rowHtml("驱动", "真实秒呈现层缓动（CONFIG.r45.doors），不改人员/车辆路线");
    $("infoBtns").innerHTML = '<button class="btn" id="doorToggleBtn45">' + (isAir45 ? "▶ 播放互锁演示" : "↔ 开 / 合此门") + '</button>';
  }
  card.classList.add("show");
}
$("infoClose").addEventListener("click", function(){ S.selected = null; renderInfo(); });
/* R96 面板关闭修复（用户实测「挡住了，关不掉」）：点面板外区域关闭。
 * tap 判定（位移 <8px 且 <600ms）防拖拽转视角/滚动误关；面板内点击与滚动不关；
 * 画布上的 tap 由 camera-tour endPointer 走 pickAt 命中判定（点中设备=切换、点空=关闭），
 * 这里只处理非画布目标（顶栏/按钮/空白 chrome），避免与 pickAt 重复判定。 */
var infoTap96 = null;
document.addEventListener("pointerdown", function(e){
  infoTap96 = { x: e.clientX, y: e.clientY, t: performance.now() };
}, true);
document.addEventListener("pointerup", function(e){
  if(!infoTap96 || !S.selected) return;
  var moved96 = Math.abs(e.clientX - infoTap96.x) + Math.abs(e.clientY - infoTap96.y);
  var dt96 = performance.now() - infoTap96.t;
  infoTap96 = null;
  if(moved96 >= 8 || dt96 >= 600) return;
  var card96 = $("infoCard");
  if(!card96.classList.contains("show")) return;
  if(card96.contains(e.target)) return;
  if(e.target && e.target.tagName === "CANVAS") return;
  S.selected = null; renderInfo();
}, true);
$("infoCard").addEventListener("pointerenter", function(){ infoHover = true; });
$("infoCard").addEventListener("pointerleave", function(){ infoHover = false; });

