"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r60-trend.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderTrend60(){
  var box = document.getElementById("trend60Charts"); if(!box) return;
  var all = trend60All();
  var sig = TREND60.win + "|" + CONFIG.r60.series.map(function(k){
    var s = all[k];
    return k + ":" + s.days + ":" + s.points.length + ":" + (s.points.length ? s.points[s.points.length - 1].value : "-");
  }).join("|");
  if(sig === __trend60Sig) return; __trend60Sig = sig;
  document.querySelectorAll("#trend60Seg button").forEach(function(b){ b.classList.toggle("on", b.dataset.t60win === TREND60.win); });
  var days = trend60Days();
  if(!days.length){
    box.innerHTML = '<p class="hint" style="margin:8px 2px 0">尚无已落账日——点「新的一天」归档日报后出图（样本天数 = 已落账日数，不补零、不编造）。</p>';
    return;
  }
  var W = CONFIG.r60.chartW, H = CONFIG.r60.chartH, padL = 8, padR = 8, padT = 15, padB = 5;
  box.innerHTML = CONFIG.r60.series.map(function(key){
    var def = TREND60_DEFS[key], s = all[key], pts = s.points;
    var head = '<div class="t60ttl"><span style="color:' + def.color + '">' + def.label + '</span><span>' + def.axis + ' · 窗口内已落账 ' + s.days + ' 天' + (s.missing ? '（其中 ' + s.missing + ' 天该项台账缺失、点已略过）' : '') + '</span></div>';
    if(!pts.length) return '<div class="t60chart">' + head + '<p class="hint" style="margin:2px">窗口内该序列暂无数据点。</p></div>';
    var vals = pts.map(function(p){ return p.value; });
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
    if(key !== "oee") min = Math.min(min, 0);
    if(max <= min) max = min + 1;
    var coords = pts.map(function(p, i){
      var x = pts.length === 1 ? W / 2 : padL + (W - padL - padR) * (i / (pts.length - 1));
      var y = padT + (H - padT - padB) * (1 - (p.value - min) / (max - min));
      return [x, y, p];
    });
    var dstr = coords.map(function(c, i){ return (i === 0 ? "M" : "L") + c[0].toFixed(1) + "," + c[1].toFixed(1); }).join(" ");
    var circles = coords.map(function(c){
      return '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="4" fill="' + def.color + '" data-t60="' + key + '" data-seq="' + c[2].seq + '" data-val="' + c[2].value + '"><title>第 ' + c[2].seq + ' 个落账日 · ' + def.label + ' ' + def.fmt(c[2].value) + '</title></circle>';
    }).join("");
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + def.label + '趋势图">'
      + '<text x="' + padL + '" y="10" font-size="10" fill="currentColor" opacity="0.55">峰值 ' + def.fmt(max) + '</text>'
      + '<text x="' + padL + '" y="' + (H - 1) + '" font-size="10" fill="currentColor" opacity="0.55">低值 ' + def.fmt(min) + '</text>'
      + '<path d="' + dstr + '" fill="none" stroke="' + def.color + '" stroke-width="2.2" stroke-linejoin="round"/>' + circles + '</svg>';
    return '<div class="t60chart">' + head + svg + '</div>';
  }).join("");
}
