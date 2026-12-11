"use strict";
/* ================= R38 · 排产建议（SCHED38，只建议不动手） =================
 * 数据全读既有源，不新造第二套账：订单 = 当前单（S.orderTarget/orderDone/
 * orderDueMin，产品 = 上游当前 product）+ ORDERQ 队列（pid/target/dueMin），
 * 罚金口径读 CONFIG.r12.penaltyPerMinute；线 = lines 当前 pid 与状态；料 =
 * asepticOf36 分区现存 + STER37 段账在途（含链上处理中段）；队列 = 段账排队段。
 * 每条线给「下一批建议产品 + 一句带数字的理由」。采纳只写 SCHED38.preset[线]
 * 预置选品（双线分工卡虚线描边标出），不自动换型、不自动下单；玩家点该线
 * 产品按钮后才走既有 setLineProduct36，预置在点中时消费（见 lineProd36 监听）。
 * 建议方向（每线建议产品 + 拦截集合）每次变化写一条生产日志并留痕
 * SCHED38.hist 供复盘；纯数字波动不重复记日志（方向签名不含数字）。 */
var SCHED38 = { preset: [null, null], last: null, hist: [], logCount: 0 };
var __sched38Sig = "", __sched38DirSig = "";
function schedDemand38(){
  var d = {};
  PRODUCTS.forEach(function(p){ d[p.id] = { need: 0, dueMin: null }; });
  var curRemain = Math.max(0, S.orderTarget - S.orderDone);
  if(curRemain > 0 && d[product.id]){ d[product.id].need += curRemain; if(d[product.id].dueMin === null || S.orderDueMin < d[product.id].dueMin) d[product.id].dueMin = S.orderDueMin; }
  ORDERQ.forEach(function(o){
    if(!d[o.pid]) return;
    d[o.pid].need += Math.max(0, o.target || 0);
    if(d[o.pid].dueMin === null || o.dueMin < d[o.pid].dueMin) d[o.pid].dueMin = o.dueMin;
  });
  return d;
}
function schedPipeline38(pid){
  var v = 0;
  STER37.segs.forEach(function(s){ if(s.pid === pid && s.vol > 0.001) v += s.vol; });
  return v;
}
function schedCompute38(){
  var C = CONFIG.r38.sched;
  var dem = schedDemand38();
  var qSegs = STER37.segs.filter(function(s){ return s.chain < 0 && s.vol > 0.001; });
  var qVol = 0; qSegs.forEach(function(s){ qVol += s.vol; });
  var per = {};
  PRODUCTS.forEach(function(p){
    var supply = asepticOf36(p.id), pipe = schedPipeline38(p.id);
    var slack = dem[p.id].dueMin === null ? null : Math.round((dem[p.id].dueMin - S.simMin) * 10) / 10;
    per[p.id] = { need: Math.round(dem[p.id].need), slackMin: slack, supply: Math.round(supply), pipe: Math.round(pipe),
                  blocked: (supply + pipe) <= 0.5 && qSegs.length >= C.queueLongSegs };
  });
  var mostUrgent = null;
  PRODUCTS.forEach(function(p){
    if(per[p.id].need <= 0 || per[p.id].slackMin === null) return;
    if(!mostUrgent || per[p.id].slackMin < per[mostUrgent].slackMin) mostUrgent = p.id;
  });
  var blocked = PRODUCTS.filter(function(p){ return per[p.id].blocked && per[p.id].need > 0; }).map(function(p){ return p.id; });
  var claimed = {};   /* 已被前一条线建议切换的产品，后线不再重复建议（逾期单除外：两条线合力赶） */
  var out = lines.map(function(l, li){
    var best = null;
    PRODUCTS.forEach(function(p){
      var s = per[p.id];
      if(s.blocked) return;   /* 硬拦截：无菌为空 + 队列长，切过去也只能等料 */
      if(claimed[p.id] && p.id !== l.pid && !(s.slackMin !== null && s.slackMin <= 0)) return;
      var score = 0;
      if(s.need > 0){
        var urg = s.slackMin === null ? 0 : (s.slackMin <= 0 ? 1.25 : Math.max(0, 1 - s.slackMin / C.urgentWindowMin));
        score += C.wUrgency * urg + C.wDemand * Math.min(s.need / C.needScaleBottles, 1);
      }
      score += (p.id === l.pid) ? C.wStay : -C.wSwitch;
      if(s.supply + s.pipe <= 0.5) score -= C.wNoSupply;
      else if(s.supply < C.supplyOkBottles) score -= C.wThin * (1 - s.supply / C.supplyOkBottles);
      var covered = lines.some(function(o, oi){ return oi !== li && o.pid === p.id; });
      if(covered && p.id !== l.pid && !(s.slackMin !== null && s.slackMin <= 0)) score -= C.wCovered;
      score = Math.round(score * 10) / 10;
      if(!best || score > best.score) best = { pid: p.id, score: score };
    });
    if(!best) best = { pid: l.pid, score: 0 };   /* 候选全被拦截时的兜底：维持本线 */
    var keep = best.pid === l.pid;
    if(!keep) claimed[best.pid] = true;
    var bp = prodById(best.pid) || {}, cp = lineProd36(l), bs = per[best.pid], cs = per[l.pid];
    var reason;
    if(!keep){
      reason = "「" + bp.name + "」订单缺口 " + fmt(bs.need) + " 瓶" +
        (bs.slackMin === null ? "" : bs.slackMin <= 0 ? "、已逾期 " + fmt(Math.round(-bs.slackMin)) + " 分（罚金 ¥" + CONFIG.r12.penaltyPerMinute + "/分累积中）" : "、剩交期 " + fmt(Math.round(bs.slackMin)) + " 分临期") +
        "；其无菌料现存 " + fmt(bs.supply) + " 瓶" + (bs.pipe > 0 ? " + 灭菌在途 " + fmt(bs.pipe) + " 瓶" : "") + " 可立即灌装；本线「" + cp.name + "」" +
        (cs.need > 0 ? "缺口 " + fmt(cs.need) + " 瓶但交期更宽" : "暂无待交付缺口") +
        "。切换需换型 " + CONFIG.changeoverMinutes + " 分 + ¥" + fmt(CONFIG.changeoverFee) + "——采纳仅预置，点产品按钮才换型。";
    } else {
      reason = "维持「" + cp.name + "」：" +
        (cs.need > 0 ? "本产品订单缺口 " + fmt(cs.need) + " 瓶" + (cs.slackMin === null ? "" : cs.slackMin <= 0 ? "（已逾期，全力赶工）" : "、剩交期 " + fmt(Math.round(cs.slackMin)) + " 分") : "暂无更临期的待交付订单") +
        "；无菌料现存 " + fmt(cs.supply) + " 瓶" + (cs.pipe > 0 ? " + 在途 " + fmt(cs.pipe) + " 瓶" : "") +
        (mostUrgent && per[mostUrgent].blocked
          ? "；最临期的「" + ((prodById(mostUrgent) || {}).name || mostUrgent) + "」无菌料 0 瓶、灭菌队列已排 " + qSegs.length + " 段共 " + fmt(Math.round(qVol)) + " 瓶，切过去也只能等料——先把上游切到该产品补料"
          : "；无「更临期且有料」的产品值得付换型 " + CONFIG.changeoverMinutes + " 分 + ¥" + fmt(CONFIG.changeoverFee)) + "。";
    }
    return { line: l.name, li: li, curPid: l.pid, suggestPid: best.pid, keep: keep, score: best.score, reason: reason };
  });
  return { atMin: Math.round(S.simMin * 10) / 10, lines: out, per: per, blocked: blocked, queueSegs: qSegs.length, queueVol: Math.round(qVol) };
}
function renderSched38(){
  var el = $("schedCard38");
  if(!el) return;
  var r = schedCompute38();
  SCHED38.last = r;
  var dirSig = r.lines.map(function(x){ return x.suggestPid; }).join(",") + "|" + r.blocked.join(",");
  if(dirSig !== __sched38DirSig){
    __sched38DirSig = dirSig;
    SCHED38.logCount++;
    SCHED38.hist.push({ min: Math.round(S.simMin * 10) / 10, lines: r.lines.map(function(x){ return x.suggestPid; }), blocked: r.blocked.slice() });
    if(SCHED38.hist.length > 24) SCHED38.hist.splice(0, SCHED38.hist.length - 24);
    log("🧭 排产建议刷新：" + r.lines.map(function(x){ return x.line + (x.keep ? " 维持「" + ((prodById(x.curPid) || {}).name || x.curPid) + "」" : " 建议切「" + ((prodById(x.suggestPid) || {}).name || x.suggestPid) + "」"); }).join("；") + (r.blocked.length ? "；拦截不建议：" + r.blocked.map(function(pid){ return "「" + ((prodById(pid) || {}).name || pid) + "」（无菌料 0 瓶、灭菌队列 " + r.queueSegs + " 段）"; }).join("、") : "") + "。建议只预置不动手，明细见调度台排产建议卡。");
  }
  var sig = dirSig + "|" + SCHED38.preset.join(",") + "|" + r.lines.map(function(x){ var s = r.per[x.suggestPid], c = r.per[x.curPid]; return Math.round((s ? s.supply : 0) / 500) + "/" + Math.round((s ? s.need : 0) / 1000) + "/" + Math.round((c ? c.supply : 0) / 500); }).join(";");
  if(sig === __sched38Sig) return;
  __sched38Sig = sig;
  var html = r.lines.map(function(x){
    var preset = SCHED38.preset[x.li];
    var adopt = "";
    if(!x.keep){
      adopt = (preset === x.suggestPid)
        ? '<span class="tmeta">📌 已预置 · 去下方双线分工卡点该产品按钮确认换型</span>'
        : '<button class="btn" data-sched38="' + x.li + '" style="min-height:40px">采纳（预置本线选品）</button>';
    } else if(preset && preset !== x.curPid){
      adopt = '<span class="tmeta">📌 本线已预置「' + ((prodById(preset) || {}).name || preset) + "」（与当前建议不同，以你的预置为准）</span>";
    }
    return '<div class="trow"><span>' + (x.keep ? "🧭" : "➡️") + '</span><span>' + x.line + " · " + (x.keep ? "维持「" + ((prodById(x.curPid) || {}).name || x.curPid) + "」" : "建议切「" + ((prodById(x.suggestPid) || {}).name || x.suggestPid) + "」") + '</span><span class="tmeta">' + x.reason + "</span>" + adopt + "</div>";
  }).join("");
  html += r.blocked.map(function(pid){
    var s = r.per[pid];
    return '<div class="trow"><span>🚫</span><span>不建议切「' + ((prodById(pid) || {}).name || pid) + '」</span><span class="tmeta">订单缺口 ' + fmt(s.need) + " 瓶" + (s.slackMin === null ? "" : "、剩交期 " + fmt(Math.round(s.slackMin)) + " 分") + "，但无菌料 0 瓶、灭菌队列已排 " + r.queueSegs + " 段共 " + fmt(r.queueVol) + " 瓶——切过去只能等料，先让上游排产该产品补料。</span></div>";
  }).join("");
  if(!r.lines.length) html = '<div class="qempty">暂无产线。</div>';
  el.innerHTML = html;
}
function adoptSched38(li){
  var r = schedCompute38();
  var x = r.lines[li];
  if(!x || x.keep) return false;
  SCHED38.preset[li] = x.suggestPid;
  __sched38Sig = ""; __lineProdSig36 = "";
  log("📌 排产建议采纳：「" + x.line + "」预置「" + ((prodById(x.suggestPid) || {}).name || x.suggestPid) + "」——仅预置选品，未自动换型、未自动下单；请在双线分工卡点该产品按钮确认后走既有换型流程。", "good");
  renderSched38(); renderLineProd36();
  return true;
}
window.__adoptSched38 = adoptSched38;
$("schedCard38").addEventListener("click", function(e){
  var b = e.target && e.target.closest ? e.target.closest("[data-sched38]") : null;
  if(!b) return;
  adoptSched38(parseInt(b.getAttribute("data-sched38"), 10));
});
function schedReset38(){
  SCHED38.preset = [null, null]; SCHED38.last = null; SCHED38.hist = []; SCHED38.logCount = 0;
  __sched38Sig = ""; __sched38DirSig = "";
}
window.__r38 = function(){
  var r = schedCompute38();
  return { lines: r.lines, blocked: r.blocked, per: r.per, queueSegs: r.queueSegs, queueVol: r.queueVol,
           preset: SCHED38.preset.slice(), hist: SCHED38.hist.slice(-6), logCount: SCHED38.logCount, cfg: CONFIG.r38.sched };
};
/* R38 验收探针：三类场景各验一次建议方向（手法同 migTest/jumpRun：直接置状态
 * 字段 + 走真实记账口 asepticAdd36/sterSegInject37 构造，结束全量还原；灭菌段账
 * 在场景 B 被清后按存档前段表恢复、队列池按原值回置，构造写off 在返回值标注）。
 * 场景 A 临期且有料 → 有线建议切该产品；场景 B 无菌为空且队列长 → 无线建议该
 * 产品、拦截名单含它、理由写明缺料数字；场景 C 双线在产双热销且无临期 → 全维持。
 * 附采纳自证：采纳只落 preset，线产品/换型态/订单队列三处零副作用。 */
window.__r38Probe = {
  schedRun: function(){
    var saved = { q: ORDERQ.slice(), ot: S.orderTarget, od: S.orderDone, due: S.orderDueMin,
      pids: lines.map(function(l){ return l.pid; }), coTo: lines.map(function(l){ return l.coTo; }),
      coLeft: lines.map(function(l){ return l.coLeft || 0; }), drainTo: lines.map(function(l){ return l.drainTo; }),
      parts: {}, preset: SCHED38.preset.slice(), segs: STER37.segs.slice(), open: STER37.open, pool: stations[2].queue };
    PRODUCTS.forEach(function(p){ saved.parts[p.id] = asepticOf36(p.id); });
    function drainAllParts(){ PRODUCTS.forEach(function(p){ var a = asepticOf36(p.id); if(a > 0) asepticAdd36(p.id, -a); }); }
    function restoreParts(){ drainAllParts(); PRODUCTS.forEach(function(p){ if(saved.parts[p.id] > 0) asepticAdd36(p.id, saved.parts[p.id]); }); }
    function restoreSegs(){ sterSegClear37(); STER37.segs = saved.segs.slice(); STER37.open = saved.open; stations[2].queue = saved.pool; sterSegReconcile37(); }
    function baseSetup(){
      ORDERQ.length = 0;
      S.orderTarget = S.orderDone; S.orderDueMin = S.simMin + 900;   /* 当前单中性化：无剩余缺口、交期宽 */
      lines[0].pid = "lemon"; lines[1].pid = "orange";
      lines.forEach(function(l){ l.coTo = null; l.coLeft = 0; l.drainTo = null; });
      restoreParts(); restoreSegs();
    }
    /* 场景 A：可乐单剩交期 30 分（临期）+ 可乐无菌料 6,000 瓶充足 */
    baseSetup(); drainAllParts(); asepticAdd36("cola", 6000);
    ORDERQ.push({ pid: "cola", target: 20000, dueMin: S.simMin + 30 });
    var rA = schedCompute38();
    var aLine = null; rA.lines.forEach(function(x){ if(x.suggestPid === "cola" && !x.keep) aLine = x; });
    var A = { ok: !!aLine && rA.per.cola.supply >= CONFIG.r38.sched.supplyOkBottles,
              suggest: rA.lines.map(function(x){ return x.suggestPid; }), colaSupply: rA.per.cola.supply, colaSlack: rA.per.cola.slackMin };
    /* 采纳自证（接场景 A 现场）：只落预置，三处零副作用 */
    var qLen0 = ORDERQ.length, adoptOk = false, adoptInfo = null;
    if(aLine){
      adoptOk = adoptSched38(aLine.li);
      var l = lines[aLine.li];
      adoptInfo = { preset: SCHED38.preset[aLine.li], pidUnchanged: l.pid === aLine.curPid, coToNull: !l.coTo && !(l.coLeft > 0), qUnchanged: ORDERQ.length === qLen0 };
    }
    var AD = { ok: adoptOk && !!adoptInfo && adoptInfo.preset === "cola" && adoptInfo.pidUnchanged && adoptInfo.coToNull && adoptInfo.qUnchanged, info: adoptInfo };
    SCHED38.preset = saved.preset.slice();
    /* 场景 B：苏打单临期但无菌料 0 + 灭菌队列 3 段长队 → 硬拦截 */
    baseSetup(); drainAllParts();
    sterSegClear37(); stations[2].queue = 0;
    sterSegInject37("lemon", 9000, 8101); sterSegInject37("lemon", 9000, 8102); sterSegInject37("orange", 9000, 8103);
    ORDERQ.push({ pid: "soda", target: 20000, dueMin: S.simMin + 20 });
    var rB = schedCompute38();
    var B = { ok: rB.lines.every(function(x){ return x.suggestPid !== "soda"; }) && rB.blocked.indexOf("soda") >= 0 && rB.lines.some(function(x){ return x.reason.indexOf("无菌料 0 瓶") >= 0; }),
              suggest: rB.lines.map(function(x){ return x.suggestPid; }), blocked: rB.blocked.slice(), queueSegs: rB.queueSegs, sodaSupply: rB.per.soda.supply };
    /* 场景 C：双线分别在产冰红茶/橙汁、两产品各有单且交期宽（+600 分）→ 全维持 */
    baseSetup(); drainAllParts(); asepticAdd36("lemon", 5000); asepticAdd36("orange", 5000);
    ORDERQ.push({ pid: "lemon", target: 15000, dueMin: S.simMin + 600 });
    ORDERQ.push({ pid: "orange", target: 15000, dueMin: S.simMin + 600 });
    var rC = schedCompute38();
    var Cc = { ok: rC.lines.every(function(x){ return x.keep; }),
               suggest: rC.lines.map(function(x){ return x.suggestPid; }), keep: rC.lines.map(function(x){ return x.keep; }) };
    /* 全量还原 */
    ORDERQ.length = 0; saved.q.forEach(function(o){ ORDERQ.push(o); });
    S.orderTarget = saved.ot; S.orderDone = saved.od; S.orderDueMin = saved.due;
    lines.forEach(function(l, li){ l.pid = saved.pids[li]; l.coTo = saved.coTo[li]; l.coLeft = saved.coLeft[li]; l.drainTo = saved.drainTo[li]; });
    restoreParts(); restoreSegs();
    SCHED38.preset = saved.preset.slice(); __sched38Sig = ""; __lineProdSig36 = "";
    return { ok: A.ok && B.ok && Cc.ok && AD.ok, a: A, b: B, c: Cc, adopt: AD,
             restored: { qLen: ORDERQ.length, pids: lines.map(function(l){ return l.pid; }), pool: Math.round(stations[2].queue) },
             note: "场景 B 构造时清空了灭菌段账并注入 3 段（27,000 瓶构造量），结束已按存档前段表与队列池原值恢复" };
  }
};
window.__r38Check = function(){
  var c37 = window.__r37Check();
  var out = {}; Object.keys(c37).forEach(function(k){ out[k] = c37[k]; });
  var r = schedCompute38();
  out.r38 = window.__r38();
  out.r38assert = {
    configOk: !!(CONFIG.r38 && CONFIG.r38.sched.wUrgency > 0 && CONFIG.r38.sched.queueLongSegs > 0 && CONFIG.r38.sched.supplyOkBottles > 0 && CONFIG.r38.sched.urgentWindowMin > 0),
    cardEl: !!$("schedCard38"),
    linesOk: r.lines.length === lines.length && r.lines.every(function(x){ return !!prodById(x.suggestPid) && typeof x.reason === "string" && x.reason.length > 10; }),
    presetIsData: Array.isArray(SCHED38.preset) && SCHED38.preset.length === lines.length,
    whOk: window.__whCheck().ok
  };
  out.r38assert.ok = out.r38assert.configOk && out.r38assert.cardEl && out.r38assert.linesOk && out.r38assert.presetIsData && out.r38assert.whOk;
  return out;
};

