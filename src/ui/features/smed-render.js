"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/smed.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderOrderQueue(){
  var el = $("orderQueueList");
  if(!el) return;
  if(!ORDERQ.length){ el.innerHTML = '<div class="qempty">队列为空 · 当前只有正在执行的这一单</div>'; return; }
  var html = "";
  ORDERQ.forEach(function(q, i){
    var p = prodById(q.pid);
    var left = Math.round(q.dueMin - S.simMin);
    var dueTxt = left >= 0 ? "交期 "+fmtSimClock(q.dueMin)+" · 剩 "+left+" 分" : "已逾期 "+Math.abs(left)+" 分";
    var dueCls = left < 0 ? " over" : (left < CONFIG.r12.dueWarnMinutes ? " warn" : "");   /* R12：剩余交期不足变黄预警、逾期变红 */
    html += '<div class="qrow"><span class="dot" style="background:'+p.color+'"></span><span>第 '+(i+1)+' 单 · '+p.name+'</span><span class="qmeta">目标 '+fmt(q.target)+' 瓶</span><span class="qdue'+dueCls+'">'+dueTxt+'</span><button class="qx" data-qi="'+i+'" title="撤销这单排队" aria-label="撤销排队">✕</button></div>';
  });
  el.innerHTML = html;
}
