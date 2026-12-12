"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r64-changeover-cost.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderCo64(){
  var elM = document.getElementById("co64Matrix"); if(!elM) return;
  var a = co64Agg();
  var sig = [a.total, a.lossTotal, Math.floor(S.simMin / 60)].join("|");
  if(sig === __co64Sig) return; __co64Sig = sig;
  var elL = document.getElementById("co64Lines"), elT = document.getElementById("co64Top");
  if(!a.total){
    elM.textContent = "数据积累中——换型事件流自 R64 起在换型事件点逐条落账，目前尚无记录；做一次按线换型或全厂换型后出数（R64 之前的换型只有次数计数、无逐条记录，不回溯编造）。";
    if(elL) elL.textContent = "数据积累中——尚无换型事件。";
    if(elT) elT.textContent = "数据积累中——尚无换型事件。";
    return;
  }
  var th = "padding:4px 6px;border:1px solid rgba(148,163,184,.35);text-align:left;vertical-align:top;font-weight:600";
  var td = "padding:4px 6px;border:1px solid rgba(148,163,184,.25);text-align:left;vertical-align:top;font-weight:500";
  var html = "<table style=\"border-collapse:collapse;width:100%;font-size:11.5px;line-height:1.5\"><tr><th style=\"" + th + "\">从 ＼ 到</th>"
    + PRODUCTS.map(function(p){ return "<th style=\"" + th + "\">" + p.name + "</th>"; }).join("") + "</tr>";
  PRODUCTS.forEach(function(a2){
    html += "<tr><th style=\"" + th + "\">" + a2.name + "</th>" + PRODUCTS.map(function(b){
      if(a2.id === b.id) return "<td style=\"" + td + ";color:#9ca3af\">—（同产品）</td>";
      var c = a.matrix[a2.id][b.id];
      if(!c) return "<td style=\"" + td + ";color:#9ca3af\">无样本</td>";
      return "<td style=\"" + td + "\">" + c.n + " 次<br>排空 " + c.avgDrain.toFixed(1) + " 分<br>损失 " + fmt(Math.round(c.avgLoss)) + " 瓶/次</td>";
    }).join("") + "</tr>";
  });
  html += "</table><div style=\"margin-top:4px\">全程累计换型 " + a.total + " 次 · 总损失 " + fmt(Math.round(a.lossTotal)) + " 瓶（事件流全量，与按线汇总同源）。</div>";
  elM.innerHTML = html;
  if(elL) elL.textContent = a.byLine.map(function(r){
    return r.label + "：换型 " + r.n + " 次 · 总损失 " + fmt(Math.round(r.loss)) + " 瓶 · 换型用水 " + r.water.toFixed(1) + " m³ · 当期产出 " + fmt(r.prod) + " 瓶 · 损失占产出 " + (r.share == null ? "—（尚无产出）" : (r.share * 100).toFixed(2) + "%");
  }).join("\n");
  if(elT) elT.textContent = a.top.length ? a.top.map(function(c, i){
    return "第 " + (i + 1) + " 贵：" + c.fromName + " → " + c.toName + " · 平均损失 " + fmt(Math.round(c.avgLoss)) + " 瓶/次（" + c.n + " 次 · 平均排空 " + c.avgDrain.toFixed(1) + " 分）";
  }).join("\n") : "数据积累中——尚无产品对样本。";
}
function renderChal64(){
  var el = $("chalList64"); if(!el) return;
  var evs = {};
  CHAL_DEFS64.forEach(function(d){ var ev = chal64Eval(d.key); evs[d.key] = ev; if(ev.done) chal64Mark(d.key); });
  var sig = "C64|" + chal64DoneCount() + "|" + CHAL_DEFS64.map(function(d){ var ev = evs[d.key]; return (CHAL64.done[d.key] || 0) + ":" + Math.round(ev.pct * 40) + ":" + ev.curTxt; }).join(",");
  if(sig === __chal64Sig) return;
  __chal64Sig = sig;
  el.innerHTML = CHAL_DEFS64.map(function(d){
    var ev = evs[d.key], t = CHAL64.done[d.key];
    var pct = Math.max(0, Math.min(100, Math.round(ev.pct * 100)));
    return '<div class="trow' + (t != null ? " done" : "") + '" style="display:block"><div style="display:flex;align-items:center;gap:8px"><span>' + (t != null ? "✓" : "○") + '</span><span>' + d.label + '</span><span class="tmeta">' + (t != null ? "第 " + (Math.floor(t / 1440) + 1) + " 天 " + fmtSimClock(t) : ev.curTxt + " / " + ev.tgtTxt) + '</span></div><div class="cbar"><i style="width:' + pct + '%"></i></div><div class="hint" style="margin:4px 2px 0">' + ev.note + '（数据源：' + d.src + '）</div></div>';
  }).join("");
  var dl = $("chalDoneLine64");
  if(dl) dl.textContent = CHAL64.celebrated ? "🏆 第三季全部完成！四条新系统硬线全拿下——完成记录在生产日志里可查。" : ("进度 " + chal64DoneCount() + " / " + CHAL_DEFS64.length + " · 四条判定全挂既有数据源与结算点（单班 OEE = R52 子账在班次交接点做差判定 / 报警纪律 = R56 报警账 / 覆盖安全 = R54 覆盖口径在日报归档点判定 / 预测达标 = R55 回测），阈值在 CONFIG.r64，进度随存档导出/导入不丢失。");
}
