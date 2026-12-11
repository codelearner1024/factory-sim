"use strict";
/* ================= R52 · 双线 OEE 看板 + ecoCarbonRun 定案（R52-B） =================
 * __r52()：按线 OEE 两档（当日 / 近 7 日）全量读数 + eco 定案摘要。
 * __r52Probe.oeeRun()：① 独立重算——探针在每步 step() 调用前采样本线状态
 *   （与 oeeTick52 在 step 顶部的观察点同位、同优先级），自累分子分母后与
 *   OEE52 累计增量逐项比对（差应为 0）；act 以流量段独立计数 l.done 增量
 *   对账、good 以分产品台账 finished 增量合计对账（窗口内不换产品）。
 *   ② 故障注入——基线窗后经 applyFaultStart 给 1 号线注入已知时长故障，
 *   可用率下降量与注入时长（按备件口径与排班维修系数同式折算）方向+量级断言。
 * __r52Probe.ecoVerdictRun()：B 项定案复核——carbonAudit（R47 净口径重算）
 *   + 更新后 ecoCarbonRun（固定 1×、净口径判定、毛口径对照、段前相位对齐）。
 * __r52Check() = R51 全家桶 + r52 读数与断言。 */
function renderOee52(){
  var grid = document.getElementById("oee52Grid"); if(!grid) return;
  function pct(x){ return x === null ? "—" : (x * 100).toFixed(1) + "%"; }
  function cells(win, label){
    var a = oee52Agg(win);
    return lines.map(function(l, i){
      var c = a.sums[i], r = oee52Rates(c);
      return "<div class=\"dcell\"><div class=\"l\">" + l.name + "（" + lineProd36(l).name + "）· " + label + (win === "week" ? " · 覆盖 " + a.days + " 天" : "") + "</div>"
        + "<div class=\"v mono\" style=\"font-size:13px\">OEE " + pct(r.oee) + " ＝ 可用 " + pct(r.avail) + " × 性能 " + pct(r.perf) + " × 合格 " + pct(r.qual) + "</div>"
        + "<div class=\"v mono\" style=\"font-size:11.5px;line-height:1.55;font-weight:500\">计划 " + fmt(Math.round(c.plan)) + " 分 − 故障 " + c.fault.toFixed(1) + " / 保养 " + c.maint.toFixed(1) + " / 换型 " + c.co.toFixed(1) + " / 停电 " + c.outage.toFixed(1) + " 分<br>产出 " + fmt(Math.round(c.act)) + " / 理论 " + fmt(Math.round(c.theo)) + " 瓶 · 良品 " + fmt(Math.round(c.good)) + " 瓶</div></div>";
    }).join("");
  }
  grid.innerHTML = cells("day", "当日") + cells("week", "近 7 日");
}
window.__r52 = function(){
  function pub(win){
    var a = oee52Agg(win);
    return { days: a.days, lines: a.sums.map(function(c, i){
      var r = oee52Rates(c);
      function n2(x){ return Math.round(x * 100) / 100; }
      function p4(x){ return x === null ? null : Math.round(x * 10000) / 10000; }
      return { line: lines[i].name, pid: lines[i].pid, plan: n2(c.plan), fault: n2(c.fault), maint: n2(c.maint), co: n2(c.co), outage: n2(c.outage),
               theo: Math.round(c.theo), act: Math.round(c.act), good: Math.round(c.good),
               avail: p4(r.avail), perf: p4(r.perf), qual: p4(r.qual), oee: p4(r.oee) };
    }) };
  }
  return { cfg: CONFIG.r52, day: pub("day"), week: pub("week"), histDays: OEE52.hist.length,
           eco: { verdictNo: CONFIG.r52.ecoVerdict,
                  verdict: "探针方法陈旧（倍速未固定 + R26 毛电量口径 + 两段窗口未对齐生产相位），ESG 本体无差——carbonAudit 按 R47 净外购口径重算差 = 0、ecoCarbonRun 已更新为固定 1× + 净口径判定（毛口径留对照列）+ 段前对齐上游产品并确认在产" } };
};
window.__r52Probe = {
  oeeRun: function(){
    var wasFaults = S.faultsOn, wasRunning = S.running;
    S.faultsOn = false; S.running = true;
    var dt = 0.55, guard = 0;
    while(lines.some(function(l){ return l.faultLeft > 0 || (l.coLeft || 0) > 0 || (l.maintLeft || 0) > 0; }) && guard++ < 6000) step(dt);
    function snapCum(){ return OEE52.cum.map(function(c){ var o = oee52Blank(); Object.keys(o).forEach(function(k){ o[k] = c[k]; }); return o; }); }
    function delta(a, b, i){ var o = oee52Blank(); Object.keys(o).forEach(function(k){ o[k] = a[i][k] - b[i][k]; }); return o; }
    /* ① 独立重算窗（1500 步 ≈ 825 仿真分钟） */
    var N = 1500;
    var c0 = snapCum();
    var done0 = lines.map(function(l){ return l.done; });
    var led0 = {}; PRODUCTS.forEach(function(p){ led0[p.id] = ledger[p.id].finished; });
    var smp = lines.map(function(){ return oee52Blank(); });
    for(var i = 0; i < N; i++){
      lines.forEach(function(l, ix){
        if(!l.on) return;
        var s = smp[ix]; s.plan += dt;
        if(typeof STRESS !== "undefined" && STRESS.powerLeft > 0){ s.outage += dt; return; }
        if(l.faultLeft > 0){ s.fault += dt; return; }
        if((l.maintLeft || 0) > 0){ s.maint += dt; return; }
        if((l.coLeft || 0) > 0){ s.co += dt; return; }
        var pp = lineProd36(l);
        s.theo += S.filler * pp.fillFactor * shiftInfoAt(S.simMin + dt).capFactor * dt;   /* tick 在 simMin 推进后观察班次系数，采样同位折算 */
      });
      step(dt);
    }
    var diffs = { plan: 0, fault: 0, maint: 0, co: 0, outage: 0, theo: 0, act: 0 };
    lines.forEach(function(l, ix){
      ["plan", "fault", "maint", "co", "outage", "theo"].forEach(function(k){ diffs[k] = Math.max(diffs[k], Math.abs((OEE52.cum[ix][k] - c0[ix][k]) - smp[ix][k])); });
      diffs.act = Math.max(diffs.act, Math.abs((OEE52.cum[ix].act - c0[ix].act) - (l.done - done0[ix])));
    });
    var goodLed = 0; PRODUCTS.forEach(function(p){ goodLed += ledger[p.id].finished - led0[p.id]; });
    var good52 = lines.reduce(function(a, l, ix){ return a + (OEE52.cum[ix].good - c0[ix].good); }, 0);
    var goodDiff = Math.abs(good52 - goodLed);
    var maxDiff = Math.max(diffs.plan, diffs.fault, diffs.maint, diffs.co, diffs.outage, diffs.theo, diffs.act);
    /* ② 故障注入：基线窗 600 步 → 注入 → 修完 + 120 步尾窗 */
    function winRates(ix, steps){
      var a0 = snapCum();
      for(var j = 0; j < steps; j++) step(dt);
      return oee52Rates(delta(snapCum(), a0, ix));
    }
    var baseAvail = winRates(0, 600).avail;
    var hadSpare = SPARES.stock > 0;
    var repF = staffRepairFactor();
    var expectFault = (hadSpare ? CONFIG.r52.faultInjectMin : CONFIG.r52.faultInjectMin * CONFIG.r12.noSpareTimeFactor) / repF;
    var f0 = snapCum();
    applyFaultStart(lines[0], CONFIG.r52.faultInjectMin, "OEE 探针注入（R52）");
    var wSteps = 0;
    while(lines[0].faultLeft > 0 && wSteps++ < 800) step(dt);
    for(var t2 = 0; t2 < 120; t2++){ step(dt); wSteps++; }
    var dInj = delta(snapCum(), f0, 0), dInj1 = delta(snapCum(), f0, 1);
    var injRates = oee52Rates(dInj);
    var faultErr = Math.abs(dInj.fault - expectFault);
    var dropExpect = dInj.plan > 0 ? expectFault / dInj.plan : 0;
    var dropActual = (baseAvail === null || injRates.avail === null) ? null : baseAvail - injRates.avail;
    S.faultsOn = wasFaults; S.running = wasRunning;
    var recomputeOk = maxDiff < 1e-6 && goodDiff < 0.01;
    var injectOk = faultErr <= Math.max(1.65, expectFault * 0.12) && dropActual !== null && dropActual >= 0.4 * dropExpect && dInj1.fault <= 1.65;
    return { steps: N, diffs: diffs, maxDiff: maxDiff, goodDiff: Math.round(goodDiff * 1000) / 1000, recomputeOk: recomputeOk,
             baseAvail: baseAvail === null ? null : Math.round(baseAvail * 10000) / 10000,
             inject: { durMin: CONFIG.r52.faultInjectMin, hadSpare: hadSpare, repairFactor: repF,
                       expectFaultMin: Math.round(expectFault * 100) / 100, faultMin: Math.round(dInj.fault * 100) / 100, faultErr: Math.round(faultErr * 100) / 100,
                       planMin: Math.round(dInj.plan * 100) / 100, avail: injRates.avail === null ? null : Math.round(injRates.avail * 10000) / 10000,
                       dropActual: dropActual === null ? null : Math.round(dropActual * 10000) / 10000, dropExpect: Math.round(dropExpect * 10000) / 10000,
                       line1FaultMin: Math.round(dInj1.fault * 100) / 100 },
             ok: recomputeOk && injectOk };
  },
  /* B 项定案复核：ESG 本体（carbonAudit 净口径重算）+ 更新后 ecoCarbonRun 双跑。 */
  ecoVerdictRun: function(){
    var ca = window.__r26Probe.carbonAudit();
    var eco = window.__r26Probe.ecoCarbonRun(900);
    return { verdictNo: CONFIG.r52.ecoVerdict, carbonAudit: ca, eco: eco,
             oldVsNew: "旧方法三处陈旧：①碳式停留 R26 毛电量（现行 R47 净外购，扣窗口光伏自发量）；②倍速吃环境残留（4× 时 on 段产量 52 瓶、单瓶电耗 24,365.9 → false）；③两段窗口不对齐生产相位——冷启复跑实证 on 段产量 13.09 瓶（与 R51 记录同值），定格状态为上游在产苏打、双线等料，ECO 关段同相位同样等料，停摆与 ECO/ESG 本体无关。新方法：净口径判定 + 固定 1× + 每段先对齐上游至 1 号线产品并确认在产后开测、段内产量下限延长窗（steps 入返回值）。ESG 本体证据：carbonAudit 净口径重算差 = 0、pvRun 三行恒等差 0（本轮回归）",
             ok: ca.ok && eco.ok };
  }
};
window.__r52Check = function(){
  var c51 = window.__r51Check();
  var out = {}; Object.keys(c51).forEach(function(k){ out[k] = c51[k]; });
  out.r52 = window.__r52();
  var wk = oee52Agg("week"), dy = oee52Agg("day");
  var countersOk = wk.sums.every(function(c){ return Object.keys(c).every(function(k){ return isFinite(c[k]) && c[k] >= 0; }); })
    && dy.sums.every(function(c){ var r = oee52Rates(c); return (r.avail === null || (r.avail >= 0 && r.avail <= 1)) && (r.oee === null || (r.oee >= 0 && r.oee <= 1)); });
  out.r52assert = { configOk: !!(CONFIG.r52 && CONFIG.r52.weekDays === 7 && CONFIG.r52.ecoVerdict === "R52-B"),
                    panel: !!document.getElementById("oee52Grid"),
                    countersOk: countersOk, weekDays: wk.days,
                    whOk: window.__whCheck().ok };
  out.r52assert.ok = out.r52assert.configOk && out.r52assert.panel && out.r52assert.countersOk && out.r52assert.whOk;
  return out;
};
/* R59：求值期急切首渲已撤——OEE 节由 renderKpis 懒构建门在激活后同节奏首建（OEE52 子账在 step 结算同点累计，不依赖首渲） */

