"use strict";
/* ================= R21 · 读数口与探针包 =================
 * __r21()：本轮单一读数口（分段补偿当前值/4× 演算值/附加系数/附加电耗 + 促销状态/台账让利）。
 * __r21Probe.comp4Run(seconds)：4× 三组对照（新曲线 r21 / R18 旧上限 / 关补偿）同口径
 * __pumpSim 逐组跑——满格率/峰值/车辆电耗增量/高速附加增量/守恒（各组承接同一厂状态，
 * 以满格率为主判据）；跑后恢复倍速与补偿模式。
 * __r21Probe.promoRun(pumpSec)：促销闭环——先基线相（出库托/分 + 预警托数），再对
 * promoDefaultPid 产品真实开启促销跑 during 相：出库速率应升、预警托数应降、让利额
 * 台账增量与日报当日增量 0 差（discountZeroDiff），跑后结束促销。
 * __r21Probe.ageFifoRun()：库龄抽测——把一托在库托回拨到保质期 60%，验 ageSummary
 * 预警命中与 FIFO 最老托同源（该托 seq 本是种子最老时 fifoOldestIsThis 应为真），测后还原。
 * __r21Check()：例行回归结论包（R20 全量 + r21 读数）。 */
window.__r21 = function(){
  var s0 = S.speed; S.speed = 4; var compAt4 = vehComp(); S.speed = s0;
  return { comp: vehComp(), compAt4: Math.round(compAt4 * 100) / 100, residualAt4: Math.round(4 / compAt4 * 100) / 100,
           surchargeFactorNow: Math.round(vehSurchargeFactor() * 1000) / 1000, vehKwh: Math.round(VEH.totalKwh * 100) / 100,
           surchargeKwh: Math.round(VEH.surchargeKwh * 100) / 100, palComp: palComp(), palCompCap: CONFIG.r21.palCompCap,
           promo: { active: PROMO.active ? { pid: PROMO.active.pid, name: prodById(PROMO.active.pid).name, leftMin: Math.max(0, Math.round((PROMO.active.endsAtMin - S.simMin) * 10) / 10) } : null,
                    sessions: PROMO.sessions, arrivals: PROMO.arrivals, ledgerPromoTotal: Math.round(promoDiscountTotal() * 100) / 100,
                    sessionDiscount: Math.round(PROMO.totalDiscountYuan * 100) / 100, totalShipPallets: PROMO.totalShipPallets,
                    dayrepPromoYuan: Math.round((dayrepDelta().promoYuan || 0) * 100) / 100, dayrepPromoShip: dayrepDelta().promoShip || 0 },
           cfg: CONFIG.r21 };
};
window.__r21Probe = {
  comp4Run: function(seconds){
    seconds = seconds || 90;
    function run(mode){
      var prevMode = VEH.compMode, prevComp = VEH.compEnabled, prevSpeed = S.speed;
      VEH.compMode = (mode === "off") ? "r21" : mode; VEH.compEnabled = mode !== "off"; S.speed = 4;
      if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
      var series = [], fullN = 0, slices = Math.max(1, Math.round(seconds / 5)), kwh0 = VEH.totalKwh, sur0 = VEH.surchargeKwh;
      var compNow = vehComp();
      for(var i = 0; i < slices; i++){ window.__pumpSim(5); var st = LOGI.stage.length; series.push(st); if(st >= CONFIG.r9.stagePos.length) fullN++; }
      var out = { mode: mode, comp: Math.round(compNow * 100) / 100, stageFullFrac: Math.round(fullN / slices * 100) / 100,
                  stagePeak: Math.max.apply(null, series), vehKwhDelta: Math.round((VEH.totalKwh - kwh0) * 100) / 100,
                  surchargeDelta: Math.round((VEH.surchargeKwh - sur0) * 100) / 100, wh: window.__whCheck() };
      VEH.compMode = prevMode; VEH.compEnabled = prevComp; S.speed = prevSpeed;
      return out;
    }
    return { secondsEach: seconds, newCurve: run("r21"), oldCap: run("r18"), off: run("off") };
  },
  promoRun: function(pumpSec){
    pumpSec = pumpSec || 240;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var pid = promoDefaultPid();
    function phase(sec){
      var out0 = WH.outCases, warn0 = ageSummary().warn + ageSummary().stale, t0 = S.simMin;
      for(var p = 0; p < sec; p += 25) window.__pumpSim(25);
      var dMin = Math.max(1, S.simMin - t0), sum = ageSummary();
      return { outPallets: WH.outCases - out0, outPerMin: Math.round((WH.outCases - out0) / dMin * 100) / 100,
               warnNow: sum.warn + sum.stale, warnDelta: (sum.warn + sum.stale) - warn0, simMin: Math.round(dMin) };
    }
    var before = phase(Math.min(120, Math.floor(pumpSec / 2)));
    var led0 = ledger[pid].promo || 0, day0 = dayrepDelta().promoYuan || 0;
    if(PROMO.active) endPromo("探针接管");
    PROMO.selPid = pid; startPromo();
    var during = phase(pumpSec);
    var ledDelta = (ledger[pid].promo || 0) - led0, dayDelta = (dayrepDelta().promoYuan || 0) - day0;
    var res = { pid: pid, name: prodById(pid).name, before: before, during: during,
                outRateUp: during.outPerMin > before.outPerMin, warnDown: during.warnNow < before.warnNow,
                discountLedgerDelta: Math.round(ledDelta * 100) / 100, dayrepDiscountDelta: Math.round(dayDelta * 100) / 100,
                discountZeroDiff: Math.abs(ledDelta - dayDelta) < 0.01, promoShipPallets: PROMO.totalShipPallets, arrivalsDuringPromo: PROMO.arrivals, wh: window.__whCheck() };
    endPromo("探针结束");
    res.ok = res.discountZeroDiff && res.wh.ok;
    return res;
  },
  ageFifoRun: function(){
    var s = null; SLOTS.forEach(function(x){ if(!s && x.taken && !x.reserved) s = x; });
    if(!s) return { ok: false, note: "无在库托可回拨" };
    var keep = s.inAtMin, life = CONFIG.r20.age.shelfLifeDays[s.productId] || 180;
    s.inAtMin = S.simMin - life * 1440 * 0.6; LOGI.rackDirty = true;
    var sum = ageSummary(), hit = sum.warnSlots.indexOf(s) >= 0;
    var oldest = oldestTakenSlot();
    var out = { slot: slotLabel(s), fracSet: 0.6, warnHit: hit, warnTotal: sum.warn, staleTotal: sum.stale,
                fifoOldestSeq: oldest ? oldest.seq : null, thisSeq: s.seq, fifoOldestIsThis: !!oldest && oldest.seq === s.seq };
    s.inAtMin = keep; LOGI.rackDirty = true;
    out.ok = out.warnHit && !!oldest;
    return out;
  }
};
window.__r21Check = function(){
  var c20 = window.__r20Check();
  return { wh: c20.wh, fineAudit: c20.fineAudit, traceCheck: c20.traceCheck, soda: c20.soda,
           cssSafeArea: c20.cssSafeArea, healthModel: c20.healthModel, market: c20.market,
           palletizer: c20.palletizer, marketAudit: c20.marketAudit, bigScreen: c20.bigScreen,
           sat: c20.sat, farCull: c20.farCull, r19: c20.r19, r20: c20.r20, r21: window.__r21(), draw: drawProfile16() };
};
