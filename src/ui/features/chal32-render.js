"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/chal32.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderChal32(){
  var card = $("chalCard"); if(!card) return;
  var tb = $("chalToggleBtn");
  if(tb) tb.textContent = CHAL32.hidden ? "🏆 经营挑战：已隐藏（点此显示）" : "🏆 经营挑战：显示中（点此隐藏）";
  chalTick32();   /* R32 复核修正：满产连续计时必须与卡片可见性无关——隐藏期间同样按仿真分钟差累计/清零，否则藏起卡片就能漏检条件中断、回来时凭一段长 dt 冒领连续时长 */
  if(CHAL32.hidden){ if(card.style.display !== "none") card.style.display = "none"; __chalSig32 = "H"; return; }
  if(card.style.display === "none") card.style.display = "";
  var evs = {};
  CHAL_DEFS32.forEach(function(d){ var ev = chalEval32(d.key); evs[d.key] = ev; if(ev.done) chalMark32(d.key, ev); });
  var sig = "C|" + chalDoneCount32() + "|" + CHAL_DEFS32.map(function(d){ var ev = evs[d.key]; return (CHAL32.done[d.key] || 0) + ":" + Math.round(ev.pct * 40) + ":" + ev.curTxt; }).join(",");
  if(sig === __chalSig32) return;
  __chalSig32 = sig;
  var el = $("chalList"); if(!el) return;
  el.innerHTML = CHAL_DEFS32.map(function(d){
    var ev = evs[d.key], t = CHAL32.done[d.key];
    var pct = Math.max(0, Math.min(100, Math.round(ev.pct * 100)));
    return '<div class="trow' + (t != null ? " done" : "") + '" style="display:block"><div style="display:flex;align-items:center;gap:8px"><span>' + (t != null ? "✓" : "○") + '</span><span>' + d.label + '</span><span class="tmeta">' + (t != null ? "第 " + (Math.floor(t / 1440) + 1) + " 天 " + fmtSimClock(t) : ev.curTxt + " / " + ev.tgtTxt) + '</span></div><div class="cbar"><i style="width:' + pct + '%"></i></div><div class="hint" style="margin:4px 2px 0">' + ev.note + '</div></div>';
  }).join("");
  var dl = $("chalDoneLine");
  if(dl) dl.textContent = CHAL32.celebrated ? "🏆 全部完成！七条硬线全拿下——完成记录在生产日志与经营复盘归因里可查。" : ("进度 " + chalDoneCount32() + " / " + CHAL_DEFS32.length + " · 每条判定只读既有数据源（日报归档 / 告警处置 / 现金账 / ESG / 投资与产线状态），进度条 = 当前值 / 目标值；完成时刻记入生产日志并进经营复盘归因，进度随存档导出/导入不丢失。");
}
