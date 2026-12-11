"use strict";
/* ================= R81 · 报警治理：同源重复抑制（ISA-18.2 治理口径） =================
 * 本体口径见 CONFIG.r81 头注：判定在 almTick56 触发同点（supp81State /
 * st81.last 按来源记末次通过时刻）；本段 = 只读汇算 supp81Agg（窗口与
 * R77 洪水同窗 winDays）+ 治理格渲染 renderSupp81 + 开关/窗宽 setter +
 * 探针/存档校验/断言链。汇算纯只读零副作用（supp81State 仅在结构缺失
 * 时规范化、不动计数）；治理状态随 alm56 存档整体往返（saveCapture 的
 * clone25(ALM56) 同载、saveRestore 显式回填 supp81）。计时走仿真分钟
 * （总表第 79 项）。 */
function supp81Agg(){
  var st = supp81State();
  var now = S.simMin, winStart = Math.max(0, now - CONFIG.r77.winDays * 1440);
  var nowHi = now + 0.01;   /* 日志时刻按 0.01 取整落账、可比当刻 S.simMin 大半个量子——窗口上界放一个量子容差，防当刻事件被浮点边界滤掉（R81 探针实测定位） */
  var wlog = (st.log || []).filter(function(e){ return e && isFinite(e.min) && e.min >= winStart && e.min <= nowHi; });
  var bySrcW = {};
  wlog.forEach(function(e){ bySrcW[e.source] = (bySrcW[e.source] || 0) + 1; });
  var winBySrc = Object.keys(bySrcW).map(function(k){ return { source: k, n: bySrcW[k] }; }).sort(function(a, b){ return b.n - a.n; });
  var winPassed = (ALM56.log77 || []).filter(function(e){ return e && e.min >= winStart && e.min <= nowHi; }).length;
  var tot = wlog.length + winPassed;
  var bySrcLife = Object.keys(st.bySrc || {}).map(function(k){ return { source: k, n: st.bySrc[k] }; }).sort(function(a, b){ return b.n - a.n; });
  var sh86a = shelve86State();   /* R86：搁置汇算同点并入——治理恒等扩为三路 attempts = passed + suppressed + shelved */
  var wsh = (sh86a.log || []).filter(function(e){ return e && isFinite(e.min) && e.min >= winStart && e.min <= nowHi; });
  var shBySrcW = {};
  wsh.forEach(function(e){ shBySrcW[e.source] = (shBySrcW[e.source] || 0) + 1; });
  var winShelvedBySrc = Object.keys(shBySrcW).map(function(k){ return { source: k, n: shBySrcW[k] }; }).sort(function(a, b){ return b.n - a.n; });
  var shelvedBySrc = Object.keys(sh86a.bySrc || {}).map(function(k){ return { source: k, n: sh86a.bySrc[k] }; }).sort(function(a, b){ return b.n - a.n; });
  return { enabled: !!st.enabled, winMin: st.winMin,
           attempts: st.attempts, passed: st.passed, suppressed: st.suppressed,
           shelved: sh86a.shelved, shelvedBySrc: shelvedBySrc, winShelved: wsh.length, winShelvedBySrc: winShelvedBySrc,
           identOk: st.attempts === st.passed + st.suppressed + sh86a.shelved,
           bySrc: bySrcLife, winSuppressed: wlog.length, winPassed: winPassed,
           winRate: tot > 0 ? Math.round(wlog.length / tot * 1000) / 10 : 0, winBySrc: winBySrc };
}
function supp81Fp(){
  var st = supp81State();
  var sh86f = shelve86State();
  return maintFp54() + "|" + st.attempts + "|" + st.passed + "|" + st.suppressed + "|" + (ALM56.log77 || []).length + "|" + (st.log || []).length
       + "|" + sh86f.shelved + "|" + (sh86f.log || []).length + "|" + (sh86f.events || []).length;
}
var __supp81Sig = "";
function renderSupp81(){
  var el = document.getElementById("supp81Panel"); if(!el) return;
  var sg = supp81Agg();
  var sig = [sg.enabled ? 1 : 0, sg.winMin, sg.attempts, sg.passed, sg.suppressed, sg.shelved, Math.floor(S.simMin / 30)].join("|");
  if(sig === __supp81Sig) return; __supp81Sig = sig;
  var html = "";
  html += '<div style="margin:2px 0"><button class="tgl" data-supp81-toggle aria-pressed="' + (sg.enabled ? "true" : "false") + '">' + (sg.enabled ? "🛡 同源重复抑制：开" : "同源重复抑制：关") + '</button>'
        + ' <span style="opacity:.8">抑制窗</span> <button class="btn" data-supp81-win="-1" style="padding:1px 8px;font-size:12px">−</button> <b>' + sg.winMin + '</b> <button class="btn" data-supp81-win="1" style="padding:1px 8px;font-size:12px">＋</button> <span style="opacity:.8">仿真分钟（同源距上次通过触发不足此宽 → 抑制）</span></div>';
  html += '<div style="margin:2px 0">累计：触发尝试 <b>' + sg.attempts + '</b> = 通过 <b>' + sg.passed + '</b> + 被抑制 <b>' + sg.suppressed + '</b> + 搁置中 <b>' + sg.shelved + '</b>（三路恒等' + (sg.identOk ? "成立" : "异常") + "）"
        + (sg.enabled ? "" : " · 当前关闭：触发全量落账、与既有口径逐值一致") + "</div>";
  if(sg.bySrc.length) html += '<div style="margin:2px 0">逐源被抑制（累计）：' + sg.bySrc.map(function(x){ return "[" + x.source + "] " + x.n + " 次"; }).join("、") + "</div>";
  else html += '<div style="margin:2px 0;opacity:.75">逐源被抑制（累计）：尚无被抑制触发。</div>';
  html += '<div style="margin:2px 0;opacity:.75">被抑制的触发不进逐次触发日志、不刷新发生时刻，只在此落账计数；洪水分析格末行给窗口口径（逐源抑制数 + 抑制率）。开关与计数随存档保留。</div>';
  el.innerHTML = html;
}
function supp81SetEnabled81(on){
  var st = supp81State(); st.enabled = !!on;
  __supp81Sig = ""; if(typeof __flood77Sig !== "undefined") __flood77Sig = "";
  log("🛡 报警治理（R81 同源重复抑制）：" + (st.enabled ? "已开启——同一来源 " + st.winMin + " 仿真分钟内的重复触发将被抑制并落账计数（不入逐次触发日志、不刷新发生时刻），洪水 KPI 转按「通过触发」口径（洪水格内明示）" : "已关闭——报警触发恢复全量落账（与既有基线口径逐值一致）") + "。累计 被抑制 " + st.suppressed + " 次。", st.enabled ? "good" : "");
  renderSupp81(); if(typeof renderFlood77 === "function") renderFlood77();
}
function supp81SetWin81(min){
  var st = supp81State(); st.winMin = Math.max(1, Math.min(120, Math.round(min)));
  __supp81Sig = ""; if(typeof __flood77Sig !== "undefined") __flood77Sig = "";
  log("🛡 报警治理（R81）：抑制窗宽设为 " + st.winMin + " 仿真分钟（同源距上次通过触发不足此宽的重复触发被抑制）。");
  renderSupp81(); if(typeof renderFlood77 === "function") renderFlood77();
}
window.__supp81Set = supp81SetEnabled81; window.__supp81Win = supp81SetWin81;
window.__r81 = function(){
  return { cfg: CONFIG.r81, supp: supp81Agg() };
};
window.__r81Probe = {
  /* A 项探针：三态实测（全程走真实 almTick56 代码路径，构造法 = 摘除
   * 活跃标后同点重触发，与 R56 alarmRun 的构造纪律同类）——
   * ① 关态：对当前活跃且来源仍在的报警源强制重触发 → count+1 /
   * log77+1 / suppressed 不动（= 既有基线行为，指纹自证零变更）；
   * ② 开态窗内：同源连发 3 次 → 通过不变、count/log77 不动、逐源抑
   * 制 +3、恒等 attempts = passed + suppressed 成立；
   * ③ 窗外：把该源末次通过时刻前移 winMin+1（模拟窗外）→ 重触发通
   * 过 +1；④ 洪水一致：supp81Agg 窗口抑制数与 supp81.log 原始日志窗
   * 口过滤独立重算差 0、洪水格渲染行含同一数字；⑤ 开关反复切换后
   * items 计数与 log77 逐字不变（不丢既有日志）。测毕开关复位探前态。 */
  suppRun81: function(){
    var st = supp81State();
    var cfgOk = CONFIG.r81.enabled === false && CONFIG.r81.winMin === 10 && CONFIG.r81.logKeep === 4000;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }   /* 与 R56 alarmRun 同纪律：泵送前先开工 */
    var guard = 0;
    function pickKey(){
      var srcNow = {}; almSources56().forEach(function(s){ srcNow[s.key] = 1; });
      var ks = Object.keys(ALM56.active).filter(function(k){ return srcNow[k] && ALM56.items[k]; });
      return ks.length ? ks[0] : null;
    }
    var key = pickKey();
    while(!key && guard++ < 40){ window.__pumpSim(120); key = pickKey(); }
    if(!key) return { ok: false, stage: "noActiveAlarm", cfgOk: cfgOk, guard: guard };
    var it = ALM56.items[key], src = it.source;
    function snap(){ return { count: it.count, logLen: (ALM56.log77 || []).length, att: st.attempts, pas: st.passed, sup: st.suppressed, bySrc: st.bySrc[src] || 0 }; }
    function retrigger(){ delete ALM56.active[key]; almTick56(); }
    var wasEnabled = st.enabled;
    /* ① 关态 */
    st.enabled = false;
    var s0 = snap(); retrigger(); var s1 = snap();
    var offOk = s1.count === s0.count + 1 && s1.logLen === s0.logLen + 1 && s1.sup === s0.sup && s1.pas === s0.pas + 1 && s1.att === s0.att + 1;
    /* ② 开态窗内连发 3 次 */
    supp81SetEnabled81(true);
    var s2 = snap(); retrigger(); retrigger(); retrigger(); var s3 = snap();
    var onOk = s3.count === s2.count && s3.logLen === s2.logLen && s3.bySrc === s2.bySrc + 3 && s3.sup === s2.sup + 3 && s3.pas === s2.pas && s3.att === s2.att + 3 && st.attempts === st.passed + st.suppressed + shelve86State().shelved;
    /* ③ 窗外再发 */
    st.last[src] = S.simMin - st.winMin - 1;
    var s4 = snap(); retrigger(); var s5 = snap();
    var outOk = s5.count === s4.count + 1 && s5.logLen === s4.logLen + 1 && s5.pas === s4.pas + 1 && s5.sup === s4.sup;
    /* ④ 洪水节一致 */
    var agg = supp81Agg();
    var ws = Math.max(0, S.simMin - CONFIG.r77.winDays * 1440);
    var indWin = (st.log || []).filter(function(e){ return e.min >= ws && e.min <= S.simMin + 0.01; }).length;
    var indBySrc = (st.log || []).filter(function(e){ return e.min >= ws && e.min <= S.simMin + 0.01 && e.source === src; }).length;
    if(typeof LAZY59 !== "undefined" && !LAZY59.active) lazy59Activate("probe81");
    __flood77Sig = ""; renderFlood77();
    var elF = document.getElementById("alm77Flood");
    var floodOk = agg.winSuppressed === indWin && agg.identOk && !!elF && elF.textContent.indexOf("窗口内被抑制 " + agg.winSuppressed + " 次") >= 0 && elF.textContent.indexOf("抑制率 " + agg.winRate + "%") >= 0;
    /* ⑤ 切换不丢日志 */
    var logB = JSON.stringify(ALM56.log77 || []);
    var cntB = JSON.stringify(Object.keys(ALM56.items).map(function(k){ return k + ":" + ALM56.items[k].count; }).sort());
    supp81SetEnabled81(false); supp81SetEnabled81(true);
    var keepOk = JSON.stringify(ALM56.log77 || []) === logB && JSON.stringify(Object.keys(ALM56.items).map(function(k){ return k + ":" + ALM56.items[k].count; }).sort()) === cntB;
    /* 收尾复位 */
    supp81SetEnabled81(wasEnabled);
    var panelOk = !!document.getElementById("supp81Panel");
    __supp81Sig = ""; renderSupp81();
    var domOk = panelOk && document.getElementById("supp81Panel").textContent.indexOf("被抑制") >= 0;
    var ok = cfgOk && offOk && onOk && outOk && floodOk && keepOk && domOk;
    return { cfgOk: cfgOk, key: key, source: src,
             off: { dCount: s1.count - s0.count, dLog: s1.logLen - s0.logLen, dSup: s1.sup - s0.sup, ok: offOk },
             on: { dCount: s3.count - s2.count, dLog: s3.logLen - s2.logLen, dBySrc: s3.bySrc - s2.bySrc, dSup: s3.sup - s2.sup, identOk: st.attempts === st.passed + st.suppressed + shelve86State().shelved, ok: onOk },
             out: { dCount: s5.count - s4.count, dLog: s5.logLen - s4.logLen, ok: outOk },
             flood: { winSuppressed: agg.winSuppressed, indWin: indWin, indBySrc: indBySrc, winRate: agg.winRate, ok: floodOk },
             keepOk: keepOk, domOk: domOk, restoredEnabled: st.enabled === wasEnabled, ok: ok };
  }
};
window.__r81SaveCheck = function(){
  var supB = JSON.stringify(supp81State());
  var logB = JSON.stringify(ALM56.log77 || []);
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!(env.payload.alm56 && env.payload.alm56.supp81 && typeof env.payload.alm56.supp81.attempts === "number");
  saveRestore(env.payload);
  var supA = JSON.stringify(supp81State());
  var logA = JSON.stringify(ALM56.log77 || []);
  return { ok: inPayload && supB === supA && logB === logA, inPayload: inPayload, suppKept: supB === supA, logKept: logB === logA,
           enabled: supp81State().enabled, suppressed: supp81State().suppressed };
};
window.__r81Check = function(){
  var c80 = window.__r80Check();
  var out = {}; Object.keys(c80).forEach(function(k){ out[k] = c80[k]; });
  var sg = supp81Agg();
  var fpA = supp81Fp(); supp81Agg(); var pureOk = supp81Fp() === fpA;
  var ws = Math.max(0, S.simMin - CONFIG.r77.winDays * 1440);
  var indWin = (supp81State().log || []).filter(function(e){ return e.min >= ws && e.min <= S.simMin + 0.01; }).length;
  var bySrcSum = sg.bySrc.reduce(function(a, x){ return a + x.n; }, 0);
  out.r81 = window.__r81();
  out.r81assert = {
    configOk: !!(CONFIG.r81 && CONFIG.r81.enabled === false && CONFIG.r81.winMin === 10 && CONFIG.r81.logKeep === 4000),
    panelOk: !!document.getElementById("supp81Panel") && !!document.getElementById("alm77Flood"),
    identOk: sg.identOk && bySrcSum === sg.suppressed,
    floodOk: sg.winSuppressed === indWin && sg.winRate >= 0 && sg.winRate <= 100 && sg.winPassed === flood77Agg().n,
    stateOk: typeof supp81State().attempts === "number" && Array.isArray(supp81State().log),
    pureOk: pureOk,
    whOk: window.__whCheck().ok
  };
  out.r81assert.ok = out.r81assert.configOk && out.r81assert.panelOk && out.r81assert.identOk && out.r81assert.floodOk && out.r81assert.stateOk && out.r81assert.pureOk && out.r81assert.whOk;
  return out;
};

