"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r75-challenge4.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderChal75(){
  var el = $("chalList75"); if(!el) return;
  var pre = [Math.floor(S.simMin / 1440), DAYREP.history.length, MARKET.buysLog.length, FCA70.rows.length,
             (typeof TK73 !== "undefined" && TK73.tankEv) ? TK73.tankEv.map(function(e){ return e.length; }).join(",") : "",
             chal75DoneCount(), CHAL75.fcBase ? CHAL75.fcBase.mape : ""].join("|");
  if(pre === __chal75Sig) return;
  var evs = {};
  CHAL_DEFS75.forEach(function(d){ var ev = chal75Eval(d.key); evs[d.key] = ev; if(ev.done) chal75Mark(d.key); });
  __chal75Sig = pre;
  el.innerHTML = CHAL_DEFS75.map(function(d){
    var ev = evs[d.key], t = CHAL75.done[d.key];
    var pct = Math.max(0, Math.min(100, Math.round(ev.pct * 100)));
    return '<div class="trow' + (t != null ? " done" : "") + '" style="display:block"><div style="display:flex;align-items:center;gap:8px"><span>' + (t != null ? "✓" : "○") + '</span><span>' + d.label + '</span><span class="tmeta">' + (t != null ? "第 " + (Math.floor(t / 1440) + 1) + " 天 " + fmtSimClock(t) : ev.curTxt + " / " + ev.tgtTxt) + '</span></div><div class="cbar"><i style="width:' + pct + '%"></i></div><div class="hint" style="margin:4px 2px 0">' + ev.note + '（数据源：' + d.src + '）</div></div>';
  }).join("");
  var dl = $("chalDoneLine75");
  if(dl) dl.textContent = CHAL75.celebrated ? "🏆 第四季全部完成！四条 R50–R74 新系统硬线全拿下——完成记录在生产日志里可查。" : ("进度 " + chal75DoneCount() + " / " + CHAL_DEFS75.length + " · 四条判定全挂既有台账与结算点（月度达标 = R50 目标按 R72 月界在已结束月份结算 / 供应商纪律 = R74 近 30 日记分卡窗口甲乙合计、样本不足只显进度 / 罐组卫生 = R73 分罐 CIP 台账按生产周逐罐判定 / 预测进步 = R70 精度台账滚动窗口对留存基线判定），阈值在 CONFIG.r75，进度与基线随存档导出/导入不丢失。");
}
