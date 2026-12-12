"use strict";
/* R96 · state 清单化（Phase 2，只加注释不改代码）：本模块归属 core/state，
 * 状态变量：TRACE；
 * 同居函数（随状态节走、未拆）：traceKey / traceFeedKey / traceCurrentKey / traceEnsure / traceOnDischarge / traceAttribute / traceTickQC / tracePalletEntry / traceOnPallet / traceOnSlot / traceOnShip / traceReset。
 * 初始化顺序与变量名逐字未动；存档捕获登记见 platform/save.js 的 SAVE_CAPTURE_REGISTRY96。 */
/* ================= [M1] R15 · 批次追溯谱系 TRACE =================
 * 一批一卡：记录在真实事件点由状态机亲手写下，不事后编造——
 *  开批：traceEnsure（首次被任一事件引用时建卡：配方快照 + 原料批号 = 开批时罐区
 *    正在用的来料车次 RAW.arrivals+1，期初罐存记「期初罐存」）；
 *  出料：traceOnDischarge（advanceBlendBatch 出料完成点）记灭菌实测快照
 *    （STER_DYN 当时的 UHT 温度/预热/冷却/均质压力 + 工艺保持时间）；
 *  产量：traceAttribute（step 良品结算点）把每步 good 归属给当刻 STER_FEED 在制批，
 *    同时写 rec.bottles 与 TRACE.yieldByKey 两处——谱系产量与逐批台账同源同值，
 *    抽查差值恒 0（window.__r15().traceCheck）；灌装线集合与时段也在此累计；
 *  抽检：traceTickQC（step 在 stepQC 后比对 QC.samples 增量）把结果记给当刻在调批次；
 *  成托：logiStagePush 以当刻 STER_FEED 给托盘打 batchKey；入位 putXfer 完成点
 *    traceOnSlot 记货位；装车：叉车 pick 暂存托盘、truck 装车点 traceOnShip 记波次/车次。
 * 归档：records 留最近 CONFIG.r15.traceArchiveCap 批（换型不清、重置才清）；
 * 期初种子库存 26 托无 batchKey，谱系如实显示「期初库存（建账前）」。 */
var TRACE = { epoch: 0, records: [], byKey: {}, yieldByKey: {}, lastQcSamples: 0, viewKey: null, qcTimes: [] };   /* R34：qcTimes = 全部抽检事件时刻（完整性自检「应检批次」分母的判定源，与 traceTickQC 同点写） */
function traceKey(pid, num, epoch){ return pid + "@" + (epoch == null ? TRACE.epoch : epoch) + "#" + num; }
function traceFeedKey(){ var e = (typeof STER_FEED !== "undefined" && STER_FEED.epoch != null) ? STER_FEED.epoch : TRACE.epoch; return traceKey(STER_FEED.productId, STER_FEED.num, e); }
function traceCurrentKey(){ return traceKey(product.id, BP.batch, TRACE.epoch); }
function traceEnsure(key, pid, num){
  var rec = TRACE.byKey[key];
  if(rec) return rec;
  var p = null; PRODUCTS.forEach(function(x){ if(x.id === pid) p = x; });
  var rc = p ? recipeOf(p) : null;
  rec = { key: key, num: num, productId: pid, productName: p ? p.name : pid,
    recipeName: rc ? rc.name : "—", batchL: rc ? rc.batchL : 0,
    ingredients: rc ? rc.ingredients.map(function(ing){ return { name: ing.name, amount: ing.amount, unit: ing.unit, from: ing.from }; }) : [],
    rawLot: (typeof RAW !== "undefined" && RAW.arrivals > 0) ? "罐区来料第 " + (RAW.arrivals + 1) + " 车次" : "期初罐存",
    rawLotIds: [],   /* R34：结构化原料批归属（出料点由 rawLotsForDischarge34 按 FIFO 消耗归属写定；此前 rawLot 仅文本车次、无反查能力） */
    bornMin: S.simMin, dischargeMin: null,
    ster: null,
    fillStart: null, fillEnd: null, lines: [], bottles: 0,
    qc: null, qcCount: 0,
    pallets: []   /* {seq, slotLabel|null, wave|null, trip|null} */ };
  TRACE.byKey[key] = rec; TRACE.records.push(rec);
  while(TRACE.records.length > CONFIG.r15.traceArchiveCap){ var old = TRACE.records.shift(); if(TRACE.byKey[old.key] === old) delete TRACE.byKey[old.key]; if(TRACE.viewKey === old.key) TRACE.viewKey = null; }
  return rec;
}
function traceOnDischarge(num, p){
  var key = traceKey(p.id, num, TRACE.epoch);
  var rec = traceEnsure(key, p.id, num);
  rec.dischargeMin = S.simMin;
  rec.rawLotIds = rawLotsForDischarge34();   /* R34：本批用料的原料批集合在此定版（自上批出料以来被领料消耗到的全部原料批，FIFO 归属） */
  var sp = sterProcOf(p);
  rec.ster = { tempC: Math.round(STER_DYN.tempC), preheatC: Math.round(STER_DYN.preheatC), coolOutC: Math.round(STER_DYN.coolOutC),
               homogP1: Math.round(STER_DYN.homogP1), homogP2: Math.round(STER_DYN.homogP2), holdSec: sp.holdSec,
               targetTempC: sp.uhtTempC };
  if(typeof STER_FEED !== "undefined") STER_FEED.epoch = TRACE.epoch;
  if(typeof traceAudit34 === "function") traceAudit34();   /* R34：谱系自检常驻触发之一——每批出料归档后跑一次（与 navGate 同级；自检纯读数、不改状态） */
}
function traceAttribute(good){
  if(!(good > 0) || typeof STER_FEED === "undefined") return;
  var key = traceFeedKey();
  var rec = traceEnsure(key, STER_FEED.productId, STER_FEED.num);
  rec.bottles += good;
  TRACE.yieldByKey[key] = (TRACE.yieldByKey[key] || 0) + good;
  if(rec.fillStart === null) rec.fillStart = S.simMin;
  rec.fillEnd = S.simMin;
  lines.forEach(function(l){ if(l.on && l.faultLeft <= 0 && (l.lastMove || 0) > 0 && rec.lines.indexOf(l.name) < 0) rec.lines.push(l.name); });
}
function traceTickQC(){
  if(QC.samples <= TRACE.lastQcSamples) return;
  TRACE.lastQcSamples = QC.samples;
  TRACE.qcTimes.push(S.simMin);   /* R34：抽检事件时刻留痕（自检判定「应检批次」= 生产窗口覆盖任一抽检时刻的批次） */
  var rec = traceEnsure(traceCurrentKey(), product.id, BP.batch);
  rec.qc = { result: QC.lastResult, atMin: QC.lastAt, sampleNo: QC.samples };
  rec.qcCount++;
}
function tracePalletEntry(rec, seq){
  for(var i = 0; i < rec.pallets.length; i++) if(rec.pallets[i].seq === seq) return rec.pallets[i];
  var e = { seq: seq, slotLabel: null, wave: null, trip: null };
  rec.pallets.push(e); return e;
}
function traceOnPallet(key, seq){ if(!key) return; var rec = TRACE.byKey[key]; if(rec) tracePalletEntry(rec, seq); }
function traceOnSlot(pallet, label){
  if(!pallet || !pallet.batchKey) return;
  var rec = TRACE.byKey[pallet.batchKey]; if(!rec) return;
  tracePalletEntry(rec, pallet.seq).slotLabel = label;
}
function traceOnShip(pallet, wave, trip){
  if(!pallet || !pallet.batchKey) return;
  var rec = TRACE.byKey[pallet.batchKey]; if(!rec) return;
  var e = tracePalletEntry(rec, pallet.seq); e.wave = wave; e.trip = trip;
}
function traceReset(){
  TRACE.records = []; TRACE.byKey = {}; TRACE.yieldByKey = {}; TRACE.lastQcSamples = 0; TRACE.viewKey = null; TRACE.epoch = 0; TRACE.qcTimes = [];
  var tr = $("traceResult"); if(tr) tr.innerHTML = '<div class="qempty">尚无批次谱系 · 开工并完成一轮调配出料后，这里会出现可查的批次。</div>';
}

