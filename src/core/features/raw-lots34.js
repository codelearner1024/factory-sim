"use strict";
/* ================= [M1] R34 · 原料批次账 RAWLOTS + 原料召回 RAWREC + 谱系完整性自检 =================
 * 【原料批次账】罐区原料自 R34 起按批建账：期初罐存 = 批 #0，此后每车罐车卸料
 * 完成点（stepR2 与 MARKET.buysLog 同点）另立一批（批号 = 到场车次 RAW.arrivals），
 * 不与罐存余批混批。领料消耗在 stepR2 的 RAW.level 扣减同点按 FIFO 逐批扣减
 * （rawLotDrain34，隔离批整批跳过）；供应流量封顶改按未隔离批可用量
 * （rawAvailQty34）——「配方领料自动跳过该批」由此落地。批次归属：自上批出料
 * 以来被领料消耗到的原料批集合（pending）在 traceOnDischarge 定版写进
 * rec.rawLotIds，这就是上游反查的谱系边（R34 前 traceEnsure 只有文本车次，
 * 无结构化反查能力——A 项审计的「原料批次」行即指此静默缺口）。
 * 液位被定点改写（探针 setRawLevel / 存档恢复）时 rawLotResync34 以最新未隔离
 * 批承接差额，使 Σ批账 ≡ 罐存瓶当量（容差 25 瓶当量内不动作）。
 * 【原料召回 RAWREC】rawRecallStart34(批号)：按 rawLotIds 反查受影响批次并分
 * 三档——已下线成品批（pallets 非空）逐批走 R33 同流程（货位 quar 标记同键、
 * recallClassify / recallLossFor 同源、损失进台账 recall、事件进 RECALL.events
 * 带 viaRawLot 标记，谱系卡横幅与「一批只召回一次」口径与 R33 一致）；在制批
 * （调配中 = 当前批 / 无菌库存中 = STER_FEED 批，含已成托但仍在灌的批）置
 * RAWREC34.frozen——step 内三闸冻结（批次时钟停进 / 领料停注 / 无菌料不进
 * 灌装），进日志与告警中心；该批罐存余量整批 quar——领料跳过、新车另立批。
 * 损失两段分别列账：成品段 = Σ R33 口径（台账 recall）；上游段 = 冻结批数 ×
 * rawInspectFeePerBatch + 罐存隔离量 × rawTankHandlePerBottle（台账新字段
 * rawRecall，ledgerCost 并入、日报做差单列）。满意度与 R33 同走 satEvent
 * 召回事件项（一次原料召回计一次事件）。解除 rawRecallRelease34 三档按原
 * 状态恢复（成品段逐批同 R33 解除：撤标记 + 封存托 quarBack 返架；在制解冻
 * 续跑；罐存解隔），两段损失沉没不回滚。同一时刻只许一个原料批在召回中，
 * 且与 R33 成品召回互斥（隔离转运链共用）。计时全走仿真分钟（总表第 36 项）。 */
var RAWLOTS34 = { lots: [], pending: [] };
var RAWREC34 = { active: null, events: [], frozen: {}, nextId: 1, selLot: null };
var TRACEAUDIT34 = { atMin: null, ok: null, fields: [], checks: null };
function lotLabel34(lot){ return lot === 0 ? "期初罐存" : "罐区来料第 " + lot + " 车次"; }
function rawLotById34(lot){ for(var i = 0; i < RAWLOTS34.lots.length; i++) if(RAWLOTS34.lots[i].lot === lot) return RAWLOTS34.lots[i]; return null; }
function rawLotInit34(){
  if(RAWLOTS34.lots.length) return;
  var qty = (typeof RAW !== "undefined") ? RAW.level * CONFIG.r2.rawTankBottlesPerFull : 0;
  RAWLOTS34.lots.push({ lot: 0, qty: qty, quar: false, arrivedMin: 0, startMin: null, endMin: null, supplier: null });   /* R35：期初罐存未分供应商 */
}
function rawLotResync34(){
  rawLotInit34();
  var target = RAW.level * CONFIG.r2.rawTankBottlesPerFull, tot = 0;
  RAWLOTS34.lots.forEach(function(L){ tot += L.qty; });
  var diff = target - tot;
  if(Math.abs(diff) <= 25) return;
  if(diff > 0){
    var cand = null;
    for(var i = RAWLOTS34.lots.length - 1; i >= 0; i--){ if(!RAWLOTS34.lots[i].quar){ cand = RAWLOTS34.lots[i]; break; } }
    if(!cand){ cand = { lot: RAW.arrivals, qty: 0, quar: false, arrivedMin: S.simMin, startMin: null, endMin: null, supplier: null }; RAWLOTS34.lots.push(cand); }
    cand.qty += diff;
  } else {
    var left = -diff;
    for(var j = RAWLOTS34.lots.length - 1; j >= 0 && left > 0; j--){
      var L2 = RAWLOTS34.lots[j]; if(L2.quar) continue;
      var take = Math.min(L2.qty, left); L2.qty -= take; left -= take;
      if(L2.qty <= 0.001){ L2.qty = 0; if(L2.startMin !== null && L2.endMin === null) L2.endMin = S.simMin; }
    }
  }
}
function rawLotDrain34(qty){
  if(!(qty > 0)) return;
  /* 先按 FIFO 扣减、后 resync 收敛残差——若先 resync，它会把「液位已扣、批账未扣」
   * 的差额从末尾新批头上削掉，再叠加本次 FIFO 扣减 = 双重扣减、归属错位
   * （R34 探针 rawRun 首跑实证：新批被吃到 0）。外部改液位的偏差由扣后 resync 承接。 */
  var left = qty;
  for(var i = 0; i < RAWLOTS34.lots.length && left > 0; i++){
    var L = RAWLOTS34.lots[i];
    if(L.quar || L.qty <= 0) continue;   /* 隔离批整批跳过：领料自动绕行 */
    if(L.startMin === null) L.startMin = S.simMin;
    var take = Math.min(L.qty, left);
    L.qty -= take; left -= take;
    if(RAWLOTS34.pending.indexOf(L.lot) < 0) RAWLOTS34.pending.push(L.lot);
    if(L.qty <= 0.001){ L.qty = 0; if(L.endMin === null) L.endMin = S.simMin; }
  }
  rawLotResync34();
}
function rawLotOnUnload34(lot, qty, supplier){
  /* 先立批、后对账——若先 resync，到货量会被记到旧批头上，随后纠偏又从末尾
   * （刚立的新批）扣减，新批归零（R34 探针 rawRun 首跑实证并已修）。
   * R35：批账带 supplier 字段（本车下单供应商），谱系与上游召回可按供应商反查；
   * 期初批 #0 与 resync 承接批 supplier = null（未分供应商，读数如实标注）。 */
  var e = rawLotById34(lot);
  if(e){ e.qty += qty; if(supplier && !e.supplier) e.supplier = supplier; }
  else RAWLOTS34.lots.push({ lot: lot, qty: qty, quar: false, arrivedMin: S.simMin, startMin: null, endMin: null, supplier: supplier || null });
  rawLotResync34();
}
function rawAvailQty34(){
  if(!RAWLOTS34.lots.length) return RAW.level * CONFIG.r2.rawTankBottlesPerFull;
  rawLotResync34();   /* 每步对账一次：液位被定点改写/重置后批账随之收敛，Σ批账 ≡ 罐存 */
  var t = 0; RAWLOTS34.lots.forEach(function(L){ if(!L.quar) t += L.qty; });
  return t;
}
function rawCurrentLot34(){
  rawLotInit34();
  for(var i = 0; i < RAWLOTS34.lots.length; i++){ var L = RAWLOTS34.lots[i]; if(!L.quar && L.qty > 0) return L; }
  return null;
}
function rawLotsForDischarge34(){
  var out = RAWLOTS34.pending.slice();
  var cur = rawCurrentLot34();
  if(cur && out.indexOf(cur.lot) < 0) out.push(cur.lot);
  RAWLOTS34.pending = [];
  return out;
}
function traceRawLotsLive34(){   /* 在制当前批的实时用料归属（pending + 正在领的批），与出料定版同口径 */
  var out = RAWLOTS34.pending.slice();
  var cur = rawCurrentLot34();
  if(cur && out.indexOf(cur.lot) < 0) out.push(cur.lot);
  return out;
}
function rawFrozen34(key){ return !!(key && RAWREC34.frozen[key]); }
function totalRawRecallLoss34(){ return PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].rawRecall || 0); }, 0); }   /* R34：上游段损失三方口径（台账 Σ rawRecall） */
function rawAffected34(lot){
  var finished = [], inproc = [], seen = {};
  TRACE.records.forEach(function(r){
    if((r.rawLotIds || []).indexOf(lot) < 0) return;
    seen[r.key] = true;
    if(r.pallets.length > 0) finished.push(r); else inproc.push(r);
  });
  var curK = traceCurrentKey(), feedK = (typeof STER_FEED !== "undefined") ? traceFeedKey() : null;
  if(curK && !seen[curK] && traceRawLotsLive34().indexOf(lot) >= 0){
    var rc = traceEnsure(curK, product.id, BP.batch); seen[curK] = true;
    if(rc.pallets.length > 0) finished.push(rc); else inproc.push(rc);
  }
  if(feedK && !seen[feedK]){
    var rf = TRACE.byKey[feedK];
    if(rf && (rf.rawLotIds || []).indexOf(lot) >= 0){ seen[feedK] = true; if(rf.pallets.length > 0) finished.push(rf); else inproc.push(rf); }
  }
  var lotE = rawLotById34(lot);
  return { finished: finished, inproc: inproc, tankQty: lotE ? lotE.qty : 0, lotEntry: lotE };
}
function rawRecallStart34(lot){
  if(RAWREC34.active) return { ok: false, err: "已有一个原料批次在召回中（原料批 #" + RAWREC34.active.lot + "），先解除再发起下一批" };
  if(RECALL.active) return { ok: false, err: "成品批次召回进行中，先解除再发起原料召回（隔离转运链共用）" };
  var lotE = rawLotById34(lot);
  if(!lotE) return { ok: false, err: "原料批次不存在（罐区尚无该批建账）" };
  if(lotE.quar) return { ok: false, err: "该原料批次已在隔离中" };
  var aff = rawAffected34(lot), C = CONFIG.r34;
  var feedK = (typeof STER_FEED !== "undefined") ? traceFeedKey() : null, curK = traceCurrentKey();
  /* 成品段：逐批走 R33 同流程（同键隔离标记 / 同口径损失 / 事件进 RECALL.events） */
  var finLoss = 0, finDetail = [];
  aff.finished.forEach(function(rec){
    if(recallEventOf(rec.key) && recallEventOf(rec.key).status === "active") return;   /* 已在 R33 召回中的批不重复处置 */
    var cl = recallClassify(rec.key); if(!cl) return;
    cl.inStock.forEach(function(p){
      var s = recallSlotsOf(rec.key).filter(function(x){ return x.seq === p.seq; })[0];
      if(s) s.quar = rec.key;
    });
    var loss = recallLossFor(cl.inStock.length, cl.shipped.length);
    ledger[rec.productId].recall = (ledger[rec.productId].recall || 0) + loss;
    finLoss += loss;
    var ev = { id: RECALL.nextId++, key: rec.key, num: rec.num, productId: rec.productId, productName: rec.productName,
               startMin: S.simMin, releasedMin: null, status: "active", viaRawLot: lot,
               inStockSeqs: cl.inStock.map(function(p){ return p.seq; }),
               shipped: cl.shipped.map(function(p){ return { seq: p.seq, wave: p.wave, trip: p.trip }; }),
               transitSeqs: cl.transit.map(function(p){ return p.seq; }), loss: loss };
    RECALL.events.push(ev);
    finDetail.push({ key: rec.key, num: rec.num, productId: rec.productId, evId: ev.id, inStock: cl.inStock.length, shipped: cl.shipped.length, transit: cl.transit.length, loss: loss });
  });
  /* 在制段：冻结待检（含已成托但仍是当前/在制批的——防冻结期继续灌出新托） */
  var frozenKeys = [];
  function freeze(rec){ if(rec && !RAWREC34.frozen[rec.key]){ RAWREC34.frozen[rec.key] = lot; frozenKeys.push(rec.key); } }
  aff.inproc.forEach(freeze);
  aff.finished.forEach(function(rec){ if(rec.key === feedK || rec.key === curK) freeze(rec); });
  /* 罐存段：整批隔离（领料跳过、补料另立新批不混批） */
  lotE.quar = true;
  var tankQty = lotE.qty;
  /* 上游段损失入账：批检费按冻结批各自产品入 rawRecall、罐存处置费入当前产品 rawRecall */
  var feeSum = 0;
  frozenKeys.forEach(function(k){
    var rec = TRACE.byKey[k]; if(!rec) return;
    ledger[rec.productId].rawRecall = (ledger[rec.productId].rawRecall || 0) + C.rawInspectFeePerBatch;
    feeSum += C.rawInspectFeePerBatch;
  });
  var tankFee = tankQty * C.rawTankHandlePerBottle;
  if(tankFee > 0) ledger[product.id].rawRecall = (ledger[product.id].rawRecall || 0) + tankFee;
  var evR = { id: RAWREC34.nextId++, lot: lot, startMin: S.simMin, releasedMin: null, status: "active",
              finishedKeys: finDetail.map(function(d){ return d.key; }), finishedDetail: finDetail,
              frozenKeys: frozenKeys, tankQty: tankQty,
              lossFinished: finLoss, lossUpstream: feeSum + tankFee };
  RAWREC34.active = evR; RAWREC34.events.push(evR);
  satEvent("recall", function(){ SAT.recall24.push({ t: S.simMin, pts: CONFIG.r33.recallSatPoints }); });   /* R34：满意度与 R33 同走召回事件项（一次原料召回计一次） */
  LOGI.rackDirty = true; syncWhStock();
  log("🧫 原料批次召回已发起：原料批 #" + lot + "（" + lotLabel34(lot) + "）——按用料谱系反查受影响 " + (finDetail.length + frozenKeys.length) + " 个批次：成品段 " + finDetail.length + " 批走成品召回同流程（在库当刻隔离、AGV 送隔离区封存、已流出列清单，损失 " + fmtMoney(finLoss) + " 进台账「召回损失」）；在制段 " + frozenKeys.length + " 批冻结待检（批次时钟挂起、无菌料不进灌装、领料停注）；罐存段余量 " + fmt(Math.round(tankQty)) + " 瓶当量整批隔离（领料自动跳过、补料另立新批）。上游段损失 " + fmtMoney(evR.lossUpstream) + "（批检费 ¥" + C.rawInspectFeePerBatch + "/冻结批 + 罐存处置 ¥" + C.rawTankHandlePerBottle + "/瓶当量）已单列进台账「上游召回损失」，与成品段分别列账。", "bad");
  renderRawRecall34();
  return { ok: true, ev: evR };
}
function rawRecallRelease34(){
  var ev = RAWREC34.active;
  if(!ev) return { ok: false, err: "当前没有进行中的原料召回" };
  var uniso = 0, backN = 0;
  ev.finishedDetail.forEach(function(d){
    SLOTS.forEach(function(s){ if(s.quar === d.key){ s.quar = null; uniso++; } });
    for(var i = 0; i < RECALL.events.length; i++) if(RECALL.events[i].id === d.evId){ RECALL.events[i].status = "released"; RECALL.events[i].releasedMin = S.simMin; }
  });
  RECALL.quar.forEach(function(q){ if(ev.finishedKeys.indexOf(q.pallet.batchKey) >= 0){ q.returning = true; q.rsv = false; backN++; } });
  ev.frozenKeys.forEach(function(k){ delete RAWREC34.frozen[k]; });
  var lotE = rawLotById34(ev.lot); if(lotE) lotE.quar = false;
  ev.status = "released"; ev.releasedMin = S.simMin;
  RAWREC34.active = null;
  LOGI.rackDirty = true; syncWhStock();
  log("↩ 原料批次召回已解除：原料批 #" + ev.lot + "（" + lotLabel34(ev.lot) + "）——成品段 " + ev.finishedKeys.length + " 批隔离标记已撤 " + uniso + " 托、封存 " + backN + " 托由 AGV 送回货位恢复 FIFO；在制 " + ev.frozenKeys.length + " 批解冻续跑；罐存余量解隔恢复领料。两段损失合计 " + fmtMoney(ev.lossFinished + ev.lossUpstream) + "（成品段 " + fmtMoney(ev.lossFinished) + " + 上游段 " + fmtMoney(ev.lossUpstream) + "）已实际发生、不回滚。", "good");
  renderRawRecall34();
  return { ok: true, uniso: uniso, backN: backN };
}
function rawRecallReset34(){
  RAWREC34.active = null; RAWREC34.events = []; RAWREC34.frozen = {}; RAWREC34.nextId = 1; RAWREC34.selLot = null;
  RAWLOTS34.lots = []; RAWLOTS34.pending = [];
  rawLotInit34();
  __rawRecallSig34 = "";
}
/* 原料召回面板渲染（签名守卫，同 renderRecall33 口径） */
var __rawRecallSig34 = "";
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
/* R34：原料召回与成品召回同口径——先弹确认、三档影响与两段预估损失明示，确认才发起 */
function openRawRecallConfirm34(){
  var sel = $("rawRecallSel34");
  var lot = sel && sel.value !== "" && sel.value != null ? Number(sel.value) : RAWREC34.selLot;
  if(lot == null || isNaN(lot)){ log("原料召回：暂无可召回的原料批次（需先有罐车到场建批）。", "bad"); return; }
  RAWREC34.selLot = lot;
  if(RAWREC34.active){ log("原料召回未发起：已有一个原料批次在召回中（原料批 #" + RAWREC34.active.lot + "），先解除再发起下一批", "bad"); return; }
  if(RECALL.active){ log("原料召回未发起：成品批次召回进行中，先解除再发起原料召回（隔离转运链共用）", "bad"); return; }
  var lotE = rawLotById34(lot);
  if(!lotE){ log("原料召回未发起：原料批次不存在（罐区尚无该批建账）", "bad"); return; }
  if(lotE.quar){ log("原料召回未发起：该原料批次已在隔离中", "bad"); return; }
  var aff = rawAffected34(lot), C = CONFIG.r34;
  var finLoss = 0, finIn = 0, finShip = 0;
  aff.finished.forEach(function(rec){ var cl = recallClassify(rec.key); if(cl){ finLoss += recallLossFor(cl.inStock.length, cl.shipped.length); finIn += cl.inStock.length; finShip += cl.shipped.length; } });
  var feedK = (typeof STER_FEED !== "undefined") ? traceFeedKey() : null, curK = traceCurrentKey();
  var frozenN = aff.inproc.length;
  aff.finished.forEach(function(rec){ if(rec.key === feedK || rec.key === curK) frozenN++; });
  var upLoss = frozenN * C.rawInspectFeePerBatch + aff.tankQty * C.rawTankHandlePerBottle;
  $("rawRecallBody").innerHTML = "将对原料批 #" + lot + "（" + lotLabel34(lot) + "）发起上游召回，按用料谱系反查影响如下（确认后当刻生效）：<br>"
    + "· 成品段 <b>" + aff.finished.length + " 批</b>：在库 " + finIn + " 托立即隔离、AGV 送隔离区封存，已流出 " + finShip + " 托列清单，损失 <b>" + fmtMoney(finLoss) + "</b> 进台账「召回损失」（R33 同口径）<br>"
    + "· 在制段 <b>" + frozenN + " 批</b>：冻结待检（批次时钟挂起、无菌料不进灌装、领料停注），批检费 ¥" + C.rawInspectFeePerBatch + "/批<br>"
    + "· 罐存段 <b>" + fmt(Math.round(aff.tankQty)) + " 瓶当量</b>：整批隔离（领料自动跳过、补料另立新批不混批），处置费 ¥" + C.rawTankHandlePerBottle + "/瓶当量<br>"
    + "· 上游段损失合计 <b>" + fmtMoney(upLoss) + "</b> 进台账新列「上游召回损失」，与成品段分别列账；满意度 −" + CONFIG.r33.recallSatPoints + " 点（24 仿真小时窗）<br>"
    + "· 全程写入生产日志、告警中心与日报。判定误召回可在抽屉解除（三档按原状态恢复，两段损失不回滚）。";
  $("rawRecallModal").classList.add("show");
}
$("rawRecallBtn34").addEventListener("click", openRawRecallConfirm34);
$("rawRecallCancel").addEventListener("click", function(){ $("rawRecallModal").classList.remove("show"); });
$("rawRecallConfirm").addEventListener("click", function(){
  $("rawRecallModal").classList.remove("show");
  var r = rawRecallStart34(RAWREC34.selLot);
  if(!r.ok) log("原料召回未发起：" + r.err, "bad");
});
$("rawRecallReleaseBtn34").addEventListener("click", function(){
  var r = rawRecallRelease34();
  if(!r.ok) log("解除原料召回未执行：" + r.err, "bad");
});
$("rawRecallSel34").addEventListener("change", function(){ RAWREC34.selLot = Number(this.value); __rawRecallSig34 = ""; renderRawRecall34(); });
