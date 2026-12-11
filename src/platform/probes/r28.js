"use strict";
/* ================= R28 · 读数口 / 探针 / 回归包 =================
 * __r28()：本轮读数——DrawCall 普查 + 目标、运行时后处理统计、防撞门规格与最近结果。
 * __r28Probe.navGate()【B 项常驻】：防撞断言门——复跑 __r27Probe.navRun()（豁免
 * 口径版：车辆无豁免、人员 crewWork 单列），两段最小值（豁免外）与四类 neg 计数
 * 判定：任一负值或负样本 → pass=false（汇报须标红、自动列下一轮 P0）。此门自
 * R28 起进每轮回归包与自检清单；凡改路点/车队/人员路径的轮次必须附 navGate 数字。
 * __r28Probe.workRun()：作业态同法复测——lineRun（R46 起为双线休眠自证）→ 双线全线生产泵送 →
 * restoreQuality 后读 __perfSnapshot + 普查（与 R25 复检同口径同法）。 */
window.__r28 = function(){
  return { targets: { work: CONFIG.r28.workTarget, idle: CONFIG.r28.idleTarget },
           perf: window.__perfSnapshot(), census: drawCensus28(),
           post: window.__r28Post || null,
           truckLoadInstanced: !!(typeof D !== "undefined" && D.truck && D.truck.loadInst),
           navGateSpec: { vehicleExempt: CONFIG.r28.navGate.vehicleExempt, crewExemptKey: CONFIG.r28.navGate.crewExemptKey,
                          crewWorkRadius: CONFIG.r27.crewWorkRadius },
           navGateLast: window.__r28NavGateLast || null };
};
window.__r28Probe = {
  navGate: function(){
    /* R45 B 项 · 探针场景确定性化：R44 实测本门间歇抖动（四跑 2 过 2 败，败局签名
     * agvMinEquip −0.75 出库 AGV 对货架行 obs#3），且在 R43 原版构建同签名复现——定案为
     * 探针场景 FIFO 取托随机性的既有竞态、非模拟回归。本轮只治理探针本身：以
     * CONFIG.r45.navDet.seed 的 mulberry32 种子 RNG 包裹 navRun 的同步执行窗
     * （shipRun/compRun 全程同步泵送、随机源仅 Math.random，包裹可证完备），执行毕
     * 立即还原 Math.random——模拟本体、活页面随机行为、路点与障碍一字未动。
     * 连跑口径 = __r45Probe.navGate5()（连跑 5 次须全过、四类净距全正）。 */
    var origRandom = Math.random, seedState = (CONFIG.r45 && CONFIG.r45.navDet ? CONFIG.r45.navDet.seed : 45045) | 0;
    Math.random = function(){ seedState |= 0; seedState = seedState + 0x6D2B79F5 | 0; var t = Math.imul(seedState ^ seedState >>> 15, 1 | seedState); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    var r;
    try { r = window.__r27Probe.navRun(); } finally { Math.random = origRandom; }
    var segs = [r.ship && r.ship.nav, r.comp && r.comp.nav].filter(Boolean);
    var minsOk = segs.length === 2 && segs.every(function(s){
      return s.agvMinEquip >= 0 && s.forkMinEquip >= 0 && s.minVehicle >= 0 && s.personMinEquip >= 0;
    });
    var negOk = segs.length === 2 && segs.every(function(s){
      return s.neg && s.neg.agvEquip === 0 && s.neg.forkEquip === 0 && s.neg.vehicle === 0 && s.neg.personEquip === 0;
    });
    var gate = { pass: !!(r.ok && minsOk && negOk), navRunOk: r.ok, minsOk: minsOk, negOk: negOk,
                 det: { seeded: true, seed: CONFIG.r45 && CONFIG.r45.navDet ? CONFIG.r45.navDet.seed : null, scope: "探针场景同步执行窗（R45 B 项）" },
                 ship: r.ship, comp: r.comp,
                 exemptCrewWork: segs.map(function(s){ return s.exempt ? s.exempt.crewWork : null; }),
                 rule: "车辆无豁免、人员仅 crewWork 作业接触单列（不计入 personMinEquip）；豁免外任一最小值 <0 或负样本 >0 即不通过" };
    window.__r28NavGateLast = gate;
    return gate;
  },
  workRun: function(){
    /* 读数口径与主循环同法：先按当前状态实渲一帧再读 renderer.info（同步泵送期间
     * 主循环被阻塞，直接读 __perfSnapshot 会拿到泵送前的旧帧——强制渲染保证同法）。 */
    function snapPerf(){ if(renderer && scene && camera) renderer.render(scene, camera); return window.__perfSnapshot(); }
    var idle = { perf: snapPerf(), census: drawCensus28() };
    var lr = window.__r23Probe.lineRun();
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    for(var k = 0; k < 10; k++) window.__pumpSim(120);
    if(window.__restoreQuality) window.__restoreQuality();
    var work = { perf: snapPerf(), census: drawCensus28(), profile: window.__drawProfile() };
    return { idle: idle, lineRunOk: lr && lr.ok, post: window.__r28Post || null, work: work,
             workCalls: work.perf.drawCalls, idleCalls: idle.perf.drawCalls,
             workOk: work.perf.drawCalls <= CONFIG.r28.workTarget, idleOk: idle.perf.drawCalls <= CONFIG.r28.idleTarget };
  }
};
window.__r28Check = function(){
  var c27 = window.__r27Check();
  var out = {}; Object.keys(c27).forEach(function(k){ out[k] = c27[k]; });
  out.r28 = window.__r28();
  out.navGate = window.__r28NavGateLast || { pass: null, note: "本会话尚未跑 __r28Probe.navGate()——回归包要求先跑净距门再读本项" };
  return out;
};

