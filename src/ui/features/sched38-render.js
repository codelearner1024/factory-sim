"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/sched38.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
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
