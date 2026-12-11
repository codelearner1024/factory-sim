"use strict";
/* ================= R92 · 零产出哨兵 + 闸门读数（呈现/告警层 · 不动生产内核） =================
 * GATE92/FLOW92 均为会话内呈现状态：不进 FSIM_SAVE 存档信封（r92assert.saveOk
 * 把关）、重置时 gate92Reset92 全清。哨兵只提示——不自动改任何状态、不自动开线。 */
var GATE92 = { runMin: 0, zeroMin: 0, active: false, sig: "", alarmCount: 0, lastText: "" };
var FLOW92 = { moveAt: {} };   /* 工位/产线最近一次实流时刻（仿真分钟）：step 末按 lastMove>0 落账 */
function feedFrozen92(){ try { return (typeof rawFrozen34 === "function") && rawFrozen34(traceFeedKey()); } catch(e){ return false; } }
function curFrozen92(){ try { return (typeof rawFrozen34 === "function") && rawFrozen34(traceCurrentKey()); } catch(e){ return false; } }
function gate92Backlog(){
  var b = 0;
  stations.forEach(function(st){ b += Math.max(0, st.queue || 0); });
  PRODUCTS.forEach(function(p){ b += Math.max(0, asepticOf36(p.id) || 0); });
  lines.forEach(function(l){ b += Math.max(0, (l.queue || 0) + (l.capQ || 0)); });
  return b;
}
/* 闸门清单：逐项直读现成状态（l.on / faultLeft / maintLeft / coLeft / drainTo /
 * feedFrozen34 / 本线产品无菌分区存量），查不出就如实留空——绝不推断、不编造。 */
function gate92State(){
  var gates = [];
  var offLines = lines.filter(function(l){ return !l.on; });
  var onLines = lines.filter(function(l){ return l.on; });
  var frozen = feedFrozen92();
  var allOff = lines.length > 0 && offLines.length === lines.length;
  if(allOff) gates.push({ key: "allOff", txt: lines.length + " 条灌装线均处于停用状态" });
  else offLines.forEach(function(l){ gates.push({ key: "off" + l.idx, txt: l.name + " 已停用" }); });
  if(frozen) gates.push({ key: "frozen", txt: "在灌批冻结待检（原料召回冻结 · 无菌料不进灌装）" });
  onLines.forEach(function(l){
    if(l.faultLeft > 0) gates.push({ key: "fault" + l.idx, txt: l.name + " 灌装机故障（约 " + Math.ceil(l.faultLeft) + " 分）" });
    else if((l.maintLeft || 0) > 0) gates.push({ key: "maint" + l.idx, txt: l.name + " 预防保养中（约 " + Math.ceil(l.maintLeft) + " 分）" });
    else if((l.coLeft || 0) > 0) gates.push({ key: "co" + l.idx, txt: l.name + " 本线换型中（约 " + Math.ceil(l.coLeft) + " 分）" });
    else if(l.drainTo) gates.push({ key: "drain" + l.idx, txt: l.name + " 排空换型中（灌完在制自动换型）" });
    else if(asepticOf36(l.pid) <= 0.5) gates.push({ key: "dry" + l.idx, txt: l.name + " 本线产品「" + lineProd36(l).name + "」无菌分区已空 · 下游暂无可灌料" });
  });
  return { gates: gates, frozen: frozen, allOff: allOff, backlog: gate92Backlog() };
}
function gate92Text(gs){
  var head = "已运行 " + Math.floor(GATE92.zeroMin) + " 分钟仍无成品下线";
  if(!gs.gates.length) return head + "：未见明确闸门关死，下游暂无可灌料或上游尚未出料（上游积压 " + fmt(gs.backlog) + " 瓶）——请点开灌装线卡片看状态（停用 / 冻结待检一眼可辨）。";
  return head + "：" + gs.gates.map(function(g){ return g.txt; }).join("；") + "。上游已积压 " + fmt(gs.backlog) + " 瓶。哨兵只提示、不自动开线。";
}
function gate92Banner(){
  var b = document.getElementById("gateBanner92"); if(!b) return;
  if(GATE92.active){
    var t = document.getElementById("gateBanner92Text");
    if(t) t.textContent = "🚨 零产出哨兵 · " + GATE92.lastText;
    b.classList.add("show");
  } else b.classList.remove("show");
}
/* 瓶颈纠偏（呈现层前置判定）：闸门关死时先点名闸门，不让回堵的上游队列冒名顶替；
 * 无闸门时返回 null，renderKpis 走原 bottleneck() 口径逐字不变。 */
function gateBottleneck92(){
  var gs = gate92State();
  if(gs.allOff) return { name: "灌装线停用", sub: "全部灌装线停用 · 上游积压 " + fmt(gs.backlog) + " 瓶（回堵不是调配瓶颈 · 先启用灌装线）" };
  if(gs.frozen) return { name: "在灌批冻结待检", sub: "原料召回冻结 · 无菌料不进灌装 · 上游积压 " + fmt(gs.backlog) + " 瓶" };
  return null;
}
/* step 末同点调用：实流落账 + 哨兵判定。边沿触发——同一关死事件（闸门签名不变）
 * 只落一条 bad 级告警；签名变化（新的关死组合）可再报；条件解除横幅自动消失。 */
function gate92Tick(dtMin){
  stations.forEach(function(st){ if((st.lastMove || 0) > 0) FLOW92.moveAt[st.id] = S.simMin; });
  lines.forEach(function(l){ if((l.lastMove || 0) > 0) FLOW92.moveAt["line" + l.idx] = S.simMin; });
  if(!S.running) return;
  GATE92.runMin += dtMin;
  if(S.finished > 0){
    GATE92.zeroMin = 0;
    if(GATE92.active){ GATE92.active = false; GATE92.sig = ""; gate92Banner(); }
    return;
  }
  GATE92.zeroMin += dtMin;
  var gs = gate92State();
  var hit = GATE92.zeroMin >= CONFIG.r92.sentinelMin && gs.backlog > CONFIG.r92.backlogMin;
  if(hit){
    var sig = gs.gates.map(function(g){ return g.key; }).join("|") || "nogate";
    GATE92.lastText = gate92Text(gs);
    if(!GATE92.active || GATE92.sig !== sig){
      GATE92.active = true; GATE92.sig = sig; GATE92.alarmCount++;
      log("🚨 零产出哨兵：" + GATE92.lastText, "bad");
    }
    gate92Banner();
  } else if(GATE92.active){
    GATE92.active = false; GATE92.sig = ""; gate92Banner();
  }
}
function gate92Reset92(){
  GATE92.runMin = 0; GATE92.zeroMin = 0; GATE92.active = false; GATE92.sig = ""; GATE92.alarmCount = 0; GATE92.lastText = "";
  FLOW92.moveAt = {};
  gate92Banner();
}

/* 状态 → 灯色/文字色（键 = STATUS 枚举值，全站唯一配色表） */
var STATUS_COLORS = {}; STATUS_COLORS[STATUS.RUNNING]="#2fbf8f"; STATUS_COLORS[STATUS.FAULT]="#f87171"; STATUS_COLORS[STATUS.STARVED]="#f5a623"; STATUS_COLORS[STATUS.BLOCKED]="#f5a623"; STATUS_COLORS[STATUS.CHANGEOVER]="#60a5fa"; STATUS_COLORS[STATUS.IDLE]="#8b9a92"; STATUS_COLORS[STATUS.OFF]="#5f7268";

