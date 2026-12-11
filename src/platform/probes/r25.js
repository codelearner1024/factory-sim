"use strict";
/* ================= R25 · 读数口与探针包 =================
 * __r25()：演示状态与阶段日志 / 存档概览 / 性能复检参数。
 * __r25Probe.demoRun(maxPumpSec)：真实入口 startDemo 后以 __pumpSim 推进，
 *   直到演示自结束或泵送上限，返回各阶段证据（波次/抽检/产品切换/归档天数/守恒）。
 * __r25Probe.saveRoundTrip()：内存中构建信封 → 校验 → saveRestore 回填 →
 *   前后关键量对账（产量/库存/货位占用/利润/产品/归档天数）+ 守恒自检。
 * __r25Probe.saveReject()：三类坏存档（改一字节动校验和 / 版本改 99 / 删字段）
 *   逐一验证被拒且理由非空。
 * __r25Check() = R24 全家桶 + r25 读数。 */
window.__r25 = function(){
  var taken = 0; SLOTS.forEach(function(s){ if(s.taken) taken++; });
  return {
    demo: { on: DEMO.on, phase: DEMO.phase, healthTarget: DEMO.healthName, target: DEMO.target ? DEMO.target.id : null, log: DEMO.log.slice() },
    save: { lastMsg: SAVE25.lastMsg, slots: SLOTS.length, slotsTaken: taken, stage: LOGI.stage.length,
            historyDays: DAYREP.history.length, format: CONFIG.r25.save },
    perf: { farCullMaxEdge: CONFIG.r18.farCull.maxEdge, mobileLow: CONFIG.perf.mobileLow, idleTarget: CONFIG.r25.perf.idleTarget },
    cfg: CONFIG.r25
  };
};
window.__r25Probe = {
  demoRun: function(maxPumpSec){
    if(!startDemo()) return { ok: false, note: "演示启动失败（已在演示中或状态不允许）" };
    var t = 0, cap = maxPumpSec || 9000;
    while(DEMO.on && t < cap){ window.__pumpSim(25); t += 25; }
    return { finished: !DEMO.on, pumpSec: t, phases: DEMO.log.map(function(x){ return x.note; }),
             product: product.id, qcSamples: QC.samples, waves: WAVES, histDays: DAYREP.history.length,
             maintenances: PM.maintenances, warnings: PM.warnings, wh: window.__whCheck(),
             ok: !DEMO.on && DAYREP.history.length >= 1 && QC.samples >= 1 };
  },
  saveRoundTrip: function(){
    var snap = function(){ var tk = 0; SLOTS.forEach(function(s){ if(s.taken) tk++; });
      return { finished: S.finished, stock: WH.stockCases, taken: tk, profit: Math.round(totalProfit() * 100) / 100,
               product: product.id, hist: DAYREP.history.length, simMin: Math.round(S.simMin), slots: SLOTS.length,
               stage: LOGI.stage.length, sat: SAT.value }; };
    var before = snap();
    var env = saveBuildEnvelope();
    var err = saveValidate(env);
    if(err) return { ok: false, stage: "validate", err: err };
    var wh = saveRestore(env.payload);
    var after = snap();
    /* stage 不进等值判定：在途托盘恢复时按空闲位重派位号（在车上 ↔ 在暂存位是位置
     * 重分类、不是数量变化）；守恒由 stock/taken 等值 + wh.ok 恒等式把关 */
    return { before: before, after: after, wh: wh,
             ok: wh.ok && before.finished === after.finished && before.stock === after.stock && before.taken === after.taken &&
                 before.product === after.product && before.hist === after.hist && before.slots === after.slots };
  },
  saveReject: function(){
    var env = saveBuildEnvelope();
    var bad1 = JSON.parse(JSON.stringify(env)); bad1.payload.S.finished = (bad1.payload.S.finished || 0) + 1;      /* 动数据不动校验和 */
    var bad2 = JSON.parse(JSON.stringify(env)); bad2.version = 99;
    var bad3 = JSON.parse(JSON.stringify(env)); delete bad3.payload.slots;
    var r1 = saveValidate(bad1), r2 = saveValidate(bad2), r3 = saveValidate(bad3);
    return { checksum: r1, version: r2, missing: r3, ok: !!r1 && !!r2 && !!r3 };
  }
};
window.__r25Check = function(){
  var c24 = window.__r24Check();
  var out = {}; Object.keys(c24).forEach(function(k){ out[k] = c24[k]; });
  out.r25 = window.__r25();
  return out;
};

