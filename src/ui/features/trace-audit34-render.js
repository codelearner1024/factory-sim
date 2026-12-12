"use strict";
/* R96 · 架构重构 Phase 2 节内分层：以下 render* 函数自 src/core/features/trace-audit34.js 摘出至 ui 侧，
 * 函数体逐字未改、函数名与调用点不动（拼接同作用域直调；dev 分块加载时本文件紧随原节之后）。
 * 节内汇算/探针/assert 与签名守卫状态变量仍留在原节文件。 */
function renderTraceAudit34(){
  var line = $("traceAuditLine34"); if(!line) return;
  var A = TRACEAUDIT34;
  var sig = A.atMin === null ? "none" : A.atMin + "|" + A.ok + "|" + A.fields.map(function(f){ return f.fillRate; }).join(",");
  if(sig === __auditSig34) return;
  __auditSig34 = sig;
  if(A.atMin === null || !A.checks){ line.innerHTML = "谱系完整性自检（R34 · 与防撞 navGate 同级常驻）：尚未运行 · 每批出料归档后与每 360 仿真分钟自动跑，也可点下方按钮或由回归包 __r34Check 触发，结论与最近自检时刻记在这里。"; return; }
  line.innerHTML = "谱系完整性自检（R34 · 常驻）：最近自检 " + fmtSimClock(A.atMin) + " · 结论 <b>" + (A.ok ? "✔ 硬断言全过" : "✘ 有断言未过（见下表）") + "</b> · 已发货波次/车次 " + A.checks.shippedWaveTrip.ok + "/" + A.checks.shippedWaveTrip.pop + " · 在库货位一致 " + A.checks.slotConsistency.ok + "/" + A.checks.slotConsistency.pop + " · 应检抽检填充 " + A.checks.qcFill.ok + "/" + A.checks.qcFill.pop + (A.checks.tankPurity36 ? " · 罐单产品 " + (A.checks.tankPurity36.pass ? "✔" : "✘") + " · 托产品一致 " + A.checks.slotProduct36.ok + "/" + A.checks.slotProduct36.pop + " · 灌装线字段 " + A.checks.lineField36.ok + "/" + A.checks.lineField36.pop : "");
  var tb = $("traceAuditTable34");
  if(tb) tb.innerHTML = '<table class="ledger"><thead><tr><th>谱系字段</th><th>数据来源事件点 · 静默空转风险</th><th>实测填充率</th></tr></thead><tbody>'
    + A.fields.map(function(f){ return "<tr><td>" + f.field + "</td><td style=" + '"text-align:left;white-space:normal"' + ">" + f.source + '<br><span style="color:var(--faint)">风险：' + f.risk + "</span></td><td>" + (f.fillRate === null ? "—（无样本）" : f.fillRate + "%（" + f.ok + "/" + f.pop + "）") + "</td></tr>"; }).join("")
    + "</tbody></table>";
}
