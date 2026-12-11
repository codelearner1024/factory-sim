"use strict";
/* ================= [M1] R78 · 情景剧本开局（状态 / 拼装 / 选局 / 探针 / 断言） =================
 * 本体口径见 CONFIG.r78 头注与交接文档 R78 节：三剧本全由既有参数与既
 * 有机制拼装、不引入新系统。SCEN78 = 剧本元状态 {id, name,
 * supplierBBlocked, appliedAtMin}（id = standard / peak / crisis /
 * aging）；物理增量全部落在既有状态上（S.simMin 季节相位 / ORDERQ 预
 * 置单 / SUP35 选择封锁 / RAW.level / MARKET.idx / HEALTH 健康度 /
 * SPARES.stock），开局后推进全走既有机制、无剧本专属后门。
 * scen78Apply 先走与手动重置完全相同的复位路径再施增量，故标准局 =
 * 复位后零增量、行为逐值不变（探针 stdUnchanged 把关）。存档：元状态
 * 随 payload.scen78 往返（FSIM_SAVE v1 不变），物理增量随各自既有字段
 * 往返，__r78SaveCheck 以指纹逐项往返把关。 */
var SCEN78 = { id: "standard", name: "标准局", supplierBBlocked: false, appliedAtMin: null };
function scen78SpareStock78(){ return Math.floor(CONFIG.r12.spareInit / CONFIG.r78.agingSpareDivisor); }
function scen78Defs78(){
  var C = CONFIG.r78, S29 = CONFIG.r29.season;
  var peakDemand = 1 + S29.demandAmp, peakPrice = 1 + S29.priceAmp;
  var qTotal = C.peakOrders.reduce(function(a, o){ return a + o.target; }, 0);
  var C87 = CONFIG.r87, C37 = CONFIG.r37.ster2;
  var winterDemand = 1 - S29.demandAmp, winterPrice = 1 - S29.priceAmp;
  var wPallets = C87.winterStockPallets.reduce(function(a, s){ return a + s.pallets; }, 0);
  var bTotal = C87.battleOrders.reduce(function(a, o){ return a + o.target; }, 0);
  return [
    { id: "peak", name: "旺季冲刺", deltas: [
      "季节相位：开局落在年内第 " + C.peakDoy + " 天（旺季峰值日，与季节峰值 peakDoy 同值）——季节需求因子 ×" + peakDemand.toFixed(2) + "、价格因子 ×" + peakPrice.toFixed(2) + "（seasonInfo29 纯派生）",
      "初始订单队列：预置 " + C.peakOrders.length + " 张大单（" + C.peakOrders.map(function(o){ return prodNameOf(o.pid) + " " + fmt(o.target) + " 瓶"; }).join("、") + "，合计 " + fmt(qTotal) + " 瓶），逐单走既有客户单到达机制生成（交期按 dueOffsetMin 核定、漏斗/到达台账同点落账）",
      "开局现金：与标准局同（期初现金 ¥" + fmt(CONFIG.r29.initialCash) + "，无增减）",
      "原料初始库存：与标准局同（罐存 " + Math.round(CONFIG.r2.rawTankInit * 100) + "%）"
    ]},
    { id: "crisis", name: "供应危机", deltas: [
      "供应商乙临时不可用：危机期封选乙（选局入口与下单同口径回落供应商甲，重置/换局解除）",
      "原料初始库存压至 " + Math.round(C.crisisRawLevel * 100) + "%（安全线 " + Math.round(CONFIG.r13.raw.safetyFrac * 100) + "% 以下、未见底）",
      "市场价格指数开局上浮至 " + C.crisisMarketIdx.toFixed(2) + "（基准 1.00、高价带 > " + CONFIG.r16.market.highPriceIdx.toFixed(2) + "，其后仍走既有市场游走）"
    ]},
    { id: "aging", name: "设备老化", deltas: [
      "五台保养对象（3 工位 + 2 产线，R54 口径）初始健康度压至 " + C.agingHealth + "（预警线 " + CONFIG.r15.warnThreshold + " 附近、远高于故障线 " + CONFIG.r15.faultThreshold + "，不开局即故障）",
      "备件库存减半：" + CONFIG.r12.spareInit + " 件 → " + scen78SpareStock78() + " 件（floor(" + CONFIG.r12.spareInit + " ÷ " + C.agingSpareDivisor + ")）"
    ]},
    { id: "winter", name: "极寒淡季", round: "R87", deltas: [
      "季节相位：开局落在年内第 " + C87.winterDoy + " 天（冬季谷底日，与旺季峰值日 peakDoy 对称）——季节需求因子 ×" + winterDemand.toFixed(2) + "、价格因子 ×" + winterPrice.toFixed(2) + "（seasonInfo29 纯派生）",
      "成品库存预置偏高：另入 " + wPallets + " 托成品（" + C87.winterStockPallets.map(function(s){ return prodNameOf(s.pid) + " " + s.pallets + " 托"; }).join(" / ") + "，合计 " + fmt(wPallets * CONFIG.whBottlesPerCase) + " 瓶），逐托走既有入库落账路径落位（连同标准期初 " + CONFIG.whBaseCases + " 托、全仓 " + (CONFIG.whBaseCases + wPallets) + " 托）",
      "原料初始库存充裕：罐存 " + Math.round(C87.winterRawLevel * 100) + "%（安全线 " + Math.round(CONFIG.r13.raw.safetyFrac * 100) + "% 以上，批账走既有 resync 收敛）",
      "开局现金：与标准局同（期初现金 ¥" + fmt(CONFIG.r29.initialCash) + "，无增减）",
      "订单队列：无预置订单（与标准局同，靠淡季自然到达）"
    ]},
    { id: "battle", name: "产线会战", round: "R87", deltas: [
      "第二灭菌链预购：开局即走既有投资购买路径（与手动购买同一函数 startSter2Build37）开工——费用 ¥" + fmt(C37.costYuan) + " 立即计入当前产品（" + prodNameOf(PRODUCTS[0].id) + "）成本台账 fixedCost 科目、现金同额扣减（¥" + fmt(CONFIG.r29.initialCash) + " → ¥" + fmt(CONFIG.r29.initialCash - C37.costYuan) + "），工期 " + C37.buildMinutes + " 仿真分钟走既有施工推进、完工后双链并行",
      "双线预设：1 号线 → " + prodNameOf(C87.battleLinePids[0]) + "、2 号线 → " + prodNameOf(C87.battleLinePids[1]) + "（走既有本线换型 setLineProduct36：开局在制为零、无清线报废，每线停 " + CO_MINUTES + " 分钟换型后生效、互不影响）",
      "初始订单队列：预置 " + C87.battleOrders.length + " 张中单（" + C87.battleOrders.map(function(o){ return prodNameOf(o.pid) + " " + fmt(o.target) + " 瓶"; }).join(" / ") + "，合计 " + fmt(bTotal) + " 瓶），逐单走既有客户单到达机制生成（交期按 dueOffsetMin 核定、漏斗/到达台账同点落账）",
      "原料 / 市场 / 健康度 / 备件：与标准局同（罐存 " + Math.round(CONFIG.r2.rawTankInit * 100) + "% / 价格指数 1.00 / 健康度 " + CONFIG.r15.healthStart + " / 备件 " + CONFIG.r12.spareInit + " 件）"
    ]},
    { id: "standard", name: "标准局", deltas: ["无增量：与既有开局逐值一致（重置即回标准局）"] }
  ];
}
function scen78Def78(id){ var ds = scen78Defs78(); for(var i = 0; i < ds.length; i++) if(ds[i].id === id) return ds[i]; return ds[ds.length - 1]; }
function scen78Enqueue78(pid, target){
  /* 与 satTickArrivals 同一到达落账点：交期核定 / 漏斗到达 / 到达台账 / 满意度到达留痕同点同式，不手写台账 */
  var p = prodById(pid); if(!p) return null;
  var ahead = Math.max(0, S.orderTarget - S.orderDone) + ORDERQ.reduce(function(a, q){ return a + q.target; }, 0);
  var entry = { pid: p.id, target: target, dueMin: S.simMin + dueOffsetMin(target, ahead, p), auto: false, scen78: true };
  entry.fn68seq = (typeof fn68OnArrival68 === "function") ? fn68OnArrival68(entry) : null;
  ORDERQ.push(entry);
  SAT.arrivals.push({ t: Math.round(S.simMin), pid: p.id, target: target, sat: SAT.value });
  if(typeof fc55Record === "function") fc55Record(p.id, target);
  return entry;
}
function scen78Fingerprint(){
  var se = (typeof seasonInfo29 === "function") ? seasonInfo29(S.simMin) : { doy: null, demand: null, price: null, name: null };
  return {
    id: SCEN78.id, name: SCEN78.name, supplierBBlocked: !!SCEN78.supplierBBlocked,
    simMin: Math.round(S.simMin * 100) / 100, doy: se.doy, seasonName: se.name,
    seasonDemand: se.demand == null ? null : Math.round(se.demand * 1000) / 1000,
    seasonPrice: se.price == null ? null : Math.round(se.price * 1000) / 1000,
    queue: ORDERQ.map(function(q){ return { pid: q.pid, target: q.target, dueMin: Math.round(q.dueMin * 100) / 100, scen78: !!q.scen78 }; }),
    queueTotal: ORDERQ.reduce(function(a, q){ return a + q.target; }, 0),
    supSel: (typeof SUP35 !== "undefined") ? SUP35.sel : null,
    rawLevel: Math.round(RAW.level * 10000) / 10000,
    marketIdx: Math.round(MARKET.idx * 1000) / 1000,
    health: (typeof healthEntries === "function") ? healthEntries().map(function(e){ return { name: e.name, health: Math.round(e.health * 10) / 10 }; }) : [],
    spares: (typeof SPARES !== "undefined") ? SPARES.stock : null,
    cash: Math.round(cashBalance29() * 100) / 100,
    lines: (typeof lines !== "undefined") ? lines.map(function(l){ return { pid: l.pid, coTo: l.coTo || null }; }) : [],
    ster2: (typeof STER2 !== "undefined") ? { built: STER2.built, buildingLeftMin: STER2.building ? Math.round(STER2.building.leftMin) : null, spent: STER2.spent } : null,
    wh: (function(){ var by = {}, taken = 0; if(typeof SLOTS !== "undefined") SLOTS.forEach(function(s){ if(s.taken){ taken++; by[s.productId] = (by[s.productId] || 0) + 1; } });
           return { taken: taken, byProd: by, stock: (typeof WH !== "undefined") ? WH.stockCases : null, inCases: (typeof WH !== "undefined") ? WH.inCases : null, outCases: (typeof WH !== "undefined") ? WH.outCases : null }; })(),
    whOk: (typeof window.__whCheck === "function") ? window.__whCheck().ok : null
  };
}
/* R87 · 成品预置落账：与 AGV 入库 putXfer 落位完成点逐项同式（taken /
 * seq 自 LOGI.nextSeq 续号 / productId / batchKey=null 期初库存 /
 * inAtMin=当刻 / slot53OnPut 库位流水 / WH.inCases++ / syncWhStock 守恒
 * 重算），仅无物理运单与谱系托记录——预置托与种子托同属期初库存口径
 * （batchKey=null，种子托同样不写 traceOnSlot）。只落空位（taken /
 * reserved 均跳过），返回实际落位数。 */
function scen87PostPallets87(pid, n){
  var posted = 0;
  for(var i = 0; i < SLOTS.length && posted < n; i++){
    var s = SLOTS[i];
    if(s.taken || s.reserved) continue;
    s.taken = true; s.seq = LOGI.nextSeq++; s.productId = pid; s.batchKey = null; s.inAtMin = S.simMin;
    if(typeof slot53OnPut === "function") slot53OnPut(s);
    WH.inCases++;
    posted++;
  }
  if(posted > 0){ LOGI.rackDirty = true; syncWhStock(); }
  return posted;
}
function scen78Apply(id){
  var C = CONFIG.r78, def = scen78Def78(id);
  $("resetBtn").click();   /* 先走与手动重置完全相同的复位路径（其内 scen78Reset78 已把元状态清回标准局） */
  if(id === "peak"){
    S.simMin = C.peakDoy * 1440 + 480;   /* 旺季峰值日 08:00：季节因子由 seasonInfo29(S.simMin) 纯派生达峰 */
    setCurrentOrderDue();   /* 当前单交期按新相位重新核定（与重置同口径） */
    C.peakOrders.forEach(function(o){ scen78Enqueue78(o.pid, o.target); });
    renderOrderQueue();
  } else if(id === "crisis"){
    SCEN78.supplierBBlocked = true;
    if(SUP35.sel === C.crisisBlockSupplier){ SUP35.sel = "a"; syncSupSeg35(); }
    RAW.level = C.crisisRawLevel; RAW.minLevel = C.crisisRawLevel;
    if(typeof rawLotResync34 === "function") rawLotResync34();   /* 原料批账按新液位 resync 收敛（既有口径） */
    MARKET.idx = C.crisisMarketIdx;
    if(!MARKET.hist.length) MARKET.hist.push({ t: S.simMin, idx: Math.round(MARKET.idx * 1000) / 1000 });   /* 与 stepMarket 走势首点同式 */
  } else if(id === "aging"){
    healthEntries().forEach(function(e){ e.health = C.agingHealth; e.warned = C.agingHealth <= CONFIG.r15.warnThreshold; });
    SPARES.stock = scen78SpareStock78();
  } else if(id === "winter"){
    var C87w = CONFIG.r87;
    S.simMin = C87w.winterDoy * 1440 + 480;   /* 冬季谷底日 08:00：季节因子由 seasonInfo29(S.simMin) 纯派生达谷底（需求 ×0.70 / 价格 ×0.85） */
    setCurrentOrderDue();   /* 当前单交期按新相位重新核定（与重置/旺季同口径） */
    C87w.winterStockPallets.forEach(function(sp){ scen87PostPallets87(sp.pid, sp.pallets); });   /* 成品预置：逐产品走既有入库落账路径逐托落位 */
    RAW.level = C87w.winterRawLevel; RAW.minLevel = C87w.winterRawLevel;
    if(typeof rawLotResync34 === "function") rawLotResync34();   /* 原料批账按新液位 resync 收敛（既有口径，与危机局同路） */
  } else if(id === "battle"){
    var C87b = CONFIG.r87;
    startSter2Build37();   /* 预购：与手动购买确认逐字同一函数——扣款入当前产品台账 fixedCost、施工开工走既有 stepSter2 推进，不直接改 STER2 状态 */
    setLineProduct36(lines[0], prodById(C87b.battleLinePids[0]));   /* 双线预设：走既有本线换型（开局在制为零、无清线报废） */
    setLineProduct36(lines[1], prodById(C87b.battleLinePids[1]));
    C87b.battleOrders.forEach(function(o){ scen78Enqueue78(o.pid, o.target); });
    renderOrderQueue();
  }
  SCEN78.id = def.id; SCEN78.name = def.name; SCEN78.appliedAtMin = Math.round(S.simMin * 100) / 100;
  log("🎬 情景剧本开局「" + def.name + "」（" + (def.round || "R78") + "）：与标准局的差异——" + def.deltas.join("；") + "。开局后一切推进全走既有机制（订单 / 市场 / 故障 / 保养），无剧本专属逻辑；本局存档标注剧本名「" + def.name + "」。", "good");
  renderAll();
  return scen78Fingerprint();
}
function scen78Reset78(){
  SCEN78.id = "standard"; SCEN78.name = "标准局"; SCEN78.supplierBBlocked = false; SCEN78.appliedAtMin = null;
  if(typeof scen78RenderPicker === "function") scen78RenderPicker();
}
function scen78RenderPicker(){
  var box = document.getElementById("scen78List"); if(!box) return;
  box.innerHTML = scen78Defs78().filter(function(d){ return d.id !== "standard"; }).map(function(d){
    return '<div style="border:1px solid rgba(127,145,135,.35);border-radius:10px;padding:8px 10px;margin-bottom:8px">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b>' + d.name + '</b>'
      + '<button class="btn primary" data-scen78="' + d.id + '" style="min-height:40px">▶ 以此剧本开局</button></div>'
      + '<ul style="margin:6px 0 0;padding-left:18px;font-size:12.5px;line-height:1.65">'
      + d.deltas.map(function(x){ return "<li>" + x + "</li>"; }).join("") + "</ul></div>";
  }).join("");
}
document.addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-scen78]") : null;
  if(!b) return;
  scen78Apply(b.getAttribute("data-scen78"));
  var ob = document.getElementById("onboard"); if(ob) ob.classList.remove("show");
  if(!S.running) $("playBtn").click();
});
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", scen78RenderPicker); else scen78RenderPicker();
window.__r78 = function(){
  return { cfg: CONFIG.r78, scen: { id: SCEN78.id, name: SCEN78.name, supplierBBlocked: !!SCEN78.supplierBBlocked, appliedAtMin: SCEN78.appliedAtMin },
           defs: scen78Defs78().map(function(d){ return { id: d.id, name: d.name, deltas: d.deltas }; }),
           fingerprint: scen78Fingerprint() };
};
window.__r78Probe = {
  /* A 项探针：三剧本各开局一次，状态指纹与各自参数增量清单逐项核对（季
   * 节相位 / 队列单数与单量 / 乙可用性 / 初始库存 / 价格指数 / 五台健康
   * 度 / 备件数）；旺季局推进 2,000 步无异常、守恒本体真；危机局存档往
   * 返后剧本名与状态保留；标准局开局指纹与基线逐值同。全程经
   * scen78Apply 的真实复位路径，测毕停在标准局。 */
  scenRun78: function(){
    var C = CONFIG.r78, res = { steps: [] };
    function chk(name, cond, detail){ res.steps.push({ name: name, ok: !!cond, detail: detail }); return !!cond; }
    scen78Apply("standard");
    var fpStd = scen78Fingerprint();
    chk("stdSeason", fpStd.doy === 0 && fpStd.queue.length === 0 && fpStd.supSel === "a", fpStd);
    scen78Apply("peak");
    var fpP = scen78Fingerprint(), seP = seasonInfo29(S.simMin);
    var qOk = fpP.queue.length === C.peakOrders.length && C.peakOrders.every(function(o, i){ return fpP.queue[i].pid === o.pid && fpP.queue[i].target === o.target && fpP.queue[i].scen78; });
    var dueOk = fpP.queue.every(function(q){ return q.dueMin > fpP.simMin; });
    chk("peakSeason", fpP.doy === C.peakDoy && Math.abs(seP.demand - (1 + CONFIG.r29.season.demandAmp)) < 1e-9 && Math.abs(seP.price - (1 + CONFIG.r29.season.priceAmp)) < 1e-9, { doy: fpP.doy, demand: seP.demand, price: seP.price });
    chk("peakQueue", qOk && dueOk, fpP.queue);
    chk("peakStdCashRaw", fpP.cash === CONFIG.r29.initialCash && Math.abs(fpP.rawLevel - CONFIG.r2.rawTankInit) < 1e-9, { cash: fpP.cash, raw: fpP.rawLevel });
    var runErr = null, whMid = null;
    try {
      var wasRunning = S.running; S.running = true; S.everRan = true;
      for(var i = 0; i < 2000; i++){ step(0.55); if(i % 500 === 499) renderKpis(); }
      renderKpis(); S.running = wasRunning;
      whMid = window.__whCheck();
    } catch(eR){ runErr = String(eR); }
    chk("peakRun2000", !runErr && whMid && whMid.ok && isFinite(S.finished) && isFinite(totalProfit()), { err: runErr, wh: whMid, finished: Math.round(S.finished), profit: Math.round(totalProfit()) });
    scen78Apply("crisis");
    var fpC = scen78Fingerprint();
    chk("crisisState", fpC.supplierBBlocked && fpC.supSel === "a" && Math.abs(fpC.rawLevel - C.crisisRawLevel) < 1e-9 && fpC.rawLevel < CONFIG.r13.raw.safetyFrac && Math.abs(fpC.marketIdx - C.crisisMarketIdx) < 1e-9, fpC);
    var segB = document.querySelector('#supSeg35 [data-sup="b"]');
    if(segB) segB.click();
    chk("crisisBlockGuard", SUP35.sel === "a" && SCEN78.supplierBBlocked, { sel: SUP35.sel });
    var sv = window.__r78SaveCheck();
    chk("crisisSaveRoundTrip", sv.ok, sv);
    scen78Apply("aging");
    var fpA = scen78Fingerprint();
    chk("agingState", fpA.health.length === 5 && fpA.health.every(function(h){ return h.health === C.agingHealth; }) && fpA.spares === scen78SpareStock78(), fpA);
    scen78Apply("standard");
    var fpStd2 = scen78Fingerprint();
    var stdKeys = ["id", "simMin", "doy", "queueTotal", "supSel", "rawLevel", "marketIdx", "spares", "cash"];
    var stdDiff = stdKeys.filter(function(k){ return JSON.stringify(fpStd[k]) !== JSON.stringify(fpStd2[k]); });
    var healthStdOk = fpStd2.health.every(function(h){ return h.health === CONFIG.r15.healthStart; });
    chk("stdUnchanged", stdDiff.length === 0 && fpStd2.queue.length === 0 && healthStdOk, { diff: stdDiff });
    res.fp = { std: fpStd, peak: fpP, crisis: fpC, aging: fpA, std2: fpStd2 };
    res.ok = res.steps.every(function(s){ return s.ok; });
    return res;
  }
};
window.__r78SaveCheck = function(){
  var fpB = scen78Fingerprint(), scenB = JSON.stringify(SCEN78);
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!(env.payload.scen78 && env.payload.scen78.name === SCEN78.name);
  saveRestore(env.payload);
  var fpA = scen78Fingerprint();
  var keys = ["id", "name", "supplierBBlocked", "simMin", "queueTotal", "supSel", "rawLevel", "marketIdx", "spares"];
  var diff = keys.filter(function(k){ return JSON.stringify(fpB[k]) !== JSON.stringify(fpA[k]); });
  var healthDiff = JSON.stringify(fpB.health) !== JSON.stringify(fpA.health);
  var queueDiff = JSON.stringify(fpB.queue) !== JSON.stringify(fpA.queue);
  return { ok: inPayload && diff.length === 0 && !healthDiff && !queueDiff && scenB === JSON.stringify(SCEN78),
           inPayload: inPayload, diff: diff, healthDiff: healthDiff, queueDiff: queueDiff, scen: SCEN78.name };
};
window.__r78Check = function(){
  var c77 = window.__r77Check();
  var out = {}; Object.keys(c77).forEach(function(k){ out[k] = c77[k]; });
  out.r78 = window.__r78();
  var fp = scen78Fingerprint();
  out.r78assert = {
    configOk: !!(CONFIG.r78 && CONFIG.r78.peakDoy === CONFIG.r29.season.peakDoy && CONFIG.r78.peakOrders.length === 4
      && CONFIG.r78.crisisRawLevel < CONFIG.r13.raw.safetyFrac && CONFIG.r78.crisisMarketIdx > CONFIG.r16.market.highPriceIdx
      && CONFIG.r78.crisisMarketIdx <= CONFIG.r16.market.idxCeil && CONFIG.r78.agingHealth > CONFIG.r15.warnThreshold && CONFIG.r78.agingHealth < CONFIG.r15.healthStart),
    panelOk: !!document.getElementById("scen78List") && scen78Defs78().every(function(d){ return d.deltas.length >= 1; }),
    stateOk: !!SCEN78 && typeof SCEN78.id === "string" && typeof scen78Apply === "function" && typeof scen78Fingerprint === "function",
    fpOk: isFinite(fp.cash) && isFinite(fp.rawLevel) && isFinite(fp.marketIdx) && fp.health.length === 5,
    saveFmtOk: CONFIG.r25.save.magic === "FSIM_SAVE" && CONFIG.r25.save.version === 1,
    whOk: window.__whCheck().ok
  };
  out.r78assert.ok = out.r78assert.configOk && out.r78assert.panelOk && out.r78assert.stateOk && out.r78assert.fpOk && out.r78assert.saveFmtOk && out.r78assert.whOk;
  return out;
};

