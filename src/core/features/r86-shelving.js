"use strict";
/* ================= R86 · 报警搁置（ISA-18.2 shelving 口径 · 与 R81 抑制双杠杆） =================
 * 本体口径见 CONFIG.r86 头注：判定在 almTick56 触发同点、优先于 R81 抑
 * 制（搁置中 → 不通过、不抑制、不入 log77、不刷新 st81.last/raisedMin）；
 * 到期由 almTick56 函数头每拍扫描生效集自动解除。本段 = 只读汇算
 * shelve86Agg + 事件流 shelve86Event + 时长推得 shelve86UntilFor +
 * 设/解 setter + 搁置格渲染 renderShelve86 + 探针/存档校验/断言链。
 * 治理恒等三路：SUPP81.attempts = passed + suppressed + shelved
 * （supp81Agg.identOk 已扩三路、洪水节搁置读数行 floodShelveLine86
 * 同式）。状态随 alm56 存档整体往返（saveRestore 显式回填
 * shelve86）。计时走仿真分钟（总表第 84 项）。 */
function shelve86Agg(){
  var sh = shelve86State();
  var st = supp81State();
  var now = S.simMin, winStart = Math.max(0, now - CONFIG.r77.winDays * 1440), nowHi = now + 0.01;
  var wlog = (sh.log || []).filter(function(e){ return e && isFinite(e.min) && e.min >= winStart && e.min <= nowHi; });
  var bySrcW = {};
  wlog.forEach(function(e){ bySrcW[e.source] = (bySrcW[e.source] || 0) + 1; });
  var winBySrc = Object.keys(bySrcW).map(function(k){ return { source: k, n: bySrcW[k] }; }).sort(function(a, b){ return b.n - a.n; });
  var bySrc = Object.keys(sh.bySrc || {}).map(function(k){ return { source: k, n: sh.bySrc[k] }; }).sort(function(a, b){ return b.n - a.n; });
  var bySrcSum = bySrc.reduce(function(a, x){ return a + x.n; }, 0);
  var active = Object.keys(sh.active || {}).map(function(k){ return { source: k, untilMin: Math.round(sh.active[k] * 100) / 100 }; }).sort(function(a, b){ return a.untilMin - b.untilMin; });
  return { shelved: sh.shelved, bySrc: bySrc, bySrcSum: bySrcSum, winShelved: wlog.length, winBySrc: winBySrc,
           active: active, events: (sh.events || []).length,
           attempts: st.attempts, passed: st.passed, suppressed: st.suppressed,
           identOk: st.attempts === st.passed + st.suppressed + sh.shelved && bySrcSum === sh.shelved };
}
function shelve86Fp(){
  var sh = shelve86State();
  return supp81Fp() + "|" + sh.shelved + "|" + (sh.log || []).length + "|" + (sh.events || []).length + "|" + Object.keys(sh.active || {}).length;
}
function shelve86Event(type, source, untilMin){
  var sh = shelve86State();
  sh.events.push({ min: Math.round(S.simMin * 100) / 100, type: type, source: source, untilMin: untilMin != null ? Math.round(untilMin * 100) / 100 : null });
  if(sh.events.length > CONFIG.r86.evKeep) sh.events.splice(0, sh.events.length - CONFIG.r86.evKeep);
}
function shelve86UntilFor(mode){
  if(mode === "shift") return Math.round((S.simMin + shiftInfoAt(S.simMin).remain) * 100) / 100;   /* 至本班结束：当刻班次 remain 推得班末（与 R82 班次边界同定义） */
  var d = mode === "720" ? CONFIG.r86.durMin2 : CONFIG.r86.durMin1;
  return Math.round((S.simMin + d) * 100) / 100;
}
function shelve86Set(source, mode){
  if(!source) return false;
  var sh = shelve86State();
  var until = shelve86UntilFor(mode);
  sh.active[source] = until;
  shelve86Event("start", source, until);
  log("⏸ 报警搁置（R86 · ISA-18.2 搁置口径）开始：[" + source + "] ——搁置至 " + fmtSimClock(until) + "（" + (mode === "shift" ? "至本班结束" : (mode === "720" ? CONFIG.r86.durMin2 : CONFIG.r86.durMin1) + " 仿真分钟") + "），期内该源触发落账为「搁置中」（不通过、不抑制、不入逐次触发日志），到期自动解除。");
  __shelve86Sig = ""; if(typeof __flood77Sig !== "undefined") __flood77Sig = "";
  renderShelve86(); if(typeof renderFlood77 === "function") renderFlood77();
  return true;
}
function shelve86Release(source){
  var sh = shelve86State();
  if(sh.active[source] == null) return false;
  var until = sh.active[source]; delete sh.active[source];
  shelve86Event("manual", source, until);
  log("⏸ 报警搁置（R86）手动提前解除：[" + source + "] ——原搁置至 " + fmtSimClock(until) + "，现恢复正常判定（通过 / 抑制按既有口径）。");
  __shelve86Sig = ""; if(typeof __flood77Sig !== "undefined") __flood77Sig = "";
  renderShelve86(); if(typeof renderFlood77 === "function") renderFlood77();
  return true;
}
window.__shelve86Set = shelve86Set; window.__shelve86Release = shelve86Release;
var __shelve86Sig = "";
function renderShelve86(){
  var el = document.getElementById("shelve86Panel"); if(!el) return;
  var a = shelve86Agg();
  var srcSet = {};
  try { almSources56().forEach(function(s){ srcSet[s.source] = 1; }); } catch(eS86){}
  Object.keys(ALM56.items || {}).forEach(function(k){ var it = ALM56.items[k]; if(it && it.source) srcSet[it.source] = 1; });
  Object.keys(shelve86State().active).forEach(function(k){ srcSet[k] = 1; });
  var srcs = Object.keys(srcSet).sort();
  var sig = [a.shelved, a.attempts, a.active.map(function(x){ return x.source + "@" + x.untilMin; }).join(","), srcs.join(","), Math.floor(S.simMin / 30)].join("|");
  if(sig === __shelve86Sig) return; __shelve86Sig = sig;
  var html = "";
  html += '<div style="margin:2px 0">累计：触发尝试 <b>' + a.attempts + '</b> = 通过 <b>' + a.passed + '</b> + 被抑制 <b>' + a.suppressed + '</b> + 搁置中 <b>' + a.shelved + '</b>（三路恒等' + (a.identOk ? "成立" : "异常") + "）· 搁置优先于抑制判定</div>";
  if(a.bySrc.length) html += '<div style="margin:2px 0">逐源搁置中（累计）：' + a.bySrc.map(function(x){ return "[" + x.source + "] " + x.n + " 次"; }).join("、") + "</div>";
  else html += '<div style="margin:2px 0;opacity:.75">逐源搁置中（累计）：尚无搁置中触发。</div>';
  if(srcs.length){
    html += srcs.map(function(src){
      var act = null; a.active.forEach(function(x){ if(x.source === src) act = x; });
      var enc = encodeURIComponent(src);
      if(act) return '<div style="margin:2px 0">[' + src + '] <b style="color:#fbbf24">搁置中</b> 至 ' + fmtSimClock(act.untilMin) + ' <button class="btn" data-shelve86-rel="' + enc + '" style="padding:1px 8px;font-size:12px">提前解除</button></div>';
      return '<div style="margin:2px 0">[' + src + '] 未搁置 <button class="btn" data-shelve86-set="' + enc + '|240" style="padding:1px 8px;font-size:12px">搁置 ' + CONFIG.r86.durMin1 + ' 分</button> <button class="btn" data-shelve86-set="' + enc + '|720" style="padding:1px 8px;font-size:12px">搁置 ' + CONFIG.r86.durMin2 + ' 分</button> <button class="btn" data-shelve86-set="' + enc + '|shift" style="padding:1px 8px;font-size:12px">搁置至本班结束</button></div>';
    }).join("");
  } else html += '<div style="margin:2px 0;opacity:.75">当前无在册报警来源（来源随报警源在册后出现）。</div>';
  html += '<div style="margin:2px 0;opacity:.75">搁置期内该源触发不记通过、不记抑制、不入逐次触发日志，只落「搁置中」账；开始 / 手动解除 / 到期自动解除三类事件记入搁置事件流（审计可查，当前 ' + a.events + ' 条）并同步生产日志。搁置状态随存档保留。与 R56 单条报警「搁置 120 分」分工：R56 管单条显示生命周期、本格管整源触发治理。</div>';
  el.innerHTML = html;
}
window.__r86 = function(){
  return { cfg: CONFIG.r86, shelve: shelve86Agg() };
};
window.__r86Probe = {
  /* A 项探针：全程走真实 almTick56 / shelve86Set / shelve86Release 路
   * 径（构造法 = 摘除活跃标后同点重触发，与 suppRun81 同纪律）——
   * ① 无搁置基线重触发走通过（指纹基线）；② 设搁置 240（到期时刻
   * 与 start 事件）+ 至本班结束档口径；③ 搁置中连发 3 次全记搁置中
   * （通过/抑制/count/log77 全不动、他源 count 不受影响、三路恒等）；
   * ④ 抑制同时开启且末次通过在窗内 → 仍搁置（搁置优先）；⑤ 手动
   * 提前解除（manual 事件）后下一发通过；⑥ 到期分钟拨至当刻 →
   * almTick56 扫描自动解除（auto 事件）后下一发通过；⑦ 洪水节搁
   * 置读数与逐次搁置日志窗口独立重算差 0；⑧ 三类事件在事件流可
   * 查。测毕复位抑制开关与该源搁置。 */
  shelveRun86: function(){
    var cfgOk = CONFIG.r86.durMin1 === 240 && CONFIG.r86.durMin2 === 720 && CONFIG.r86.logKeep === 4000 && CONFIG.r86.evKeep === 400;
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var st = supp81State(), sh = shelve86State();
    function pickKey(){
      var srcNow = {}; almSources56().forEach(function(s){ srcNow[s.key] = 1; });
      var ks = Object.keys(ALM56.active).filter(function(k){ return srcNow[k] && ALM56.items[k]; });
      return ks.length ? ks[0] : null;
    }
    var key = pickKey(), guard = 0;
    while(!key && guard++ < 40){ window.__pumpSim(120); key = pickKey(); }
    if(!key) return { ok: false, stage: "noActiveAlarm", cfgOk: cfgOk, guard: guard };
    var it = ALM56.items[key], src = it.source;
    function snap(){ return { count: it.count, logLen: (ALM56.log77 || []).length, att: st.attempts, pas: st.passed, sup: st.suppressed, shv: sh.shelved, bySh: sh.bySrc[src] || 0 }; }
    function retrigger(){ delete ALM56.active[key]; almTick56(); }
    var wasEnabled = st.enabled;
    if(sh.active[src] != null) shelve86Release(src);
    st.enabled = false;
    /* ① 无搁置基线 */
    var b0 = snap(); retrigger(); var b1 = snap();
    var baseOk = b1.count === b0.count + 1 && b1.pas === b0.pas + 1 && b1.shv === b0.shv && b1.sup === b0.sup;
    /* ② 设搁置：240 档 + 本班结束档 */
    var evN0 = sh.events.length;
    shelve86Set(src, "240");
    var until240 = sh.active[src];
    var setOk = until240 != null && Math.abs(until240 - (S.simMin + CONFIG.r86.durMin1)) < 0.011
      && sh.events.slice(evN0).some(function(e){ return e.type === "start" && e.source === src; });
    shelve86Set(src, "shift");
    var shiftOk = Math.abs(sh.active[src] - (S.simMin + shiftInfoAt(S.simMin).remain)) < 0.011;
    shelve86Set(src, "240");
    /* ③ 搁置中连发 3 次 */
    var otherKey = Object.keys(ALM56.active).filter(function(k){ return k !== key && ALM56.items[k] && ALM56.items[k].source !== src; })[0] || null;
    var otherCount0 = otherKey ? ALM56.items[otherKey].count : null;
    var s0 = snap(); retrigger(); retrigger(); retrigger(); var s1 = snap();
    var shvOk = s1.count === s0.count && s1.logLen === s0.logLen && s1.pas === s0.pas && s1.sup === s0.sup
      && s1.shv === s0.shv + 3 && s1.bySh === s0.bySh + 3 && s1.att === s0.att + 3
      && st.attempts === st.passed + st.suppressed + sh.shelved;
    var otherOk = otherKey ? ALM56.items[otherKey].count === otherCount0 : true;
    /* ④ 搁置优先于抑制 */
    supp81SetEnabled81(true); st.last[src] = S.simMin;
    var p0 = snap(); retrigger(); var p1 = snap();
    var prioOk = p1.shv === p0.shv + 1 && p1.sup === p0.sup && p1.pas === p0.pas && p1.count === p0.count;
    /* ⑤ 手动提前解除 */
    var evN1 = sh.events.length;
    shelve86Release(src);
    var relOk = sh.active[src] == null && sh.events.slice(evN1).some(function(e){ return e.type === "manual" && e.source === src; });
    supp81SetEnabled81(false); st.last[src] = S.simMin - st.winMin - 1;
    var m0 = snap(); retrigger(); var m1 = snap();
    var afterRelOk = m1.count === m0.count + 1 && m1.pas === m0.pas + 1 && m1.shv === m0.shv;
    /* ⑥ 到期自动解除：未到期（+0.5 分）扫描不解除、重触发仍搁置中；到期分钟拨至当刻（向下取整 ≤ 当刻，避 0.01 取整向上坑）→ 扫描自动解除 */
    shelve86Set(src, "240");
    sh.active[src] = Math.round((S.simMin + 0.5) * 100) / 100;
    almTick56();
    var n0 = snap(); retrigger(); var n1 = snap();
    var stillOk = sh.active[src] != null && n1.shv === n0.shv + 1 && n1.pas === n0.pas && n1.count === n0.count;
    sh.active[src] = Math.floor(S.simMin * 100) / 100;
    var evN2 = sh.events.length;
    almTick56();
    var autoOk = sh.active[src] == null && sh.events.slice(evN2).some(function(e){ return e.type === "auto" && e.source === src; });
    st.last[src] = S.simMin - st.winMin - 1;
    var a0 = snap(); retrigger(); var a1 = snap();
    var afterAutoOk = a1.count === a0.count + 1 && a1.pas === a0.pas + 1 && a1.shv === a0.shv;
    /* ⑦ 洪水节一致 */
    var agg = shelve86Agg();
    var ws = Math.max(0, S.simMin - CONFIG.r77.winDays * 1440);
    var indWin = (sh.log || []).filter(function(e){ return e.min >= ws && e.min <= S.simMin + 0.01; }).length;
    var indBySrc = (sh.log || []).filter(function(e){ return e.min >= ws && e.min <= S.simMin + 0.01 && e.source === src; }).length;
    if(typeof LAZY59 !== "undefined" && !LAZY59.active) lazy59Activate("probe86");
    __flood77Sig = ""; renderFlood77();
    var elF = document.getElementById("alm77Flood");
    var winSrcN = (agg.winBySrc.filter(function(x){ return x.source === src; })[0] || { n: 0 }).n;
    var floodOk = agg.winShelved === indWin && agg.identOk && winSrcN === indBySrc
      && !!elF && elF.textContent.indexOf("窗口内搁置中 " + agg.winShelved + " 次") >= 0;
    /* ⑧ 事件流三类齐全 */
    var evOk = ["start", "manual", "auto"].every(function(ty){ return sh.events.some(function(e){ return e.type === ty && e.source === src; }); });
    /* 收尾复位 */
    if(sh.active[src] != null) shelve86Release(src);
    supp81SetEnabled81(wasEnabled);
    var panelOk = !!document.getElementById("shelve86Panel");
    __shelve86Sig = ""; renderShelve86();
    var domOk = panelOk && document.getElementById("shelve86Panel").textContent.indexOf("搁置中") >= 0;
    var ok = cfgOk && baseOk && setOk && shiftOk && shvOk && otherOk && prioOk && relOk && afterRelOk && stillOk && autoOk && afterAutoOk && floodOk && evOk && domOk;
    return { cfgOk: cfgOk, key: key, source: src, baseOk: baseOk, setOk: setOk, shiftOk: shiftOk,
             shelved: { dShv: s1.shv - s0.shv, dBySh: s1.bySh - s0.bySh, dPas: s1.pas - s0.pas, dSup: s1.sup - s0.sup, ok: shvOk },
             otherOk: otherOk, prioOk: prioOk, relOk: relOk, afterRelOk: afterRelOk, stillOk: stillOk, autoOk: autoOk, afterAutoOk: afterAutoOk,
             flood: { winShelved: agg.winShelved, indWin: indWin, indBySrc: indBySrc, ok: floodOk },
             evOk: evOk, domOk: domOk, identOk: agg.identOk, ok: ok };
  }
};
window.__r86SaveCheck = function(){
  var shB = JSON.stringify(shelve86State());
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  var inPayload = !!(env.payload.alm56 && env.payload.alm56.shelve86 && typeof env.payload.alm56.shelve86.shelved === "number" && !!env.payload.alm56.shelve86.active);
  saveRestore(env.payload);
  var shA = JSON.stringify(shelve86State());
  return { ok: inPayload && shB === shA, inPayload: inPayload, shelveKept: shB === shA,
           shelved: shelve86State().shelved, activeN: Object.keys(shelve86State().active).length };
};
window.__r86Check = function(){
  var c85 = window.__r85Check();
  var out = {}; Object.keys(c85).forEach(function(k){ out[k] = c85[k]; });
  var a = shelve86Agg();
  var fpA = shelve86Fp(); shelve86Agg(); var pureOk = shelve86Fp() === fpA;
  var ws = Math.max(0, S.simMin - CONFIG.r77.winDays * 1440);
  var indWin = (shelve86State().log || []).filter(function(e){ return e.min >= ws && e.min <= S.simMin + 0.01; }).length;
  out.r86 = window.__r86();
  out.r86assert = {
    configOk: !!(CONFIG.r86 && CONFIG.r86.durMin1 === 240 && CONFIG.r86.durMin2 === 720 && CONFIG.r86.logKeep === 4000 && CONFIG.r86.evKeep === 400),
    panelOk: !!document.getElementById("shelve86Panel") && !!document.getElementById("alm77Flood") && !!document.getElementById("supp81Panel"),
    identOk: a.identOk,
    floodOk: a.winShelved === indWin,
    stateOk: typeof shelve86State().shelved === "number" && Array.isArray(shelve86State().log) && Array.isArray(shelve86State().events) && !!shelve86State().active,
    untilOk: Math.abs(shelve86UntilFor("240") - (S.simMin + 240)) < 0.011 && Math.abs(shelve86UntilFor("720") - (S.simMin + 720)) < 0.011 && Math.abs(shelve86UntilFor("shift") - (S.simMin + shiftInfoAt(S.simMin).remain)) < 0.011,
    pureOk: pureOk,
    whOk: window.__whCheck().ok
  };
  out.r86assert.ok = out.r86assert.configOk && out.r86assert.panelOk && out.r86assert.identOk && out.r86assert.floodOk && out.r86assert.stateOk && out.r86assert.untilOk && out.r86assert.pureOk && out.r86assert.whOk;
  return out;
};

