"use strict";
/* ================= [M1] R22 · 压力测试场景包（STRESS） =================
 * 四场景统一走 STRESS.active 生命周期：触发（startStress，只经确认弹窗或探针同口）
 * → 效果期（各场景的真实机制挂钩：罐车状态机冻结 / step 停电分支 / 到达调制 /
 * applyFaultStart 连环）→ stressTick22 每步判恢复（效果结束 + 恢复判据达成）→
 * 落 STRESS.records{场景/触发时刻/恢复耗时/损失} 并写日志；日报按 DAYREP.base
 * 过滤当日记录同源呈现。损失 = 触发快照与恢复时刻的既有台账量做差：Δ报废瓶数 ×
 * 当前产品全成本 + Δ延误罚金（totalFine）+ Δ备件费（totalSpareCost）——不新设账本。
 * 场景计时全走仿真分钟（时间基准总表第 21 项）。同一时刻只许一个场景（防叠加失真）。 */
var STRESS = { active: null, records: [], rawCutUntil: 0, surgeUntil: 0, powerLeft: 0, pendingChain: null, chainTargets: null, selId: null, finAtOutageEnd: null };
var STRESS_DEFS = {
  rawcut: { name: "原料断供演练", icon: "🚧" },
  power:  { name: "停电演练", icon: "🔌" },
  surge:  { name: "爆单演练", icon: "🔥" },
  chain:  { name: "连环故障演练", icon: "⛓" }
};
function rampF22(){ return (S.powerRamp > 0) ? CONFIG.r22.stress.powerRampFactor : 1; }   /* R22：复电爬坡期产能系数（step 流量四处同乘） */
function stressLossSnap(){ return { rej: S.rejected, fine: totalFine(), spare: totalSpareCost() }; }
function stressLossOf(snap){ return Math.round(((S.rejected - snap.rej) * product.cost + (totalFine() - snap.fine) + (totalSpareCost() - snap.spare)) * 100) / 100; }
function stressDayRecords(){ var b = (typeof DAYREP !== "undefined" && DAYREP.base) ? (DAYREP.base.simMin || 0) : 0; return STRESS.records.filter(function(r){ return r.triggerMin >= b; }); }
function stressDayText(){ var rs = stressDayRecords(); if(!rs.length) return "当日无演练记录"; return rs.map(function(r){ return r.name + " 恢复 " + r.recoverMin + " 分 · 损失 " + fmtMoney(r.lossYuan); }).join("；"); }
function startStress(id){
  var C = CONFIG.r22.stress, def = STRESS_DEFS[id]; if(!def) return false;
  if(STRESS.active || STRESS.powerLeft > 0){ log("🧪 已有压力测试场景进行中（" + (STRESS.active ? STRESS.active.name : "停电") + "），等它恢复后再触发下一个。"); return false; }
  if(!S.running){ S.running = true; var pb = $("playBtn"); if(pb) pb.textContent = "⏸ 暂停"; }
  var snap = stressLossSnap();
  if(id === "rawcut"){
    STRESS.rawCutUntil = S.simMin + C.rawCutHours * 60;
    STRESS.active = { id: id, name: def.name, triggerMin: S.simMin, effectEndMin: STRESS.rawCutUntil, snap: snap };
    log("🧪 压力测试触发：「原料断供演练」——罐车停运 " + C.rawCutHours + " 仿真小时：不下单、不在途、不卸料，产线靠罐存（现 " + Math.round(RAW.level * 100) + "%）硬撑，撑不住就如实断料停线。", "bad");
  } else if(id === "power"){
    /* 报废池 = 全部未灭菌在制：产线 queue+capQ（逐线）+ 杀菌队列 + 调配队列——断电失温
     * 后未灭菌物料不可再用；已灭菌的 ASEPTIC.stock 在密封无菌罐内保压保留（规则明示）。
     * 产线 WIP 在稳态下接近零（流量直通），在制大头本就在上游两队列——只报产线会让
     * 报废腿在实测中恒为 0（R22 首测实证），故报废池按未灭菌全在制计。 */
    var scrapN = 0;
    lines.forEach(function(l){
      var w = l.queue + l.capQ, sc = Math.floor(w * C.powerScrapFrac); if(sc <= 0) return;
      var fromQ = Math.min(l.queue, sc); l.queue -= fromQ; var rest = sc - fromQ; l.capQ -= Math.min(l.capQ, rest); scrapN += sc;
    });
    var sterQ = stations[2], blendQ = stations[1];
    var scSter = Math.floor(sterQ.queue * C.powerScrapFrac); sterQ.queue -= scSter; scrapN += scSter;
    var scBlend = Math.floor(blendQ.queue * C.powerScrapFrac); blendQ.queue -= scBlend; scrapN += scBlend;
    if(scrapN > 0){
      S.rejected += scrapN; var L = curL(); L.rejected += scrapN; L.varCost += scrapN * product.cost;
      AUDIT17.stressScrapBottles += scrapN; AUDIT17.stressScrapYuan += scrapN * rawCostPerBottle(product); AUDIT17.stressScrapFullYuan += scrapN * product.cost;
    }
    STRESS.powerLeft = C.powerOutMin;
    STRESS.active = { id: id, name: def.name, triggerMin: S.simMin, effectEndMin: S.simMin + C.powerOutMin, snap: snap };
    log("🧪 压力测试触发：「停电演练」——全厂停电 " + C.powerOutMin + " 仿真分钟：未灭菌在制（产线+杀菌/调配队列）按规则报废 " + fmt(scrapN) + " 瓶（全成本入账）；已灭菌无菌库存保压保留。复电后按开机顺序爬坡恢复。", "bad");
  } else if(id === "surge"){
    STRESS.surgeUntil = S.simMin + C.surgeDurationMin;
    STRESS.active = { id: id, name: def.name, triggerMin: S.simMin, effectEndMin: STRESS.surgeUntil, snap: snap, queueAtTrigger: ORDERQ.length };
    log("🧪 压力测试触发：「爆单演练」——" + C.surgeDurationMin + " 仿真分钟内客户单到达间隔 ×" + C.surgeIntervalFactor + "、单规模 ×" + C.surgeSizeFactor + "（与满意度/促销因子并存相乘），考验交期与满意度。", "bad");
  } else if(id === "chain"){
    var t1 = stations[2], t2 = lines[0];
    STRESS.chainTargets = [t1, t2];
    applyFaultStart(t1, C.chainDurMin[0], t1.name + "（连环故障演练 · 一）");
    STRESS.pendingChain = { atMin: S.simMin + C.chainGapMin, obj: t2, dur: C.chainDurMin[1] };
    STRESS.active = { id: id, name: def.name, triggerMin: S.simMin, effectEndMin: S.simMin + C.chainGapMin, snap: snap };
    log("🧪 压力测试触发：「连环故障演练」——「" + t1.name + "」已劣化故障，" + C.chainGapMin + " 分钟后「" + t2.name + " 灌装机」将相继故障，考验备件（现 " + SPARES.stock + " 件）与维修排队。", "bad");
  }
  renderStressStatus();
  return true;
}
function stressRecoverCheck(a){
  if(a.id === "rawcut") return RAW.level > CONFIG.r13.raw.safetyFrac && !RAW.stockoutActive;
  if(a.id === "power") return STRESS.powerLeft <= 0 && !(S.powerRamp > 0) && STRESS.finAtOutageEnd !== null && S.finished > STRESS.finAtOutageEnd;
  if(a.id === "surge") return ORDERQ.length <= (a.queueAtTrigger || 0);
  if(a.id === "chain") return STRESS.chainTargets && STRESS.chainTargets.every(function(o){ return !(o.faultLeft > 0); });
  return true;
}
function stressFinalize(a){
  var rec = { id: a.id, name: a.name, triggerMin: a.triggerMin, at: fmtSimClock(a.triggerMin),
              recoverMin: Math.round((S.simMin - a.triggerMin) * 10) / 10, lossYuan: stressLossOf(a.snap) };
  STRESS.records.push(rec); if(STRESS.records.length > 12) STRESS.records.splice(0, STRESS.records.length - 12);
  log("🧪 演练恢复：「" + a.name + "」全线恢复正常——恢复耗时 " + rec.recoverMin + " 仿真分钟，本场损失合计 " + fmtMoney(rec.lossYuan) + "（报废/罚金/备件费，均已入既有台账）。", "good");
  STRESS.active = null; STRESS.finAtOutageEnd = null; STRESS.chainTargets = null;
  renderStressStatus();
}
function stressTick22(dtMin){
  if(S.powerRamp > 0) S.powerRamp = Math.max(0, S.powerRamp - dtMin);   /* 复电爬坡倒计时（仿真分钟） */
  if(STRESS.pendingChain && S.simMin >= STRESS.pendingChain.atMin){
    var pc = STRESS.pendingChain; STRESS.pendingChain = null;
    applyFaultStart(pc.obj, pc.dur, pc.obj.name + " 灌装机（连环故障演练 · 二）");
  }
  var a = STRESS.active; if(!a) return;
  if(S.simMin < a.effectEndMin) return;
  if(stressRecoverCheck(a)) stressFinalize(a);
}
function stressReset(){
  STRESS.active = null; STRESS.records = []; STRESS.rawCutUntil = 0; STRESS.surgeUntil = 0; STRESS.powerLeft = 0;
  STRESS.pendingChain = null; STRESS.chainTargets = null; STRESS.selId = null; STRESS.finAtOutageEnd = null; S.powerRamp = 0;
  var m = $("stressModal"); if(m) m.classList.remove("show");
  renderStressStatus();
}
/* ---- 压力测试 UI（确认弹窗 + 状态行）与排班 UI ---- */
function stressDesc(id){
  var C = CONFIG.r22.stress;
  if(id === "rawcut") return "罐车停运 <b>" + C.rawCutHours + " 仿真小时</b>：期间不能下单补料、在途罐车冻结，产线靠当前罐存（" + Math.round(RAW.level * 100) + "%）硬撑；撑不住会<b>如实断料停线</b>（断料分钟入账）。停运结束、罐车恢复且液位回到安全线以上记为恢复。";
  if(id === "power") return "全厂停电 <b>" + C.powerOutMin + " 仿真分钟</b>：触发瞬间<b>未灭菌在制</b>（产线灌装/封盖队列 + 杀菌队列 + 调配队列）按 <b>" + Math.round(C.powerScrapFrac * 100) + "% 报废</b>（断电失温不可再用、全成本入台账）；已灭菌的无菌罐库存<b>保压保留</b>。复电后 " + C.powerRampMin + " 分钟爬坡期产能 ×" + C.powerRampFactor + " 按开机顺序恢复。维修/保养在停电期间照常推进。";
  if(id === "surge") return "<b>" + C.surgeDurationMin + " 仿真分钟</b>内客户单到达间隔 ×" + C.surgeIntervalFactor + "、单规模 ×" + C.surgeSizeFactor + "（与满意度、促销因子并存相乘）。交期按既有规则核定，逾期罚金照常结算——考验产能与满意度回路。队列回落到触发前水平记为恢复。";
  return "两台关键设备相继劣化故障：先「杀菌」停机，" + C.chainGapMin + " 分钟后 1 号线灌装机跟着停。两台都走<b>既有备件判定</b>（有件领用、无件 ×2.2 时长 + 紧急采购费），当前备件库存 " + SPARES.stock + " 件。两台都修好记为恢复。";
}
function openStressConfirm(id){
  STRESS.selId = id;
  var def = STRESS_DEFS[id], t = $("stressTitle"), b = $("stressBody"), m = $("stressModal");
  if(t) t.textContent = "压力测试 · " + def.name;
  if(b) b.innerHTML = stressDesc(id) + "<br><br>触发后自动记录恢复计时，恢复耗时与损失（报废/罚金/备件）进运行日志与当日日报。同一时刻只许一个场景。";
  if(m) m.classList.add("show");
}
function renderStressStatus(){
  var el = $("stressStatus"); if(el){
    if(STRESS.powerLeft > 0) el.textContent = "🔌 停电中：余 " + Math.ceil(STRESS.powerLeft) + " 仿真分钟（复电后爬坡 " + CONFIG.r22.stress.powerRampMin + " 分）";
    else if(STRESS.active){ var a = STRESS.active; el.textContent = "🧪 「" + a.name + "」进行中 · 已 " + Math.round(S.simMin - a.triggerMin) + " 分" + (S.simMin >= a.effectEndMin ? " · 效果已结束，等恢复判据达成" : " · 效果余 " + Math.ceil(a.effectEndMin - S.simMin) + " 分"); }
    else if(STRESS.records.length){ var r = STRESS.records[STRESS.records.length - 1]; el.textContent = "最近一场：「" + r.name + "」恢复 " + r.recoverMin + " 分 · 损失 " + fmtMoney(r.lossYuan) + "（共 " + STRESS.records.length + " 场记录）"; }
    else el.textContent = "暂无演练记录。点场景先看影响说明、确认才触发。";
  }
  var ss = $("staffSummary"); if(ss){
    var cur = currentShift(), t = staffTier(cur.key);
    ss.textContent = "当前" + cur.name + "：「" + t.name + "」档生效中——人工 ×" + t.labor + " · 维修/保养速度 ×" + t.repair + " · 抽检频率 ×" + t.qc + "。白班=" + staffTier("day").name + " / 夜班=" + staffTier("night").name + "（交接自动切换，成本按班进台账与日报）。";
  }
  document.querySelectorAll("[data-staff-day],[data-staff-night]").forEach(function(btn){
    var key = btn.getAttribute("data-staff-day") ? "day" : "night";
    var tier = btn.getAttribute("data-staff-day") || btn.getAttribute("data-staff-night");
    btn.classList.toggle("on", STAFF.sel[key] === tier);
  });
  var sd = $("staffDayOut"); if(sd) sd.textContent = staffTier("day").name + "（人工 ×" + staffTier("day").labor + "）";
  var sn = $("staffNightOut"); if(sn) sn.textContent = staffTier("night").name + "（人工 ×" + staffTier("night").labor + "）";
}
document.querySelectorAll("[data-stress]").forEach(function(btn){ btn.addEventListener("click", function(){ openStressConfirm(btn.getAttribute("data-stress")); }); });
$("stressCancel").addEventListener("click", function(){ $("stressModal").classList.remove("show"); });
$("stressConfirm").addEventListener("click", function(){ $("stressModal").classList.remove("show"); if(STRESS.selId) startStress(STRESS.selId); });
$("stressModal").addEventListener("click", function(e){ if(e.target === this) this.classList.remove("show"); });
document.querySelectorAll("[data-staff-day],[data-staff-night]").forEach(function(btn){
  btn.addEventListener("click", function(){
    var key = btn.getAttribute("data-staff-day") ? "day" : "night";
    var tier = btn.getAttribute("data-staff-day") || btn.getAttribute("data-staff-night");
    STAFF.sel[key] = tier;
    var t = staffTier(key);
    log("👥 排班调整：" + (key === "day" ? "白班" : "夜班") + "改为「" + t.name + "」档——人工 ×" + t.labor + "、维修/保养速度 ×" + t.repair + "、抽检频率 ×" + t.qc + "（该班生效，交接自动切换）。");
    renderStressStatus();
  });
});

