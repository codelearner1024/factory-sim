"use strict";
/* ================= R19 · 读数口与探针包 =================
 * __r19()：本轮单一读数口（出库链参数 + 交接位 + 时间基准审计结论指针）。
 * __r19Probe.shipRun(simHours, speed)：连续生产长跑——按 __pumpSim 同口径推进
 * simHours 个仿真小时，每 30 仿真分钟采样一次（入库/出库累计、货架占用、暂存），
 * 给出两条累计曲线尾值与差、货架占用峰值/尾值、滚动 30 仿真分钟出库速率峰值
 * （链路运力估计：有积压可清时该值即链路天花板），以及守恒复核。
 * __r19Check()：例行回归结论包（R18 全量 + 出库链参数在位）。 */
window.__r19 = function(){
  return { shipTargetPerMin: CONFIG.r19.shipTargetPerMin, agvSpeed: CONFIG.r9.agvSpeed, xferSeconds: CONFIG.r9.xferSeconds,
           handoverSlots: CONFIG.r8.handoverSlots.length, dockForkSpeed: CONFIG.r19.dockForkSpeed,
           truckTurnSec: Math.round((60.6 / CONFIG.r19.truckDepartSpeed + CONFIG.r19.truckAwaySec + 60.6 / CONFIG.r19.truckArriveSpeed) * 10) / 10,
           fleetSize: window.__r17().palletFix.fleetSize, sat: window.__sat() };
};
window.__r19Probe = {
  shipRun: function(simHours, speed){
    var prevSpeed = S.speed;
    S.speed = speed;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var simMinPerPumpSec = CONFIG.simMinutesPerRealSecond * speed;
    var totalPumpSec = Math.round(simHours * 60 / simMinPerPumpSec);
    var in0 = WH.inCases, out0 = WH.outCases, samples = [], rackPeak = 0;
    var slices = Math.max(1, Math.round(totalPumpSec / 5)), sampleEvery = Math.max(1, Math.round(30 / (simMinPerPumpSec * 5)));
    for(var i = 0; i < slices; i++){
      window.__pumpSim(5);
      var chk = window.__whCheck();
      if(chk.slotsTaken > rackPeak) rackPeak = chk.slotsTaken;
      if(i % sampleEvery === 0 || i === slices - 1){
        samples.push({ simMin: Math.round(S.simMin), inCum: WH.inCases - in0, outCum: WH.outCases - out0,
                       rack: chk.slotsTaken, stage: LOGI.stage.length });
      }
    }
    /* 滚动 30 仿真分钟出库速率峰值（相邻采样点间隔恰为 30 仿真分钟时即逐段速率，取最大段） */
    var capRate = 0;
    for(var j = 1; j < samples.length; j++){
      var dMin = samples[j].simMin - samples[j-1].simMin;
      if(dMin > 0) capRate = Math.max(capRate, (samples[j].outCum - samples[j-1].outCum) / dMin);
    }
    var tailS = samples[samples.length - 1];
    var out = { simHours: simHours, speed: speed, pumpSec: totalPumpSec, samples: samples,
      inTail: tailS.inCum, outTail: tailS.outCum, gapTail: tailS.inCum - tailS.outCum,
      rackPeak: rackPeak, rackTail: tailS.rack, stageTail: tailS.stage,
      outAvgPerMin: Math.round((tailS.outCum / (simHours * 60)) * 100) / 100,
      chainCapacityPerMin: Math.round(capRate * 100) / 100,
      wh: window.__whCheck(), nav: window.__navStats };
    S.speed = prevSpeed;
    return out;
  }
};
window.__r19Check = function(){
  var c18 = window.__r18Check();
  return { wh: c18.wh, fineAudit: c18.fineAudit, traceCheck: c18.traceCheck, soda: c18.soda,
           cssSafeArea: c18.cssSafeArea, healthModel: c18.healthModel, market: c18.market,
           palletizer: c18.palletizer, marketAudit: c18.marketAudit, bigScreen: c18.bigScreen,
           sat: c18.sat, farCull: c18.farCull, r19: window.__r19() };
};
