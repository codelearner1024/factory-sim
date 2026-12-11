"use strict";
/* ================= [M1] R36 · 双线独立生产（每线一产品 + 无菌分区 + 按线结算） =================
 * lineProd36(l)：本线当前产品对象。setLineProduct36(l, np)：本线单独换型——只清本线
 * 在制（报废记入旧线产品台账，与全厂换型清线同口径）、只停本线 CO_MINUTES 分钟，
 * 另一条线照常生产；换型完成后本线 pid 切换、只抽新产品的无菌分区。
 * settleLineProd36()：消费各线本步产出 l._prod36，按线产品分别记 finished/收入/变动
 * 成本/报废（价格、成本、良品率全按线产品），两条线产不同产品时两本台账同时增长；
 * S.finished / S.orderDone 仍为全厂合计（订单与 KPI 口径不变）。
 * lineFlowStep36(dtMin)：上游换型期间产线不停——从各自无菌分区拉料继续灌装的轻量
 * 流量步（封盖拉出 → 灌装 → 分区供料），供 step 的 changeover 分支复用。 */
function lineProd36(l){ return (l && l.pid && typeof prodById==="function") ? (prodById(l.pid) || product) : product; }
function refreshLineColors36(){ if(window.__setProductColor) window.__setProductColor(product.color, product.labelColor); }
function startLineCo36(l, np, drained){
  var old = lineProd36(l);
  var scrap = l.queue + l.capQ;
  if(scrap > 0.5){
    var OL = ledger[old.id];
    OL.rejected += scrap; OL.varCost += scrap * old.cost; S.rejected += scrap;
    AUDIT17.coScrapBottles += scrap; AUDIT17.coScrapYuan += scrap * rawCostPerBottle(old); AUDIT17.coScrapFullYuan += scrap * old.cost;
  }
  l.queue = 0; l.capQ = 0; l.lastMove = 0;
  if(typeof co64Record64 === "function") co64Record64({ line: l.idx === 1 ? "L1" : "L0", from: old.id, to: np.id, mode: drained ? "drained" : "immediate", drainMin: drained ? Math.max(0, S.simMin - (l._co64T0 != null ? l._co64T0 : S.simMin)) : 0, loss: scrap, water: 0 });   /* R64：换型事件流与本线清线报废同点落账（按线换型既有账本不单独计清洗水，water 记 0 不新造） */
  l._co64T0 = null;
  l.coTo = np.id; l.coLeft = CO_MINUTES;
  if(drained) taskMark30("drain");   /* R30：新手任务「排空换型」挂本线排空完成同点 */
  log("🔀 「" + l.name + "」" + (drained ? "排空完成，自动单独换型" : "单独换型") + "：" + old.name + " → " + np.name + "（只停本线 " + CO_MINUTES + " 分钟清线换模，另一条线照常生产；本线残量 " + fmt(scrap) + " 瓶清线报废计入「" + old.name + "」台账）。完成后本线只抽「" + np.name + "」的无菌罐群。", "good");
  if(typeof renderAll === "function") renderAll();
  return true;
}
function setLineDrain36(l, np){
  if(!l || !np || l.pid === np.id) return false;
  if((l.coLeft||0) > 0 || l.drainTo){ log("「" + l.name + "」已在换型流程中（" + ((l.coLeft||0) > 0 ? "停线换型剩 " + Math.ceil(l.coLeft) + " 分" : "排空至「" + (lineProd36({pid:l.drainTo}).name || "") + "」中") + "），完成后再切换。"); return false; }
  if(S.changeover){ log("上游换型中，暂不能给「" + l.name + "」排空换型——等上游换型完成。"); return false; }
  if(!S.running){ return setLineProduct36(l, np); }   /* 停机无流量可排：退化为立即换型（与全厂 R6 边界同口径） */
  l.drainTo = np.id;
  l._co64T0 = S.simMin;   /* R64：排空期起表（触发 startLineCo36 时折算实测排空分钟，与 SMED 排空段同口径） */
  log("📌 「" + l.name + "」已预约排空换型：" + lineProd36(l).name + " → " + np.name + "。本线停进新料（不再从本产品罐群抽料），现有在制 " + fmt(l.queue + l.capQ) + " 瓶全部灌装成成品后自动停线换型（清洗 " + CO_MINUTES + " 分钟不变）；另一条线全程不受影响。", "good");
  if(typeof renderAll === "function") renderAll();
  return true;
}
function lineCoTick36(l, dt){
  if(l.drainTo){
    if(l.queue + l.capQ <= CONFIG.drainChangeover.epsilonBottles){
      var npD = prodById(l.drainTo);
      l.drainTo = null;
      if(npD) startLineCo36(l, npD, true);
    }
    return;
  }
  if(!((l.coLeft||0) > 0)) return;
  l.coLeft = Math.max(0, l.coLeft - dt);
  if(l.coLeft === 0 && l.coTo){
    var np36 = prodById(l.coTo);
    l.pid = l.coTo; l.coTo = null;
    log("✅ 「" + l.name + "」单独换型完成：现生产「" + (np36 ? np36.name : l.pid) + "」，只抽该产品的无菌分区（现有 " + fmt(asepticOf36(l.pid)) + " 瓶" + (asepticOf36(l.pid) <= 0.5 ? "——分区已空，本线将等料，请把上游切到该产品补料" : "") + "）。", "good");
    refreshLineColors36();
    if(typeof renderAll === "function") renderAll();
  }
}
function setLineProduct36(l, np){
  if(!l || !np || l.pid === np.id) return false;
  if((l.coLeft||0) > 0 || l.drainTo){ log("「" + l.name + "」已在换型流程中，完成后再切换。"); return false; }
  if(S.changeover){ log("上游换型中，暂不能给「" + l.name + "」换产品——等上游换型完成（剩 " + Math.ceil(S.changeover.left) + " 分）。"); return false; }
  return startLineCo36(l, np, false);
}
function traceAttributeLine36(l, gL){
  if(!(gL > 0)) return;
  var pid = l.pid;
  var feed = ASEPTIC_FEED36[pid];
  var num = feed ? feed.num : 0, epoch = feed ? feed.epoch : TRACE.epoch;   /* 无灭菌批次指针 = 期初罐群库存，记为该产品 0 号期初批（ster 快照如实留空） */
  var key = traceKey(pid, num, epoch);
  var rec = traceEnsure(key, pid, num);
  rec.bottles += gL;
  TRACE.yieldByKey[key] = (TRACE.yieldByKey[key] || 0) + gL;
  if(rec.fillStart === null) rec.fillStart = S.simMin;
  rec.fillEnd = S.simMin;
  if(rec.lines.indexOf(l.name) < 0) rec.lines.push(l.name);   /* 谱系「灌装线」字段：本批由哪条线灌出，与该线当时产品归属同点写定 */
}
function settleLineProd36(){
  var good = 0;
  lines.forEach(function(l){
    var mvL = l._prod36 || 0; l._prod36 = 0;
    if(mvL <= 0) return;
    var pp = lineProd36(l), LL = ledger[pp.id];
    var gL = mvL * effQuality(pp);
    var oc52 = (typeof OEE52 !== "undefined") ? oee52Cell(OEE52.cum, l.idx) : null;   /* R52：OEE 子账同点累计（act = 本线总产出、good = 按 effQuality 的良品，与台账 finished 同源） */
    if(oc52){ oc52.act += mvL; oc52.good += gL; }
    if(gL > 0) traceAttributeLine36(l, gL);   /* R36：良品按线归属本产品批次（不再全记到上游 STER_FEED 批次——双产品并行时那会串味） */
    good += gL;
    S.rejected += mvL - gL; LL.rejected += mvL - gL;
    LL.finished += gL;
    if(typeof PROMO !== "undefined" && PROMO.active && PROMO.active.pid === pp.id && gL > 0){
      var discL = gL * pp.price * CONFIG.r21.promo.discount;
      LL.revenue += gL * pp.price - discL; LL.promo = (LL.promo || 0) + discL; PROMO.totalDiscountYuan += discL;
    } else LL.revenue += gL * pp.price;
    LL.varCost += mvL * Math.max(0, pp.cost - rawCostPerBottle(pp));
    AUDIT17.produced[pp.id] = (AUDIT17.produced[pp.id] || 0) + mvL;
  });
  S.finished += good; S.orderDone += good;
  return good;
}
function lineFlowStep36(dtMin){
  var frozen = (typeof rawFrozen34 === "function") && rawFrozen34(traceFeedKey());
  var total = 0;
  lines.forEach(function(l){
    var mv = frozen ? 0 : Math.min(l.capQ, PACK_RATE * dtMin);
    l.capQ -= mv; l._prod36 = mv; total += mv; l.done += mv;
  });
  lines.forEach(function(l){
    var down = frozen || !l.on || l.faultLeft > 0 || (l.maintLeft||0) > 0 || (l.coLeft||0) > 0;
    var cap = down ? 0 : l.fillRate() * rampF22();
    var move = Math.min(l.queue, cap * dtMin, Math.max(0, LINE_Q_CAP - l.capQ + PACK_RATE * dtMin));
    l.queue -= move; l.capQ += move; l.lastMove = move; l.lastCap = cap; l.lastDt = dtMin;
  });
  var feedMove = 0;
  lines.forEach(function(l){
    if(frozen || !l.on || l.faultLeft > 0 || (l.maintLeft||0) > 0 || (l.coLeft||0) > 0 || l.drainTo) return;
    var avail = asepticOf36(l.pid);
    if(avail <= 0) return;
    var mvL = Math.min(avail, Math.max(0, LINE_Q_CAP - l.queue), l.fillRate() * dtMin * 1.25);
    if(mvL > 0){ l.queue += mvL; asepticAdd36(l.pid, -mvL); feedMove += mvL; }
  });
  ASEPTIC.lastFeed = feedMove; ASEPTIC.lastDt = dtMin;
  sterStarveLogTick37();   /* R37：线等料边沿触发因果日志（等料 ← 灭菌队列位置/在灭菌批次，同点对账） */
  return total;
}
window.__r36 = function(){
  return { lineCount: CONFIG.lineCount, lines: lines.map(function(l){ var pp = lineProd36(l); return { name: l.name, on: l.on, pid: l.pid, product: pp.name, coLeft: Math.round((l.coLeft||0) * 10) / 10, coTo: l.coTo, queue: Math.round(l.queue), capQ: Math.round(l.capQ), done: Math.round(l.done), status: lineStatus(l).txt }; }),
           asepticByProd: (function(){ var o = {}; PRODUCTS.forEach(function(p){ o[p.id] = Math.round(asepticOf36(p.id)); }); return o; })(),
           tanks: tankAudit36().tanks, tankAuditOk: tankAudit36().ok, migration: { line4Refund: MIG36.line4Refund, count: MIG36.count },
           upstream: { blendBatch: BP.batch, blendStage: (typeof curBlendStage === "function" && curBlendStage()) ? curBlendStage().name : "—", sterQueue: Math.round(stations[2].queue), sterFeed: STER_FEED.productName + " #" + STER_FEED.num, blendQueue: Math.round(stations[1].queue), supplyQueue: Math.round(stations[0].queue) },
           traceAudit: (typeof TRACEAUDIT34 !== "undefined" && TRACEAUDIT34.checks) ? TRACEAUDIT34.checks : null,
           asepticTotal: Math.round(ASEPTIC.stock), upstreamProduct: product.id,
           ledgerFinished: (function(){ var o = {}; PRODUCTS.forEach(function(p){ o[p.id] = Math.round(ledger[p.id].finished); }); return o; })() };
};
var CO_MINUTES = CONFIG.changeoverMinutes, CO_FEE = CONFIG.changeoverFee;

