"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r86-shelving.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderShelve86(){
  var el = document.getElementById("shelve86Panel"); if(!el) return;
  var a = shelve86Agg();
  var srcSet = {};
  try { almSources56().forEach(function(s){ srcSet[s.source] = 1; }); } catch(eS86){}
  Object.keys(ALM56.items || {}).forEach(function(k){ var it = ALM56.items[k]; if(it && it.source) srcSet[it.source] = 1; });
  Object.keys(shelve86State().active).forEach(function(k){ srcSet[k] = 1; });
  var srcs = Object.keys(srcSet).sort();
  var sig = [a.shelved, a.attempts, a.active.map(function(x){ return x.source + "@" + x.untilMin; }).join(","), srcs.join(","), Math.floor(S.simMin / 30)].join("|");
  if(sig === __shelve86Sig) return; __shelve86Sig = sig;
  var html = "";
  html += '<div style="margin:2px 0">累计：触发尝试 <b>' + a.attempts + '</b> = 通过 <b>' + a.passed + '</b> + 被抑制 <b>' + a.suppressed + '</b> + 搁置中 <b>' + a.shelved + '</b>（三路恒等' + (a.identOk ? "成立" : "异常") + "）· 搁置优先于抑制判定</div>";
  if(a.bySrc.length) html += '<div style="margin:2px 0">逐源搁置中（累计）：' + a.bySrc.map(function(x){ return "[" + x.source + "] " + x.n + " 次"; }).join("、") + "</div>";
  else html += '<div style="margin:2px 0;opacity:.75">逐源搁置中（累计）：尚无搁置中触发。</div>';
  if(srcs.length){
    html += srcs.map(function(src){
      var act = null; a.active.forEach(function(x){ if(x.source === src) act = x; });
      var enc = encodeURIComponent(src);
      if(act) return '<div style="margin:2px 0">[' + src + '] <b style="color:#fbbf24">搁置中</b> 至 ' + fmtSimClock(act.untilMin) + ' <button class="btn" data-shelve86-rel="' + enc + '" style="padding:1px 8px;font-size:12px">提前解除</button></div>';
      return '<div style="margin:2px 0">[' + src + '] 未搁置 <button class="btn" data-shelve86-set="' + enc + '|240" style="padding:1px 8px;font-size:12px">搁置 ' + CONFIG.r86.durMin1 + ' 分</button> <button class="btn" data-shelve86-set="' + enc + '|720" style="padding:1px 8px;font-size:12px">搁置 ' + CONFIG.r86.durMin2 + ' 分</button> <button class="btn" data-shelve86-set="' + enc + '|shift" style="padding:1px 8px;font-size:12px">搁置至本班结束</button></div>';
    }).join("");
  } else html += '<div style="margin:2px 0;opacity:.75">当前无在册报警来源（来源随报警源在册后出现）。</div>';
  html += '<div style="margin:2px 0;opacity:.75">搁置期内该源触发不记通过、不记抑制、不入逐次触发日志，只落「搁置中」账；开始 / 手动解除 / 到期自动解除三类事件记入搁置事件流（审计可查，当前 ' + a.events + ' 条）并同步生产日志。搁置状态随存档保留。与 R56 单条报警「搁置 120 分」分工：R56 管单条显示生命周期、本格管整源触发治理。</div>';
  el.innerHTML = html;
}
