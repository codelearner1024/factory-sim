"use strict";
/* ================= [M1] R34 · 谱系完整性审计与常驻自检（TRACEAUDIT） =================
 * A 项收口：R33 探针实证「出库快照漏 batchKey」这类静默空转能潜伏 18 轮——本自检
 * 与 navGate 同级常驻：traceAudit34() 逐字段给出来源事件点 / 静默空转风险 / 实测
 * 填充率（分母 = 应有该字段的群体，不稀释），并对三类硬断言判定：在库货位与
 * 实存一致、已发货托波次/车次非空、应检批次抽检非空率 100%。读数口
 * window.__traceAudit()，结论与最近自检时刻进抽屉追溯区一行（renderTraceAudit34），
 * 每轮回归 __r34Check 必跑。自检为纯读数（除渲染外不改任何状态）。 */
function traceAudit34(){
  var recs = TRACE.records;
  function rate(n, d){ return d > 0 ? Math.round(n / d * 1000) / 10 : null; }
  var discharged = recs.filter(function(r){ return r.dischargeMin !== null; });
  var produced = recs.filter(function(r){ return r.bottles > 0; });
  var palletized = recs.filter(function(r){ return r.pallets.length > 0; });
  var curK = traceCurrentKey();
  var qcDue = recs.filter(function(r){   /* 应检 = 调配窗口 [bornMin, 出料或当前时刻] 覆盖任一抽检事件时刻的批次（抽检同点记给在调批，见 traceTickQC） */
    var end = r.dischargeMin !== null ? r.dischargeMin : (r.key === curK ? S.simMin : r.bornMin);
    return TRACE.qcTimes.some(function(t){ return t >= r.bornMin - 0.001 && t <= end + 0.001; });
  });
  var slotBySeq = {};
  SLOTS.forEach(function(s){ if(s.taken) slotBySeq[s.seq] = s; });
  var palSlotPop = 0, palSlotOk = 0, shipPop = 0, shipOk = 0, slotMismatch = [];
  recs.forEach(function(r){
    r.pallets.forEach(function(p){
      if(p.trip != null){ shipPop++; if(p.wave != null && p.trip != null) shipOk++; }
      var sl = slotBySeq[p.seq];
      if(sl && sl.batchKey === r.key){ palSlotPop++; if(p.slotLabel === slotLabel(sl)) palSlotOk++; else slotMismatch.push(p.seq); }
    });
  });
  var fields = [
    { field: "配方快照", source: "traceEnsure ← recipeOf（批次首引用点）", risk: "低：配方为静态配置快照，无事件链可空转", pop: recs.length, ok: recs.filter(function(r){ return r.recipeName && r.recipeName !== "—" && r.ingredients.length > 0; }).length },
    { field: "原料批次", source: "traceOnDischarge ← rawLotsForDischarge34（FIFO 领料归属定版）；文本车次 traceEnsure ← RAW.arrivals", risk: "中：R34 前只有文本车次、无结构化批号——反查类功能会静默无源（本轮已补 rawLotIds 收口）", pop: discharged.length, ok: discharged.filter(function(r){ return (r.rawLotIds || []).length > 0; }).length },
    { field: "灭菌实测", source: "traceOnDischarge ← STER_DYN 快照（出料完成点）", risk: "低：与出料同点写；未出料批次天然为空、不计分母", pop: discharged.length, ok: discharged.filter(function(r){ return !!r.ster; }).length },
    { field: "灌装线集合", source: "traceAttribute ← step 良品结算点（当刻在灌线）", risk: "中：产量按 STER_FEED 单指针归属，混批时段线集合为近似（模型既有口径、非空转）", pop: produced.length, ok: produced.filter(function(r){ return r.lines.length > 0; }).length },
    { field: "灌装时段", source: "traceAttribute 同点（fillStart / fillEnd）", risk: "低：与产量同点写，有产量必有时间", pop: produced.length, ok: produced.filter(function(r){ return r.fillStart !== null && r.fillEnd !== null; }).length },
    { field: "抽检结果", source: "traceTickQC ← stepQC 样品增量（记当刻在调批）", risk: "中：抽检记在调批而非在灌批，跨批错位为既有口径；无抽检覆盖的批次不计应检分母", pop: qcDue.length, ok: qcDue.filter(function(r){ return !!r.qc; }).length },
    { field: "成托编号", source: "traceOnPallet ← logiStagePush（码垛满托点，以当刻 feed 批打 batchKey）", risk: "中：打键依赖 feed 指针；R33 前下游快照漏键的教训表明成托后的每次转手都要带键", pop: palletized.length, ok: palletized.filter(function(r){ return r.pallets.every(function(p){ return p.seq > 0; }); }).length },
    { field: "货位", source: "traceOnSlot ← putXfer 完成点（slotLabel）", risk: "低：与货位实存同点写；另由硬断言逐托比对实存（见 checks.slotConsistency）", pop: palSlotPop, ok: palSlotOk },
    { field: "波次 / 车次", source: "traceOnShip ← 叉车装车点（WAVES 波次 / SHIP.trips+1 车次）", risk: "高（已实证）：R33 前出库派单快照漏带 batchKey，traceOnShip 恒无键可记、静默空转 18 轮——已修，本自检以硬断言常驻守住", pop: shipPop, ok: shipOk },
    { field: "召回状态", source: "recallEventOf ← RECALL.events（R33 发起/解除 + R34 原料召回成品段同表）", risk: "低：无事件即「未召回」为完整信息，按构造恒满", pop: recs.length, ok: recs.length }
  ];
  fields.forEach(function(f){ f.fillRate = rate(f.ok, f.pop); });
  var qcOkN = qcDue.filter(function(r){ return !!r.qc; }).length;
  /* R36 新增两项硬断言（与 R34 三项同级常驻）：① 无菌罐单产品——每罐任一时刻只含
   * 一种产品且 byProd 与罐群逐产品对账一致（tankAudit36）；② 托产品一致——在库托的
   * productId 与其谱系批次的 productId 逐托相等（托的线产品归属不串味）。 */
  var ta36 = tankAudit36();
  var slotProdPop = 0, slotProdOk = 0;
  SLOTS.forEach(function(s){
    if(!s.taken || !s.batchKey) return;
    var r = TRACE.byKey[s.batchKey];
    if(!r) return;
    slotProdPop++;
    if(s.productId === r.productId) slotProdOk++;
  });
  var lineFieldPop = produced.length, lineFieldOk = produced.filter(function(r){ return r.lines.length > 0 && r.lines.every(function(nm){ return nm === "1 号灌装线" || nm === "2 号灌装线"; }); }).length;
  fields.push({ field: "无菌罐单产品（R36）", source: "tankAudit36 ← ASEPTIC_TANKS36 罐级认领账（asepticAdd36 认领/抽料同点维护）", risk: "低：罐群是唯一真相、byProd 由其派生；对账不一致即断言红", pop: ASEPTIC_TANKS36.length, ok: ta36.ok ? ASEPTIC_TANKS36.length : 0 });
  fields.push({ field: "灌装线字段（R36）", source: "traceAttributeLine36 ← settleLineProd36 按线结算点（托/批的产品与该线当时 pid 同点写定）", risk: "中：罐群混批时归属最近一批进入罐群的灭菌批次，为既有近似口径；产品维度严格不串", pop: lineFieldPop, ok: lineFieldOk });
  fields.forEach(function(f){ if(f.fillRate === undefined) f.fillRate = rate(f.ok, f.pop); });   /* R36 追加字段补算填充率 */
  var checks = {
    shippedWaveTrip: { pop: shipPop, ok: shipOk, pass: shipOk === shipPop },
    slotConsistency: { pop: palSlotPop, ok: palSlotOk, mismatches: slotMismatch, pass: palSlotOk === palSlotPop },
    qcFill: { pop: qcDue.length, ok: qcOkN, pass: qcOkN === qcDue.length },
    tankPurity36: { pop: ASEPTIC_TANKS36.length, ok: ta36.ok ? ASEPTIC_TANKS36.length : 0, pass: ta36.ok },
    slotProduct36: { pop: slotProdPop, ok: slotProdOk, pass: slotProdOk === slotProdPop },
    lineField36: { pop: lineFieldPop, ok: lineFieldOk, pass: lineFieldOk === lineFieldPop }
  };
  TRACEAUDIT34 = { atMin: S.simMin, ok: checks.shippedWaveTrip.pass && checks.slotConsistency.pass && checks.qcFill.pass && checks.tankPurity36.pass && checks.slotProduct36.pass && checks.lineField36.pass, fields: fields, checks: checks };
  renderTraceAudit34();
  return TRACEAUDIT34;
}
window.__traceAudit = traceAudit34;
/* R34 常驻触发：出料归档点（traceOnDischarge 尾）逐批跑 + 本 tick 每 auditEveryMin
 * 仿真分钟跑一次；__auditNext34 以 S.simMin 为基准排期，重置时随自检结论清零。
 * tick 只在 step 内被调（换型/停电分支之前，两类步同样推进），自检本身纯读数。 */
var __auditNext34 = null;
function traceAuditTick34(){
  if(__auditNext34 === null){ __auditNext34 = S.simMin + CONFIG.r34.auditEveryMin; return; }
  if(S.simMin >= __auditNext34){ traceAudit34(); __auditNext34 = S.simMin + CONFIG.r34.auditEveryMin; }
}
var __auditSig34 = "";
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
$("traceAuditBtn34").addEventListener("click", function(){
  var A = traceAudit34();
  log("🧬 谱系完整性自检（R34）：" + (A.ok ? "硬断言全过" : "有断言未过") + "——已发货波次/车次 " + A.checks.shippedWaveTrip.ok + "/" + A.checks.shippedWaveTrip.pop + " · 在库货位一致 " + A.checks.slotConsistency.ok + "/" + A.checks.slotConsistency.pop + " · 应检抽检 " + A.checks.qcFill.ok + "/" + A.checks.qcFill.pop + " · 逐字段填充率见抽屉「批次追溯」自检表。", A.ok ? "good" : "bad");
});

window.__trace = function(){ return TRACE; };
