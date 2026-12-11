"use strict";
/* ================= R56 · 分级报警管理（ISA-18.2 风格） + 事件时间轴回放 =================
 * 【A 项 · 报警管理 ALM56】almTick56 在 step 内与 alertCenterTick24 同点推进：
 * 来源 almSources56() = alerts23() 既有信号（设备故障 / 健康预警 / 原料低水位 /
 * 订单迟交 / 质检 / 备件 / 库龄 / 召回 / 现金等，判定零改动）+ 既有状态派生三路：
 * 无菌罐断供风险（任一在产线 lineEta37 ≤ CONFIG.r37 断供阈值 → 警告级）、
 * 灭菌队列偏长（stations[2].queue ≥ r56.sterQueueInfoBottles → 提示级）、
 * CIP 待执行（距下次 CIP ≤ r56.cipDueInfoMin 且未在清洗 → 提示级）。
 * 分级（CONFIG.r56，节内明示）：alerts23 的 bad → 紧急 crit（红）；warn →
 * 警告 warn（黄）；派生提示源 → 提示 info（灰）。生命周期：新出现 → 未确认
 * （记 raisedMin 与来源）；almAck56 → 已确认（记 ackMin）；almShelve56 →
 * 已搁置（shelveUntilMin = 现时 + shelveMin，到期且条件仍在 → 自动回未确认）；
 * 来源消失 → 已恢复（记 recoveredMin、进 recovered 留痕上限 keepRecovered）；
 * 恢复后复现 = 新一次发生（count + 1、重新未确认）。
 * 管理层零副作用：确认/搁置只写 ALM56 自身 + 一条生产日志，不动任何生产
 * 状态（探针以 maintFp54 指纹自证）。未确认紧急数经 almBadge56 进顶栏徽标。
 * 【B 项 · 事件回放 EV56】EV56.stream 在 log() 落账同点由 ev56OnLog 按
 * ev56Classify 关键词分类记关键事件 {seq, min, day, type, msg, linkKey,
 * snap}——snap 为事件当刻读数（产量/利润/原料液位/当前产品/订单进度），
 * 事件点落账、不事后回算；linkKey 由 ev56Link 按消息中的设备名映射 R44
 * 联动注册表键（无设备关联为 null、只展示快照）。时间轴 = 当日事件
 * （ev56Today），可按类型过滤；点事件 ev56Focus → focusEquip44 飞镜头 +
 * 脉冲高亮 + 展示快照。只读回放零副作用。存档 alm56/ev56 随 payload 往返，
 * 重置 almReset56/evReset56 清零。计时全走仿真分钟（时间基准总表第 54 项）。 */
var ALM56 = { items: {}, active: {}, recovered: [], log77: [], supp81: null };   /* R77：log77 = 逐次触发日志（触发同点增记 {min,key,source,level}，洪水分析数据源；随 alm56 存档往返，旧档无此字段按空日志起算）。R81：supp81 = 同源重复抑制治理状态（开关/窗宽/尝试·通过·抑制计数/逐源计数/末次通过时刻/抑制日志），由 supp81State() 惰性规范化、随 alm56 整体往返，旧档为 null 按默认关起算 */
/* ---------- R81 · 同源重复抑制状态（口径见 CONFIG.r81 头注） ---------- */
function supp81State(){
  var st = ALM56.supp81;
  if(!st || typeof st !== "object" || typeof st.attempts !== "number"){
    st = ALM56.supp81 = { enabled: !!CONFIG.r81.enabled, winMin: CONFIG.r81.winMin, attempts: 0, passed: 0, suppressed: 0, bySrc: {}, last: {}, log: [] };   /* bySrc/last 按报警来源 source 键（与 R77 抖动分组同口径：「同源」= 同 source） */
  }
  if(typeof st.enabled !== "boolean") st.enabled = !!CONFIG.r81.enabled;
  if(!(st.winMin > 0)) st.winMin = CONFIG.r81.winMin;
  if(!st.bySrc || typeof st.bySrc !== "object") st.bySrc = {};
  if(!st.last || typeof st.last !== "object") st.last = {};
  if(!Array.isArray(st.log)) st.log = [];
  return st;
}
/* R86：报警搁置状态（存 ALM56.shelve86，随 alm56 存档整体往返——
 * saveCapture 的 clone25(ALM56) 同载、saveRestore 显式回填）：
 * shelved/bySrc = 搁置中触发累计与逐源计数；active{source: untilMin}
 * = 生效中的搁置（到期由 almTick56 每拍扫描自动解除）；log = 逐次
 * 搁置日志；events = 开始/手动解除/到期解除三类事件流（审计可查）。 */
function shelve86State(){
  var sh = ALM56.shelve86;
  if(!sh || typeof sh !== "object" || typeof sh.shelved !== "number"){
    sh = ALM56.shelve86 = { shelved: 0, bySrc: {}, active: {}, log: [], events: [] };
  }
  if(!sh.bySrc || typeof sh.bySrc !== "object") sh.bySrc = {};
  if(!sh.active || typeof sh.active !== "object") sh.active = {};
  if(!Array.isArray(sh.log)) sh.log = [];
  if(!Array.isArray(sh.events)) sh.events = [];
  return sh;
}
function almSourceOf56(txt){
  if(/故障/.test(txt)) return "设备故障";
  if(/健康度/.test(txt)) return "健康预警";
  if(/原料|断料/.test(txt)) return "原料供应";
  if(/订单|队列第|交期/.test(txt)) return "订单交期";
  if(/质检|抽检/.test(txt)) return "质检";
  if(/备件/.test(txt)) return "备件";
  if(/滞销|临期|货架|库存|暂存/.test(txt)) return "仓储库龄";
  if(/召回/.test(txt)) return "批次召回";
  if(/现金|贷款/.test(txt)) return "资金";
  if(/换型/.test(txt)) return "换型";
  if(/码垛/.test(txt)) return "码垛";
  if(/满意度/.test(txt)) return "客户满意度";
  if(/压力测试/.test(txt)) return "压力测试";
  if(/施工|改造/.test(txt)) return "施工改造";
  return "其他";
}
function almSources56(){
  var out = alerts23().map(function(a){ return { key: a.key, txt: a.txt, level: a.cls === "bad" ? "crit" : "warn", source: almSourceOf56(a.txt) }; });
  try {
    var etaMin = Infinity, etaName = "";
    lines.forEach(function(l){ if(!l.on) return; var e = lineEta37(l); if(e < etaMin){ etaMin = e; etaName = l.name; } });
    var thr = (CONFIG.r37 && CONFIG.r37.priority && CONFIG.r37.priority.starveEtaMin) || 12;
    if(isFinite(etaMin) && etaMin <= thr) out.push({ key: "aseptic-starve-56", txt: "⚠ 无菌罐断供风险：" + etaName + " 分区预计 " + Math.max(0, Math.round(etaMin)) + " 分后断供（阈值 " + thr + " 分，lineEta37 同源）", level: "warn", source: "无菌罐断供" });
  } catch(eA56){}
  if(stations[2] && stations[2].queue >= CONFIG.r56.sterQueueInfoBottles) out.push({ key: "ster-queue-56", txt: "灭菌队列偏长：杀菌队列 " + fmt(Math.round(stations[2].queue)) + " 瓶 ≥ 提示阈值 " + fmt(CONFIG.r56.sterQueueInfoBottles) + " 瓶（灭菌段账同源）", level: "info", source: "灭菌队列" });
  var cipInt = CONFIG.cipIntervalMinutes || 480;
  var cipDue = (stations[2] && stations[2].cipLeft <= 0 && (stations[2].sinceCip || 0) > 0 && (cipInt - (stations[2].sinceCip || 0)) <= CONFIG.r56.cipDueInfoMin)
            || (typeof STER2 !== "undefined" && STER2.built && STER2.cipLeft <= 0 && (STER2.sinceCip || 0) > 0 && (cipInt - (STER2.sinceCip || 0)) <= CONFIG.r56.cipDueInfoMin);
  if(cipDue) out.push({ key: "cip-due-56", txt: "CIP 待执行：距下次 CIP ≤ " + CONFIG.r56.cipDueInfoMin + " 分（双链 sinceCip 与间隔同源）", level: "info", source: "CIP" });
  return out;
}
function almTick56(){
  /* R86：搁置到期自动解除（每拍扫描生效集；无搁置生效时 active 为空对象、本段零作用、行为与基线逐值不变） */
  var sh86scan = shelve86State();
  Object.keys(sh86scan.active).forEach(function(src86){
    if(S.simMin >= sh86scan.active[src86]){
      var un86 = sh86scan.active[src86]; delete sh86scan.active[src86];
      shelve86Event("auto", src86, un86);
      log("⏸ 报警搁置（R86）到期自动解除：[" + src86 + "] ——搁置期满（至 " + fmtSimClock(un86) + "），该源触发恢复正常判定（通过 / 抑制按既有口径）。");
      if(typeof __shelve86Sig !== "undefined") __shelve86Sig = "";
      if(typeof __flood77Sig !== "undefined") __flood77Sig = "";
    }
  });
  var srcs = almSources56(), now = {};
  srcs.forEach(function(s){
    now[s.key] = 1;
    var it = ALM56.items[s.key];
    if(!it){ it = ALM56.items[s.key] = { key: s.key, count: 0, status: "unacked", raisedMin: null, ackMin: null, shelveUntilMin: null, recoveredMin: null }; }
    it.txt = s.txt; it.level = s.level; it.source = s.source;
    if(!ALM56.active[s.key]){
      /* R81：同源重复抑制判定（触发同点、与 count++ 同点；enabled=false 时 supp81 恒假、
       * 下方既有落账路径逐值不变——关态指纹由探针 suppRun81 把关）。 */
      var st81 = supp81State();
      st81.attempts++;
      var sh86 = shelve86State();
      var shelved86 = sh86.active[s.source] != null;   /* R86：搁置判定（到期已由函数头扫描解除，在册即生效中）——优先于下方 R81 抑制判定 */
      var supp81 = !!(st81.enabled && st81.last[s.source] != null && (S.simMin - st81.last[s.source]) < st81.winMin);
      if(shelved86){
        sh86.shelved++;
        sh86.bySrc[s.source] = (sh86.bySrc[s.source] || 0) + 1;
        sh86.log.push({ min: Math.round(S.simMin * 100) / 100, key: s.key, source: s.source, level: s.level });
        if(sh86.log.length > CONFIG.r86.logKeep) sh86.log.splice(0, sh86.log.length - CONFIG.r86.logKeep);
        if(it.status === "recovered"){ it.status = "unacked"; it.ackMin = null; it.shelveUntilMin = null; it.recoveredMin = null; }   /* 条件再现但搁置中：不刷新 raisedMin、不 count++、不入 log77，仅在册状态回未确认以便治理行可见（与 R81 抑制同式） */
        if(typeof __supp81Sig !== "undefined") __supp81Sig = "";
        if(typeof __shelve86Sig !== "undefined") __shelve86Sig = "";
        if(typeof __flood77Sig !== "undefined") __flood77Sig = "";
      } else if(supp81){
        st81.suppressed++;
        st81.bySrc[s.source] = (st81.bySrc[s.source] || 0) + 1;
        st81.log.push({ min: Math.round(S.simMin * 100) / 100, key: s.key, source: s.source, level: s.level });
        if(st81.log.length > CONFIG.r81.logKeep) st81.log.splice(0, st81.log.length - CONFIG.r81.logKeep);
        if(it.status === "recovered"){ it.status = "unacked"; it.ackMin = null; it.shelveUntilMin = null; it.recoveredMin = null; }   /* 条件再现但被抑制：不刷新 raisedMin、不 count++、不入 log77，仅在册状态回未确认以便治理行可见 */
        if(typeof __supp81Sig !== "undefined") __supp81Sig = "";
        if(typeof __flood77Sig !== "undefined") __flood77Sig = "";
      } else {
        st81.passed++; st81.last[s.source] = S.simMin;
        it.count++; it.status = "unacked"; it.raisedMin = S.simMin; it.ackMin = null; it.shelveUntilMin = null; it.recoveredMin = null;
        if(!ALM56.log77) ALM56.log77 = [];   /* R77：逐次触发与 count++ 同点落账（洪水分析数据源，口径见 CONFIG.r77） */
        ALM56.log77.push({ min: Math.round(S.simMin * 100) / 100, key: s.key, source: s.source, level: s.level });
        if(ALM56.log77.length > CONFIG.r77.logKeep) ALM56.log77.splice(0, ALM56.log77.length - CONFIG.r77.logKeep);
      }
    } else if(it.status === "shelved" && it.shelveUntilMin != null && S.simMin >= it.shelveUntilMin){
      it.status = "unacked"; it.shelveUntilMin = null;   /* 搁置到期且条件仍在 → 自动回未确认 */
    }
  });
  Object.keys(ALM56.active).forEach(function(k){
    if(now[k]) return;
    var it = ALM56.items[k];
    if(it && it.status !== "recovered"){
      it.status = "recovered"; it.recoveredMin = S.simMin;
      ALM56.recovered.unshift({ key: k, txt: it.txt, level: it.level, source: it.source, raisedMin: it.raisedMin, recoveredMin: S.simMin, wasAcked: it.ackMin != null });
      if(ALM56.recovered.length > CONFIG.r56.keepRecovered) ALM56.recovered.length = CONFIG.r56.keepRecovered;
    }
  });
  ALM56.active = now;
}
function almAck56(key){
  var it = ALM56.items[key];
  if(!it || !ALM56.active[key] || it.status === "acked") return false;
  it.status = "acked"; it.ackMin = S.simMin; it.shelveUntilMin = null;
  log("✅ 报警已确认（R56 分级管理 · " + fmtSimClock(S.simMin) + "）：[" + it.source + "] " + it.txt, "good");
  if(typeof taskMark30 === "function") taskMark30("almAck57");   /* R57：新手任务「确认一条分级报警」挂 R56 确认成功同点 */
  __alm56Sig = ""; renderAlm56();
  return true;
}
function almShelve56(key){
  var it = ALM56.items[key];
  if(!it || !ALM56.active[key] || it.status !== "unacked") return false;
  it.status = "shelved"; it.shelveUntilMin = S.simMin + CONFIG.r56.shelveMin;
  log("⏸ 报警已搁置（R56 分级管理）：[" + it.source + "] " + it.txt + "——搁置 " + CONFIG.r56.shelveMin + " 仿真分钟，至 " + fmtSimClock(it.shelveUntilMin) + " 到期自动回未确认（条件消除则转已恢复）。");
  __alm56Sig = ""; renderAlm56();
  return true;
}
window.__almAck = almAck56; window.__almShelve = almShelve56;
function almCritUnacked56(){ var n = 0; Object.keys(ALM56.active).forEach(function(k){ var it = ALM56.items[k]; if(it && it.level === "crit" && it.status === "unacked") n++; }); return n; }
function almBadge56(){ var n = almCritUnacked56(); return n > 0 ? " <span style=\"color:#f87171;font-weight:700\">🔴 紧急未确认 " + n + "</span>" : ""; }
function almReset56(){ ALM56.items = {}; ALM56.active = {}; ALM56.recovered = []; ALM56.log77 = []; ALM56.supp81 = null; ALM56.shelve86 = null; __alm56Sig = ""; if(typeof __flood77Sig !== "undefined") __flood77Sig = ""; if(typeof __supp81Sig !== "undefined") __supp81Sig = ""; if(typeof __shelve86Sig !== "undefined") __shelve86Sig = ""; }
var __alm56Sig = "";
var ALM56LV = { crit: ["紧急", "#f87171", 0], warn: ["警告", "#fbbf24", 1], info: ["提示", "#9ca3af", 2] };
function renderAlm56(){
  var el = document.getElementById("alm56List"); if(!el) return;
  var keys = Object.keys(ALM56.active);
  var sig = keys.map(function(k){ var it = ALM56.items[k]; return k + ":" + it.status + ":" + Math.round(it.raisedMin || 0); }).join(",") + "|" + ALM56.recovered.length + "|" + Math.floor(S.simMin / 30);
  if(sig === __alm56Sig) return; __alm56Sig = sig;
  if(!keys.length) el.innerHTML = "✅ 当前无报警（全部来源均在阈值内）";
  else {
    var stOrd = { unacked: 0, shelved: 1, acked: 2 };
    var rows = keys.map(function(k){ return ALM56.items[k]; }).sort(function(a, b){
      return (ALM56LV[a.level][2] - ALM56LV[b.level][2]) || (stOrd[a.status] - stOrd[b.status]) || ((b.raisedMin || 0) - (a.raisedMin || 0));
    });
    el.innerHTML = rows.map(function(it){
      var lv = ALM56LV[it.level];
      var st = it.status === "unacked" ? "未确认" : (it.status === "acked" ? "已确认 " + fmtSimClock(it.ackMin) : "已搁置（至 " + fmtSimClock(it.shelveUntilMin) + " 回未确认）");
      var btns = "";
      if(it.status === "unacked") btns = ' <button class="btn" data-alm-ack="' + encodeURIComponent(it.key) + '" style="padding:1px 8px;font-size:12px">确认</button> <button class="btn" data-alm-shelve="' + encodeURIComponent(it.key) + '" style="padding:1px 8px;font-size:12px">搁置 ' + CONFIG.r56.shelveMin + ' 分</button>';
      else if(it.status === "shelved") btns = ' <button class="btn" data-alm-ack="' + encodeURIComponent(it.key) + '" style="padding:1px 8px;font-size:12px">确认</button>';
      return '<div style="margin:2px 0"><span style="color:' + lv[1] + ';font-weight:700">● ' + lv[0] + '</span> <span style="opacity:.75">' + fmtSimClock(it.raisedMin) + '</span> [' + it.source + '] ' + it.txt + (it.count > 1 ? ' <b>×' + it.count + '</b>' : '') + ' · ' + st + btns + '</div>';
    }).join("");
  }
  var rec = document.getElementById("alm56Rec");
  if(rec) rec.innerHTML = ALM56.recovered.length ? ALM56.recovered.slice(0, 10).map(function(r){
    var lv = ALM56LV[r.level] || ALM56LV.info;
    return '<div style="margin:2px 0"><span style="color:' + lv[1] + '">● ' + lv[0] + '</span> <span style="opacity:.75">' + fmtSimClock(r.raisedMin) + ' 发生 → ' + fmtSimClock(r.recoveredMin) + ' 已恢复</span> [' + r.source + '] ' + r.txt + (r.wasAcked ? ' · 恢复前已确认' : '') + '</div>';
  }).join("") : "尚无已恢复记录。";
  if(typeof renderFlood77 === "function") renderFlood77();   /* R77：洪水分析小节同节奏刷新（自身签名守卫） */
  if(typeof renderSupp81 === "function") renderSupp81();   /* R81：报警治理小节同节奏刷新（自身签名守卫） */
  if(typeof renderShelve86 === "function") renderShelve86();   /* R86：报警搁置小节同节奏刷新（自身签名守卫） */
}
/* ---------- R77 · 报警洪水分析（ISA-18.2 / EEMUA 191 KPI 口径） ----------
 * 数据源 = ALM56.log77 逐次触发日志（almTick56 在触发同点增记，见
 * CONFIG.r77 注释）。flood77From(evs, now) 为纯函数：探针可传构造事件
 * 流直测聚集工况；flood77Agg() 为现读包装（日志 + 当前仿真时刻）。
 * 四项：① 日均 = 窗口触发数 ÷ 窗口天数（跨度 ÷ 1440）、峰值小时率 =
 * 任一滚动 peakWinMin 窗口内触发最大值（窗口左端锚在触发时刻时取到
 * 全局 max，为精确口径）；② 洪水时段 = 各触发点起算 floodWinMin 窗
 * 口内触发数 ≥ floodMinCount 的窗口并集长度 ÷ 窗口总运行时长；
 * ③ 抖动 = 同来源相邻触发间隔 < chatterGapMin 的重复次数 + 最短间隔，
 * 按重复次数 Top chatterTopN；④ 分级构成 = 三级触发占比（R56 同源）。
 * 只读汇算零副作用；窗口内无事件如实标注、不补零不编造。 */
function flood77From(evsIn, now){
  var C = CONFIG.r77;
  var winStart = Math.max(0, now - C.winDays * 1440);
  var span = Math.max(0, now - winStart);
  var evs = (evsIn || []).filter(function(e){ return e && isFinite(e.min) && e.min >= winStart && e.min <= now; }).slice().sort(function(a, b){ return a.min - b.min; });
  var n = evs.length, i, j;
  var peak = 0; j = 0;
  for(i = 0; i < n; i++){ while(evs[i].min - evs[j].min >= C.peakWinMin) j++; if(i - j + 1 > peak) peak = i - j + 1; }
  var floodMin = 0, curS = null, curE = null, k = 0;
  for(i = 0; i < n; i++){
    if(k < i) k = i;
    while(k < n && evs[k].min - evs[i].min < C.floodWinMin) k++;
    if(k - i >= C.floodMinCount){
      var s = evs[i].min, en = Math.min(now, evs[i].min + C.floodWinMin);
      if(curS === null){ curS = s; curE = en; }
      else if(s <= curE){ if(en > curE) curE = en; }
      else { floodMin += curE - curS; curS = s; curE = en; }
    }
  }
  if(curS !== null) floodMin += curE - curS;
  var bySrc = {};
  evs.forEach(function(e){ (bySrc[e.source] = bySrc[e.source] || []).push(e.min); });
  var chatter = Object.keys(bySrc).map(function(src){
    var ts = bySrc[src], reps = 0, minGap = null;
    for(var q = 1; q < ts.length; q++){ var g = Math.round((ts[q] - ts[q - 1]) * 100) / 100; if(minGap === null || g < minGap) minGap = g; if(g < C.chatterGapMin) reps++; }
    return { source: src, triggers: ts.length, repeats: reps, minGapMin: minGap };
  }).filter(function(c){ return c.repeats > 0; }).sort(function(a, b){ return (b.repeats - a.repeats) || (b.triggers - a.triggers); }).slice(0, C.chatterTopN);
  var lv = { crit: 0, warn: 0, info: 0 };
  evs.forEach(function(e){ if(lv[e.level] != null) lv[e.level]++; else lv.info++; });
  function pct(x){ return n > 0 ? Math.round(x / n * 1000) / 10 : 0; }
  return { now: Math.round(now * 100) / 100, winStart: Math.round(winStart * 100) / 100,
           spanMin: Math.round(span * 100) / 100, days: Math.round(span / 1440 * 100) / 100, n: n,
           dailyAvg: span > 0 ? Math.round(n / (span / 1440) * 100) / 100 : 0,
           peakHourly: peak,
           floodMin: Math.round(floodMin * 100) / 100,
           floodPct: span > 0 ? Math.round(floodMin / span * 10000) / 100 : 0,
           chatter: chatter,
           levels: { crit: { n: lv.crit, pct: pct(lv.crit) }, warn: { n: lv.warn, pct: pct(lv.warn) }, info: { n: lv.info, pct: pct(lv.info) } },
           logTotal: (evsIn || []).length };
}
function flood77Agg(){ return flood77From(ALM56.log77 || [], S.simMin); }
var __flood77Sig = "";
function floodSuppLine81(){
  var sg = supp81Agg();
  var s = "同源重复抑制（R81）：" + (sg.enabled ? "开启中（抑制窗 " + sg.winMin + " 仿真分钟）" : "未开启") + " · 窗口内被抑制 " + sg.winSuppressed + " 次 · 抑制率 " + sg.winRate + "%（被抑制 ÷（窗口通过 " + sg.winPassed + " + 被抑制 " + sg.winSuppressed + ")）· 累计 尝试 " + sg.attempts + " = 通过 " + sg.passed + " + 被抑制 " + sg.suppressed + "（恒等" + (sg.identOk ? "成立" : "异常") + "）";
  if(sg.winBySrc.length) s += " · 窗口逐源抑制：" + sg.winBySrc.map(function(x){ return "[" + x.source + "] " + x.n + " 次"; }).join("、");
  if(sg.enabled) s += " · 口径注：抑制开启期间上方四项 KPI 按「通过触发」计算（被抑制触发不入逐次触发日志 log77）；关闭抑制后恢复全量触发口径";
  return s;
}
/* R86：洪水节搁置读数行——窗口内搁置中（逐源）+ 三路恒等 + 当前搁置中来源，口径注与抑制行分工 */
function floodShelveLine86(){
  var a = shelve86Agg();
  var s = "报警搁置（R86）：窗口内搁置中 " + a.winShelved + " 次 · 累计 尝试 " + a.attempts + " = 通过 " + a.passed + " + 被抑制 " + a.suppressed + " + 搁置中 " + a.shelved + "（三路恒等" + (a.identOk ? "成立" : "异常") + "）";
  if(a.winBySrc.length) s += " · 窗口逐源搁置：" + a.winBySrc.map(function(x){ return "[" + x.source + "] " + x.n + " 次"; }).join("、");
  if(a.active.length) s += " · 当前搁置中：" + a.active.map(function(x){ return "[" + x.source + "] 至 " + fmtSimClock(x.untilMin); }).join("、");
  else s += " · 当前无来源搁置中";
  s += " · 口径注：搁置中触发不入逐次触发日志 log77，上方四项 KPI 与抑制读数行均按通过 / 抑制口径、搁置单列本行";
  return s;
}
function renderFlood77(){
  var el = document.getElementById("alm77Flood"); if(!el) return;
  var a = flood77Agg();
  var sg = supp81Agg();
  var sig = [a.n, a.peakHourly, a.floodMin, a.levels.crit.n, a.levels.warn.n, a.levels.info.n, sg.winSuppressed, sg.suppressed, sg.enabled ? 1 : 0, sg.winShelved, sg.shelved, Math.floor(S.simMin / 30)].join("|");
  if(sig === __flood77Sig) return; __flood77Sig = sig;
  if(a.n === 0){
    el.textContent = "窗口内暂无逐次触发记录（触发日志自 R77 起在触发同点落账，此前触发只有在册聚合计数、无逐次时刻，不回溯伪造）。窗口 = 近 " + CONFIG.r77.winDays + " 日（当前覆盖 " + a.days + " 天），随生产运行积累后四项自动成数。\n" + floodSuppLine81() + "\n" + floodShelveLine86();
    return;
  }
  var lines = [];
  lines.push("窗口触发 " + a.n + " 次（日志全量 " + a.logTotal + " 次）· 覆盖 " + a.days + " 天 · 日均 " + a.dailyAvg + " 次/天 · 峰值小时报警率 " + a.peakHourly + " 次/滚动 " + CONFIG.r77.peakWinMin + " 分");
  lines.push("洪水时段 " + a.floodMin + " 分 · 占窗口运行时长 " + a.floodPct + "%（判据：滚动 " + CONFIG.r77.floodWinMin + " 分内触发 ≥ " + CONFIG.r77.floodMinCount + " 次，EEMUA 191 参考的本模拟采用口径）");
  lines.push("分级构成：紧急 " + a.levels.crit.n + " 次（" + a.levels.crit.pct + "%）· 警告 " + a.levels.warn.n + " 次（" + a.levels.warn.pct + "%）· 提示 " + a.levels.info.n + " 次（" + a.levels.info.pct + "%）");
  if(a.chatter.length){
    lines.push("抖动报警 Top " + a.chatter.length + "（同来源间隔 < " + CONFIG.r77.chatterGapMin + " 分计一次重复）：");
    a.chatter.forEach(function(c, i){ lines.push("  " + (i + 1) + ". [" + c.source + "] 触发 " + c.triggers + " 次 · 抖动重复 " + c.repeats + " 次 · 最短重复间隔 " + c.minGapMin + " 分"); });
  } else lines.push("抖动报警：窗口内无同来源短时重复触发（间隔 < " + CONFIG.r77.chatterGapMin + " 分）。");
  lines.push(floodSuppLine81());   /* R81：抑制读数行（逐源抑制数 + 抑制率 + 恒等；开启时附口径注） */
  lines.push(floodShelveLine86());   /* R86：搁置读数行（窗口搁置中 + 逐源 + 三路恒等 + 当前搁置中来源） */
  el.textContent = lines.join("\n");
}
/* ---------- 事件回放 EV56 ---------- */
var EV56 = { stream: [], seq: 0 };
var EV56TYPES = [
  { type: "recall", label: "召回", keys: ["召回"] },
  { type: "handover", label: "交接班", keys: ["交接"] },
  { type: "cip", label: "CIP", keys: ["CIP"] },
  { type: "changeover", label: "换型", keys: ["换型", "换产"] },
  { type: "repair", label: "维修/保养完成", keys: ["维修完成", "修复完成", "已修复", "保养完成", "维修结束"] },
  { type: "fault", label: "故障", keys: ["故障"] },
  { type: "late", label: "订单迟交", keys: ["逾期", "迟交"] },
  { type: "start", label: "开工", keys: ["开工", "投产"] }
];
function ev56Classify(msg){
  for(var i = 0; i < EV56TYPES.length; i++){ var t = EV56TYPES[i]; for(var j = 0; j < t.keys.length; j++) if(msg.indexOf(t.keys[j]) >= 0) return t; }
  return null;
}
function ev56Link(msg, type){
  if(msg.indexOf("供应") >= 0) return "st-supply";
  if(msg.indexOf("调配") >= 0) return "st-blend";
  if(msg.indexOf("杀菌") >= 0 || msg.indexOf("灭菌") >= 0) return "st-sterilize";
  if(msg.indexOf("码垛") >= 0) return "palletizer";
  if(msg.indexOf("无菌罐") >= 0) return "aseptic";
  var m = msg.match(/([12])\s*号线|灌装线\s*([12])|线\s*([12])(?![0-9])/);
  if(m) return "line-" + ((m[1] || m[2] || m[3]) - 1);
  if(type === "cip") return "zone-cip";
  if(type === "recall") return "zone-warehouse";
  return null;
}
function ev56Snap(){
  return { finished: Math.round(S.finished), profit: Math.round(totalProfit() * 100) / 100,
           rawPct: Math.round(RAW.level * 1000) / 10, product: product.name,
           order: S.orderTarget ? (Math.round(S.orderDone) + "/" + Math.round(S.orderTarget)) : "—", queue: ORDERQ.length };
}
function ev56OnLog(msg, cls){
  if(/^✅/.test(msg) || /^⏸ 报警/.test(msg)) return;   /* 确认/搁置留痕本身不作事件（其文本内嵌原告警文本、防误分类） */
  var t = ev56Classify(msg); if(!t) return;
  EV56.stream.push({ seq: ++EV56.seq, min: Math.round(S.simMin * 100) / 100, day: Math.floor(S.simMin / 1440) + 1,
                     type: t.type, label: t.label, msg: msg, linkKey: ev56Link(msg, t.type), snap: ev56Snap() });
  if(EV56.stream.length > CONFIG.r56.evKeep) EV56.stream.splice(0, EV56.stream.length - CONFIG.r56.evKeep);
}
function ev56Today(){ var d = Math.floor(S.simMin / 1440) + 1; return EV56.stream.filter(function(e){ return e.day === d; }); }
function ev56Focus(seq){
  var e = null; EV56.stream.forEach(function(x){ if(x.seq === seq) e = x; });
  if(!e) return false;
  if(e.linkKey && typeof focusEquip44 === "function") focusEquip44(e.linkKey);
  var el = document.getElementById("ev56Snap");
  if(el){
    var linkLabel = "无（只展示快照）";
    if(e.linkKey && typeof linkRegistry44 === "function") linkRegistry44().forEach(function(r){ if(r.key === e.linkKey) linkLabel = r.label + "（" + e.linkKey + "）"; });
    el.textContent = "时刻 第 " + e.day + " 天 " + fmtSimClock(e.min) + " · 类型 " + e.label + "\n事件 " + e.msg + "\n当刻快照 产量 " + fmt(e.snap.finished) + " 瓶 · 利润 ¥" + e.snap.profit.toFixed(2) + " · 原料液位 " + e.snap.rawPct + "% · 当前产品 " + e.snap.product + " · 订单进度 " + e.snap.order + " · 队列 " + e.snap.queue + " 单\n关联设备 " + linkLabel;
  }
  if(typeof taskMark30 === "function") taskMark30("replay57");   /* R57：新手任务「回放一次事件」挂回放聚焦成功同点 */
  return true;
}
var __ev56Sig = "";
function renderEv56(){
  var el = document.getElementById("ev56List"); if(!el) return;
  var fEl = document.getElementById("ev56Filter");
  var f = fEl ? fEl.value : "all";
  var today = ev56Today();
  var sig = today.length + "|" + (today.length ? today[today.length - 1].seq : 0) + "|" + f + "|" + Math.floor(S.simMin / 1440);
  if(sig === __ev56Sig) return; __ev56Sig = sig;
  var rows = today.filter(function(e){ return f === "all" || e.type === f; }).slice(-CONFIG.r56.evShowMax).reverse();
  el.innerHTML = rows.length ? rows.map(function(e){
    return '<div style="margin:2px 0;cursor:pointer" data-ev56="' + e.seq + '" title="点击回放：飞往关联设备并看快照"><span style="opacity:.75">' + fmtSimClock(e.min) + '</span> <b>[' + e.label + ']</b> ' + e.msg + (e.linkKey ? ' <span style="opacity:.6">⌖ ' + e.linkKey + '</span>' : '') + '</div>';
  }).join("") : "当日暂无该类关键事件（开工生产后，故障/换型/CIP/交接等事件点会在此落账）。";
}
function evReset56(){ EV56.stream = []; EV56.seq = 0; __ev56Sig = ""; }
document.addEventListener("click", function(e){
  var t = e.target;
  if(!t || !t.closest) return;
  var ba = t.closest("[data-alm-ack]"); if(ba){ almAck56(decodeURIComponent(ba.getAttribute("data-alm-ack"))); return; }
  var bs = t.closest("[data-alm-shelve]"); if(bs){ almShelve56(decodeURIComponent(bs.getAttribute("data-alm-shelve"))); return; }
  var b81 = t.closest("[data-supp81-toggle]"); if(b81){ supp81SetEnabled81(!supp81State().enabled); return; }
  var bw = t.closest("[data-supp81-win]"); if(bw){ supp81SetWin81(supp81State().winMin + (+bw.getAttribute("data-supp81-win"))); return; }
  var b86s = t.closest("[data-shelve86-set]"); if(b86s){ var p86 = b86s.getAttribute("data-shelve86-set").split("|"); shelve86Set(decodeURIComponent(p86[0]), p86[1]); return; }
  var b86r = t.closest("[data-shelve86-rel]"); if(b86r){ shelve86Release(decodeURIComponent(b86r.getAttribute("data-shelve86-rel"))); return; }
  var be = t.closest("[data-ev56]"); if(be){ ev56Focus(+be.getAttribute("data-ev56")); }
});
document.addEventListener("change", function(e){
  if(e.target && e.target.id === "ev56Filter"){ __ev56Sig = ""; renderEv56(); }
});
window.__r56 = function(){
  return { cfg: CONFIG.r56, critUnacked: almCritUnacked56(),
           active: Object.keys(ALM56.active).map(function(k){ var it = ALM56.items[k]; return { key: k, level: it.level, source: it.source, status: it.status, raisedMin: Math.round(it.raisedMin * 100) / 100, count: it.count }; }),
           recovered: ALM56.recovered.length, evToday: ev56Today().length, evStream: EV56.stream.length };
};
window.__r56Probe = {
  /* A 项探针：压低原料水位构造已知告警，全生命周期实测——触发（紧急级、
   * 来源=原料供应、raisedMin 落账）→ 确认入档（status/ackMin + 指纹纯度）
   * → 恢复液位（转已恢复 + 留痕）→ 再触发搁置（时长 = CONFIG.shelveMin）
   * → 持续低水位下泵过搁置期（到期自动回未确认）。测后恢复原液位。 */
  alarmRun: function(){
    if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
    var keepSpeed = S.speed; S.speed = 4;
    var savedLevel = RAW.level;
    function rawItem(){ var f = null; Object.keys(ALM56.active).forEach(function(k){ var it = ALM56.items[k]; if(it && it.source === "原料供应" && (!f || it.level === "crit")) f = it; }); return f; }
    RAW.level = 0.05; window.__pumpSim(5);
    var it1 = rawItem();
    var raisedOk = !!it1, levelOk = it1 ? it1.level === "crit" : false, raisedMinOk = it1 ? it1.raisedMin != null : false;
    var fpA = maintFp54(); var ackOk = it1 ? almAck56(it1.key) : false; var fpB = maintFp54();
    var ackedOk = it1 ? (ALM56.items[it1.key].status === "acked" && ALM56.items[it1.key].ackMin != null) : false;
    RAW.level = 0.9; window.__pumpSim(5);
    var recOk = it1 ? (ALM56.items[it1.key].status === "recovered" && ALM56.items[it1.key].recoveredMin != null && ALM56.recovered.some(function(r){ return r.key === it1.key; })) : false;
    RAW.level = 0.05; window.__pumpSim(5);
    var it2 = rawItem();
    var reRaised = !!it2 && it2.status === "unacked";
    var shelveOk = false, shelveDurOk = false, expireOk = false, expiryShortened = false;
    if(it2 && reRaised){
      var t0 = S.simMin; shelveOk = almShelve56(it2.key);
      shelveDurOk = it2.shelveUntilMin != null && Math.abs(it2.shelveUntilMin - t0 - CONFIG.r56.shelveMin) < 0.01;
      /* 到期回滚实测：到期点定点拨到 +1 分（与 __r15Probe.setHealth 同类定点手法）——
       * 若实等满 120 分，期间罐车必到场卸料使条件消除、告警先转已恢复（且键随罐车
       * 文案变化），测不到回滚分支；到期判定与时长无关，拨短后泵过到期点验回滚。 */
      it2.shelveUntilMin = S.simMin + 1; expiryShortened = true;
      window.__pumpSim(3);
      expireOk = ALM56.items[it2.key].status === "unacked";
    }
    RAW.level = savedLevel; window.__pumpSim(5);
    S.speed = keepSpeed;
    return { raisedOk: raisedOk, level: it1 ? it1.level : null, levelOk: levelOk, raisedMinOk: raisedMinOk,
             ackOk: ackOk, ackedOk: ackedOk, pureAck: fpA === fpB, recOk: recOk, reRaised: reRaised,
             shelveOk: shelveOk, shelveDurOk: shelveDurOk, expireOk: expireOk, expiryShortened: expiryShortened,
             ok: raisedOk && levelOk && raisedMinOk && ackOk && ackedOk && fpA === fpB && recOk && reRaised && shelveOk && shelveDurOk && expireOk };
  },
  /* B 项探针：时间轴条数与当日事件流独立重数对账差 = 0；抽最近 3 条事件
   * 与源流逐项比对（linkKey / snap / msg）；回放聚焦零副作用（指纹相等）。
   * 当日事件不足 3 条时经 log() 同一落账口构造探针事件（返回值标注）。 */
  replayRun: function(){
    if(!S.running){ S.running = true; var pb2 = $("playBtn"); if(pb2) pb2.textContent = "⏸ 暂停"; }
    var constructed = false;
    if(ev56Today().length < 3 || !ev56Today().some(function(e){ return !!e.linkKey; })){
      constructed = true;
      log("🧪 事件回放探针构造：调配工位故障停机（探针事件）", "bad");
      log("🧪 事件回放探针构造：CIP 清洗完成（探针事件）", "good");
      log("🧪 事件回放探针构造：交接班记录已生成（探针事件）");
    }
    var today = ev56Today();
    var day = Math.floor(S.simMin / 1440) + 1;
    var recount = EV56.stream.filter(function(e){ return e.day === day; }).length;
    var countDiff = Math.abs(today.length - recount);
    var sample = today.slice(-3).map(function(e){
      var s = null; for(var i = 0; i < EV56.stream.length; i++) if(EV56.stream[i].seq === e.seq) s = EV56.stream[i];
      return { seq: e.seq, type: e.type, linkMatch: !!s && s.linkKey === e.linkKey, snapMatch: !!s && JSON.stringify(s.snap) === JSON.stringify(e.snap), msgMatch: !!s && s.msg === e.msg };
    });
    var sampleOk = sample.length >= 1 && sample.every(function(x){ return x.linkMatch && x.snapMatch && x.msgMatch; });
    var fpA = maintFp54(), foc = null;
    for(var j = 0; j < today.length; j++) if(today[j].linkKey){ foc = today[j]; break; }
    var focusOk = foc ? !!ev56Focus(foc.seq) : null;
    var fpB = maintFp54();
    return { today: today.length, recount: recount, countDiff: countDiff, sample: sample, sampleOk: sampleOk, constructed: constructed,
             focusOk: focusOk, pure: fpA === fpB, ok: countDiff === 0 && sampleOk && fpA === fpB && focusOk === true };
  }
};
window.__r56Check = function(){
  var c55 = window.__r55Check();
  var out = {}; Object.keys(c55).forEach(function(k){ out[k] = c55[k]; });
  out.r56 = window.__r56();
  out.r56assert = { configOk: !!(CONFIG.r56 && CONFIG.r56.shelveMin === 120 && CONFIG.r56.evKeep === 600 && CONFIG.r56.keepRecovered === 40 && CONFIG.r56.sterQueueInfoBottles === 4000),
                    almPanel: !!document.getElementById("alm56List"), recPanel: !!document.getElementById("alm56Rec"),
                    evPanel: !!document.getElementById("ev56List"), snapPanel: !!document.getElementById("ev56Snap"), filterPanel: !!document.getElementById("ev56Filter"),
                    badgeOk: typeof almBadge56 === "function" && typeof almCritUnacked56() === "number",
                    typesOk: EV56TYPES.length === 8, sourcesOk: Array.isArray(almSources56()),
                    whOk: window.__whCheck().ok };
  out.r56assert.ok = out.r56assert.configOk && out.r56assert.almPanel && out.r56assert.recPanel && out.r56assert.evPanel && out.r56assert.snapPanel && out.r56assert.filterPanel && out.r56assert.badgeOk && out.r56assert.typesOk && out.r56assert.sourcesOk && out.r56assert.whOk;
  return out;
};
/* R59：求值期急切首渲已撤——报警/事件两节由 renderKpis 懒构建门在激活后同节奏首建（ALM56/EV56 状态在 step/log 同点维护，不依赖首渲） */
/* R56 存档往返自检（探针口）：信封构建 → 校验 → 恢复后 ALM56/EV56 逐字比对
 * （报警状态与事件流随档保留的直接证据；与 __r25Probe.saveRoundTrip 同流程）。 */
window.__r56SaveCheck = function(){
  var almB = JSON.stringify(ALM56), evB = JSON.stringify(EV56);
  var env = saveBuildEnvelope();
  var err = saveValidate(env);
  if(err) return { ok: false, stage: "validate", err: err };
  saveRestore(env.payload);
  var almA = JSON.stringify(ALM56), evA = JSON.stringify(EV56);
  return { ok: almA === almB && evA === evB, almKept: almA === almB, evKept: evA === evB,
           almActive: Object.keys(ALM56.active).length, evLen: EV56.stream.length };
};

