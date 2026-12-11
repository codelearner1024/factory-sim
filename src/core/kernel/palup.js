"use strict";
/* ================= [M1] R24 · 码垛机高速化改造（PALUP） =================
 * 与扩容系列同模式：只许一次——确认弹窗（openPalUpConfirm）→ 确认扣款
 * （startPalUpBuild：费用进当前产品台账 fixedCost + 会话固定成本，PALUP.spent
 * 累计供日报做差）→ 工期 stepPalUp 走仿真时钟（总表第 25 项），期间码垛机停机
 * （stepPalletizer 的 R24 闸门只入账不推进，成品箱在进料缓冲与瓶账如实积压，
 * 码垛工位围挡 + 施工人员 buildPalUpSite）→ 完工 completePalUp 把
 * CONFIG.r14.rateCasesPerMin 切到 CONFIG.r24.palletUpgrade.rateAfter（640），
 * 积压按新速率在后续 stepPalletizer 自然追赶清空。重置 palUpReset 复原额定
 * 460 与全部状态。方案取舍（改造 vs 第二台）见 CONFIG.r24 注与交接文档 R24 节。 */
var PALUP = { done: false, building: null, spent: 0 };
function buildPalUpSite(){
  removePalUpSite();
  var PX = CONFIG.r14.pos.x, PZ = CONFIG.r14.pos.palletZ, g = new THREE.Group(); scene.add(g);
  var oMat = M(0xe8641e, 0.7, 0), wMat = M(0xf5f2e8, 0.6, 0);
  function runZ(z0, z1, cx){
    var n = 10;
    for(var i = 0; i < n; i++){ var seg = B(g, 0.1, 1.05, Math.abs(z1 - z0) / n - 0.08, i % 2 ? wMat : oMat, cx, 0, z0 + (z1 - z0) * (i + 0.5) / n); seg.castShadow = false; }
  }
  function runX(x0, x1, cz){
    var n = 14;
    for(var i = 0; i < n; i++){ var seg = B(g, Math.abs(x1 - x0) / n - 0.08, 1.05, 0.1, i % 2 ? wMat : oMat, x0 + (x1 - x0) * (i + 0.5) / n, 0, cz); seg.castShadow = false; }
  }
  runX(PX - 7, PX + 7, PZ - 7.5); runX(PX - 7, PX + 7, PZ + 7.5);
  runZ(PZ - 7.5, PZ + 7.5, PX - 7); runZ(PZ - 7.5, PZ + 7.5, PX + 7);
  var sign = B(g, 1.7, 1.0, 0.08, M(0xf2b01e, 0.5, 0), PX - 7, 1.25, PZ - 3); sign.castShadow = false;
  var crew = [];
  [[PX - 3, PZ - 2, 0.4], [PX + 3.5, PZ + 2.5, -0.5]].forEach(function(wp){
    var w = makeWorker(0xe8641e, 0xf5f2e8);
    w.g.position.set(wp[0], 0, wp[1]); w.g.rotation.y = wp[2];
    crew.push(w);
  });
  D.palUpSite = { g: g, crew: crew };
  return D.palUpSite;
}
function removePalUpSite(){
  if(!D.palUpSite) return;
  scene.remove(D.palUpSite.g);
  D.palUpSite.crew.forEach(function(w){ scene.remove(w.g); });
  D.palUpSite = null;
}
function openPalUpConfirm(){
  var C = CONFIG.r24.palletUpgrade;
  if(PALUP.building){ log("⚙ 码垛机高速化改造施工中（剩 " + Math.ceil(PALUP.building.leftMin) + " 仿真分钟），完工后额定升至 " + C.rateAfter + " 箱/分。", "warn"); return false; }
  if(PALUP.done){ log("⚙ 码垛机已完成高速化改造（额定 " + CONFIG.r14.rateCasesPerMin + " 箱/分，只许改造一次）。", "warn"); return false; }
  var body = $("palUpBody");
  if(body) body.innerHTML = "对包装线末端的龙门码垛机做高速化改造：更换高速抓手驱动与成层节拍机构，托盘规格（25 箱/托 = 300 瓶/托）、进料带、出托辊道与下线暂存位全部不动，物流拓扑与 AGV 衔接零改动。<br>费用 <b>¥" + fmt(C.costYuan) + "</b>：确认后立即计入当前产品（" + product.name + "）成本台账，并进当日生产日报。<br>工期 <b>" + C.buildMinutes + " 仿真分钟</b>（走仿真时钟）：期间码垛机<b>停机施工</b>（围挡 + 施工人员在场），成品箱在进料段如实积压——进料缓冲（" + CONFIG.r14.caseBufferCap + " 箱）满后余量留在瓶账，积压全程可见、告警中心同步提示；完工后按新速率追赶清空。<br>完工后额定速率 <b>" + C.rateBefore + " → " + C.rateAfter + " 箱/分</b>：对双线包装下线峰值 " + Math.round(palPeakCasesPerMin()) + " 箱/分的运力比由 " + (C.rateBefore / palPeakCasesPerMin()).toFixed(2) + " 升到 " + (C.rateAfter / palPeakCasesPerMin()).toFixed(2) + "（R36 双线口径，峰值按 CONFIG.lineCount 派生）。只许改造一次，重置模拟恢复未改造状态。";
  var m = $("palUpModal"); if(m) m.classList.add("show");
  return true;
}
function startPalUpBuild(){
  var C = CONFIG.r24.palletUpgrade;
  var m = $("palUpModal"); if(m) m.classList.remove("show");
  if(PALUP.building || PALUP.done) return false;
  curL().fixedCost += C.costYuan; S.fixedCost += C.costYuan; PALUP.spent += C.costYuan;
  PALUP.building = { leftMin: C.buildMinutes };
  buildPalUpSite();
  log("⚙ 码垛机高速化改造开工：费用 ¥" + fmt(C.costYuan) + " 已计入「" + product.name + "」成本台账；码垛机停机施工 " + C.buildMinutes + " 仿真分钟，期间成品箱在进料段积压（可见），完工后额定 " + C.rateBefore + " → " + C.rateAfter + " 箱/分。", "warn");
  renderKpis();
  return true;
}
function stepPalUp(dtMin){
  if(!PALUP.building) return;
  PALUP.building.leftMin -= dtMin;
  if(PALUP.building.leftMin <= 0) completePalUp();
}
function completePalUp(){
  taskMark30("invest");   /* R30：新手任务「完成一次投资」挂码垛改造完工事件 */
  removePalUpSite();
  CONFIG.r14.rateCasesPerMin = CONFIG.r24.palletUpgrade.rateAfter;
  PALUP.done = true; PALUP.building = null;
  var backlog = PAL.caseQueue + Math.ceil(PAL.bottleBank / CONFIG.r14.bottlesPerCase);
  log("⚙ 码垛机高速化改造完工：额定速率已升至 " + CONFIG.r14.rateCasesPerMin + " 箱/分（对当前 " + lines.length + " 线包装下线峰值 " + Math.round(palPeakCasesPerMin()) + " 箱/分的运力比 " + (CONFIG.r14.rateCasesPerMin / Math.round(palPeakCasesPerMin())).toFixed(2) + "）。" + (backlog > 0 ? "进料段积压 " + backlog + " 箱将按新速率追赶清空。" : ""), "good");
  renderKpis();
}
function palUpReset(){
  removePalUpSite();
  CONFIG.r14.rateCasesPerMin = CONFIG.r24.palletUpgrade.rateBefore;
  PALUP.done = false; PALUP.building = null; PALUP.spent = 0;
}
function renderPalUp(){
  var o = $("palUpOut"), a = $("palUpAlert"), b = $("palUpBtn");
  if(!o) return;
  var C = CONFIG.r24.palletUpgrade;
  var peak = Math.round(palPeakCasesPerMin());
  if(PALUP.done){
    o.textContent = CONFIG.r14.rateCasesPerMin + " 箱/分 · 已改造";
    if(a){ a.className = "supply-alert ok"; a.textContent = "码垛机已高速化：额定 " + CONFIG.r14.rateCasesPerMin + " 箱/分 · 当前 " + lines.length + " 线峰值 " + peak + " 箱/分 · 运力比 " + (CONFIG.r14.rateCasesPerMin / peak).toFixed(2) + (palUtilization23() > 1 ? "（仍 >1 会进告警中心）" : "（峰值瓶颈已解除）"); }
    if(b){ b.disabled = true; b.textContent = "⚙ 码垛机已完成高速化改造（只许一次）"; }
  } else if(PALUP.building){
    o.textContent = "改造施工中 · 剩 " + Math.ceil(PALUP.building.leftMin) + " 分";
    if(a){ a.className = "supply-alert warn"; a.textContent = "⚙ 改造施工中：码垛机停机 · 进料段积压 " + (PAL.caseQueue + Math.ceil(PAL.bottleBank / CONFIG.r14.bottlesPerCase)) + " 箱 · 剩 " + Math.ceil(PALUP.building.leftMin) + " 仿真分钟完工（额定升至 " + C.rateAfter + " 箱/分）。"; }
    if(b){ b.disabled = true; b.textContent = "⚙ 改造中（剩 " + Math.ceil(PALUP.building.leftMin) + " 仿真分钟）"; }
  } else {
    o.textContent = CONFIG.r14.rateCasesPerMin + " 箱/分 · 未改造";
    if(a){ a.className = palUtilization23() > 1 ? "supply-alert warn" : "supply-alert ok"; a.textContent = "码垛能力：额定 " + CONFIG.r14.rateCasesPerMin + " 箱/分 · 当前 " + lines.length + " 线峰值 " + peak + " 箱/分 · 运力比 " + (CONFIG.r14.rateCasesPerMin / peak).toFixed(2) + (palUtilization23() > 1 ? "——双线峰值已超额定，满负荷将成瓶颈（告警中心已挂），建议高速化改造" : "——尚有富余（R36 双线定版，峰值按 2 条线计）"); }
    if(b){ b.disabled = false; b.textContent = "⚙ 码垛机高速化改造（¥" + fmt(C.costYuan) + " · 工期 " + C.buildMinutes + " 分）"; }
  }
}
/* R24 控件绑定（调度台改造钮 + 确认弹窗） */
$("palUpBtn").addEventListener("click", function(){ openPalUpConfirm(); });
$("palUpConfirm").addEventListener("click", function(){ startPalUpBuild(); });
$("palUpCancel").addEventListener("click", function(){ $("palUpModal").classList.remove("show"); });
$("palUpModal").addEventListener("click", function(e){ if(e.target === this) this.classList.remove("show"); });

