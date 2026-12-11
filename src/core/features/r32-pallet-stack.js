"use strict";
/* ================= R32 · 码垛旁堆积定案（分段埋点 + 全量可视化 + 假垛清除 + 满位增援） =================
 * __r32()：分段读数（与 __palletizer().seg32 同源）+ 产线假垛残数（应恒 0）。
 * __r32Probe.stage60()：默认负荷 1× 泵 CONFIG.r32.stage60Min 仿真分钟，逐片
 *   （__pumpSim 5 秒切片）采样六段 now 并累计段峰值，逐片断言画面 = 账本：
 *   队列绘制数 = caseQueue、瓶账绘制 + 溢出 = 瓶账折箱、暂存垛可见数 = 账面
 *   非滑行托数；任一片不符即 sync.bad 计数。结论口径：哪一段真在涨看 peakDuring
 *   与 full 等待累计，同步是否成立看 sync.bad（须 0），守恒看 whOk。
 * __r32Check() = R31 全家桶 + r32 读数。 */
window.__r32 = function(){
  var chal = {};
  CHAL_DEFS32.forEach(function(d){ var ev = chalEval32(d.key); chal[d.key] = { label: d.label, cur: ev.cur, curTxt: ev.curTxt, target: ev.target, tgtTxt: ev.tgtTxt, pct: Math.round(ev.pct * 1000) / 1000, done: CHAL32.done[d.key] != null, doneAtMin: CHAL32.done[d.key] != null ? CHAL32.done[d.key] : null, src: d.src }; });
  return { seg: window.__palletizer().seg32,
           lineStackGoods: (typeof D !== "undefined" && D.lineDyn) ? D.lineDyn.reduce(function(a, d){ return a + (d.stack ? d.stack.length : 0); }, 0) : null,
           challenges: chal, chalDoneCount: chalDoneCount32(), chalTotal: CHAL_DEFS32.length, chalHidden: CHAL32.hidden,
           cmdk: window.__cmdk32(),
           cfg: CONFIG.r32 };
};
window.__r32Probe = {
  stage60: function(){
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var slices = Math.max(1, Math.round(CONFIG.r32.stage60Min / (5 * CONFIG.simMinutesPerRealSecond)));
    var pk = { bank: 0, queue: 0, forming: 0, cur: 0, stage: 0 };
    var fw0 = PAL.fullWaitMin, fc0 = PAL.fullCount, in0 = WH.inCases, comp0 = PAL.completed;
    var syncBad = 0, syncN = 0;
    for(var i = 0; i < slices; i++){
      window.__pumpSim(5);
      var s = window.__palletizer().seg32;
      if(s.bankNowBottles > pk.bank) pk.bank = s.bankNowBottles;
      if(s.queueNow > pk.queue) pk.queue = s.queueNow;
      if(s.formingNow > pk.forming) pk.forming = s.formingNow;
      if(s.curNow > pk.cur) pk.cur = s.curNow;
      if(s.stageNow > pk.stage) pk.stage = s.stageNow;
      syncN++;
      if(s.vis.queueDrawn !== s.queueNow || s.vis.bankCases !== s.bankNowCases ||
         s.vis.bankDrawn + s.vis.bankOverflow !== s.vis.bankCases ||
         s.vis.stageStacksVisible !== s.vis.stageLedgerVisible) syncBad++;
    }
    var end = window.__palletizer().seg32, wh = window.__whCheck();
    return { simMinutes: Math.round(slices * 5 * CONFIG.simMinutesPerRealSecond * 10) / 10,
      segments: {
        bank:    { nowBottles: end.bankNowBottles, peakDuringBottles: pk.bank, peakSessionBottles: end.bankPeakBottles },
        queue:   { now: end.queueNow, peakDuring: pk.queue, peakSession: end.queuePeak, cap: CONFIG.r14.caseBufferCap },
        forming: { now: end.formingNow, peakDuring: pk.forming, cap: CONFIG.r14.casesPerLayer },
        cur:     { now: end.curNow, peakDuring: pk.cur, cap: palletCasesPerPallet() },
        full:    { countDuring: PAL.fullCount - fc0, waitMinDuring: Math.round((PAL.fullWaitMin - fw0) * 10) / 10, countSession: end.fullCount, waitMinSession: end.fullWaitMin },
        stage:   { now: end.stageNow, peakDuring: pk.stage, peakSession: end.stagePeak, cap: CONFIG.r9.stagePos.length }
      },
      delivered: { palletsCompletedDuring: PAL.completed - comp0, inboundPutDuring: WH.inCases - in0 },
      sync: { samples: syncN, bad: syncBad, vis: end.vis },
      whOk: wh.ok,
      ok: syncBad === 0 && wh.ok && pk.stage <= CONFIG.r9.stagePos.length };
  },
  /* R32 打包轮 A 项可达性探针：基线（七条当前值/目标）→ 脚本化经营完成 ≥2 条 →
   * 复核完成留痕。手法如实标注：cash = 真实贷款动作（最大档 ¥600,000，验后还原
   * CASH 全量快照，完成留痕保留——判定路径真实走过）；oee = 故障计数清零后满速
   * 清净泵跑（验后还原计数）；sat90 = 满意度采样置高后走真实 archiveDay 连归
   * 三天（验后移除构造归档并重取 DAYREP.base、还原 SAT 采样）。 */
  chalRun: function(){
    var base = {};
    CHAL_DEFS32.forEach(function(d){ var ev = chalEval32(d.key); base[d.key] = { curTxt: ev.curTxt, tgtTxt: ev.tgtTxt, pct: Math.round(ev.pct * 100) / 100, doneBefore: CHAL32.done[d.key] != null }; });
    var completed = [], methods = {};
    /* ① 现金：真实贷款 */
    var cashSnap = JSON.stringify({ loans: CASH.loans, disbursed: CASH.disbursed, repaidPrincipal: CASH.repaidPrincipal, interestPaid: CASH.interestPaid, interestExpensed: CASH.interestExpensed, nextId: CASH.nextId });
    var balB = cashBalance29();
    var took = takeLoan29(2);
    renderChal32();
    if(took && CHAL32.done.cash != null && completed.indexOf("cash") < 0) completed.push("cash");
    methods.cash = "takeLoan29(2) ¥600,000 · 余额 " + fmtMoney(balB) + " → " + fmtMoney(cashBalance29());
    var cs = JSON.parse(cashSnap);
    CASH.loans = cs.loans; CASH.disbursed = cs.disbursed; CASH.repaidPrincipal = cs.repaidPrincipal; CASH.interestPaid = cs.interestPaid; CASH.interestExpensed = cs.interestExpensed; CASH.nextId = cs.nextId;
    /* ② OEE：清净起跑满速泵 */
    var faultSnap = stations.map(function(s){ return s.faults; }).concat(lines.map(function(l){ return l.faults; }));
    stations.forEach(function(s){ s.faults = 0; }); lines.forEach(function(l){ l.faults = 0; });
    if(!S.running){ S.running = true; var pb2 = $("playBtn"); if(pb2) pb2.textContent = "⏸ 暂停"; }
    for(var i = 0; i < 44; i++) window.__pumpSim(5);   /* ≈121 仿真分钟清净满速 */
    renderChal32();
    var oeeNow = oee();
    if(CHAL32.done.oee != null && completed.indexOf("oee") < 0) completed.push("oee");
    methods.oee = "故障计数清零 + 满速泵 ≈121 仿真分钟 · oee() = " + (oeeNow == null ? "—" : oeeNow.toFixed(3)) + "（线 " + Math.round(CONFIG.r32.chalOeeMin * 100) + "%）";
    stations.forEach(function(s, j){ s.faults = faultSnap[j]; });
    lines.forEach(function(l, j){ l.faults = faultSnap[stations.length + j]; });
    /* ③ 满意度保持：采样置高 + 真实归档三天 */
    var histLen0 = DAYREP.history.length;
    var satSnap = { value: SAT.value, accV: SAT.accV, accN: SAT.accN };
    for(var d3 = 0; d3 < 3; d3++){ SAT.accV = 95 * 20; SAT.accN = 20; archiveDay(); }
    renderChal32();
    if(CHAL32.done.sat90 != null && completed.indexOf("sat90") < 0) completed.push("sat90");
    methods.sat90 = "SAT 当日采样置 95 分 ×20 样本 + archiveDay ×3（真实归档路径）";
    if(DAYREP.history.length > histLen0) DAYREP.history.splice(0, DAYREP.history.length - histLen0);
    DAYREP.base = dayrepSnapshot();
    SAT.value = satSnap.value; SAT.accV = satSnap.accV; SAT.accN = satSnap.accN;
    __chalSig32 = ""; renderChal32();
    return { baselines: base, completedNow: completed, methods: methods,
             doneCountAfter: chalDoneCount32(),
             ok: completed.length >= 2 };
  },
  /* R32 打包轮 B 项探针：索引同源生成计数 + 四路查询（功能词/批次/无结果）+ 直达点选 */
  cmdkRun: function(){
    cmdkOpen32();
    var byKind = window.__cmdk32().byKind, idx = CMDK32.items.length;
    var inp = $("cmdkInput");
    function q(s){ inp.value = s; cmdkQuery32(); return CMDK32.shown.map(function(x){ return x.kind + ":" + x.label; }); }
    var rPal = q("码垛"), rLoan = q("贷款"), rBatch = q("批次"), rNone = q("zzzqqq");
    inp.value = "俯瞰"; cmdkQuery32();
    var firstKind = CMDK32.shown.length ? CMDK32.shown[0].kind : null;
    if(CMDK32.shown.length) cmdkPick32(0);
    return { indexed: idx, byKind: byKind,
             qPalletizer: rPal.slice(0, 3), qLoan: rLoan.slice(0, 3), qBatch: rBatch.slice(0, 3), qNoneCount: rNone.length,
             pickedKind: firstKind, closedAfterPick: !CMDK32.isOpen,
             ok: idx > 40 && rPal.length > 0 && rLoan.length > 0 && rNone.length === 0 && !CMDK32.isOpen };
  },
  /* R32 打包轮 C 项：存档往返两组目标进度（新手链 + 经营挑战 done/隐藏全等） */
  saveGoalsRun: function(){
    var t0 = JSON.stringify(TASKS30.done), c0 = JSON.stringify(CHAL32.done);
    var th0 = TASKS30.hidden, ch0 = CHAL32.hidden;
    var env = saveBuildEnvelope();
    var err = saveValidate(env);
    if(err) return { ok: false, stage: "validate", err: err };
    TASKS30.done = {}; CHAL32.done = {};   /* 篡改现场：恢复后须与存档前逐字一致才算往返不丢 */
    var wh = saveRestore(env.payload);
    var back = { tasksEq: JSON.stringify(TASKS30.done) === t0, chalEq: JSON.stringify(CHAL32.done) === c0,
                 taskHidden: TASKS30.hidden === th0, chalHidden: CHAL32.hidden === ch0, whOk: wh.ok };
    return { before: { tasks: t0, chal: c0 }, back: back,
             ok: back.tasksEq && back.chalEq && back.taskHidden && back.chalHidden && back.whOk };
  }
};
window.__r32Check = function(){
  var c31 = window.__r31Check();
  var out = {}; Object.keys(c31).forEach(function(k){ out[k] = c31[k]; });
  out.r32 = window.__r32();
  out.r32pack = { chalDone: chalDoneCount32(), chalTotal: CHAL_DEFS32.length, cmdkIndexed: CMDK32.items.length || cmdkBuildIndex32().length, navGate: window.__r28Probe && window.__r28Probe.navGate ? "see-probe" : null };
  return out;
};

