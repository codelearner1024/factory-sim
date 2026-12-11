"use strict";
/* ================= R27 · 读数口与复测探针（P0 防撞定案） =================
 * __r27()：当前 __navStats 全量（含 worst 定位串 / neg 负样本计数 / exempt
 * 豁免计数）+ 修复参数。__r27Probe.navRun()：受控复测——重置统计后完整跑
 * 一轮入库—出库—装车发货波次（shipRun 3 仿真小时）再接 2 倍速混合车队
 * 长跑（compRun 120 泵送秒），两段各自的净距最小值/负样本数一并给出；
 * ok = 两段 agvMinEquip 与 minVehicle（豁免外）均 ≥ 0 且负样本为 0。
 * __r27Check() = R26 全家桶 + r27 读数。 */
window.__r27 = function(){
  var ns = window.__navStats;
  function fin(v){ return isFinite(v) ? Math.round(v * 100) / 100 : null; }
  return {
    nav: { agvMinEquip: fin(ns.agvMinEquip), forkMinEquip: fin(ns.forkMinEquip),
           minVehicle: fin(ns.minVehicle), minPerson: fin(ns.minPerson),
           personMinEquip: fin(ns.personMinEquip), samples: ns.samples,
           worst: ns.worst || {}, neg: ns.neg || {}, exempt: ns.exempt || {} },
    cfg: CONFIG.r27
  };
};
window.__r27Probe = {
  navRun: function(){
    window.__resetNavStats();
    var r1 = window.__r19Probe.shipRun(3, 1);
    var ns1 = JSON.parse(JSON.stringify(window.__navStats, function(k, v){ return v === Infinity ? null : v; }));
    window.__resetNavStats();
    var r2 = window.__r18Probe.compRun(120, 2, true);
    var ns2 = JSON.parse(JSON.stringify(window.__navStats, function(k, v){ return v === Infinity ? null : v; }));
    function seg(ns){ return { agvMinEquip: ns.agvMinEquip, forkMinEquip: ns.forkMinEquip, minVehicle: ns.minVehicle,
      minPerson: ns.minPerson, personMinEquip: ns.personMinEquip, samples: ns.samples, neg: ns.neg, exempt: ns.exempt, worst: ns.worst }; }
    var s1 = seg(ns1), s2 = seg(ns2);
    return { ship: { inTail: r1.inTail, outTail: r1.outTail, chainCapacityPerMin: r1.chainCapacityPerMin, whOk: r1.wh.ok, nav: s1 },
             comp: { inDelta: r2.inDelta, stageTailAvg: r2.stageTailAvg, whOk: r2.wh.ok, nav: s2 },
             ok: s1.agvMinEquip >= 0 && s1.minVehicle >= 0 && s2.agvMinEquip >= 0 && s2.minVehicle >= 0 &&
                 s1.neg.agvEquip === 0 && s1.neg.vehicle === 0 && s2.neg.agvEquip === 0 && s2.neg.vehicle === 0 };
  }
};
window.__r27Check = function(){
  var c26 = window.__r26Check();
  var out = {}; Object.keys(c26).forEach(function(k){ out[k] = c26[k]; });
  out.r27 = window.__r27();
  return out;
};

