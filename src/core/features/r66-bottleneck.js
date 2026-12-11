"use strict";
/* ================= R66 · 瓶颈雷达（BN66 忙时账 + 约束判定） =================
 * 忙时账 BN66 与 OEE52 子账同点累计：bn66Tick66 在 step 顶部与 oeeTick52 同点
 * 按步增记——每步先增窗口时长 dayElapsed，再按各环节状态机的忙碌判定增记忙时：
 * 工位（供应/调配/灭菌）= 运行、无全厂换型、无故障/保养（灭菌另无 CIP 停链）
 * 且上一步实流 lastMove > 0；无菌缓冲 = 上一步有灭菌入罐或灌装拉料实流
 * （ASEPTIC.lastSterMove / lastFeed）；灌装线 = 在线、无故障/保养/本线换型且
 * 上一步实流 lastMove > 0（与 OEE52 灌装忙时同一实流口径）；包装 = 码垛状态机
 * palletizerState 非待机（working/full/sliding）；出库 = 发货波次 SHIP.active。
 * 停电步全闸（与 DOWN23/OEE52 停电口径一致）。判定只读步首状态（上一步落账
 * 的实流与闸门余时），读数时不采样、不回算——汇算 bn66Agg 为纯派生（当日忙时
 * = 累计 − dayBase，dayBase 在 archiveDay 与 OEE52 同点翻页）。
 * 无菌罐低液位时长（库存 ≤ 总容 × CONFIG.r66.asepticLowFrac）与忙时同点累计。
 * 存档 bn66 字段往返；重置 bn66Reset66 全清。计时走仿真分钟（总表第 64 项）。 */
function bn66Blank66(){ var o = {}; CONFIG.r66.segments.forEach(function(k){ o[k] = 0; }); return o; }
var BN66 = { cum: null, dayBase: null, dayElapsed: 0, lowCum: 0, lowBase: 0 };
function bn66Init66(){ if(!BN66.cum){ BN66.cum = bn66Blank66(); BN66.dayBase = bn66Blank66(); } }
bn66Init66();
function bn66Busy66(k){
  if(!S.running) return false;
  if(typeof STRESS !== "undefined" && STRESS.powerLeft > 0) return false;
  var st;
  switch(k){
    case "supply": st = stations[0]; return !S.changeover && st.faultLeft <= 0 && (st.maintLeft || 0) <= 0 && st.lastMove > 0;
    case "blend": st = stations[1]; return !S.changeover && st.faultLeft <= 0 && (st.maintLeft || 0) <= 0 && st.lastMove > 0;
    case "ster": st = stations[2]; return !S.changeover && st.faultLeft <= 0 && (st.maintLeft || 0) <= 0 && st.lastMove > 0 && !((st.cipLeft || 0) > 0 && (typeof STER2 === "undefined" || !STER2.built || (STER2.cipLeft || 0) > 0));   /* CIP 停链闸门：双链全在 CIP 才停表（单链 CIP、另一链在产仍计忙） */
    case "aseptic": return ASEPTIC.lastSterMove > 0 || ASEPTIC.lastFeed > 0;
    case "fill0": case "fill1": { var l = lines[k === "fill0" ? 0 : 1]; return !!l && l.on && l.faultLeft <= 0 && (l.maintLeft || 0) <= 0 && (l.coLeft || 0) <= 0 && l.lastMove > 0; }
    case "pack": { var ps = palletizerState(); return ps === "working" || ps === "full" || ps === "sliding"; }
    case "out": return !!SHIP.active;
  }
  return false;
}
function bn66Tick66(dtMin){
  if(!(dtMin > 0)) return;
  bn66Init66();
  BN66.dayElapsed += dtMin;
  CONFIG.r66.segments.forEach(function(k){ if(bn66Busy66(k)) BN66.cum[k] += dtMin; });
  if(ASEPTIC.stock <= CONFIG.asepticStockCap * CONFIG.r66.asepticLowFrac) BN66.lowCum += dtMin;
}
function bn66ArchiveDay66(){
  bn66Init66();
  BN66.dayBase = {}; CONFIG.r66.segments.forEach(function(k){ BN66.dayBase[k] = BN66.cum[k]; });
  BN66.lowBase = BN66.lowCum;
  BN66.dayElapsed = 0;
  __bn66Sig = "";
}
function bn66Reset66(){
  BN66.cum = bn66Blank66(); BN66.dayBase = bn66Blank66(); BN66.dayElapsed = 0; BN66.lowCum = 0; BN66.lowBase = 0;
  __bn66Sig = "";
}
function bn66Agg(){
  bn66Init66();
  var elapsed = BN66.dayElapsed;
  var rows = CONFIG.r66.segments.map(function(k){
    var busy = Math.max(0, BN66.cum[k] - (BN66.dayBase[k] || 0));
    return { key: k, label: CONFIG.r66.segmentLabels[k], busyMin: Math.round(busy * 10) / 10,
             util: elapsed > 0 ? Math.max(0, Math.min(1, busy / elapsed)) : null };
  });
  var constraint = null;
  rows.forEach(function(r){ if(r.util !== null && r.util > 0 && (!constraint || r.util > constraint.util)) constraint = r; });
  return { win: "day", elapsedMin: Math.round(elapsed * 10) / 10, rows: rows,
           constraint: constraint ? { key: constraint.key, label: constraint.label, util: constraint.util, busyMin: constraint.busyMin } : null,
           queue: { sterQueueBottles: Math.round(stations[2].queue), sterSegs: (typeof STER37 !== "undefined" ? STER37.segs.length : 0),
                    sterCipLeft: Math.round((stations[2].cipLeft || 0) * 10) / 10,
                    asepticStock: Math.round(ASEPTIC.stock), asepticLowMin: Math.round((BN66.lowCum - BN66.lowBase) * 10) / 10,
                    stageLen: LOGI.stage.length, shipActive: !!SHIP.active,
                    shipLoad: Math.round(SHIP.loadCases || 0), shipTarget: Math.round(SHIP.targetCases || 0) } };
}
function bn66Fp(){
  return [S.finished, Math.round(S.simMin * 100) / 100, Math.round(stations[0].done), Math.round(stations[1].done),
          Math.round(stations[2].done * 10) / 10, Math.round(ASEPTIC.stock), LOGI.stage.length, WH.inCases, WH.outCases].join("|");
}
var __bn66Sig = "";
function renderBn66(){
  var elC = document.getElementById("bn66Constraint"); if(!elC) return;
  var a = bn66Agg();
  var sig = [Math.round(a.elapsedMin * 10), a.constraint ? a.constraint.key : "-",
             a.rows.map(function(r){ return r.util === null ? "-" : Math.round(r.util * 1000); }).join(","),
             a.queue.sterQueueBottles, a.queue.sterSegs, a.queue.asepticStock, Math.round(a.queue.asepticLowMin * 10),
             a.queue.stageLen, a.queue.shipActive ? 1 : 0].join("|");
  if(sig === __bn66Sig) return; __bn66Sig = sig;
  var elB = document.getElementById("bn66Bars"), elQ = document.getElementById("bn66Queue");
  if(!a.constraint){
    elC.textContent = "当日窗口时长 " + a.elapsedMin + " 分 · 暂无忙时记录——开工生产后各环节忙时开始落账、约束环节随之出数（未开工不编造利用率）。";
    if(elB) elB.textContent = "暂无数据（当日尚无生产忙时）。";
  } else {
    elC.textContent = "当前约束环节：「" + a.constraint.label + "」 · 利用率 " + (a.constraint.util * 100).toFixed(1) + "%（当日忙时 " + a.constraint.busyMin + " 分 / 窗口 " + a.elapsedMin + " 分）。判定口径：八环节当日利用率最高者（同值取工艺顺序在前者）——按约束理论，先保这一环连续运行，其余环节的闲置不等于浪费。";
    if(elB) elB.innerHTML = a.rows.map(function(r){
      var pct = r.util === null ? 0 : r.util * 100;
      var isC = a.constraint && r.key === a.constraint.key;
      return "<div style=\"display:flex;align-items:center;gap:8px;margin:3px 0\">"
        + "<span style=\"flex:0 0 96px\">" + r.label + (isC ? " ◀ 约束" : "") + "</span>"
        + "<span style=\"flex:1;min-width:60px;height:10px;background:rgba(127,127,127,.20);border-radius:3px;overflow:hidden\"><span style=\"display:block;height:100%;width:" + pct.toFixed(1) + "%;background:" + (isC ? "#dc2626" : "#0e7a5f") + "\"></span></span>"
        + "<span class=\"mono\" style=\"flex:0 0 128px;text-align:right\">" + (r.util === null ? "—" : pct.toFixed(1) + "%") + " · 忙 " + r.busyMin + " 分</span></div>";
    }).join("");
  }
  if(elQ) elQ.textContent = [
    "灭菌队列：待灭菌 " + fmt(a.queue.sterQueueBottles) + " 瓶 · 队列段 " + a.queue.sterSegs + " 段" + (a.queue.sterCipLeft > 0 ? " · 链 1 CIP 中（剩 " + a.queue.sterCipLeft + " 分）" : ""),
    "无菌缓冲：罐存 " + fmt(a.queue.asepticStock) + " 瓶 · 当日低液位（≤总容 " + Math.round(CONFIG.r66.asepticLowFrac * 100) + "%）累计 " + a.queue.asepticLowMin + " 分",
    "包装/出库：下线暂存 " + a.queue.stageLen + " 托 · 发货波次" + (a.queue.shipActive ? "进行中（已装 " + a.queue.shipLoad + " / " + a.queue.shipTarget + " 箱）" : "未激活")
  ].join("\n");
}
window.__r66 = function(){
  return { cfg: CONFIG.r66, radar: bn66Agg() };
};
window.__r66Probe = {
  /* A 项探针：① 忙时重算——逐单步泵送（__pumpSim 单切片 = 一步），每步前以
   * 探针本地判定（与 bn66Busy66 同字段、同闸门，独立写就）预记期望忙时，
   * 泵后与 BN66.cum 增量逐环节做差（抽供应/调配/灭菌三环节报数、全环节取
   * maxDiff）；② 约束翻转——快照 BN66 后停灭菌链（链 1 置 CIP 长时停链）+
   * 以 bn66ArchiveDay66 开新窗口（日报翻页同点函数），窗口内灭菌忙时须恰
   * 为 0、利用率为 0、约束环节 ≠ 灭菌且恰为利用率 argmax；验毕逐值还原
   * BN66 与 cipLeft；③ 利用率全 ∈ [0,1]；④ 汇算指纹 pure；⑤ 懒登记 +
   * DOM 同源（约束文案含 agg 约束名）；⑥ PERF59 打点在册。 */
  bnRun66: function(){
    var wasRunning = S.running, wasSpeed = S.speed;
    S.running = true; S.everRan = true; S.speed = 1;
    function indBusy(k){
      if(!S.running) return false;
      if(typeof STRESS !== "undefined" && STRESS.powerLeft > 0) return false;
      var st;
      switch(k){
        case "supply": st = stations[0]; return !S.changeover && st.faultLeft <= 0 && (st.maintLeft || 0) <= 0 && st.lastMove > 0;
        case "blend": st = stations[1]; return !S.changeover && st.faultLeft <= 0 && (st.maintLeft || 0) <= 0 && st.lastMove > 0;
        case "ster": st = stations[2]; return !S.changeover && st.faultLeft <= 0 && (st.maintLeft || 0) <= 0 && st.lastMove > 0 && !((st.cipLeft || 0) > 0 && (typeof STER2 === "undefined" || !STER2.built || (STER2.cipLeft || 0) > 0));
        case "aseptic": return ASEPTIC.lastSterMove > 0 || ASEPTIC.lastFeed > 0;
        case "fill0": case "fill1": { var l = lines[k === "fill0" ? 0 : 1]; return !!l && l.on && l.faultLeft <= 0 && (l.maintLeft || 0) <= 0 && (l.coLeft || 0) <= 0 && l.lastMove > 0; }
        case "pack": { var ps = palletizerState(); return ps === "working" || ps === "full" || ps === "sliding"; }
        case "out": return !!SHIP.active;
      }
      return false;
    }
    if(S.finished <= 0 && stations[2].lastMove <= 0) window.__pumpSim(60);
    var segs = CONFIG.r66.segments;
    var cum0 = {}; segs.forEach(function(k){ cum0[k] = BN66.cum[k]; });
    var exp = {}; segs.forEach(function(k){ exp[k] = 0; });
    var stepDt = 0.025 * CONFIG.simMinutesPerRealSecond * 1;
    var N = 240;
    for(var i = 0; i < N; i++){
      segs.forEach(function(k){ if(indBusy(k)) exp[k] += stepDt; });
      window.__pumpSim(0.025, 0.025);
    }
    var diffs = {}, maxDiff = 0;
    segs.forEach(function(k){ diffs[k] = Math.round(Math.abs((BN66.cum[k] - cum0[k]) - exp[k]) * 10000) / 10000; if(diffs[k] > maxDiff) maxDiff = diffs[k]; });
    /* 约束翻转（受控工况：停灭菌链 + 新窗口，快照还原） */
    var keepBn = { cum: clone25(BN66.cum), dayBase: clone25(BN66.dayBase), dayElapsed: BN66.dayElapsed, lowCum: BN66.lowCum, lowBase: BN66.lowBase };
    var keepCip = stations[2].cipLeft;
    var aggBefore = bn66Agg();
    stations[2].cipLeft = 100000;
    bn66ArchiveDay66();
    window.__pumpSim(150);
    var aggAfter = bn66Agg();
    stations[2].cipLeft = keepCip;
    BN66.cum = keepBn.cum; BN66.dayBase = keepBn.dayBase; BN66.dayElapsed = keepBn.dayElapsed; BN66.lowCum = keepBn.lowCum; BN66.lowBase = keepBn.lowBase;
    __bn66Sig = ""; renderBn66();
    var sterRow = aggAfter.rows.filter(function(r){ return r.key === "ster"; })[0];
    var maxUtil = Math.max.apply(null, aggAfter.rows.map(function(r){ return r.util || 0; }));
    var flip = { sterBusyDay: sterRow.busyMin, sterUtil: sterRow.util, constraintAfter: aggAfter.constraint ? aggAfter.constraint.key : null,
                 constraintBefore: aggBefore.constraint ? aggBefore.constraint.key : null, maxUtil: Math.round(maxUtil * 10000) / 10000,
                 ok: sterRow.busyMin === 0 && (sterRow.util === 0 || sterRow.util === null)
                     && !!aggAfter.constraint && aggAfter.constraint.key !== "ster"
                     && Math.abs(aggAfter.constraint.util - maxUtil) < 1e-9 && aggAfter.constraint.util > 0 };
    var rangeOk = aggAfter.rows.every(function(r){ return r.util === null || (r.util >= 0 && r.util <= 1); })
               && aggBefore.rows.every(function(r){ return r.util === null || (r.util >= 0 && r.util <= 1); });
    var fpA = bn66Fp(); bn66Agg(); var pure = bn66Fp() === fpA;
    var wasActive = LAZY59.active;
    if(!LAZY59.active) lazy59Activate("probe66");
    __bn66Sig = ""; renderBn66();
    var cEl = document.getElementById("bn66Constraint");
    var aggNow = bn66Agg();
    var domOk = !!cEl && (aggNow.constraint ? cEl.textContent.indexOf(aggNow.constraint.label) >= 0 : cEl.textContent.indexOf("暂无忙时记录") >= 0);
    var perf = window.__r59().boot;
    S.speed = wasSpeed; if(!wasRunning) S.running = false;
    var ok = maxDiff === 0 && flip.ok && rangeOk && pure && domOk && LAZY59.active
             && CONFIG.r59.lazySections59.indexOf("bn66") >= 0 && perf.tInteractive !== null;
    return { steps: N, diffs: diffs, maxDiff: maxDiff, sample3: { supply: diffs.supply, blend: diffs.blend, ster: diffs.ster },
             flip: flip, rangeOk: rangeOk, pure: pure, domOk: domOk,
             lazy: { wasActive: wasActive, active: LAZY59.active, listed: CONFIG.r59.lazySections59.indexOf("bn66") >= 0 },
             perf59: perf, ok: ok };
  },
  /* B 项探针：审计包三刷——19 份齐、三份新文件在册、manifest v4/R66、verify
   * 校验和全对 + 新增三项对账（ordDiff/coDiff/ageDiff）= 0；另对 orders.json
   * 包内值与在页 ord63Agg 现读独立再比对一遍（探针自解析包内容）。 */
  audit66Run: function(){
    var pack = buildAuditPack35();
    var v = auditPackVerify35(pack);
    var names = pack.files.map(function(f){ return f.name; });
    var has = function(n){ return names.indexOf(n) >= 0; };
    var oF = pack.files.filter(function(f){ return f.name === "orders.json"; })[0];
    var ordInd = null;
    if(oF && typeof ord63Agg === "function"){ try {
      var oc = JSON.parse(oF.content), ow = ord63Agg("week"), od = ord63Agg("day");
      ordInd = Math.max(Math.abs(oc.week.arrivals - ow.arrivals), Math.abs(oc.week.bottles - ow.bottles), Math.abs(oc.day.arrivals - od.arrivals));
    } catch(eA66){} }
    return { fileCount: names.length, files: names, verify: v, round: pack.manifest.round, version: pack.manifest.version,
             hasOrders: has("orders.json"), hasChangeover: has("changeover.json"), hasAge: has("age.json"),
             excludedNoted: !!(pack.manifest.excluded && pack.manifest.excluded.length), ordInd: ordInd,
             ok: names.length >= 19 && has("orders.json") && has("changeover.json") && has("age.json")
                 && pack.manifest.version >= 4 /* R76 口径更新：清单四刷（23 份 / version 5 / round R76）后改下限判定，沿 R66 对 R58 先例；R66 三份关键对账判据不变，现行严格口径由 __r76Probe.audit76Run 接棒 */ && v.shaOk
                 && v.ordDiff !== null && v.ordDiff < 0.01 && v.coDiff !== null && v.coDiff < 0.01 && v.ageDiff !== null && v.ageDiff < 0.01
                 && ordInd === 0 && !!(pack.manifest.excluded && pack.manifest.excluded.length) };
  }
};
window.__r66Check = function(){
  var c65 = window.__r65Check();
  var out = {}; Object.keys(c65).forEach(function(k){ out[k] = c65[k]; });
  var a = bn66Agg();
  var pack = buildAuditPack35();
  var v = auditPackVerify35(pack);
  var names = pack.files.map(function(f){ return f.name; });
  out.r66 = window.__r66();
  out.r66assert = {
    configOk: !!(CONFIG.r66 && CONFIG.r66.segments.length === 8 && CONFIG.r66.auditPackVersion === 4
      && CONFIG.r66.auditNewFiles.length === 3 && CONFIG.r66.asepticLowFrac === 0.05),
    panelOk: !!document.getElementById("bn66Constraint") && !!document.getElementById("bn66Bars") && !!document.getElementById("bn66Queue"),
    lazyListedOk: CONFIG.r59.lazySections59.indexOf("bn66") >= 0,
    utilOk: a.rows.length === 8 && a.rows.every(function(r){ return r.util === null || (r.util >= 0 && r.util <= 1); })
      && (!a.constraint || a.rows.every(function(r){ return r.util === null || a.constraint.util >= r.util - 1e-12; })),
    auditOk: names.length >= 19 && pack.manifest.version >= 4 /* R76 口径更新：清单四刷（23 份 / version 5 / round R76）后改下限判定，沿 R66 对 R58 先例；R66 三份关键对账判据不变，现行严格口径由 __r76Probe.audit76Run 接棒 */ && v.shaOk
      && v.ordDiff !== null && v.ordDiff < 0.01 && v.coDiff !== null && v.coDiff < 0.01 && v.ageDiff !== null && v.ageDiff < 0.01
      && CONFIG.r66.auditNewFiles.every(function(n){ return names.indexOf(n) >= 0; }),
    whOk: window.__whCheck().ok
  };
  out.r66assert.ok = out.r66assert.configOk && out.r66assert.panelOk && out.r66assert.lazyListedOk && out.r66assert.utilOk && out.r66assert.auditOk && out.r66assert.whOk;
  return out;
};


