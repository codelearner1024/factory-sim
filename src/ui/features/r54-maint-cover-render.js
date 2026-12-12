"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/r54-maint-cover.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderCover54(){
  var g = document.getElementById("cover54Grid"); if(!g) return;
  var c = cover54();
  var sig = [c.stockBottles, c.dailyAvg, c.coverageDays, c.supplier, c.alert, c.belowSafety].join("|");
  if(sig === __cover54Sig) return; __cover54Sig = sig;
  var stockEl = document.getElementById("covStock54"), dailyEl = document.getElementById("covDaily54"),
      daysEl = document.getElementById("covDays54"), ordEl = document.getElementById("covOrder54");
  if(!stockEl || !dailyEl || !daysEl || !ordEl) return;
  stockEl.textContent = fmt(c.stockBottles) + " 瓶（液位 " + Math.round(c.level * 1000) / 10 + "% · 安全线 " + Math.round(c.safetyFrac * 100) + "%）";
  dailyEl.textContent = c.dailyAvg == null ? "数据积累中（窗口跨度 " + Math.round(c.spanMin) + " 分 < " + CONFIG.r54.coverMinSpanMin + " 分）" : fmt(c.dailyAvg) + " 瓶/天（窗口实耗 " + fmt(c.consumedBottles) + " 瓶 / " + (c.spanMin / 1440).toFixed(2) + " 天）";
  var danger = c.belowSafety || c.alert === "critical" || c.alert === "stockout";
  daysEl.style.color = danger ? "#f87171" : "";
  daysEl.style.fontWeight = danger ? "700" : "";
  daysEl.textContent = c.coverageDays == null ? "—（日均消耗未建立）" : c.coverageDays.toFixed(2) + " 天" + (danger ? " 🔴 低于安全线（告警同源 rawAlertState：" + c.alert + "）" : (c.alert === "warn" ? " · 告警同源：warn（安全线/ETA 窗口）" : ""));
  ordEl.textContent = c.stockOutMin == null ? "—" : "断料 " + fmtSimClock(c.stockOutMin) + " · 最晚下单 " + fmtSimClock(c.latestOrderMin) + "（供应商" + (c.supplier === "b" ? "乙" : "甲") + "风险提前期 " + c.leadEffMin + " 分）" + (c.latestOrderMin <= c.nowMin ? " · ⚠ 最晚下单时刻已到/已过" : "");
}
function renderMaint54(){
  var el = document.getElementById("maintPlan54"); if(!el) return;
  var rows = maintPlan54();
  var sig = rows.map(function(r){ return r.name + ":" + r.health + ":" + r.dueInMin + ":" + (r.plannedMin == null ? 0 : 1) + ":" + r.priority; }).join("|") + "@" + Math.floor(S.simMin / 30);
  if(sig === __maint54Sig) return; __maint54Sig = sig;
  el.innerHTML = rows.map(function(r){
    var lastTxt = "上次保养 " + (r.lastMaintMin == null ? "—（未保养）" : fmtSimClock(r.lastMaintMin)) + " · 上次维修 " + (r.lastRepairMin == null ? "—" : fmtSimClock(r.lastRepairMin));
    var btn = r.plannedMin != null ? '<span style="color:#2fbf8f;font-weight:700">✔ 已计划</span>' : '<button class="btn" data-m54adopt="' + r.name + '" style="min-height:36px;padding:4px 12px">采纳</button>';
    return '<div style="display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px solid rgba(127,145,135,.18)">'
      + '<div style="flex:1;min-width:0"><b>' + r.name + '</b> · 健康度 <b>' + Math.round(r.health) + '</b>（' + r.state + '）· 累计运行 ' + r.runHours + ' h · ' + lastTxt
      + '<br>应保养时点 <b>' + fmtSimClock(r.dueMin) + '</b>（' + (r.dueInMin <= 0 ? "已到/已过" : "距今 " + Math.round(r.dueInMin) + " 分") + '）· 建议窗口 ' + fmtSimClock(r.windowStartMin) + ' 起' + (r.inValley ? "（当前正处谷段）" : "")
      + '<br><span style="color:var(--faint)">理由：' + r.reasons.join("；") + '</span></div>'
      + '<div style="text-align:right;flex-shrink:0"><div style="font-weight:700;color:' + (r.priority === "高" ? "#f87171" : (r.priority === "中" ? "#f5a623" : "#8b9a92")) + '">优先级 ' + r.priority + '（' + r.score + '）</div>' + btn + '</div></div>';
  }).join("");
}
