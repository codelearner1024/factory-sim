"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r81-suppression.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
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
