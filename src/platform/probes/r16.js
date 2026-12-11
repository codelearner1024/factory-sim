"use strict";
/* ================= R16 · 读数口与回归探针包 =================
 * __r16()：本轮两项交付的单一读数口（DrawCall 分区 + 原料市场/采购）。
 * __r16Probe：定点推进工具（step/pump 同既有口径；setIdx 定点压价格指数；
 * runOneTanker 把一车补料从下单跑到落账，供采购计价对账）。
 * __r16Check()：例行回归的页面侧现成结论包——守恒 / 罚金三方 / 谱系抽查 /
 * CSS 安全区 / 苏打在册 / 健康度模型静态自洽 / 市场状态自洽，逐项带数字；
 * 长跑与三段补证等动态项仍走既有探针口（__r15Probe.longRun 等）。 */
window.__r16 = function(){
  return { draw: drawProfile16(), perf: window.__perfSnapshot(), market: window.__market() };
};
window.__r16Probe = {
  step: function(n, dt){ for(var i = 0; i < n; i++) step(dt || 0.55); return window.__r16(); },
  pump: function(n, dt){
    var d = dt || 0.55;
    for(var i = 0; i < n; i++){ step(d); if(i % 200 === 199) renderKpis(); }
    renderKpis();
    return window.__r16();
  },
  setIdx: function(v){
    var C = CONFIG.r16.market;
    MARKET.idx = Math.max(C.idxFloor, Math.min(C.idxCeil, v));
    MARKET.hist.push({ t: S.simMin, idx: Math.round(MARKET.idx * 1000) / 1000 });
    return window.__market();
  },
  setMode: function(m){ if(FILL_MODE_NAMES[m]) RAW.orderMode = m; return window.__market(); },
  orderNow: function(){ var ok = orderRawNow("manual"); renderKpis(); return { ok: ok, market: window.__market(), raw: window.__r13().raw }; },
  runOneTanker: function(maxSteps){
    var cap = maxSteps || 4000, i = 0;
    if(RAW.tanker === "idle") orderRawNow("manual");
    while(RAW.tanker !== "idle" && i < cap){ step(0.55); i++; if(i % 200 === 199) renderKpis(); }
    renderKpis();
    return { stepsUsed: i, tankerState: RAW.tanker, level: Math.round(RAW.level * 1000) / 1000,
             market: window.__market(),
             procureByProduct: PRODUCTS.reduce(function(m, p){ m[p.id] = Math.round((ledger[p.id].procure || 0) * 100) / 100; return m; }, {}),
             procureTotal: Math.round(PRODUCTS.reduce(function(a, p){ return a + (ledger[p.id].procure || 0); }, 0) * 100) / 100 };
  }
};
window.__r16Check = function(){
  var fine = window.__r13().fineAudit;
  var trace = window.__r15Probe.traceCheck();
  var css = cssSafeAreaCheck();
  var pm = window.__pm();
  var prods13 = window.__r13().products;
  var soda = null; prods13.forEach(function(p){ if(p.id === "soda") soda = p; });
  var mk = window.__market();
  return {
    wh: window.__whCheck(),
    fineAudit: { ledgerSum: fine.ledgerSum, totalFine: fine.totalFine, dayrepFine: fine.dayrepFine,
                 equal: Math.abs(fine.ledgerSum - fine.totalFine) < 0.001 && Math.abs(fine.totalFine - fine.dayrepFine) < 0.001 },
    traceCheck: trace,
    soda: { inCatalog: !!soda, products: prods13.length, sodaFinished: soda ? soda.ledgerFinished : null },
    cssSafeArea: css,
    healthModel: { entries: pm.health.length, allInRange: pm.health.every(function(h){ return h.health >= 0 && h.health <= 100; }),
                   warnThreshold: CONFIG.r15.warnThreshold, faultThreshold: CONFIG.r15.faultThreshold,
                   maintHealth: CONFIG.r15.maintHealth, pm: { warnings: pm.pm.warnings, maintenances: pm.pm.maintenances, degFaults: pm.pm.degFaults } },
    market: { idx: mk.idx, inRange: mk.idx >= CONFIG.r16.market.idxFloor && mk.idx <= CONFIG.r16.market.idxCeil,
              histLen: mk.hist.length, buys: mk.buys, mode: mk.orderMode },
    palletizer: window.__palletizer ? { specMatchesWh: window.__palletizer().spec.specMatchesWh, capacityRatio: window.__palletizer().capacityRatio } : null
  };
};
