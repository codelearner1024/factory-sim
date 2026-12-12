"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r89-review-pack.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderPack89(){
  var out = document.getElementById("pack89Out"); if(!out) return;
  var hc = HC84.last;
  var sig = [Math.floor(S.simMin), DAYREP.history.length, Math.round(S.finished),
             hc ? hc.atMin + "_" + hc.passN : "none",
             chalDoneCount32(), chal64DoneCount(), chal75DoneCount(), chal85DoneCount(),
             pack89DomText("mixText") ? pack89DomText("mixText").length : 0,
             pack89DomText("fcal71Out") ? pack89DomText("fcal71Out").length : 0].join("|");
  if(sig === __pack89Sig && PACK89.last) return; __pack89Sig = sig;
  var d = pack89Build(); PACK89.last = d;
  out.innerHTML = d.sections.map(function(s){
    return '<div style="margin:0 0 10px"><div style="font-weight:700;font-size:13px">' + pack89Esc(s.title) + '</div>'
      + '<div style="opacity:.65;font-size:11.5px;margin:1px 0 3px">数据来源：' + pack89Esc(s.src) + '</div>'
      + s.lines.map(function(x){ return '<div style="font-size:12.5px;line-height:1.7;white-space:pre-wrap">' + pack89Esc(x) + '</div>'; }).join("") + '</div>';
  }).join("");
  var dl = document.getElementById("pack89DlBtn"); if(dl) dl.disabled = false;
}
