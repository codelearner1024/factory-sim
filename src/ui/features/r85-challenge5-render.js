"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r85-challenge5.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderChal85(){
  var el = $("chalList85"); if(!el) return;
  var pre = [Math.floor(S.simMin / 1440), Math.floor(S.simMin / 60), FN68.recs.length, (ALM56.log77 || []).length,
             DAYREP.history.length, TRACE.records.length, Math.round(S.finished),
             Math.round(cashBalance29() * 100) / 100, chal85DoneCount()].join("|");
  if(pre === __chal85Sig) return;
  var evs = {};
  CHAL_DEFS85.forEach(function(d){ var ev = chal85Eval(d.key); evs[d.key] = ev; if(ev.done) chal85Mark(d.key); });
  __chal85Sig = pre;
  el.innerHTML = CHAL_DEFS85.map(function(d){
    var ev = evs[d.key], t = CHAL85.done[d.key];
    var pct = Math.max(0, Math.min(100, Math.round(ev.pct * 100)));
    return '<div class="trow' + (t != null ? " done" : "") + '" style="display:block"><div style="display:flex;align-items:center;gap:8px"><span>' + (t != null ? "✓" : "○") + '</span><span>' + d.label + '</span><span class="tmeta">' + (t != null ? "第 " + (Math.floor(t / 1440) + 1) + " 天 " + fmtSimClock(t) : ev.curTxt + " / " + ev.tgtTxt) + '</span></div><div class="cbar"><i style="width:' + pct + '%"></i></div><div class="hint" style="margin:4px 2px 0">' + ev.note + '（数据源：' + d.src + '）</div></div>';
  }).join("");
  var dl = $("chalDoneLine85");
  if(dl) dl.textContent = CHAL85.celebrated ? "🏆 第五季全部完成！四条 R76–R84 新系统硬线全拿下——完成记录在生产日志里可查。" : ("进度 " + chal85DoneCount() + " / " + CHAL_DEFS85.length + " · 四条判定全挂既有台账读数时汇算、窗口均为近 7 个生产日（履约达标 = R79 满足率 d7 窗、样本不足只显进度 / 报警治理 = R77 逐次触发日志按来源计重复 / 现金纪律 = R29 归档现金逐点最低 + R80 展望最低点双判据独立成立 / 档案完整 = R76 档案九节点齐全率），阈值在 CONFIG.r85，进度随存档导出/导入不丢失。");
}
